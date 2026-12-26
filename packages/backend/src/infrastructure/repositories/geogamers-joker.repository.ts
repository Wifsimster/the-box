import { db } from '../database/connection.js'
import { repoLogger } from '../logger/logger.js'
import { mapRun, type GeoGamersRunRow } from './geogamers-run.repository.js'
import type {
  GeoGamersJokerRepository,
  GeoGamersRerollOutcome,
} from '../../domain/services/geogamers.service.js'

const log = repoLogger.child({ repository: 'geogamers-joker' })

export const geoGamersJokerRepository: GeoGamersJokerRepository = {
  async hasUsed(userId: string, seasonMonth: string): Promise<boolean> {
    const row = await db('geogamers_joker')
      .where({ user_id: userId, season_month: seasonMonth })
      .first<{ user_id: string }>()
    return !!row
  },

  async rerollRun({
    userId,
    seasonMonth,
    challengeId,
    runId,
    rerolledMetaId,
  }): Promise<GeoGamersRerollOutcome> {
    log.info({ userId, seasonMonth, runId, rerolledMetaId }, 'reroll run with joker')
    return db.transaction(async (trx): Promise<GeoGamersRerollOutcome> => {
      const run = await trx('geogamers_run')
        .where({ id: runId, user_id: userId, joker_used: false })
        .whereNull('completed_at')
        .whereRaw('jsonb_array_length(game_attempts) = 0')
        .forUpdate()
        .first<GeoGamersRunRow>()
      if (!run) return { status: 'run_changed' }

      const inserted = await trx('geogamers_joker')
        .insert({
          user_id: userId,
          season_month: seasonMonth,
          geogamers_challenge_id: challengeId,
          rerolled_geo_screenshot_meta_id: rerolledMetaId,
        })
        .onConflict(['user_id', 'season_month'])
        .ignore()
        .returning<Array<{ user_id: string }>>('user_id')
      if (inserted.length === 0) return { status: 'already_used' }

      const [updated] = await trx('geogamers_run')
        .where({ id: runId })
        .update({ geo_screenshot_meta_id: rerolledMetaId, joker_used: true })
        .returning<GeoGamersRunRow[]>('*')
      return { status: 'rerolled', run: mapRun(updated!) }
    })
  },
}
