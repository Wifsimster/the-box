import type { NextFunction, Request, Response } from 'express'

const UMAMI_ORIGIN = 'https://umami.battistella.ovh'
const KOE_ORIGIN = 'https://koe.battistella.ovh'
const HSTS_MAX_AGE_SECONDS = 365 * 24 * 60 * 60

const ENFORCED_CSP = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'"

const REPORT_ONLY_CSP = [
  "default-src 'self'",
  `script-src 'self' ${UMAMI_ORIGIN}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ws: wss: ${UMAMI_ORIGIN} ${KOE_ORIGIN}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ')

export function createSecurityHeaders({ production }: { production: boolean }) {
  return function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Content-Security-Policy', ENFORCED_CSP)
    res.setHeader('Content-Security-Policy-Report-Only', REPORT_ONLY_CSP)
    if (production) {
      res.setHeader('Strict-Transport-Security', `max-age=${HSTS_MAX_AGE_SECONDS}`)
    }
    next()
  }
}
