import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createAchievementService } from './achievement.service.js'
import type { AchievementRepository, AchievementUserContext } from '../ports/index.js'
import type { DomainLogger } from '../ports/logger.js'

const silentLogger: DomainLogger = {
  child: () => silentLogger,
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
}

const achievement = (key: string, criteria: Record<string, unknown>) => ({
  key,
  name: key,
  description: null,
  category: 'competitive',
  icon_url: null,
  points: 10,
  tier: 1,
  criteria,
})

describe('achievement.service awardDailyRankAchievements', () => {
  it('awards each rank threshold once', async () => {
    const earned = new Map<string, Set<string>>()
    const service = createAchievementService({
      logger: silentLogger,
      achievementRepository: {
        findAll: async () => [
          achievement('champion', { type: 'leaderboard_rank', max_rank: 1 }),
          achievement('podium', { type: 'leaderboard_rank', max_rank: 3 }),
          achievement('other', { type: 'streak', days: 3 }),
        ],
        findChallengeUserRanking: async (_id: number, maxRank: number) => {
          assert.equal(maxRank, 3)
          return [
            { userId: 'a', rank: 1 },
            { userId: 'b', rank: 1 },
            { userId: 'c', rank: 3 },
          ]
        },
        getUserProgress: async (userId: string) =>
          Object.fromEntries([...(earned.get(userId) ?? [])].map((key) => [key, {}])),
        awardAchievement: async (userId: string, key: string) => {
          earned.set(userId, (earned.get(userId) ?? new Set<string>()).add(key))
        },
      } as unknown as AchievementRepository,
      userRepository: {} as AchievementUserContext,
    })

    const first = await service.awardDailyRankAchievements(1)
    assert.deepEqual(
      first.map((entry) => [entry.userId, entry.achievements.map((a) => a.key)]),
      [
        ['a', ['champion', 'podium']],
        ['b', ['champion', 'podium']],
        ['c', ['podium']],
      ]
    )
    assert.deepEqual(await service.awardDailyRankAchievements(1), [])
  })
})
