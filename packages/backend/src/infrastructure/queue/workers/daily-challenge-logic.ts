import { queueLogger } from '../../logger/logger.js'
import { challengeRepository } from '../../repositories/challenge.repository.js'
import { sessionRepository } from '../../repositories/session.repository.js'
import { db } from '../../database/connection.js'
import { achievementService, gameService } from '../../../composition/services.js'
import { emitAchievementUnlocked } from '../../socket/socket.js'

const log = queueLogger.child({ module: 'daily-challenge' })

const TOTAL_SCREENSHOTS = 10
const RANK_AWARD_LOOKBACK_DAYS = 7

export type ProgressCallback = (current: number, total: number, message: string) => void

export interface DailyChallengeResult {
  created: boolean
  challengeId?: number
  challengeDate: string
  screenshotsAssigned: number
  message: string
}

function getTodayDateUTC(referenceMs?: number): string {
  const ref = typeof referenceMs === 'number' ? new Date(referenceMs) : new Date()
  return ref.toISOString().split('T')[0]!
}

interface ScreenshotPick {
  id: number
  difficulty: number
}

function orderByDifficultyAscending(picks: ScreenshotPick[]): number[] {
  return [...picks]
    .sort((a, b) => a.difficulty - b.difficulty || Math.random() - 0.5)
    .map((p) => p.id)
}

async function selectRandomScreenshots(count: number): Promise<number[]> {
  const result = await db('screenshots')
    .join('games', 'screenshots.game_id', 'games.id')
    .where('screenshots.is_active', true)
    .where('games.metacritic', '>=', 85)
    .count('screenshots.id as count')
    .first()
  const available = Number(result?.count ?? 0)

  if (available === 0) {
    throw new Error('No screenshots available from games with metascore >= 85')
  }

  log.info({ available, needed: count, minMetascore: 85 }, 'Selecting random screenshots')

  if (available >= count) {
    const rows = await db('screenshots')
      .join('games', 'screenshots.game_id', 'games.id')
      .where('screenshots.is_active', true)
      .where('games.metacritic', '>=', 85)
      .orderByRaw('RANDOM()')
      .limit(count)
      .select<Array<{ id: number; difficulty: number }>>(
        'screenshots.id',
        'screenshots.difficulty'
      )
    return orderByDifficultyAscending(rows)
  }

  log.warn(
    { available, needed: count, minMetascore: 85 },
    'Not enough unique screenshots with metascore >= 85, allowing reuse'
  )

  const all = await db('screenshots')
    .join('games', 'screenshots.game_id', 'games.id')
    .where('screenshots.is_active', true)
    .where('games.metacritic', '>=', 85)
    .select<Array<{ id: number; difficulty: number }>>(
      'screenshots.id',
      'screenshots.difficulty'
    )

  const selected: ScreenshotPick[] = []
  while (selected.length < count) {
    const shuffled = [...all].sort(() => Math.random() - 0.5)
    const needed = count - selected.length
    selected.push(...shuffled.slice(0, needed))
  }

  return orderByDifficultyAscending(selected.slice(0, count))
}

async function endPreviousGames(challengeDate: string): Promise<{ ended: number; failed: number }> {
  const today = getTodayDateUTC()
  const cutoff = new Date(`${challengeDate < today ? challengeDate : today}T00:00:00.000Z`)

  let ended = 0
  let failed = 0
  const sessions = await sessionRepository.findInProgressSessionsStartedBefore(cutoff)
  log.info({ count: sessions.length, cutoff }, 'Ending games started before the cutoff')

  for (const session of sessions) {
    try {
      const result = await gameService.autoEndSession(session.id, session.user_id)
      if (!result.ended) continue
      ended++
      if (result.newlyEarnedAchievements.length > 0) {
        emitAchievementUnlocked(session.user_id, result.newlyEarnedAchievements)
      }
    } catch (error) {
      failed++
      log.error(
        { sessionId: session.id, userId: session.user_id, error: String(error) },
        'failed to end game session'
      )
    }
  }

  log.info({ ended, failed, total: sessions.length }, 'Finished ending previous games')
  return { ended, failed }
}

