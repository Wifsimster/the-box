import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { BlockedAddressError, fetchRasterImage, safeRequest } from './safe-request.js'

const allowAll = () => false

describe('safe-request', () => {
  let server: http.Server
  let port: number

  before(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/redirect') {
        res.writeHead(302, { Location: '/image' }).end()
        return
      }
      if (req.url === '/loop') {
        res.writeHead(302, { Location: '/loop' }).end()
        return
      }
      if (req.url === '/svg') {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end('<svg/>')
        return
      }
      if (req.url === '/html') {
        res.writeHead(200, { 'Content-Type': 'text/html' }).end('<p>x</p>')
        return
      }
      res.writeHead(200, { 'Content-Type': 'image/png' }).end('pngdata')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    port = (server.address() as AddressInfo).port
  })
  after(() => {
    server.close()
  })

  it('refuses literal private addresses', async () => {
    await assert.rejects(
      safeRequest(`http://127.0.0.1:${port}/image`, { timeoutMs: 2000, maxBytes: 100 }),
      BlockedAddressError,
    )
    await assert.rejects(
      safeRequest(`http://[::1]:${port}/image`, { timeoutMs: 2000, maxBytes: 100 }),
      BlockedAddressError,
    )
  })

  it('refuses a hostname that resolves to a private address at connection time', async () => {
    await assert.rejects(
      safeRequest(`http://localhost:${port}/image`, { timeoutMs: 2000, maxBytes: 100 }),
      BlockedAddressError,
    )
  })

  it('refuses plain http when httpsOnly is set', async () => {
    await assert.rejects(
      safeRequest('http://example.com/', { timeoutMs: 2000, maxBytes: 100, httpsOnly: true }),
      /unsupported protocol/,
    )
  })

  it('stops reading past the size cap', async () => {
    await assert.rejects(
      safeRequest(`http://127.0.0.1:${port}/image`, {
        timeoutMs: 2000,
        maxBytes: 3,
        isBlockedAddress: allowAll,
      }),
      /too large/,
    )
  })

  it('follows redirects and relays raster images only', async () => {
    const image = await fetchRasterImage(`http://127.0.0.1:${port}/redirect`, allowAll)
    assert.equal(image?.contentType, 'image/png')
    assert.equal(image?.body.toString(), 'pngdata')
    assert.equal(await fetchRasterImage(`http://127.0.0.1:${port}/svg`, allowAll), null)
    assert.equal(await fetchRasterImage(`http://127.0.0.1:${port}/html`, allowAll), null)
    assert.equal(await fetchRasterImage(`http://127.0.0.1:${port}/loop`, allowAll), null)
  })
})
