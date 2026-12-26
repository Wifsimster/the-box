import type { JobsOptions } from 'bullmq'
import { db } from '../../database/connection.js'
import { env } from '../../../config/env.js'
import { queueLogger } from '../../logger/logger.js'
import { geoQueue, manualGeoJobOptions, type GeoJobData } from '../queues.js'
import { geoMapRepository } from '../../repositories/index.js'
import { findRegistryEntryBySlug } from './geo-registry-import-logic.js'
import { CAPTURE_TARGET_CANDIDATES } from '../../../domain/services/geo-metadata.service.js'

const log = queueLogger.child({ worker: 'geo-ingest-tick' })

const DEFAULT_BATCH = 25
const MIN_HOURS_BETWEEN_SCANS = 24
const AUTO_FAILURE_COOLDOWN_SECONDS = 6 * 60 * 60

type JobOptionsFor = (key: string) => JobsOptions

const autoJobOptions: JobOptionsFor = (key) => ({
  jobId: `auto-${key}`,
  removeOnFail: { age: AUTO_FAILURE_COOLDOWN_SECONDS },
})

const requestedJobOptions: JobOptionsFor = (key) => manualGeoJobOptions(`manual-${key}`)

interface TickRow {
  id: number
  name: string
  slug: string
  steam_app_id: number | null
  rawg_id: number | null
  wiki_subdomain: string | null
  wiki_page_title: string | null
  wikidata_qid: string | null
  active_map_id: number | null
  candidate_count: number
}

export interface IngestTickResult {
  scanned: number
  registryEnqueued: number
  fandomEnqueued: number
  strategyWikiEnqueued: number
  fextralifeEnqueued: number
  wandEnqueued: number
  wikidataEnqueued: number
  steamEnqueued: number
  rawgEnqueued: number
}

export async function runGeoIngestTick(
  batchSize = DEFAULT_BATCH,
  gameId?: number,
): Promise<IngestTickResult> {
  const jobOptions = gameId === undefined ? autoJobOptions : requestedJobOptions
  const params: Array<number | null> =
    gameId === undefined ? [null, batchSize] : [gameId, null]
  const rows = await db
    .raw<{ rows: TickRow[] }>(
      `
      SELECT
        g.id,
        g.name,
        g.slug,
        g.steam_app_id,
        g.rawg_id,
        g.wiki_subdomain,
        g.wiki_page_title,
        g.wikidata_qid,
        m.id AS active_map_id,
        COALESCE(c.cnt, 0) AS candidate_count
      FROM games g
      -- Multi-map: capture providers anchor pins to the admin-selected
      -- (is_selected = true) row, not just any active map. For single-map
      -- games the migration backfilled is_selected from the previous
      -- is_capture_default so behavior is unchanged. We also fall back to
      -- any enabled map (in created_at desc order) for games that haven't
      -- yet been promoted — preserves the previous first-to-land feel.
      LEFT JOIN LATERAL (
        SELECT id FROM geo_map
        WHERE game_id = g.id AND is_active = true
        ORDER BY is_selected DESC, created_at DESC
        LIMIT 1
      ) m ON true
      LEFT JOIN (
        SELECT game_id, COUNT(*)::int AS cnt
        FROM geo_screenshot_candidate
        WHERE is_active IS NOT FALSE
        GROUP BY game_id
      ) c ON c.game_id = g.id
      WHERE g.geo_curated = true
        AND g.geo_metadata_status = 'resolved'
        AND (
          g.id = ?::int
          OR (?::int IS NULL AND (
            g.geo_ingest_scanned_at IS NULL
            OR g.geo_ingest_scanned_at < NOW() - INTERVAL '${MIN_HOURS_BETWEEN_SCANS} hours'
          ))
        )
      ORDER BY g.geo_ingest_scanned_at ASC NULLS FIRST, g.id
      LIMIT COALESCE(?::int, 2147483647)
      `,
      [params[0], params[0], params[1]],
    )
    .then((res) => (res as unknown as { rows: TickRow[] }).rows)

  let registryEnqueued = 0
  let fandomEnqueued = 0
  let strategyWikiEnqueued = 0
  let fextralifeEnqueued = 0
  let wandEnqueued = 0
  let wikidataEnqueued = 0
  let steamEnqueued = 0
  let rawgEnqueued = 0

  const rawgEnabled = Boolean(env.RAWG_API_KEY)

  for (const row of rows) {
    const enqueued = await enqueueAllEligibleMapImports(row, jobOptions)
    registryEnqueued += enqueued.registry
    fandomEnqueued += enqueued.fandom
    strategyWikiEnqueued += enqueued.strategywiki
    fextralifeEnqueued += enqueued.fextralife
    wandEnqueued += enqueued.wand
    wikidataEnqueued += enqueued.wikidata

    if (row.active_map_id && row.candidate_count < CAPTURE_TARGET_CANDIDATES) {
      const map =
        (await geoMapRepository.findCaptureDefaultByGameId(row.id)) ??
        (await geoMapRepository.findFirstEnabledByGameId(row.id))
      if (map) {
        if (row.steam_app_id && !(await tombstoneBlocks(row.id, 'steam'))) {
          await geoQueue.add(
            'import-steam-screenshots',
            {
              kind: 'import-steam-screenshots',
              gameId: row.id,
              geoMapId: map.id,
              steamAppId: row.steam_app_id,
            },
            jobOptions(`steam-${row.id}-${map.id}`),
          )
          steamEnqueued++
        }

        if (
          rawgEnabled &&
          row.rawg_id &&
          !(await tombstoneBlocks(row.id, 'rawg'))
        ) {
          await geoQueue.add(
            'import-rawg-screenshots',
            {
              kind: 'import-rawg-screenshots',
              gameId: row.id,
              geoMapId: map.id,
              rawgId: row.rawg_id,
            },
            jobOptions(`rawg-${row.id}-${map.id}`),
          )
          rawgEnqueued++
        }
      }
    }
  }

  if (rows.length > 0) {
    await db('games')
      .whereIn('id', rows.map((row) => row.id))
      .update({ geo_ingest_scanned_at: db.fn.now() })
  }

  log.info(
    {
      scanned: rows.length,
      registryEnqueued,
      fandomEnqueued,
      strategyWikiEnqueued,
      fextralifeEnqueued,
      wandEnqueued,
      wikidataEnqueued,
      steamEnqueued,
      rawgEnqueued,
    },
    'geo-ingest-tick run',
  )
  return {
    scanned: rows.length,
    registryEnqueued,
    fandomEnqueued,
    strategyWikiEnqueued,
    fextralifeEnqueued,
    wandEnqueued,
    wikidataEnqueued,
    steamEnqueued,
    rawgEnqueued,
  }
}

