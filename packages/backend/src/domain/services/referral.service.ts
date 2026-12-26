import type {
  DomainLogger,
  ReferralUserStore,
} from '../ports/index.js'

export class ReferralError extends Error {
  constructor(public code: string, message: string) {
    super(message)
    this.name = 'ReferralError'
  }
}

const GUEST_EMAIL_DOMAIN = 'guest.thebox.local'

export const REFERRER_REWARD_CAP = 10

const REFERRER_REWARD_WINDOW_DAYS = 30

const REFEREE_REWARDS = [
  { itemType: 'powerup', itemKey: 'hint_letter', quantity: 2 },
  { itemType: 'powerup', itemKey: 'second_chance', quantity: 1 },
]

const REFERRER_REWARDS = [
  { itemType: 'powerup', itemKey: 'hint_letter', quantity: 1 },
  { itemType: 'powerup', itemKey: 'streak_freeze', quantity: 1 },
  { itemType: 'badge', itemKey: 'ambassador', quantity: 1 },
]

export interface ReferralClaimResult {
  rewards: typeof REFEREE_REWARDS
  referrerId: string
}

export interface ReferralStats {
  hasClaimed: boolean
  referredBy: string | null
  referralsMade: number
}

export interface ReferralService {
  claim(refereeId: string, referrerCode: string): Promise<ReferralClaimResult>
  getStats(userId: string): Promise<ReferralStats>
}

export interface ReferralServiceDeps {
  logger: DomainLogger
  userRepository: ReferralUserStore
}

export function createReferralService(deps: ReferralServiceDeps): ReferralService {
  const { userRepository } = deps
  const log = deps.logger.child({ service: 'referral' })

  return {
    async claim(refereeId: string, referrerCode: string): Promise<ReferralClaimResult> {
      const code = referrerCode.trim()
      if (!code) {
        throw new ReferralError('INVALID_CODE', 'Referral code is empty')
      }
      if (code === refereeId) {
        throw new ReferralError('SELF_REFERRAL', 'Cannot refer yourself')
      }

      const referee = await userRepository.getReferralInfo(refereeId)
      if (!referee) {
        throw new ReferralError('USER_NOT_FOUND', 'User not found')
      }
      if (referee.email.endsWith(`@${GUEST_EMAIL_DOMAIN}`)) {
        throw new ReferralError('GUEST_NOT_ALLOWED', 'Guests cannot claim referrals')
      }
      if (referee.referredBy || referee.referralClaimedAt) {
        throw new ReferralError('ALREADY_CLAIMED', 'Referral already claimed')
      }

      const referrer = await userRepository.getReferralIdentity(code)
      if (!referrer) {
        throw new ReferralError('REFERRER_NOT_FOUND', 'Referrer does not exist')
      }
      if (referrer.email.endsWith(`@${GUEST_EMAIL_DOMAIN}`)) {
        throw new ReferralError('REFERRER_INVALID', 'Referrer account is not eligible')
      }

      const { linked, referrerRewarded } = await userRepository.claimReferral({
        refereeId,
        referrerId: referrer.id,
        refereeItems: REFEREE_REWARDS,
        referrerItems: REFERRER_REWARDS,
        rewardCap: REFERRER_REWARD_CAP,
        rewardWindowDays: REFERRER_REWARD_WINDOW_DAYS,
      })

      if (!linked) {
        throw new ReferralError('ALREADY_CLAIMED', 'Referral already claimed')
      }

      log.info({ refereeId, referrerId: referrer.id, referrerRewarded }, 'referral claimed')

      return { rewards: REFEREE_REWARDS, referrerId: referrer.id }
    },

    async getStats(userId: string): Promise<ReferralStats> {
      const me = await userRepository.getReferralInfo(userId)
      const referralsMade = await userRepository.countReferralsMade(userId)

      return {
        hasClaimed: !!(me?.referredBy || me?.referralClaimedAt),
        referredBy: me?.referredBy ?? null,
        referralsMade,
      }
    },
  }
}
