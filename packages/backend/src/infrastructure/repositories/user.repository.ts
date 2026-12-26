import { db } from '../database/connection.js'
import { isCountryCode, type CountryCode, type User } from '@the-box/types'
import { repoLogger } from '../logger/logger.js'
import type {
  ReferralIdentity,
  ReferralRewardItem,
  ReferralUserInfo,
} from '../../domain/ports/repositories.js'

const log = repoLogger.child({ repository: 'user' })

export interface UserRow {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
  role: string | null
  createdAt: Date
  updatedAt: Date
  username: string | null
  display_username: string | null
  display_name: string | null
  avatar_url: string | null
  total_score: number
  current_streak: number
  longest_streak: number
  last_played_at: Date | null
  lastLoginAt: Date | null
  email_marketing_consent: boolean
  email_consent_updated_at: Date | null
  selected_theme: string | null
  country: string | null
}

const GUEST_EMAIL_DOMAIN = 'guest.thebox.local'

function mapRowToUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username ?? row.name,
    email: row.email,
    displayName: row.display_name ?? row.name,
    avatarUrl: row.avatar_url ?? row.image ?? undefined,
    isGuest: row.email.endsWith(`@${GUEST_EMAIL_DOMAIN}`),
    isAdmin: row.role === 'admin',
    totalScore: row.total_score ?? 0,
    currentStreak: row.current_streak ?? 0,
    longestStreak: row.longest_streak ?? 0,
    lastPlayedAt: row.last_played_at?.toISOString(),
    lastLoginAt: row.lastLoginAt?.toISOString(),
    createdAt: row.createdAt.toISOString(),
    emailMarketingConsent: row.email_marketing_consent ?? false,
    emailConsentUpdatedAt: row.email_consent_updated_at?.toISOString(),
    selectedTheme: row.selected_theme ?? 'default',
    ...(isCountryCode(row.country) ? { country: row.country } : {}),
  }
}

