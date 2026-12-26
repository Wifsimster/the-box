import { db } from '../database/connection.js'
import { equippedAvatarFrame } from './equipped-cosmetic.repository.js'
import { repoLogger } from '../logger/logger.js'

export type {
    AchievementRow,
    UserAchievementRow,
    UserAchievementWithDetails,
} from '../../domain/types/achievement.types.js'
import type {
    AchievementRow,
    UserAchievementRow,
    UserAchievementWithDetails,
} from '../../domain/types/achievement.types.js'

const log = repoLogger.child({ repository: 'achievement' })

export class AchievementRepository {
    async findAll(): Promise<AchievementRow[]> {
        log.debug('Finding all achievements')
        return db<AchievementRow>('achievements')
            .select('*')
            .orderBy('category')
            .orderBy('tier')
            .orderBy('points', 'desc')
    }

    async findByKey(key: string): Promise<AchievementRow | undefined> {
        log.debug({ key }, 'Finding achievement by key')
        return db<AchievementRow>('achievements')
            .where('key', key)
            .first()
    }

    async findByCategory(category: string): Promise<AchievementRow[]> {
        log.debug({ category }, 'Finding achievements by category')
        return db<AchievementRow>('achievements')
            .where('category', category)
            .orderBy('tier')
            .orderBy('points', 'desc')
    }

    async findUserAchievements(userId: string): Promise<UserAchievementWithDetails[]> {
        log.debug({ userId }, 'Finding user achievements')
        return db<UserAchievementRow>('user_achievements')
            .join('achievements', 'user_achievements.achievement_id', 'achievements.id')
            .where('user_achievements.user_id', userId)
            .select(
                'user_achievements.*',
                'achievements.key as achievement_key',
                'achievements.name as achievement_name',
                'achievements.description as achievement_description',
                'achievements.category as achievement_category',
                'achievements.icon_url as achievement_icon_url',
                'achievements.points as achievement_points',
                'achievements.tier as achievement_tier'
            )
            .orderBy('user_achievements.earned_at', 'desc')
    }

    async hasAchievement(userId: string, achievementKey: string): Promise<boolean> {
        log.debug({ userId, achievementKey }, 'Checking if user has achievement')
        const result = await db('user_achievements')
            .join('achievements', 'user_achievements.achievement_id', 'achievements.id')
            .where('user_achievements.user_id', userId)
            .where('achievements.key', achievementKey)
            .first()

        return !!result
    }

    async awardAchievement(
        userId: string,
        achievementKey: string,
        progress: number = 0,
        progressMax: number | null = null,
        metadata: Record<string, any> | null = null
    ): Promise<UserAchievementRow> {
        log.info({ userId, achievementKey }, 'Awarding achievement to user')

        const achievement = await this.findByKey(achievementKey)
        if (!achievement) {
            throw new Error(`Achievement not found: ${achievementKey}`)
        }

        const [userAchievement] = await db<UserAchievementRow>('user_achievements')
            .insert({
                user_id: userId,
                achievement_id: achievement.id,
                earned_at: new Date(),
                progress,
                progress_max: progressMax,
                metadata,
            })
            .returning('*')

        if (!userAchievement) {
            throw new Error('Failed to award achievement')
        }

        return userAchievement
    }

    async updateProgress(
        userId: string,
        achievementKey: string,
        progress: number,
        progressMax: number | null = null,
        metadata: Record<string, any> | null = null
    ): Promise<UserAchievementRow> {
        log.debug({ userId, achievementKey, progress }, 'Updating achievement progress')

        const achievement = await this.findByKey(achievementKey)
        if (!achievement) {
            throw new Error(`Achievement not found: ${achievementKey}`)
        }

        const existing = await db<UserAchievementRow>('user_achievements')
            .where('user_id', userId)
            .where('achievement_id', achievement.id)
            .first()

        if (existing) {
            const [updated] = await db<UserAchievementRow>('user_achievements')
                .where('id', existing.id)
                .update({
                    progress,
                    progress_max: progressMax,
                    metadata,
                })
                .returning('*')

            if (!updated) {
                throw new Error('Failed to update achievement progress')
            }

            return updated
        } else {
            const [created] = await db<UserAchievementRow>('user_achievements')
                .insert({
                    user_id: userId,
                    achievement_id: achievement.id,
                    earned_at: new Date(),
                    progress,
                    progress_max: progressMax,
                    metadata,
                })
                .returning('*')

            if (!created) {
                throw new Error('Failed to create achievement progress')
            }

            return created
        }
    }

    async getUserProgress(userId: string): Promise<Record<string, UserAchievementRow>> {
        log.debug({ userId }, 'Getting user achievement progress')

        const achievements = await db<UserAchievementRow>('user_achievements')
            .join('achievements', 'user_achievements.achievement_id', 'achievements.id')
            .where('user_achievements.user_id', userId)
            .select('user_achievements.*', 'achievements.key')

        const progressMap: Record<string, UserAchievementRow> = {}
        for (const achievement of achievements) {
            const key = (achievement as any).key
            progressMap[key] = achievement
        }

        return progressMap
    }

