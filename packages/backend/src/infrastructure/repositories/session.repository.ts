import type { GuessScoreItems } from '@the-box/types'
import { db } from '../database/connection.js'
import { createKeyedLimiter } from '../database/keyed-limiter.js'
import { repoLogger } from '../logger/logger.js'

const log = repoLogger.child({ repository: 'session' })

const MAX_CONCURRENT_SESSION_LOCKS = 4
const sessionLockLimiter = createKeyedLimiter(MAX_CONCURRENT_SESSION_LOCKS)

export interface GameSessionRow {
  id: string
  user_id: string
  daily_challenge_id: number
  current_tier: number
  current_position: number
  total_score: number
  streak_bonus_total: number
  is_completed: boolean
  is_catch_up: boolean
  started_at: Date
  completed_at: Date | null
}

export interface GameHistoryRow {
  session_id: string
  challenge_date: string
  total_score: number
  is_completed: boolean
  completed_at: Date | null
  rounds_correct: number
  total_screenshots: number
}

export interface TierSessionRow {
  id: string
  game_session_id: string
  tier_id: number
  score: number
  correct_answers: number
  wrong_guesses: number
  is_completed: boolean
  started_at: Date
  completed_at: Date | null
  round_started_at: Date | null
  round_position: number | null
  round_time_spent: Record<string, number>
  round_budget_enforced: boolean
}

export interface TierSessionWithContext extends TierSessionRow {
  user_id: string
  game_total_score: number
  game_session_started_at: Date
  game_session_id: string
  daily_challenge_id: number
  is_catch_up: boolean
  game_is_completed: boolean
  streak_bonus_enabled: boolean
  scoring_version: number
  game_streak_bonus_total: number
  tier_number: number
  time_limit_seconds: number
}