async function awardClosedDayRanks(): Promise<void> {
  const today = getTodayDateUTC()
  const recent = await challengeRepository.findRecentChallenges(RANK_AWARD_LOOKBACK_DAYS)
  for (const challenge of recent) {
    if (challenge.challenge_date >= today) continue
    try {
      const awarded = await achievementService.awardDailyRankAchievements(challenge.id)
      for (const { userId, achievements } of awarded) {
        emitAchievementUnlocked(userId, achievements)
      }
    } catch (error) {
      log.error(
        { challengeId: challenge.id, error: String(error) },
        'failed to award daily rank achievements'
      )
    }
  }
}

async function closePreviousDays(challengeDate: string): Promise<{ ended: number; failed: number }> {
  const result = await endPreviousGames(challengeDate)
  await awardClosedDayRanks()
  return result
}

async function hasPlayableContent(challengeId: number): Promise<boolean> {
  const [tier] = await challengeRepository.findTiersByChallenge(challengeId)
  if (!tier) return false
  return (await challengeRepository.findTierScreenshots(tier.id)).length > 0
}

export async function createDailyChallenge(
  onProgress?: ProgressCallback,
  options?: { referenceMs?: number; targetDate?: string }
): Promise<DailyChallengeResult> {
  const challengeDate = options?.targetDate ?? getTodayDateUTC(options?.referenceMs)

  log.info({ challengeDate }, 'Starting daily challenge creation')
  onProgress?.(0, 5, `Checking for existing challenge on ${challengeDate}...`)

  const existingChallenge = await challengeRepository.findByDate(challengeDate)
  if (existingChallenge && (await hasPlayableContent(existingChallenge.id))) {
    log.info(
      { challengeId: existingChallenge.id, challengeDate },
      'Challenge already exists for date, skipping creation'
    )

    onProgress?.(4, 5, 'Ending games from previous days...')
    const endGamesResult = await closePreviousDays(challengeDate)
    log.info(
      { ended: endGamesResult.ended, failed: endGamesResult.failed },
      'Finished ending in-progress games'
    )

    return {
      created: false,
      challengeId: existingChallenge.id,
      challengeDate,
      screenshotsAssigned: 0,
      message: `Challenge already exists for ${challengeDate} (ID: ${existingChallenge.id}). Ended ${endGamesResult.ended} in-progress games.`,
    }
  }

  onProgress?.(1, 5, 'Selecting random screenshots...')

  const screenshotIds = await selectRandomScreenshots(TOTAL_SCREENSHOTS)
  log.info({ count: screenshotIds.length }, 'Selected screenshots for challenge')

  onProgress?.(2, 5, 'Creating daily challenge...')

  const { challengeId } = await challengeRepository.ensureDailyChallenge({
    challengeDate,
    tierName: 'Daily Challenge',
    timeLimitSeconds: 45,
    screenshotIds,
  })
  log.info({ challengeId }, 'Created daily challenge')

  onProgress?.(4, 5, 'Ending games from previous days...')

  const endGamesResult = await closePreviousDays(challengeDate)
  log.info(
    { ended: endGamesResult.ended, failed: endGamesResult.failed },
    'Finished ending in-progress games'
  )

  onProgress?.(5, 5, 'Daily challenge created successfully!')

  const result: DailyChallengeResult = {
    created: true,
    challengeId,
    challengeDate,
    screenshotsAssigned: screenshotIds.length,
    message: `Created daily challenge for ${challengeDate} with ${screenshotIds.length} screenshots. Ended ${endGamesResult.ended} in-progress games.`,
  }

  log.info(result, 'Daily challenge creation complete')
  return result
}