    async getUserStats(userId: string): Promise<{
        totalEarned: number
        totalPoints: number
        byCategory: Record<string, number>
        byTier: Record<number, number>
    }> {
        log.debug({ userId }, 'Getting user achievement stats')

        const achievements = await db('user_achievements')
            .join('achievements', 'user_achievements.achievement_id', 'achievements.id')
            .where('user_achievements.user_id', userId)
            .select('achievements.category', 'achievements.tier', 'achievements.points')

        const stats = {
            totalEarned: achievements.length,
            totalPoints: 0,
            byCategory: {} as Record<string, number>,
            byTier: {} as Record<number, number>,
        }

        for (const achievement of achievements) {
            stats.totalPoints += achievement.points
            stats.byCategory[achievement.category] = (stats.byCategory[achievement.category] || 0) + 1
            stats.byTier[achievement.tier] = (stats.byTier[achievement.tier] || 0) + 1
        }

        return stats
    }

    async getLeaderboard(limit: number = 100): Promise<Array<{
        userId: string
        username: string
        displayName: string
        avatarUrl: string | null
        avatarFrame: string | null
        totalPoints: number
        achievementCount: number
    }>> {
        log.debug({ limit }, 'Getting achievement leaderboard')

        const results = await db('user_achievements')
            .join('achievements', 'user_achievements.achievement_id', 'achievements.id')
            .join('user', 'user_achievements.user_id', 'user.id')
            .select(
                'user.id as userId',
                'user.username',
                'user.display_name as displayName',
                'user.avatar_url as avatarUrl',
                equippedAvatarFrame('user.id')
            )
            .sum('achievements.points as totalPoints')
            .count('user_achievements.id as achievementCount')
            .groupBy('user.id', 'user.username', 'user.display_name', 'user.avatar_url')
            .orderBy('totalPoints', 'desc')
            .limit(limit)

        return results.map(row => ({
            userId: row.userId,
            username: row.username || 'Unknown',
            displayName: row.displayName || row.username || 'Unknown',
            avatarUrl: row.avatarUrl,
            avatarFrame: row.avatar_frame,
            totalPoints: Number(row.totalPoints) || 0,
            achievementCount: Number(row.achievementCount) || 0,
        }))
    }

    async countCompletedGameSessions(userId: string): Promise<number> {
        const row = await db('game_sessions')
            .where('user_id', userId)
            .where('is_completed', true)
            .count<{ count: string }>({ count: '*' })
            .first()
        return Number(row?.count ?? 0)
    }

    async countPerfectSessions(userId: string): Promise<number> {
        const row = await db('game_sessions')
            .where('user_id', userId)
            .where('is_completed', true)
            .whereRaw('total_score - streak_bonus_total = 2000')
            .count<{ count: string }>({ count: '*' })
            .first()
        return Number(row?.count ?? 0)
    }

    async countStartedGameSessions(userId: string): Promise<number> {
        const row = await db('game_sessions')
            .where('user_id', userId)
            .count<{ count: string }>({ count: '*' })
            .first()
        return Number(row?.count ?? 0)
    }

    async countAllGuesses(userId: string): Promise<number> {
        const row = await db('guesses')
            .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
            .join('game_sessions', 'tier_sessions.game_session_id', 'game_sessions.id')
            .where('game_sessions.user_id', userId)
            .count<{ count: string }>({ count: '*' })
            .first()
        return Number(row?.count ?? 0)
    }

    async countCorrectGuesses(userId: string): Promise<number> {
        const row = await db('guesses')
            .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
            .join('game_sessions', 'tier_sessions.game_session_id', 'game_sessions.id')
            .where('game_sessions.user_id', userId)
            .where('guesses.is_correct', true)
            .count<{ count: string }>({ count: '*' })
            .first()
        return Number(row?.count ?? 0)
    }

    async countWrongGuesses(userId: string): Promise<number> {
        const row = await db('guesses')
            .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
            .join('game_sessions', 'tier_sessions.game_session_id', 'game_sessions.id')
            .where('game_sessions.user_id', userId)
            .where('guesses.is_correct', false)
            .count<{ count: string }>({ count: '*' })
            .first()
        return Number(row?.count ?? 0)
    }

    async countSpeedCorrectGuesses(userId: string, maxTimeMs: number): Promise<number> {
        const row = await db('guesses')
            .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
            .join('game_sessions', 'tier_sessions.game_session_id', 'game_sessions.id')
            .where('game_sessions.user_id', userId)
            .where('guesses.is_correct', true)
            .where('guesses.time_taken_ms', '<=', maxTimeMs)
            .count<{ count: string }>({ count: '*' })
            .first()
        return Number(row?.count ?? 0)
    }

