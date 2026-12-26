import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { isPrivateOrReservedIp } from '../../domain/services/webhook-signer.service.js'

export class BlockedAddressError extends Error {
  constructor(host: string) {
    super(`blocked address for host ${host}`)
    this.name = 'BlockedAddressError'
  }
}

export interface SafeRequestOptions {
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  body?: string
  timeoutMs: number
  maxBytes: number
  httpsOnly?: boolean
  discardBody?: boolean
  isBlockedAddress?: (address: string) => boolean
}

export interface SafeResponse {
  status: number
  headers: http.IncomingHttpHeaders
  body: Buffer
}

export function createGuardedLookup(isBlocked: (address: string) => boolean): net.LookupFunction {
  return (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
      if (err) {
        callback(err, '', 0)
        return
      }
      const first = addresses[0]
      if (!first || addresses.some((entry) => isBlocked(entry.address))) {
        callback(new BlockedAddressError(hostname), '', 0)
        return
      }
      if (options.all) {
        callback(null, addresses)
        return
      }
      callback(null, first.address, first.family)
    })
  }
}

export function safeRequest(rawUrl: string, options: SafeRequestOptions): Promise<SafeResponse> {
  const isBlocked = options.isBlockedAddress ?? isPrivateOrReservedIp
  return new Promise((resolve, reject) => {
    const url = new URL(rawUrl)
    if (url.protocol !== 'https:' && (options.httpsOnly || url.protocol !== 'http:')) {
      throw new Error(`unsupported protocol ${url.protocol}`)
    }
    const host = url.hostname.replace(/^\[|\]$/g, '')
    if (net.isIP(host) && isBlocked(host)) {
      throw new BlockedAddressError(host)
    }

    const client = url.protocol === 'https:' ? https : http
    const req = client.request(
      url,
      {
        method: options.method ?? 'GET',
        headers: options.headers,
        agent: false,
        lookup: createGuardedLookup(isBlocked),
        signal: AbortSignal.timeout(options.timeoutMs),
      },
      (res) => {
        if (options.discardBody) {
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.alloc(0) })
          res.on('error', () => {})
          res.destroy()
          return
        }
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size > options.maxBytes) {
            reject(new Error('response too large'))
            req.destroy()
            return
          }
          chunks.push(chunk)
        })
        res.on('error', reject)
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }),
        )
      },
    )
    req.on('error', reject)
    req.end(options.body)
  })
}

const RASTER_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
])

const IMAGE_TIMEOUT_MS = 10_000
const IMAGE_MAX_BYTES = 15 * 1024 * 1024
const IMAGE_MAX_REDIRECTS = 3

export async function fetchRasterImage(
  rawUrl: string,
  isBlockedAddress?: (address: string) => boolean,
): Promise<{ contentType: string; body: Buffer } | null> {
  let url = rawUrl
  for (let hop = 0; hop <= IMAGE_MAX_REDIRECTS; hop += 1) {
    const response = await safeRequest(url, {
      timeoutMs: IMAGE_TIMEOUT_MS,
      maxBytes: IMAGE_MAX_BYTES,
      headers: { Accept: 'image/*', 'User-Agent': 'TheBox/1' },
      isBlockedAddress,
    })
    const location = response.headers.location
    if (response.status >= 300 && response.status < 400 && location) {
      url = new URL(location, url).href
      continue
    }
    const contentType = (response.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase()
    if (response.status !== 200 || !RASTER_IMAGE_TYPES.has(contentType)) return null
    return { contentType, body: response.body }
  }
  return null
}
