import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createReferralService, ReferralError, REFERRER_REWARD_CAP } from './referral.service.js'
import type { DomainLogger, ReferralUserStore } from '../ports/index.js'

const silent: DomainLogger = {
  child: () => silent,
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
}

type ClaimArgs = Parameters<ReferralUserStore['claimReferral']>[0]

function makeService(args: { refereeEmail?: string; linked?: boolean; referrerRewarded?: boolean }) {
  const claims: ClaimArgs[] = []
  const identity = (id: string, email: string) => ({
    id,
    email,
    username: id,
    referredBy: null,
    referralClaimedAt: null,
  })
  const store = {
    getReferralInfo: async (id: string) => identity(id, args.refereeEmail ?? 'referee@example.com'),
    getReferralIdentity: async (id: string) => identity(id, 'referrer@example.com'),
    claimReferral: async (claim: ClaimArgs) => {
      claims.push(claim)
      return { linked: args.linked ?? true, referrerRewarded: args.referrerRewarded ?? true }
    },
    countReferralsMade: async () => 0,
  } as unknown as ReferralUserStore
  return { service: createReferralService({ logger: silent, userRepository: store }), claims }
}

describe('referral claim', () => {
  it('claims link and rewards in a single store call carrying the referrer cap', async () => {
    const { service, claims } = makeService({})
    const result = await service.claim('referee', 'referrer')
    assert.equal(result.referrerId, 'referrer')
    assert.equal(claims.length, 1)
    assert.equal(claims[0]!.rewardCap, REFERRER_REWARD_CAP)
    assert.equal(claims[0]!.rewardWindowDays, 30)
    assert.ok(claims[0]!.refereeItems.length > 0)
  })

  it('still rewards the referee when the referrer is over the cap', async () => {
    const { service } = makeService({ referrerRewarded: false })
    const result = await service.claim('referee', 'referrer')
    assert.ok(result.rewards.length > 0)
  })

  it('reports a lost race as already claimed', async () => {
    const { service } = makeService({ linked: false })
    await assert.rejects(
      service.claim('referee', 'referrer'),
      (err: unknown) => err instanceof ReferralError && err.code === 'ALREADY_CLAIMED',
    )
  })

  it('rejects guests before touching the store', async () => {
    const { service, claims } = makeService({ refereeEmail: 'x@guest.thebox.local' })
    await assert.rejects(
      service.claim('referee', 'referrer'),
      (err: unknown) => err instanceof ReferralError && err.code === 'GUEST_NOT_ALLOWED',
    )
    assert.equal(claims.length, 0)
  })
})
