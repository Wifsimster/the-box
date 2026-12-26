import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createGameService, GameError, type GameServiceDeps } from './game.service.js'
import type { DomainLogger } from '../ports/logger.js'

const silentLogger: DomainLogger = {
  child: () => silentLogger,
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
}

const DAY_MS = 24 * 60 * 60 * 1000
const dateFromToday = (days: number) =>
  new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10)

function buildHarness(
  opts: {
    challengeDate?: string
    guessCount?: number
    startedAt?: Date
    lastPlayedAt?: string
    currentStreak?: number
    existing?: boolean
  } = {}
) {
  const session = {
    id: 'game-1',
    user_id: 'user-1',
    daily_challenge_id: 1,
    current_position: 1,
    total_score: 300,
    is_completed: false,
    is_catch_up: false,
    started_at: opts.startedAt ?? new Date(),
    streak_bonus_total: 0,
  }
  const calls = {
    streaks: [] as Array<{ current: number; playedAt: Date | undefined }>,
    scores: [] as number[],
    achievements: 0,
    startedEvents: 0,
    lookedUpDates: [] as string[],
    created: 0,
  }
  let exists = opts.existing ?? false

  const deps = {
    logger: silentLogger,
    fuzzyMatchService: {},
    achievementService: {
      checkAchievementsAfterGame: async () => {
        calls.achievements++
        return []
      },
    },
    challengeRepository: {
      findByDate: async (date: string) => {
        calls.lookedUpDates.push(date)
        return { id: 1, challenge_date: date }
      },
      findById: async () => ({ id: 1, challenge_date: opts.challengeDate ?? dateFromToday(0) }),
      findTiersByChallenge: async () => [{ id: 7, time_limit_seconds: 45 }],
      findTierScreenshotsExcludingPositions: async () => [],
    },
    sessionRepository: {
      withGameSessionLock: async <T>(_id: string, fn: () => Promise<T>) => fn(),
      findGameSession: async () => (exists ? { ...session } : null),
      findGameSessionById: async () => ({ ...session }),
      createGameSession: async () => {
        calls.created++
        const created = !exists
        exists = true
        return { session: { ...session }, created }
      },
      findOrCreateActiveTierSession: async () => ({ id: 'tier-1' }),
      countGuessesBySession: async () => opts.guessCount ?? 0,
      getCorrectPositions: async () => [1, 2],
      completeGameSessionIfActive: async () => {
        if (session.is_completed) return false
        session.is_completed = true
        return true
      },
      findAchievementGuessData: async () => [],
    },
    screenshotRepository: {},
    userRepository: {
      findById: async () => ({
        currentStreak: opts.currentStreak ?? 0,
        longestStreak: opts.currentStreak ?? 0,
        lastPlayedAt: opts.lastPlayedAt,
      }),
      updateStreak: async (_id: string, current: number, _longest: number, playedAt?: Date) => {
        calls.streaks.push({ current, playedAt })
      },
      updateScore: async (_id: string, score: number) => {
        calls.scores.push(score)
      },
    },
    inventoryRepository: {},
    gameRepository: { getGenresByScreenshotIds: async () => [] },
    funnelEventRepository: {
      record: async (event: { eventName: string }) => {
        if (event.eventName === 'session_started') calls.startedEvents++
      },
    },
    positionSecondChanceRepository: {},
    positionLetterRevealRepository: {},
  } as unknown as GameServiceDeps

  return { service: createGameService(deps), session, calls }
}

const gameError = (code: string, status: number) => (err: unknown) =>
  err instanceof GameError && err.code === code && err.statusCode === status

