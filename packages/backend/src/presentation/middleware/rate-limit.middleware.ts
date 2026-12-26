import type { Request, Response, NextFunction } from 'express'
import { logger } from '../../infrastructure/logger/logger.js'

interface Bucket {
  count: number
  resetAt: number
}

interface RateLimitOptions {
  windowMs: number
  max: number
  key?: (req: Request) => string
  logKey?: boolean
  onLimit?: (res: Response) => void
}

export function createRateLimiter({ windowMs, max, key, logKey = true, onLimit }: RateLimitOptions) {
  const buckets = new Map<string, Bucket>()

  const sweep = setInterval(() => {
    const now = Date.now()
    for (const [k, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(k)
    }
  }, Math.max(windowMs, 30_000))
  sweep.unref?.()

  return function rateLimit(req: Request, res: Response, next: NextFunction): void {
    const clientKey = key?.(req) ?? (req.ip || req.socket.remoteAddress || 'unknown')
    const now = Date.now()
    const bucket = buckets.get(clientKey)

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(clientKey, { count: 1, resetAt: now + windowMs })
      next()
      return
    }

    if (bucket.count >= max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
      logger.warn({ clientKey: logKey ? clientKey : undefined, path: req.path, retryAfter }, 'rate limit hit')
      if (onLimit) {
        onLimit(res)
        return
      }
      res.setHeader('Retry-After', String(retryAfter))
      res.status(429).json({
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Too many requests' },
      })
      return
    }

    bucket.count++
    next()
  }
}
