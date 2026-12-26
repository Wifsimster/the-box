import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { DomainLogger } from '../ports/logger.js'
import type { GeoConsensusSettlement } from '../ports/repositories.js'
import type { GeoConsensusResult } from './geo-consensus.service.js'
import { createGeoRewardService } from './geo-reward.service.js'

const noopLogger: DomainLogger = {
  info() {}, warn() {}, error() {}, debug() {},
  child() { return noopLogger },
}

const RESULT: GeoConsensusResult = {
  centroid: { x: 0.5, y: 0.5 },
  sigmaX: 0.1,
  sigmaY: 0.1,
  acceptedCount: 1,
  humanAcceptedCount: 5,
  rejectedCount: 1,
  decisions: [
    { pinId: 1, status: 'accepted', distanceFromCentroid: 0 },
    { pinId: 2, status: 'rejected', distanceFromCentroid: 0.4 },
  ],
  promote: true,
  confidence: 0.9,
  version: 3,
}

function makeService(opts: { settled: boolean; totalAccepted?: number; shadowBanned?: boolean }) {
  const settlements: GeoConsensusSettlement[] = []
  const service = createGeoRewardService({
    logger: noopLogger,
    geoConsensusRepository: {
      async settle(s) {
        settlements.push(s)
        return opts.settled
      },
    },
    geoPinRepository: { async userRejectionRatio7d() { return { submitted: 1, rejected: 0 } } } as never,
    geoContributorRepository: {
      async getStats() {
        return { totalAccepted: opts.totalAccepted ?? 0, shadowBanned: opts.shadowBanned ?? false }
      },
    } as never,
  })
  const apply = () =>
    service.applyConsensus({
      geoScreenshotCandidateId: 7,
      geoMapId: 9,
      result: RESULT,
      pinOwners: new Map([[1, 'a'], [2, 'b']]),
    })
  return { apply, settlements }
}

describe('geo-reward.service', () => {
  it('settles decisions, counters, grants and promotion together', async () => {
    const { apply, settlements } = makeService({ settled: true, totalAccepted: 9 })
    const summaries = await apply()
    assert.equal(settlements.length, 1)
    assert.equal(settlements[0]!.promotion?.geoMapId, 9)
    const winner = settlements[0]!.contributors.find((c) => c.userId === 'a')!
    assert.deepEqual(winner.grants.map((g) => g.itemKey), ['hint_letter', 'second_chance', 'streak_freeze'])
    assert.deepEqual(summaries.map((s) => [s.userId, s.newAcceptedCount]), [['a', 10]])
  })

  it('announces nothing when another run already settled the pins', async () => {
    const { apply } = makeService({ settled: false })
    assert.deepEqual(await apply(), [])
  })

  it('grants nothing to a shadow-banned contributor', async () => {
    const { apply, settlements } = makeService({ settled: true, shadowBanned: true })
    assert.deepEqual(await apply(), [])
    assert.ok(settlements[0]!.contributors.every((c) => c.grants.length === 0))
  })
})
