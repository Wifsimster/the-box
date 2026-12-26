import type { Request, Response } from 'express'
import { publicProfileRepository } from '../../infrastructure/repositories/public-profile.repository.js'
import { leaderboardRepository } from '../../infrastructure/repositories/leaderboard.repository.js'
import { challengeRepository } from '../../infrastructure/repositories/challenge.repository.js'
import { hashPayload } from '../../domain/services/webhook-dispatch.service.js'
import { isSandboxSlug, sandboxState } from '../../domain/services/sandbox.service.js'
import { routeLogger } from '../../infrastructure/logger/logger.js'
import { createPollerHub, createStreamSlots } from './live-stream-hub.js'
import type { SseEventName } from '@the-box/types'

const POLL_INTERVAL_MS = 1_500
const HEARTBEAT_INTERVAL_MS = 15_000
const HARD_MAX_DURATION_MS = 2 * 60 * 60 * 1_000
const IDLE_TIMEOUT_MS = 30 * 60 * 1_000

const EVICTED_RETRY_MS = 60_000

const TOTAL_SCREENSHOTS = 10

interface SseContext {
  slug: string
}

interface PollSnapshot {
  status: 'not_started' | 'in_progress' | 'completed'
  score: number
  screenshotsDone: number
  rank: number | null
  startedAt: string | null
  completedAt: string | null
}

const slots = createStreamSlots({ perKey: 3, perIp: 20, total: 300 })

const hub = createPollerHub<PollSnapshot>({
  intervalMs: POLL_INTERVAL_MS,
  onError: (slug, err) => routeLogger.warn({ err: String(err), slug }, 'sse poll error'),
})

function writeFrame(res: Response, event: SseEventName, data: unknown, id?: string): void {
  if (id) res.write(`id: ${id}\n`)
  res.write(`event: ${event}\n`)
  res.write(`data: ${JSON.stringify(data)}\n\n`)
}

async function findUserBySlug(slug: string): Promise<{ id: string } | null> {
  return publicProfileRepository.findBySlug(slug)
}

async function pollSnapshot(userId: string): Promise<PollSnapshot | null> {
  const date = new Date().toISOString().split('T')[0]!
  const challenge = await challengeRepository.findByDate(date)
  if (!challenge) {
    return { status: 'not_started', score: 0, screenshotsDone: 0, rank: null, startedAt: null, completedAt: null }
  }

  const session = await publicProfileRepository.findDailySession(userId, challenge.id)

  if (!session) {
    return { status: 'not_started', score: 0, screenshotsDone: 0, rank: null, startedAt: null, completedAt: null }
  }

  const correctAnswers = await publicProfileRepository.countCorrectAnswers(session.id)
  const screenshotsDone = Math.min(TOTAL_SCREENSHOTS, Number(correctAnswers))

  const rank: number | null = session.is_completed
    ? await leaderboardRepository.rankForScore(challenge.id, session.total_score)
    : null

  return {
    status: session.is_completed ? 'completed' : 'in_progress',
    score: session.total_score,
    screenshotsDone,
    rank,
    startedAt: session.started_at.toISOString(),
    completedAt: session.completed_at?.toISOString() ?? null,
  }
}

export async function setupSseChannel(
  req: Request,
  res: Response,
  ctx: SseContext,
): Promise<void> {
  let evict = (): void => {
    res.end()
  }
  const release = slots.acquire(req.apiKey?.id ?? 0, req.ip ?? 'unknown', () => evict())
  if (!release) {
    res.setHeader('Retry-After', '30')
    res.status(429).json({
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many open streams' },
    })
    return
  }
  res.on('close', release)

  const isSandbox = isSandboxSlug(ctx.slug)

  let getSnapshot: () => Promise<PollSnapshot | null>
  if (isSandbox) {
    getSnapshot = async () => {
      const s = sandboxState()
      return {
        status: s.status,
        score: s.score,
        screenshotsDone: s.screenshotsDone,
        rank: s.rank,
        startedAt: s.startedAt,
        completedAt: s.completedAt,
      }
    }
  } else {
    const target = await findUserBySlug(ctx.slug)
    if (res.writableEnded) return
    if (!target) {
      res.status(404).json({ success: false, error: { code: 'STREAMER_NOT_FOUND' } })
      return
    }
    getSnapshot = () => pollSnapshot(target.id)
  }

  if (res.destroyed || res.writableEnded) return

  res.status(200)
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders?.()

  const startedAt = Date.now()
  let lastActivity = Date.now()
  let lastHash: string | null = null
  let closed = false

  writeFrame(res, 'connected', { slug: ctx.slug, pollIntervalMs: POLL_INTERVAL_MS })

  function close(reason: string): void {
    if (closed) return
    closed = true
    unsubscribe()
    clearInterval(heartbeatTimer)
    try {
      writeFrame(res, 'heartbeat', { reason, closedAt: new Date().toISOString() })
    } catch {
    }
    res.end()
  }

  const unsubscribe = hub.subscribe(ctx.slug, getSnapshot, (snap) => {
    if (closed) return
    const hash = hashPayload(snap)
    if (hash === lastHash) return
    lastHash = hash
    lastActivity = Date.now()

    const eventName: SseEventName =
      snap.status === 'completed'
        ? 'session.completed'
        : snap.status === 'in_progress'
          ? 'screenshot.scored'
          : 'heartbeat'
    writeFrame(res, eventName, snap)

    if (snap.status === 'completed' && !isSandbox) {
      setTimeout(() => close('completed'), 30_000)
    }
  })

  evict = () => {
    if (!closed) res.write(`retry: ${EVICTED_RETRY_MS}\n`)
    close('replaced')
  }

  const heartbeatTimer = setInterval(() => {
    if (closed) return
    const now = Date.now()
    if (now - lastActivity > IDLE_TIMEOUT_MS) {
      close('idle')
      return
    }
    if (now - startedAt > HARD_MAX_DURATION_MS) {
      close('max-duration')
      return
    }
    try {
      writeFrame(res, 'heartbeat', { ts: now })
    } catch {
      close('write-error')
    }
  }, HEARTBEAT_INTERVAL_MS)

  res.on('close', () => close('client-disconnect'))
  req.on('error', () => close('client-error'))
}
