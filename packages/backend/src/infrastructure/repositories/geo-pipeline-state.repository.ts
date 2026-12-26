import type { Knex } from 'knex'
import { db } from '../database/connection.js'
import { repoLogger } from '../logger/logger.js'
import type {
  GeoSourceName,
  MapPipelineStage,
  MapPipelineState,
} from '@the-box/types'

const log = repoLogger.child({ repository: 'geo-pipeline-state' })

interface Row {
  game_id: number
  current_stage: MapPipelineStage
  active_source: GeoSourceName | null
  next_source_idx: number
  attempts_total: number
  zones_total: number
  zones_covered: number
  zones_selected: number
  needs_curation: boolean
  last_attempt_at: Date | null
  next_eligible_at: Date | null
  updated_at: Date
}

function rowTo(row: Row): MapPipelineState {
  return {
    gameId: row.game_id,
    currentStage: row.current_stage,
    activeSource: row.active_source ?? undefined,
    nextSourceIdx: row.next_source_idx,
    attemptsTotal: row.attempts_total,
    zonesTotal: row.zones_total,
    zonesCovered: row.zones_covered,
    zonesSelected: row.zones_selected,
    needsCuration: row.needs_curation,
    lastAttemptAt: row.last_attempt_at?.toISOString(),
    nextEligibleAt: row.next_eligible_at?.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

export interface GeoPipelineListRow {
  game_id: number
  current_stage: string
  active_source: string | null
  zones_total: number | null
  zones_covered: number | null
  zones_selected: number | null
  needs_curation: boolean
  last_attempt_at: Date | null
  next_eligible_at: Date | null
  updated_at: Date
  name: string | null
  slug: string | null
}

export const geoPipelineStateRepository = {
  async countByStage(): Promise<Array<{ current_stage: string; count: string }>> {
    const result = await db.raw<{ rows: Array<{ current_stage: string; count: string }> }>(
      `
      SELECT current_stage, COUNT(*)::text AS count
      FROM geo_game_pipeline_state
      GROUP BY current_stage
      `,
    )
    return (result as unknown as { rows: Array<{ current_stage: string; count: string }> }).rows
  },

  async listPaged(filters: {
    stage?: string | undefined
    search?: string | undefined
    limit: number
    offset: number
  }): Promise<{ rows: GeoPipelineListRow[]; total: number }> {
    const applyFilters = <T extends Knex.QueryBuilder>(query: T): T => {
      let filtered = query
      if (filters.stage) filtered = filtered.where('s.current_stage', filters.stage) as T
      if (filters.search) {
        filtered = filtered.where('g.name', 'ilike', `%${filters.search}%`) as T
      }
      return filtered
    }

    const base = () =>
      applyFilters(
        db('geo_game_pipeline_state as s').leftJoin('games as g', 'g.id', 's.game_id'),
      )

    const [rows, totalRow] = await Promise.all([
      base()
        .select(
          's.game_id',
          's.current_stage',
          's.active_source',
          's.zones_total',
          's.zones_covered',
          's.zones_selected',
          's.needs_curation',
          's.last_attempt_at',
          's.next_eligible_at',
          's.updated_at',
          'g.name',
          'g.slug',
        )
        .orderBy('s.updated_at', 'desc')
        .limit(filters.limit)
        .offset(filters.offset) as Promise<GeoPipelineListRow[]>,
      base().count<{ count: string }[]>('* as count').first(),
    ])

    return { rows, total: Number(totalRow?.count ?? 0) }
  },

  async findByGameId(gameId: number): Promise<MapPipelineState | null> {
    const row = await db('geo_game_pipeline_state')
      .where({ game_id: gameId })
      .first<Row>()
    return row ? rowTo(row) : null
  },

  async listActive(limit = 200): Promise<MapPipelineState[]> {
    const rows = await db('geo_game_pipeline_state')
      .whereNot('current_stage', 'ready')
      .orderBy('updated_at', 'desc')
      .limit(limit)
      .select<Row[]>('*')
    return rows.map(rowTo)
  },

  async listByStage(stage: MapPipelineStage, limit = 200): Promise<MapPipelineState[]> {
    const rows = await db('geo_game_pipeline_state')
      .where({ current_stage: stage })
      .orderBy('updated_at', 'desc')
      .limit(limit)
      .select<Row[]>('*')
    return rows.map(rowTo)
  },

  async upsert(input: {
    gameId: number
    currentStage?: MapPipelineStage
    activeSource?: GeoSourceName | null
    nextSourceIdx?: number
    attemptsDelta?: number
    zonesTotal?: number
    zonesCovered?: number
    zonesSelected?: number
    needsCuration?: boolean
    lastAttemptAt?: Date | null
    nextEligibleAt?: Date | null
  }): Promise<MapPipelineState> {
    log.debug({ gameId: input.gameId, stage: input.currentStage }, 'upsert')

    const patch: Record<string, unknown> = { updated_at: db.fn.now() }
    if (input.currentStage !== undefined) patch['current_stage'] = input.currentStage
    if (input.activeSource !== undefined) patch['active_source'] = input.activeSource
    if (input.nextSourceIdx !== undefined) patch['next_source_idx'] = input.nextSourceIdx
    if (input.zonesTotal !== undefined) patch['zones_total'] = input.zonesTotal
    if (input.zonesCovered !== undefined) patch['zones_covered'] = input.zonesCovered
    if (input.zonesSelected !== undefined) patch['zones_selected'] = input.zonesSelected
    if (input.needsCuration !== undefined) patch['needs_curation'] = input.needsCuration
    if (input.lastAttemptAt !== undefined) patch['last_attempt_at'] = input.lastAttemptAt
    if (input.nextEligibleAt !== undefined) patch['next_eligible_at'] = input.nextEligibleAt

    const attemptsDelta = input.attemptsDelta ?? 0
    const [row] = await db('geo_game_pipeline_state')
      .insert({ ...patch, game_id: input.gameId, attempts_total: attemptsDelta })
      .onConflict('game_id')
      .merge({
        ...patch,
        attempts_total: db.raw('geo_game_pipeline_state.attempts_total + ?', [attemptsDelta]),
      })
      .returning<Row[]>('*')
    return rowTo(row!)
  },

  async recomputeZoneCounts(gameId: number): Promise<void> {
    log.debug({ gameId }, 'recomputeZoneCounts')
    await db.raw(
      `
      UPDATE geo_game_pipeline_state
      SET
        zones_total = COALESCE((
          SELECT COUNT(DISTINCT COALESCE(zone_slug, ''))
          FROM geo_map
          WHERE game_id = ? AND is_active = true
        ), 0),
        zones_covered = COALESCE((
          SELECT COUNT(DISTINCT COALESCE(zone_slug, ''))
          FROM geo_map
          WHERE game_id = ?
        ), 0),
        zones_selected = COALESCE((
          SELECT COUNT(*)
          FROM geo_map
          WHERE game_id = ? AND is_selected = true
        ), 0),
        updated_at = NOW()
      WHERE game_id = ?
      `,
      [gameId, gameId, gameId, gameId],
    )
  },
}