interface TierEnqueueTally {
  registry: number
  fandom: number
  strategywiki: number
  fextralife: number
  wand: number
  wikidata: number
}

async function enqueueAllEligibleMapImports(
  row: TickRow,
  jobOptions: JobOptionsFor,
): Promise<TierEnqueueTally> {
  const tally: TierEnqueueTally = {
    registry: 0,
    fandom: 0,
    strategywiki: 0,
    fextralife: 0,
    wand: 0,
    wikidata: 0,
  }

  if (!(await tombstoneBlocks(row.id, 'registry'))) {
    const entry = await findRegistryEntryBySlug(row.slug)
    if (entry) {
      await geoQueue.add(
        'import-registry-map',
        { kind: 'import-registry-map', gameId: row.id, entry },
        jobOptions(`registry-${row.id}`),
      )
      tally.registry++
    }
  }

  if (
    row.wiki_subdomain &&
    row.wiki_page_title &&
    !(await tombstoneBlocks(row.id, 'fandom'))
  ) {
    await geoQueue.add(
      'import-fandom-map',
      {
        kind: 'import-fandom-map',
        gameId: row.id,
        wikiSubdomain: row.wiki_subdomain,
        pageTitle: row.wiki_page_title,
      },
      jobOptions(`fandom-${row.id}`),
    )
    tally.fandom++
  }

  if (!(await tombstoneBlocks(row.id, 'strategywiki'))) {
    await geoQueue.add(
      'import-strategywiki-map',
      {
        kind: 'import-strategywiki-map',
        gameId: row.id,
        gameName: row.name,
        slug: row.slug,
      },
      jobOptions(`strategywiki-${row.id}`),
    )
    tally.strategywiki++
  }

  if (!(await tombstoneBlocks(row.id, 'fextralife'))) {
    await geoQueue.add(
      'import-fextralife-map',
      {
        kind: 'import-fextralife-map',
        gameId: row.id,
        gameName: row.name,
        slug: row.slug,
      },
      jobOptions(`fextralife-${row.id}`),
    )
    tally.fextralife++
  }

  if (!(await tombstoneBlocks(row.id, 'wand'))) {
    await geoQueue.add(
      'import-wand-map',
      {
        kind: 'import-wand-map',
        gameId: row.id,
        wandUrl: `https://wand.com/maps/${encodeURIComponent(row.slug)}`,
      },
      jobOptions(`wand-${row.id}`),
    )
    tally.wand++
  }

  if (row.wikidata_qid && !(await tombstoneBlocks(row.id, 'wikidata'))) {
    await geoQueue.add(
      'import-wikidata-map',
      { kind: 'import-wikidata-map', gameId: row.id, wikidataQid: row.wikidata_qid },
      jobOptions(`wikidata-${row.id}`),
    )
    tally.wikidata++
  }

  return tally
}