    async countHintFreeCompletedGames(userId: string): Promise<number> {
        const rows = await db('game_sessions')
            .leftJoin('tier_sessions', 'game_sessions.id', 'tier_sessions.game_session_id')
            .leftJoin('guesses', 'tier_sessions.id', 'guesses.tier_session_id')
            .leftJoin(
                'position_letter_reveals',
                'tier_sessions.id',
                'position_letter_reveals.tier_session_id'
            )
            .where('game_sessions.user_id', userId)
            .where('game_sessions.is_completed', true)
            .groupBy('game_sessions.id')
            .havingRaw('COALESCE(MAX(CASE WHEN guesses.power_up_used IS NOT NULL THEN 1 ELSE 0 END), 0) = 0')
            .havingRaw('COALESCE(MAX(position_letter_reveals.letters_revealed), 0) = 0')
            .count('* as count')
        return rows.length
    }

    async countSessionLetterReveals(gameSessionId: string): Promise<number> {
        const row = await db('position_letter_reveals')
            .join('tier_sessions', 'position_letter_reveals.tier_session_id', 'tier_sessions.id')
            .where('tier_sessions.game_session_id', gameSessionId)
            .sum<{ sum: string | null }>('position_letter_reveals.letters_revealed as sum')
            .first()
        return Number(row?.sum ?? 0)
    }

    async countGenreCorrectGuesses(userId: string, genre: string): Promise<number> {
        const row = await db('guesses')
            .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
            .join('game_sessions', 'tier_sessions.game_session_id', 'game_sessions.id')
            .join('screenshots', 'guesses.screenshot_id', 'screenshots.id')
            .join('games', 'screenshots.game_id', 'games.id')
            .where('game_sessions.user_id', userId)
            .where('guesses.is_correct', true)
            .whereRaw('? = ANY(games.genres)', [genre])
            .count<{ count: string }>({ count: '*' })
            .first()
        return Number(row?.count ?? 0)
    }

    async findRecentGuessCorrectness(
        userId: string,
        limit: number
    ): Promise<Array<{ isCorrect: boolean; createdAt: Date }>> {
        const rows = await db('guesses')
            .join('tier_sessions', 'guesses.tier_session_id', 'tier_sessions.id')
            .join('game_sessions', 'tier_sessions.game_session_id', 'game_sessions.id')
            .where('game_sessions.user_id', userId)
            .orderBy('guesses.created_at', 'desc')
            .limit(limit)
            .select<Array<{ is_correct: boolean; created_at: Date }>>(
                'guesses.is_correct',
                'guesses.created_at'
            )
        return rows.map(r => ({ isCorrect: r.is_correct, createdAt: r.created_at }))
    }

    async findChallengeUserRanking(
        challengeId: number,
        maxRank: number
    ): Promise<Array<{ userId: string; rank: number }>> {
        const { rows } = await db.raw<{ rows: Array<{ user_id: string; rank: string }> }>(
            `SELECT user_id, rank FROM (
               SELECT gs.user_id, RANK() OVER (ORDER BY gs.total_score DESC) AS rank
                 FROM game_sessions gs
                 JOIN "user" u ON u.id = gs.user_id
                WHERE gs.daily_challenge_id = ?
                  AND gs.is_completed = true
                  AND gs.is_catch_up = false
                  AND gs.total_score > 0
                  AND u."isAnonymous" = false
             ) ranked
             WHERE rank <= ?
             ORDER BY rank, user_id`,
            [challengeId, maxRank]
        )
        return rows.map(r => ({ userId: r.user_id, rank: Number(r.rank) }))
    }

    async getUserBestChallengeRank(userId: string): Promise<number | null> {
        const { rows } = await db.raw<{ rows: Array<{ best_rank: string | null }> }>(
            `SELECT MIN(ranked.rank) AS best_rank FROM (
               SELECT gs.user_id,
                      RANK() OVER (PARTITION BY gs.daily_challenge_id ORDER BY gs.total_score DESC) AS rank
                 FROM game_sessions gs
                 JOIN daily_challenges dc ON dc.id = gs.daily_challenge_id
                 JOIN "user" u ON u.id = gs.user_id
                WHERE gs.is_completed = true
                  AND gs.is_catch_up = false
                  AND gs.total_score > 0
                  AND u."isAnonymous" = false
                  AND dc.challenge_date < (now() AT TIME ZONE 'UTC')::date
                  AND gs.daily_challenge_id IN (
                    SELECT daily_challenge_id FROM game_sessions
                     WHERE user_id = ? AND is_completed = true AND is_catch_up = false
                  )
             ) ranked
             WHERE ranked.user_id = ?`,
            [userId, userId]
        )
        const best = rows[0]?.best_rank
        return best == null ? null : Number(best)
    }
}

export const achievementRepository = new AchievementRepository()

// eslint-disable-next-line @typescript-eslint/no-unused-vars
import type { AchievementRepository as AchievementRepositoryPort } from '../../domain/ports/repositories.js'
export const _achievementRepositoryTypeCheck: AchievementRepositoryPort = achievementRepository
