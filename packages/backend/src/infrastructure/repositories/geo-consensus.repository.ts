import type { Knex } from 'knex'
import { db } from '../database/connection.js'
import { repoLogger } from '../logger/logger.js'
import type {
  GeoConsensusRepository,
  GeoConsensusSettlement,
} from '../../domain/ports/repositories.js'

const log = repoLogger.child({ repository: 'geo-consensus' })

class AlreadySettledError extends Error {}

async function claimPins(trx: Knex.Transaction, settlement: GeoConsensusSettlement): Promise<void> {
  for (const decision of settlement.decisions) {
    const claimed = await trx('geo_pin_submission')
      .where({
        id: decision.pinId,
        geo_screenshot_candidate_id: settlement.geoScreenshotCandidateId,
        status: 'pending',
      })
      .update({
        status: decision.status,
        distance_from_centroid: decision.distanceFromCentroid,
        reviewed_at: trx.fn.now(),
      })
    if (claimed === 0) throw new AlreadySettledError()
  }
}

async function bumpContributors(
  trx: Knex.Transaction,
  contributors: GeoConsensusSettlement['contributors'],
): Promise<void> {
  for (const { userId, submitted, accepted, rejected, grants } of contributors) {
    await trx.raw(
      `
      INSERT INTO geo_contributor_stats
        (user_id, total_submitted, total_accepted, total_rejected, accuracy, updated_at)
      VALUES (?, ?, ?, ?, ?, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        total_submitted = geo_contributor_stats.total_submitted + EXCLUDED.total_submitted,
        total_accepted  = geo_contributor_stats.total_accepted  + EXCLUDED.total_accepted,
        total_rejected  = geo_contributor_stats.total_rejected  + EXCLUDED.total_rejected,
        accuracy = (geo_contributor_stats.total_accepted + EXCLUDED.total_accepted)::float
          / GREATEST(geo_contributor_stats.total_submitted + EXCLUDED.total_submitted, 1),
        updated_at = NOW()
      `,
      [userId, submitted, accepted, rejected, submitted > 0 ? accepted / submitted : 0],
    )
    for (const grant of grants) {
      await trx.raw(
        `
        INSERT INTO user_inventory (user_id, item_type, item_key, quantity, updated_at)
        VALUES (?, ?, ?, ?, NOW())
        ON CONFLICT (user_id, item_type, item_key)
        DO UPDATE SET quantity = user_inventory.quantity + EXCLUDED.quantity, updated_at = NOW()
        `,
        [userId, grant.itemType, grant.itemKey, grant.quantity],
      )
    }
  }
}

async function promote(trx: Knex.Transaction, settlement: GeoConsensusSettlement): Promise<void> {
  const { promotion, geoScreenshotCandidateId } = settlement
  if (!promotion) return
  const existing = await trx('geo_screenshot_meta')
    .where({ geo_screenshot_candidate_id: geoScreenshotCandidateId })
    .first<{ id: number }>('id')
  if (existing) return
  await trx('geo_screenshot_meta').insert({
    geo_screenshot_candidate_id: geoScreenshotCandidateId,
    geo_map_id: promotion.geoMapId,
    canonical_x: promotion.canonical.x,
    canonical_y: promotion.canonical.y,
    confidence: promotion.confidence,
    consensus_version: promotion.consensusVersion,
    promoted_via: 'consensus',
    promoted_by: null,
  })
  await trx('geo_screenshot_candidate')
    .where({ id: geoScreenshotCandidateId })
    .update({ status: 'promoted' })
}

export const geoConsensusRepository: GeoConsensusRepository = {
  async settle(settlement) {
    try {
      await db.transaction(async (trx) => {
        await trx('geo_screenshot_candidate')
          .where({ id: settlement.geoScreenshotCandidateId })
          .forUpdate()
          .first('id')
        await claimPins(trx, settlement)
        await bumpContributors(trx, settlement.contributors)
        await promote(trx, settlement)
      })
      return true
    } catch (err) {
      if (!(err instanceof AlreadySettledError)) throw err
      log.info({ candidateId: settlement.geoScreenshotCandidateId }, 'consensus already settled')
      return false
    }
  },
}