async function tombstoneBlocks(
  gameId: number,
  source:
    | 'fandom'
    | 'steam'
    | 'rawg'
    | 'registry'
    | 'wikidata'
    | 'strategywiki'
    | 'fextralife'
    | 'wand',
): Promise<boolean> {
  const row = await db('geo_ingest_failure')
    .where({ game_id: gameId, source })
    .andWhere('retry_after', '>', db.fn.now())
    .first<{ game_id: number }>()
  return Boolean(row)
}

export type RunnableTier =
  | 'registry'
  | 'fandom'
  | 'strategywiki'
  | 'fextralife'
  | 'wand'
  | 'wikidata'

export const RUNNABLE_TIERS = [
  'registry',
  'fandom',
  'strategywiki',
  'fextralife',
  'wand',
  'wikidata',
] as const satisfies readonly RunnableTier[]

export type SingleTierFailure =
  | 'GAME_NOT_FOUND'
  | 'NOT_CURATED'
  | 'METADATA_UNRESOLVED'
  | 'NO_REGISTRY_ENTRY'
  | 'MISSING_FANDOM_METADATA'
  | 'MISSING_WIKIDATA_QID'

export type EnqueueSingleTierResult =
  | { enqueued: true; jobId: string }
  | { enqueued: false; reason: SingleTierFailure }

interface SingleTierGameRow {
  id: number
  name: string
  slug: string
  wiki_subdomain: string | null
  wiki_page_title: string | null
  wikidata_qid: string | null
  geo_curated: boolean
  geo_metadata_status: 'pending' | 'resolved' | 'unresolved'
}

type TierJobPlan =
  | { name: string; data: GeoJobData }
  | { reason: SingleTierFailure }

const TIER_JOB_BUILDERS: Record<
  RunnableTier,
  (game: SingleTierGameRow) => Promise<TierJobPlan> | TierJobPlan
> = {
  registry: async (game) => {
    const entry = await findRegistryEntryBySlug(game.slug)
    if (!entry) return { reason: 'NO_REGISTRY_ENTRY' }
    return { name: 'import-registry-map', data: { kind: 'import-registry-map', gameId: game.id, entry } }
  },

  fandom: (game) => {
    if (!game.wiki_subdomain || !game.wiki_page_title)
      return { reason: 'MISSING_FANDOM_METADATA' }
    return {
      name: 'import-fandom-map',
      data: {
        kind: 'import-fandom-map',
        gameId: game.id,
        wikiSubdomain: game.wiki_subdomain,
        pageTitle: game.wiki_page_title,
      },
    }
  },

  strategywiki: (game) => ({
    name: 'import-strategywiki-map',
    data: {
      kind: 'import-strategywiki-map',
      gameId: game.id,
      gameName: game.name,
      slug: game.slug,
    },
  }),

  fextralife: (game) => ({
    name: 'import-fextralife-map',
    data: {
      kind: 'import-fextralife-map',
      gameId: game.id,
      gameName: game.name,
      slug: game.slug,
    },
  }),

  wand: (game) => ({
    name: 'import-wand-map',
    data: {
      kind: 'import-wand-map',
      gameId: game.id,
      wandUrl: `https://wand.com/maps/${encodeURIComponent(game.slug)}`,
    },
  }),

  wikidata: (game) => {
    if (!game.wikidata_qid) return { reason: 'MISSING_WIKIDATA_QID' }
    return {
      name: 'import-wikidata-map',
      data: { kind: 'import-wikidata-map', gameId: game.id, wikidataQid: game.wikidata_qid },
    }
  },
}

export async function enqueueSingleTierImport(
  gameId: number,
  source: RunnableTier,
): Promise<EnqueueSingleTierResult> {
  const game = await db<SingleTierGameRow>('games')
    .where({ id: gameId })
    .select(
      'id',
      'name',
      'slug',
      'wiki_subdomain',
      'wiki_page_title',
      'wikidata_qid',
      'geo_curated',
      'geo_metadata_status',
    )
    .first()
  if (!game) return { enqueued: false, reason: 'GAME_NOT_FOUND' }
  if (!game.geo_curated) return { enqueued: false, reason: 'NOT_CURATED' }
  if (game.geo_metadata_status !== 'resolved')
    return { enqueued: false, reason: 'METADATA_UNRESOLVED' }

  const jobId = `manual-${source}-${gameId}`

  const plan = await TIER_JOB_BUILDERS[source](game)
  if ('reason' in plan) return { enqueued: false, reason: plan.reason }

  await geoQueue.add(plan.name, plan.data, manualGeoJobOptions(jobId))
  return { enqueued: true, jobId }
}