describe('game.service — future challenges', () => {
  it('hides a future or malformed date', async () => {
    const h = buildHarness()
    for (const date of [dateFromToday(1), 'tomorrow', '9999-12-31']) {
      const res = await h.service.getTodayChallenge(undefined, date)
      assert.equal(res.challengeId, null)
    }
    assert.deepEqual(h.calls.lookedUpDates, [])
  })

  it('refuses to start a future challenge', async () => {
    const h = buildHarness({ challengeDate: dateFromToday(1) })
    await assert.rejects(
      () => h.service.startChallenge(1, 'user-1', true),
      gameError('CHALLENGE_NOT_FOUND', 404)
    )
    assert.equal(h.calls.created, 0)
  })

  it('still allows the Premium catch-up window and refuses beyond it', async () => {
    await buildHarness({ challengeDate: dateFromToday(-365) }).service.startChallenge(1, 'user-1', true)
    await assert.rejects(
      () => buildHarness({ challengeDate: dateFromToday(-1) }).service.startChallenge(1, 'user-1'),
      gameError('PREMIUM_REQUIRED_FOR_OLD_CATCHUP', 402)
    )
    await assert.rejects(
      () => buildHarness({ challengeDate: dateFromToday(-366) }).service.startChallenge(1, 'user-1'),
      gameError('CHALLENGE_TOO_OLD', 400)
    )
  })
})

describe('game.service — start and resume', () => {
  it('resumes the same tier session and reports it', async () => {
    const h = buildHarness()
    const first = await h.service.startChallenge(1, 'user-1')
    const second = await h.service.startChallenge(1, 'user-1')
    assert.equal(first.resumed, false)
    assert.equal(second.resumed, true)
    assert.equal(second.tierSessionId, first.tierSessionId)
    assert.equal(h.calls.startedEvents, 1)
  })
})

describe('game.service — endGame', () => {
  it('refuses an immediate forfeit without any guess', async () => {
    const h = buildHarness({ guessCount: 0 })
    await assert.rejects(
      () => h.service.endGame('game-1', 'user-1'),
      gameError('SESSION_HAS_NO_PROGRESS', 400)
    )
    assert.equal(h.session.is_completed, false)
  })

  it('ends a session without any guess once every round could have run out', async () => {
    const h = buildHarness({ guessCount: 0, startedAt: new Date(Date.now() - 450_000) })
    const res = await h.service.endGame('game-1', 'user-1')
    assert.equal(res.isCompleted, true)
  })

  it('credits the lifetime score only once', async () => {
    const h = buildHarness({ guessCount: 3 })
    await h.service.endGame('game-1', 'user-1')
    await assert.rejects(
      () => h.service.endGame('game-1', 'user-1'),
      gameError('SESSION_ALREADY_COMPLETED', 400)
    )
    assert.deepEqual(h.calls.scores, [300])
  })
})

describe('game.service — autoEndSession', () => {
  const yesterday = new Date(Date.now() - DAY_MS)
  const twoDaysAgo = new Date(Date.now() - 2 * DAY_MS)

  it('credits score, achievements and the streak on the day the game was started', async () => {
    const h = buildHarness({
      guessCount: 3,
      startedAt: yesterday,
      lastPlayedAt: twoDaysAgo.toISOString(),
      currentStreak: 4,
    })
    const res = await h.service.autoEndSession('game-1', 'user-1')
    assert.equal(res.ended, true)
    assert.deepEqual(h.calls.scores, [300])
    assert.equal(h.calls.achievements, 1)
    assert.equal(h.calls.streaks[0]?.current, 5)
    assert.equal(h.calls.streaks[0]?.playedAt?.getTime(), yesterday.getTime())
  })

  it('never moves the last played day backwards', async () => {
    const h = buildHarness({
      guessCount: 3,
      startedAt: yesterday,
      lastPlayedAt: new Date().toISOString(),
      currentStreak: 4,
    })
    await h.service.autoEndSession('game-1', 'user-1')
    assert.deepEqual(h.calls.streaks, [])
    assert.deepEqual(h.calls.scores, [300])
  })

  it('closes an untouched session without rewarding it', async () => {
    const h = buildHarness({ guessCount: 0, startedAt: yesterday })
    const res = await h.service.autoEndSession('game-1', 'user-1')
    assert.equal(res.ended, true)
    assert.equal(h.session.is_completed, true)
    assert.deepEqual(h.calls.scores, [])
    assert.deepEqual(h.calls.streaks, [])
  })

  it('leaves an already completed session alone', async () => {
    const h = buildHarness({ guessCount: 3, startedAt: yesterday })
    h.session.is_completed = true
    assert.equal((await h.service.autoEndSession('game-1', 'user-1')).ended, false)
    assert.deepEqual(h.calls.scores, [])
  })
})