export const userRepository = {
  async getPublicProfileSettings(
    userId: string
  ): Promise<{ public_profile_enabled: boolean; public_slug: string | null } | null> {
    const row = await db('user')
      .where('id', userId)
      .select<{ public_profile_enabled: boolean; public_slug: string | null }>(
        'public_profile_enabled',
        'public_slug',
      )
      .first()
    return row ?? null
  },

  async updatePublicProfileSettings(
    userId: string,
    update: Record<string, unknown>
  ): Promise<void> {
    await db('user').where('id', userId).update(update)
  },

  async deleteAccount(userId: string): Promise<void> {
    await db('user').where('id', userId).del()
  },

  async findById(id: string): Promise<User | null> {
    log.debug({ userId: id }, 'findById')
    const row = await db('user').where('id', id).first<UserRow>()
    log.debug({ userId: id, found: !!row }, 'findById result')
    return row ? mapRowToUser(row) : null
  },

  async findByEmail(email: string): Promise<User | null> {
    log.debug({ email }, 'findByEmail')
    const row = await db('user').where('email', email).first<UserRow>()
    log.debug({ email, found: !!row }, 'findByEmail result')
    return row ? mapRowToUser(row) : null
  },

  async findByUsername(username: string): Promise<User | null> {
    log.debug({ username }, 'findByUsername')
    const row = await db('user').where('username', username).first<UserRow>()
    log.debug({ username, found: !!row }, 'findByUsername result')
    return row ? mapRowToUser(row) : null
  },

  async findByUsernameOrEmail(username: string, email: string): Promise<User | null> {
    log.debug({ username, email }, 'findByUsernameOrEmail')
    const row = await db('user')
      .where('username', username)
      .orWhere('email', email)
      .first<UserRow>()
    log.debug({ username, email, found: !!row }, 'findByUsernameOrEmail result')
    return row ? mapRowToUser(row) : null
  },

  async updateScore(userId: string, additionalScore: number): Promise<void> {
    log.info({ userId, additionalScore }, 'updateScore')
    await db('user')
      .where('id', userId)
      .increment('total_score', additionalScore)
  },

  async updateStreak(
    userId: string,
    currentStreak: number,
    longestStreak: number,
    playedAt: Date = new Date()
  ): Promise<void> {
    log.info({ userId, currentStreak, longestStreak }, 'updateStreak')
    await db('user')
      .where('id', userId)
      .update({
        current_streak: currentStreak,
        longest_streak: longestStreak,
        last_played_at: playedAt,
      })
  },

  async getStreakGraceUsedAt(userId: string): Promise<Date | null> {
    const row = await db('user')
      .where('id', userId)
      .select<{ streak_grace_used_at: Date | null }>('streak_grace_used_at')
      .first()
    return row?.streak_grace_used_at ?? null
  },

  async markStreakGraceUsed(userId: string): Promise<void> {
    log.info({ userId }, 'markStreakGraceUsed')
    await db('user')
      .where('id', userId)
      .update({ streak_grace_used_at: new Date() })
  },

  async updateAvatarUrl(userId: string, avatarUrl: string | null): Promise<User | null> {
    log.info({ userId, avatarUrl }, 'updateAvatarUrl')
    await db('user')
      .where('id', userId)
      .update({
        avatar_url: avatarUrl,
        updatedAt: new Date(),
      })
    return this.findById(userId)
  },

  async getStripeCustomerId(userId: string): Promise<string | null> {
    const row = await db('user')
      .where('id', userId)
      .first<{ stripe_customer_id: string | null }>('stripe_customer_id')
    return row?.stripe_customer_id ?? null
  },

  async getPublicProfileRef(
    userId: string,
  ): Promise<{ publicSlug: string | null; publicProfileEnabled: boolean } | null> {
    const row = await db('user')
      .where('id', userId)
      .first<{ public_slug: string | null; public_profile_enabled: boolean }>(
        'public_slug',
        'public_profile_enabled',
      )
    if (!row) return null
    return { publicSlug: row.public_slug, publicProfileEnabled: row.public_profile_enabled }
  },

  async setStripeCustomerId(userId: string, customerId: string): Promise<void> {
    log.info({ userId, customerId }, 'setStripeCustomerId')
    await db('user')
      .where('id', userId)
      .update({
        stripe_customer_id: customerId,
        updatedAt: new Date(),
      })
  },

  async findByStripeCustomerId(customerId: string): Promise<{ id: string; email: string } | null> {
    const row = await db('user')
      .where('stripe_customer_id', customerId)
      .first<{ id: string; email: string }>('id', 'email')
    return row ?? null
  },

  async getSupporterLifetimeAt(userId: string): Promise<Date | null> {
    const row = await db('user')
      .where('id', userId)
      .first<{ supporter_lifetime_at: Date | null }>('supporter_lifetime_at')
    return row?.supporter_lifetime_at ?? null
  },

  async grantSupporterLifetime(userId: string, grantedAt: Date = new Date()): Promise<boolean> {
    log.info({ userId, grantedAt }, 'grantSupporterLifetime')
    const updated = await db('user')
      .where('id', userId)
      .whereNull('supporter_lifetime_at')
      .update({
        supporter_lifetime_at: grantedAt,
        updatedAt: new Date(),
      })
    return updated > 0
  },

  async revokeSupporterLifetime(userId: string, reason: string): Promise<boolean> {
    log.warn({ userId, reason }, 'revokeSupporterLifetime')
    const updated = await db('user')
      .where('id', userId)
      .whereNotNull('supporter_lifetime_at')
      .update({
        supporter_lifetime_at: null,
        updatedAt: new Date(),
      })
    return updated > 0
  },

  async clearStripeCustomerId(userId: string): Promise<void> {
    log.info({ userId }, 'clearStripeCustomerId')
    await db('user')
      .where('id', userId)
      .update({
        stripe_customer_id: null,
        updatedAt: new Date(),
      })
  },

  async updateEmailMarketingConsent(userId: string, consent: boolean): Promise<User | null> {
    log.info({ userId, consent }, 'updateEmailMarketingConsent')
    await db('user')
      .where('id', userId)
      .update({
        email_marketing_consent: consent,
        email_consent_updated_at: new Date(),
        updatedAt: new Date(),
      })
    return this.findById(userId)
  },

  async getReferralInfo(userId: string): Promise<ReferralUserInfo | null> {
    log.debug({ userId }, 'getReferralInfo')
    const row = await db('user')
      .where('id', userId)
      .first<{
        id: string
        email: string
        referred_by: string | null
        referral_claimed_at: Date | null
      }>('id', 'email', 'referred_by', 'referral_claimed_at')
    if (!row) return null
    return {
      id: row.id,
      email: row.email,
      referredBy: row.referred_by,
      referralClaimedAt: row.referral_claimed_at,
    }
  },

  async getReferralIdentity(userId: string): Promise<ReferralIdentity | null> {
    log.debug({ userId }, 'getReferralIdentity')
    const row = await db('user')
      .where('id', userId)
      .first<{ id: string; email: string }>('id', 'email')
    if (!row) return null
    return { id: row.id, email: row.email }
  },

  async claimReferral(args: {
    refereeId: string
    referrerId: string
    refereeItems: ReferralRewardItem[]
    referrerItems: ReferralRewardItem[]
    rewardCap: number
    rewardWindowDays: number
  }): Promise<{ linked: boolean; referrerRewarded: boolean }> {
    const { refereeId, referrerId } = args
    log.info({ refereeId, referrerId }, 'claimReferral')
    return db.transaction(async (trx) => {
      await trx('user')
        .whereIn('id', [refereeId, referrerId])
        .orderBy('id')
        .forUpdate()
        .select('id')

      const windowStart = new Date(Date.now() - args.rewardWindowDays * 24 * 60 * 60 * 1000)
      const recent = await trx('user')
        .where('referred_by', referrerId)
        .andWhere('referral_claimed_at', '>', windowStart)
        .count<{ count: string }[]>({ count: '*' })
        .first()
      const referrerRewarded = Number(recent?.count ?? 0) < args.rewardCap

      const updated = await trx('user')
        .where('id', refereeId)
        .whereNull('referred_by')
        .whereNull('referral_claimed_at')
        .update({ referred_by: referrerId, referral_claimed_at: new Date() })
      if (updated === 0) return { linked: false, referrerRewarded: false }

      const grants = [
        ...args.refereeItems.map((item) => ({ ...item, userId: refereeId })),
        ...(referrerRewarded
          ? args.referrerItems.map((item) => ({ ...item, userId: referrerId }))
          : []),
      ]
      for (const grant of grants) {
        await trx.raw(
          `INSERT INTO user_inventory (user_id, item_type, item_key, quantity, updated_at)
           VALUES (?, ?, ?, ?, NOW())
           ON CONFLICT (user_id, item_type, item_key)
           DO UPDATE SET quantity = user_inventory.quantity + EXCLUDED.quantity, updated_at = NOW()`,
          [grant.userId, grant.itemType, grant.itemKey, grant.quantity],
        )
      }
      return { linked: true, referrerRewarded }
    })
  },

  async countReferralsMade(referrerId: string): Promise<number> {
    log.debug({ referrerId }, 'countReferralsMade')
    const row = await db('user')
      .where('referred_by', referrerId)
      .count<{ count: string }>({ count: '*' })
      .first()
    return Number(row?.count ?? 0)
  },

  async getCurrentStreak(userId: string): Promise<number> {
    log.debug({ userId }, 'getCurrentStreak')
    const row = await db('user')
      .where('id', userId)
      .first<{ current_streak: number | null }>('current_streak')
    return Number(row?.current_streak ?? 0)
  },

  async updateProfile(
    userId: string,
    fields: { displayName?: string; username?: string; country?: CountryCode | null }
  ): Promise<User | null> {
    log.info({ userId, fields }, 'updateProfile')
    const update: Record<string, unknown> = { updatedAt: new Date() }
    if (fields.displayName !== undefined) {
      update.display_name = fields.displayName
    }
    if (fields.username !== undefined) {
      update.username = fields.username
      update.display_username = fields.username
    }
    if (fields.country !== undefined) {
      update.country = fields.country
    }
    await db('user').where('id', userId).update(update)
    return this.findById(userId)
  },

  async updateSelectedTheme(userId: string, theme: string): Promise<User | null> {
    log.info({ userId, theme }, 'updateSelectedTheme')
    await db('user')
      .where('id', userId)
      .update({
        selected_theme: theme,
        updatedAt: new Date(),
      })
    return this.findById(userId)
  },
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
import type { UserRepository as UserRepositoryPort } from '../../domain/ports/repositories.js'
export const _userRepositoryTypeCheck: UserRepositoryPort = userRepository