export const sessionRepository = {
  async findGameSession(userId: string, challengeId: number): Promise<GameSessionRow | null> {
    log.debug({ userId, challengeId }, 'findGameSession')
    const row = await db('game_sessions')
      .where('user_id', userId)
      .andWhere('daily_challenge_id', challengeId)
      .first<GameSessionRow>()
    log.debug({ userId, challengeId, found: !!row }, 'findGameSession result')
    return row ?? null
  },

  async findGameSessionById(sessionId: string, userId: string): Promise<GameSessionRow | null> {
    log.debug({ sessionId, userId }, 'findGameSessionById')
    const row = await db('game_sessions')
      .where('id', sessionId)
      .andWhere('user_id', userId)
      .first<GameSessionRow>()
    log.debug({ sessionId, found: !!row }, 'findGameSessionById result')
    return row ?? null
  },

  async findCompletedGameSessionById(sessionId: string): Promise<GameSessionRow | null> {
    log.debug({ sessionId }, 'findCompletedGameSessionById')
    const row = await db('game_sessions')
      .where('id', sessionId)
      .andWhere('is_completed', true)
      .first<GameSessionRow>()
    log.debug({ sessionId, found: !!row }, 'findCompletedGameSessionById result')
    return row ?? null
  },

  async findLatestTierSession(gameSessionId: string): Promise<TierSessionRow | null> {
    log.debug({ gameSessionId }, 'findLatestTierSession')
    const row = await db('tier_sessions')
      .where('game_session_id', gameSessionId)
      .orderBy('started_at', 'desc')
      .first<TierSessionRow>()
    log.debug({ gameSessionId, found: !!row, tierSessionId: row?.id }, 'findLatestTierSession result')
    return row ?? null
  },

  async createGameSession(data: {
    userId: string
    dailyChallengeId: number
    isCatchUp?: boolean
  }): Promise<{ session: GameSessionRow; created: boolean }> {
    log.info({ userId: data.userId, challengeId: data.dailyChallengeId, isCatchUp: data.isCatchUp }, 'createGameSession')
    const [row] = await db('game_sessions')
      .insert({
        user_id: data.userId,
        daily_challenge_id: data.dailyChallengeId,
        current_tier: 1,
        is_catch_up: data.isCatchUp ?? false,
      })
      .onConflict(['user_id', 'daily_challenge_id'])
      .ignore()
      .returning<GameSessionRow[]>('*')
    if (row) {
      log.info({ sessionId: row.id, userId: data.userId, isCatchUp: row.is_catch_up }, 'game session created')
      return { session: row, created: true }
    }
    const existing = await db('game_sessions')
      .where('user_id', data.userId)
      .andWhere('daily_challenge_id', data.dailyChallengeId)
      .first<GameSessionRow>()
    if (!existing) throw new Error('Game session could not be created')
    return { session: existing, created: false }
  },

  async withGameSessionLock<T>(gameSessionId: string, fn: () => Promise<T>): Promise<T> {
    return sessionLockLimiter.run(gameSessionId, () =>
      db.transaction(async (trx) => {
        await trx.raw('SELECT pg_advisory_xact_lock(hashtext(?))', [`game_session:${gameSessionId}`])
        return fn()
      })
    )
  },

  async markRoundStarted(tierSessionId: string, position: number): Promise<number> {
    log.debug({ tierSessionId, position }, 'markRoundStarted')
    await db.raw(
      `UPDATE tier_sessions
          SET round_time_spent = CASE
                WHEN round_position IS NULL OR round_started_at IS NULL THEN round_time_spent
                ELSE jsonb_set(
                  round_time_spent,
                  ARRAY[round_position::text],
                  to_jsonb(
                    COALESCE((round_time_spent ->> round_position::text)::bigint, 0)
                    + GREATEST(0, (EXTRACT(EPOCH FROM (now() - round_started_at)) * 1000)::bigint)
                  )
                )
              END,
              round_started_at = now(),
              round_position = ?
        WHERE id = ?
          AND (round_position IS DISTINCT FROM ? OR round_started_at IS NULL)`,
      [position, tierSessionId, position]
    )
    const result = await db.raw<{ rows: Array<{ spent_ms: string }> }>(
      `SELECT COALESCE((round_time_spent ->> ?::text)::bigint, 0)
              + GREATEST(0, (EXTRACT(EPOCH FROM (now() - round_started_at)) * 1000)::bigint) AS spent_ms
         FROM tier_sessions
        WHERE id = ? AND round_position = ?`,
      [String(position), tierSessionId, position]
    )
    return Number(result.rows[0]?.spent_ms ?? 0)
  },

  async findOrCreateActiveTierSession(data: {
    gameSessionId: string
    tierId: number
  }): Promise<TierSessionRow | null> {
    log.debug({ gameSessionId: data.gameSessionId, tierId: data.tierId }, 'findOrCreateActiveTierSession')
    await db.raw(
      `INSERT INTO tier_sessions (game_session_id, tier_id)
       SELECT ?, ?
       WHERE EXISTS (
         SELECT 1 FROM game_sessions
         WHERE id = ? AND is_completed = false
       )
       ON CONFLICT (game_session_id, tier_id) DO NOTHING`,
      [data.gameSessionId, data.tierId, data.gameSessionId]
    )
    const row = await db('tier_sessions')
      .join('game_sessions', 'tier_sessions.game_session_id', 'game_sessions.id')
      .where('tier_sessions.game_session_id', data.gameSessionId)
      .andWhere('tier_sessions.tier_id', data.tierId)
      .andWhere('game_sessions.is_completed', false)
      .select('tier_sessions.*')
      .first<TierSessionRow>()
    return row ?? null
  },

  async findTierSessionWithContext(tierSessionId: string): Promise<TierSessionWithContext | null> {
    log.debug({ tierSessionId }, 'findTierSessionWithContext')
    const row = await db('tier_sessions')
      .join('game_sessions', 'tier_sessions.game_session_id', 'game_sessions.id')
      .join('tiers', 'tier_sessions.tier_id', 'tiers.id')
      .where('tier_sessions.id', tierSessionId)
      .select<TierSessionWithContext>(
        'tier_sessions.*',
        'game_sessions.user_id',
        'game_sessions.total_score as game_total_score',
        'game_sessions.started_at as game_session_started_at',
        'game_sessions.id as game_session_id',
        'game_sessions.daily_challenge_id',
        'game_sessions.is_catch_up',
        'game_sessions.is_completed as game_is_completed',
        'game_sessions.streak_bonus_enabled',
        'game_sessions.scoring_version',
        'game_sessions.streak_bonus_total as game_streak_bonus_total',
        'tiers.tier_number',
        'tiers.time_limit_seconds'
      )
      .first()
    log.debug({ tierSessionId, found: !!row }, 'findTierSessionWithContext result')
    return row ?? null
  },

  async completeGameSessionIfActive(gameSessionId: string, data: {
    totalScore: number
    currentPosition: number
  }): Promise<boolean> {
    log.info(
      { sessionId: gameSessionId, totalScore: data.totalScore, position: data.currentPosition },
      'completeGameSessionIfActive'
    )
    const updated = await db('game_sessions')
      .where('id', gameSessionId)
      .andWhere('is_completed', false)
      .update({
        total_score: data.totalScore,
        current_position: data.currentPosition,
        is_completed: true,
        completed_at: new Date(),
      })
    return updated > 0
  },

  async recordGuess(data: {
    gameSessionId: string
    tierSessionId: string
    screenshotId: number
    position: number
    guessedGameId: number | null
    guessedText: string
    isCorrect: boolean
    sessionElapsedMs: number
    scoreEarned: number
    letterPenalty: number
    streakBonus: number
    scoreBreakdown: GuessScoreItems | null
    tierScore: number
    correctAnswers: number
    wrongGuesses: number
    totalScore: number
    currentPosition: number
    isCompleted: boolean
    streakBonusTotal: number
  }): Promise<boolean> {
    log.info(
      {
        gameSessionId: data.gameSessionId,
        position: data.position,
        isCorrect: data.isCorrect,
        scoreEarned: data.scoreEarned,
        sessionElapsedMs: data.sessionElapsedMs,
        completed: data.isCompleted,
      },
      'recordGuess'
    )
    return db.transaction(async (trx) => {
      const updated = await trx('game_sessions')
        .where('id', data.gameSessionId)
        .andWhere('is_completed', false)
        .update({
          total_score: data.totalScore,
          current_position: data.currentPosition,
          is_completed: data.isCompleted,
          completed_at: data.isCompleted ? new Date() : undefined,
          streak_bonus_total: data.streakBonusTotal,
        })
      if (updated === 0) return false

      await trx('guesses').insert({
        tier_session_id: data.tierSessionId,
        screenshot_id: data.screenshotId,
        position: data.position,
        guessed_game_id: data.guessedGameId,
        guessed_text: data.guessedText,
        is_correct: data.isCorrect,
        time_taken_ms: data.sessionElapsedMs,
        session_elapsed_ms: data.sessionElapsedMs,
        score_earned: data.scoreEarned,
        power_up_used: null,
        hint_from_inventory: false,
        letter_penalty: data.letterPenalty,
        streak_bonus: data.streakBonus,
        score_breakdown: data.scoreBreakdown ? JSON.stringify(data.scoreBreakdown) : null,
      })
      await trx('tier_sessions').where('id', data.tierSessionId).update({
        score: data.tierScore,
        correct_answers: data.correctAnswers,
        wrong_guesses: data.wrongGuesses,
      })
      return true
    })
  },

  async getCorrectAnswersCount(tierSessionId: string): Promise<number> {
    log.debug({ tierSessionId }, 'getCorrectAnswersCount')
    const result = await db('guesses')
      .where('tier_session_id', tierSessionId)
      .andWhere('is_correct', true)
      .countDistinct('position as count')
      .first<{ count: string }>()
    const count = parseInt(result?.count ?? '0', 10)
    log.debug({ tierSessionId, correctCount: count }, 'getCorrectAnswersCount result')
    return count
  },

  async getFirstTrySolvedPositions(tierSessionId: string): Promise<number[]> {
    const rows = await db('guesses')
      .where('tier_session_id', tierSessionId)
      .groupBy('position')
      .havingRaw('bool_and(is_correct) and bool_or(is_correct)')
      .select<Array<{ position: number }>>('position')
    return rows.map((r) => r.position)
  },

  async hasCorrectGuessForPosition(tierSessionId: string, position: number): Promise<boolean> {
    const row = await db('guesses')
      .where('tier_session_id', tierSessionId)
      .andWhere('position', position)
      .andWhere('is_correct', true)
      .first<{ id: number }>('id')
    return !!row
  },

  async hasWrongGuessForPosition(tierSessionId: string, position: number): Promise<boolean> {
    const row = await db('guesses')
      .where('tier_session_id', tierSessionId)
      .andWhere('position', position)
      .andWhere('is_correct', false)
      .first<{ id: number }>('id')
    return !!row
  },

  async countWrongGuessesForPosition(tierSessionId: string, position: number): Promise<number> {
    const row = await db('guesses')
      .where('tier_session_id', tierSessionId)
      .andWhere('position', position)
      .andWhere('is_correct', false)
      .count<{ count: string }[]>('id as count')
      .first()
    return Number(row?.count ?? 0)
  },

  async countGuessesBySession(gameSessionId: string): Promise<number> {
    const row = await db('guesses')
      .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
      .where('tier_sessions.game_session_id', gameSessionId)
      .count<{ count: string }[]>('guesses.id as count')
      .first()
    return Number(row?.count ?? 0)
  },

  async getCorrectPositions(gameSessionId: string): Promise<number[]> {
    log.debug({ gameSessionId }, 'getCorrectPositions')
    const result = await db('guesses')
      .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
      .where('tier_sessions.game_session_id', gameSessionId)
      .andWhere('guesses.is_correct', true)
      .distinct('guesses.position')
      .orderBy('guesses.position')
      .select<{ position: number }[]>('guesses.position')
    const positions = result.map(r => r.position)
    log.debug({ gameSessionId, correctPositions: positions }, 'getCorrectPositions result')
    return positions
  },

  async deleteGameSession(userId: string, challengeId: number): Promise<boolean> {
    log.info({ userId, challengeId }, 'deleteGameSession')

    const session = await db('game_sessions')
      .where('user_id', userId)
      .andWhere('daily_challenge_id', challengeId)
      .first<GameSessionRow>()

    if (!session) {
      log.debug({ userId, challengeId }, 'No game session found to delete')
      return false
    }

    await db('guesses')
      .whereIn('tier_session_id', function () {
        this.select('id').from('tier_sessions').where('game_session_id', session.id)
      })
      .delete()

    await db('tier_sessions')
      .where('game_session_id', session.id)
      .delete()

    await db('game_sessions')
      .where('id', session.id)
      .delete()

    log.info({ userId, challengeId, sessionId: session.id }, 'Game session deleted successfully')
    return true
  },

  async findUserGameHistory(userId: string): Promise<GameHistoryRow[]> {
    log.debug({ userId }, 'findUserGameHistory')
    const rows = await db('game_sessions')
      .join('daily_challenges', 'game_sessions.daily_challenge_id', 'daily_challenges.id')
      .leftJoin('tier_sessions', 'tier_sessions.game_session_id', 'game_sessions.id')
      .where('game_sessions.user_id', userId)
      .groupBy('game_sessions.id', 'daily_challenges.id')
      .orderBy('daily_challenges.challenge_date', 'desc')
      .select(
        'game_sessions.id as session_id',
        db.raw('daily_challenges.challenge_date::text as challenge_date'),
        'game_sessions.total_score',
        'game_sessions.is_completed',
        'game_sessions.completed_at',
        db.raw('COALESCE(SUM(tier_sessions.correct_answers), 0)::int as rounds_correct'),
        db.raw(`(
          SELECT COUNT(*)::int
          FROM tier_screenshots ts
          JOIN tiers t ON ts.tier_id = t.id
          WHERE t.daily_challenge_id = game_sessions.daily_challenge_id
        ) as total_screenshots`)
      )
    log.debug({ userId, count: rows.length }, 'findUserGameHistory result')
    return rows as GameHistoryRow[]
  },

  async findMaxCompletedScore(userId: string): Promise<number> {
    log.debug({ userId }, 'findMaxCompletedScore')
    const row = await db('game_sessions')
      .where({ user_id: userId, is_completed: true })
      .max<{ max: number | null }>({ max: 'total_score' })
      .first()
    return row?.max ?? 0
  },

  async findInProgressSessionsStartedBefore(cutoff: Date): Promise<GameSessionRow[]> {
    log.debug({ cutoff }, 'findInProgressSessionsStartedBefore')
    return db('game_sessions')
      .where('is_completed', false)
      .andWhere('started_at', '<', cutoff)
      .select<GameSessionRow[]>('*')
  },

  async findGuessesByGameSession(gameSessionId: string): Promise<Array<{
    id: number
    tierSessionId: string
    screenshotId: number
    position: number
    tryNumber: number
    guessedGameId: number | null
    guessedText: string | null
    isCorrect: boolean
    timeTakenMs: number
    sessionElapsedMs: number
    scoreEarned: number
    powerUpUsed: string | null
    hintFromInventory: boolean
    letterPenalty: number
    streakBonus: number
    scoreBreakdown: GuessScoreItems | null
    correctGameId: number
    correctGameName: string
    correctGameSlug: string
    correctGameCoverImageUrl: string | null
    correctGameReleaseYear: number | null
    correctGameMetacritic: number | null
    correctGamePublisher: string | null
    correctGameDeveloper: string | null
    createdAt: Date
  }>> {
    log.debug({ gameSessionId }, 'findGuessesByGameSession')
    const rows = await db('guesses')
      .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
      .join('screenshots', 'guesses.screenshot_id', 'screenshots.id')
      .join('games as correct_game', 'screenshots.game_id', 'correct_game.id')
      .where('tier_sessions.game_session_id', gameSessionId)
      .orderBy('guesses.position', 'asc')
      .orderBy('guesses.created_at', 'asc')
      .select<
        Array<{
          id: number
          tier_session_id: string
          screenshot_id: number
          position: number
          guessed_game_id: number | null
          guessed_text: string | null
          is_correct: boolean
          time_taken_ms: number
          session_elapsed_ms: number
          score_earned: number
          power_up_used: string | null
          hint_from_inventory: boolean
          letter_penalty: number
          streak_bonus: number
          score_breakdown: GuessScoreItems | null
          correct_game_id: number
          correct_game_name: string
          correct_game_slug: string
          correct_game_cover_image_url: string | null
          correct_game_release_year: number | null
          correct_game_metacritic: number | null
          correct_game_publisher: string | null
          correct_game_developer: string | null
          created_at: Date
        }>
      >(
        'guesses.id',
        'guesses.tier_session_id',
        'guesses.screenshot_id',
        'guesses.position',
        'guesses.guessed_game_id',
        'guesses.guessed_text',
        'guesses.is_correct',
        'guesses.time_taken_ms',
        'guesses.session_elapsed_ms',
        'guesses.score_earned',
        'guesses.power_up_used',
        'guesses.hint_from_inventory',
        'guesses.letter_penalty',
        'guesses.streak_bonus',
        'guesses.score_breakdown',
        'correct_game.id as correct_game_id',
        'correct_game.name as correct_game_name',
        'correct_game.slug as correct_game_slug',
        'correct_game.cover_image_url as correct_game_cover_image_url',
        'correct_game.release_year as correct_game_release_year',
        'correct_game.metacritic as correct_game_metacritic',
        'correct_game.publisher as correct_game_publisher',
        'correct_game.developer as correct_game_developer',
        'guesses.created_at'
      )

    const positionCounts = new Map<number, number>()

    const result = rows.map(row => {
      const position = row.position
      const currentCount = (positionCounts.get(position) || 0) + 1
      positionCounts.set(position, currentCount)

      return {
        id: row.id,
        tierSessionId: row.tier_session_id,
        screenshotId: row.screenshot_id,
        position: row.position,
        tryNumber: currentCount,
        guessedGameId: row.guessed_game_id,
        guessedText: row.guessed_text,
        isCorrect: row.is_correct,
        timeTakenMs: row.time_taken_ms,
        sessionElapsedMs: row.session_elapsed_ms,
        scoreEarned: row.score_earned,
        powerUpUsed: row.power_up_used,
        hintFromInventory: row.hint_from_inventory,
        letterPenalty: row.letter_penalty,
        streakBonus: row.streak_bonus,
        scoreBreakdown: row.score_breakdown,
        correctGameId: row.correct_game_id,
        correctGameName: row.correct_game_name,
        correctGameSlug: row.correct_game_slug,
        correctGameCoverImageUrl: row.correct_game_cover_image_url,
        correctGameReleaseYear: row.correct_game_release_year,
        correctGameMetacritic: row.correct_game_metacritic,
        correctGamePublisher: row.correct_game_publisher,
        correctGameDeveloper: row.correct_game_developer,
        createdAt: row.created_at,
      }
    })

    log.debug({ gameSessionId, count: result.length }, 'findGuessesByGameSession result')
    return result
  },

  async findAchievementGuessData(gameSessionId: string): Promise<Array<{
    position: number
    isCorrect: boolean
    roundTimeTakenMs: number
    powerUpUsed: string | null
    screenshotId: number
  }>> {
    log.debug({ gameSessionId }, 'findAchievementGuessData')
    const rows = await db('guesses')
      .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
      .where('tier_sessions.game_session_id', gameSessionId)
      .orderBy('guesses.position')
      .select<Array<{
        position: number
        is_correct: boolean
        round_time_taken_ms: number
        power_up_used: string | null
        screenshot_id: number
      }>>(
        'guesses.position',
        'guesses.is_correct',
        'guesses.time_taken_ms as round_time_taken_ms',
        'guesses.power_up_used',
        'guesses.screenshot_id'
      )
    log.debug({ gameSessionId, count: rows.length }, 'findAchievementGuessData result')
    return rows.map(r => ({
      position: r.position,
      isCorrect: r.is_correct,
      roundTimeTakenMs: r.round_time_taken_ms,
      powerUpUsed: r.power_up_used,
      screenshotId: r.screenshot_id,
    }))
  },

  async countDistinctDaysPlayed(userId: string): Promise<number> {
    const row = await db('game_sessions')
      .where('user_id', userId)
      .whereNotNull('completed_at')
      .countDistinct<{ count: string }[]>(db.raw('DATE(completed_at) as count'))
      .first()
    return Number(row?.count ?? 0)
  },
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
import type { SessionRepository as SessionRepositoryPort } from '../../domain/ports/repositories.js'
export const _sessionRepositoryTypeCheck: SessionRepositoryPort = sessionRepository
