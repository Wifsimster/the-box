import type { DomainLogger } from '../ports/logger.js'
import type {
  Game,
  GeoGamersGameAttempt,
  GeoGamersGuessGameResult,
  GeoGamersGuessLocationResult,
  GeoGamersRunView,
  GeoMap,
  GeoMapOption,
  GeoPoint,
  GeoScreenshotMeta,
} from '@the-box/types'
import type {
  GameLookup,
  GeoMapRepository,
  GeoScreenshotRepository,
} from '../ports/repositories.js'
import type { FuzzyMatchService } from './fuzzy-match.service.js'
import { computeGuessProximityHint } from './guess-proximity.service.js'
import {
  GEOGAMERS_ATTEMPTS_MAX,
  gamePointsForAttempt,
  type GeoGamersScoringService,
} from './geogamers-scoring.service.js'

export const GEOGAMERS_PHASE_TIME_LIMIT_SECONDS = 60

export const GEOGAMERS_MIN_RUN_SECONDS = 10

export class GeoGamersError extends Error {
  constructor(
    message: string,
    public code:
      | 'NO_CHALLENGE'
      | 'RUN_NOT_FOUND'
      | 'WRONG_PHASE'
      | 'ATTEMPTS_EXHAUSTED'
      | 'ALREADY_PLAYED'
      | 'JOKER_ALREADY_USED'
      | 'JOKER_NOT_ALLOWED'
      | 'NO_ALTERNATE'
      | 'CLAIM_INVALID'
      | 'INVALID_POINT'
      | 'INVALID_MAP'
      | 'NOT_AUTHENTICATED',
  ) {
    super(message)
    this.name = 'GeoGamersError'
  }
}

export interface GeoGamersChallengeRecord {
  id: number
  challengeDate: string
  geoScreenshotMetaId: number
}

export interface GeoGamersRunRecord {
  id: number
  challengeId: number
  userId: string | null
  anonymousSessionId: string | null
  runToken: string
  geoScreenshotMetaId: number | null
  gameAttempts: GeoGamersGameAttempt[]
  gamePoints: number | null
  guess: GeoPoint | null
  distance: number | null
  locationPoints: number | null
  totalPoints: number | null
  scoreVersion: number | null
  timeSpentMs: number
  startedAt: string
  completedAt: string | null
  jokerUsed: boolean
  claimedAt: string | null
  claimedByUserId: string | null
}

export interface GeoGamersChallengeRepository {
  findCurrent(): Promise<GeoGamersChallengeRecord | null>
  findById(id: number): Promise<GeoGamersChallengeRecord | null>
  findByDate(date: string): Promise<GeoGamersChallengeRecord | null>
}

export interface CreateRunInput {
  challengeId: number
  userId: string | null
  anonymousSessionId: string | null
  runToken: string
}

export interface UpdateRunInput {
  gameAttempts?: GeoGamersGameAttempt[]
  gamePoints?: number | null
  geoScreenshotMetaId?: number | null
  guess?: GeoPoint | null
  distance?: number | null
  locationPoints?: number | null
  totalPoints?: number | null
  scoreVersion?: number | null
  timeSpentMs?: number
  completedAt?: string | null
  jokerUsed?: boolean
}

export interface GeoGamersRunRepository {
  findByToken(runToken: string): Promise<GeoGamersRunRecord | null>
  findRankedForUser(challengeId: number, userId: string): Promise<GeoGamersRunRecord | null>
  create(input: CreateRunInput): Promise<GeoGamersRunRecord>
  updateIfUnchanged(
    runId: number,
    expected: { attemptCount: number; gamePoints: number | null },
    patch: UpdateRunInput,
  ): Promise<GeoGamersRunRecord | null>
  countCompletedBetter(challengeId: number, points: number): Promise<number>
  claimGuestRun(input: {
    guestRunId: number
    userId: string
    challengeId: number
  }): Promise<GeoGamersRunRecord | null>
}

export type GeoGamersRerollOutcome =
  | { status: 'rerolled'; run: GeoGamersRunRecord }
  | { status: 'already_used' }
  | { status: 'run_changed' }

export interface GeoGamersJokerRepository {
  hasUsed(userId: string, seasonMonth: string): Promise<boolean>
  rerollRun(input: {
    userId: string
    seasonMonth: string
    challengeId: number
    runId: number
    rerolledMetaId: number
  }): Promise<GeoGamersRerollOutcome>
}

export interface GeoGamersAlternatePicker {
  pickAlternate(input: { excludeMetaId: number }): Promise<number | null>
}

export interface GeoGamersServiceDeps {
  logger: DomainLogger
  challengeRepo: GeoGamersChallengeRepository
  runRepo: GeoGamersRunRepository
  jokerRepo: GeoGamersJokerRepository
  alternatePicker: GeoGamersAlternatePicker
  screenshotRepo: GeoScreenshotRepository
  mapRepo: GeoMapRepository
  gameRepo: GameLookup
  fuzzyMatch: FuzzyMatchService
  scoring: GeoGamersScoringService
  screenshotUrlFor: (runToken: string, version: number) => string
  findGuessCandidates?: (guess: string) => Promise<Game[]>
  now?: () => number
}

export type GeoGamersRunPhaseComputed = 'identify' | 'locate' | 'done'

function mapToOption(map: GeoMap): GeoMapOption {
  return {
    id: map.id,
    region: map.region,
    imageUrl: map.imageUrl,
    widthPx: map.widthPx,
    heightPx: map.heightPx,
    kind: map.kind,
    tiles: map.tiles,
  }
}

function isValidPoint(p: GeoPoint): boolean {
  return (
    typeof p?.x === 'number' &&
    typeof p?.y === 'number' &&
    p.x >= 0 &&
    p.x <= 1 &&
    p.y >= 0 &&
    p.y <= 1
  )
}

export function computeRunPhase(run: GeoGamersRunRecord): GeoGamersRunPhaseComputed {
  if (run.completedAt) return 'done'
  const solved = run.gameAttempts.some((a) => a.correct)
  const exhausted = run.gameAttempts.length >= GEOGAMERS_ATTEMPTS_MAX
  return solved || exhausted ? 'locate' : 'identify'
}

export interface GeoGamersService {
  startOrResumeRun(input: {
    userId: string | null
    anonymousSessionId: string | null
  }): Promise<GeoGamersRunView>
  getRunByToken(runToken: string): Promise<GeoGamersRunView>
  guessGame(input: {
    runToken: string
    guess: string
    timeSpentMsDelta?: number
  }): Promise<GeoGamersGuessGameResult>
  guessLocation(input: {
    runToken: string
    geoMapId: number
    guess: GeoPoint
    timeSpentMsDelta?: number
  }): Promise<GeoGamersGuessLocationResult>
  useJoker(input: { userId: string; runToken: string }): Promise<GeoGamersRunView>
  claimRun(input: { userId: string; runToken: string }): Promise<GeoGamersRunView>
  resolveScreenshotSource(runToken: string): Promise<{ imageUrl: string } | null>
}

export function createGeoGamersService(deps: GeoGamersServiceDeps): GeoGamersService {
  const log = deps.logger.child({ service: 'geogamers' })
  const now = deps.now ?? (() => Date.now())

  function seasonMonth(challengeDate: string): string {
    return challengeDate.slice(0, 7)
  }

  async function effectiveMetaId(run: GeoGamersRunRecord, challenge: GeoGamersChallengeRecord) {
    return run.geoScreenshotMetaId ?? challenge.geoScreenshotMetaId
  }

  async function loadChallengeForRun(run: GeoGamersRunRecord): Promise<GeoGamersChallengeRecord> {
    const challenge = await deps.challengeRepo.findById(run.challengeId)
    if (!challenge) throw new GeoGamersError('challenge for run not found', 'NO_CHALLENGE')
    return challenge
  }

  async function buildResult(
    run: GeoGamersRunRecord,
    meta: GeoScreenshotMeta,
  ): Promise<GeoGamersGuessLocationResult | null> {
    if (!run.guess || run.totalPoints === null || run.distance === null) return null
    const result: GeoGamersGuessLocationResult = {
      guess: run.guess,
      canonical: meta.canonical,
      distance: run.distance,
      locationPoints: run.locationPoints ?? 0,
      gamePoints: run.gamePoints ?? 0,
      totalPoints: run.totalPoints,
      scoreVersion: run.scoreVersion ?? 0,
      correctMapId: meta.geoMapId,
      wrongMap: run.distance >= 1,
    }
    const position = (await deps.runRepo.countCompletedBetter(run.challengeId, run.totalPoints)) + 1
    if (run.userId) result.rank = position
    else result.ghostRank = position
    return result
  }

  async function guessProximity(
    guess: string,
    game: Game,
  ): Promise<GeoGamersGuessGameResult['proximity']> {
    if (!deps.findGuessCandidates) return undefined
    try {
      const hint = computeGuessProximityHint({
        guessText: guess,
        answer: game,
        candidates: await deps.findGuessCandidates(guess),
        fuzzyMatch: deps.fuzzyMatch,
      })
      if (!hint) return 'far'
      return hint.relation === 'same_franchise' ? 'very_close' : 'close'
    } catch (err) {
      log.warn({ err: String(err) }, 'geogamers proximity failed')
      return undefined
    }
  }

  async function buildView(
    run: GeoGamersRunRecord,
    challenge: GeoGamersChallengeRecord,
  ): Promise<GeoGamersRunView> {
    const phase = computeRunPhase(run)
    const current = await deps.challengeRepo.findCurrent()
    const view: GeoGamersRunView = {
      runToken: run.runToken,
      challengeDate: challenge.challengeDate,
      phase,
      screenshotUrl: deps.screenshotUrlFor(run.runToken, run.jokerUsed ? 1 : 0),
      attemptsUsed: run.gameAttempts.length,
      attemptsMax: GEOGAMERS_ATTEMPTS_MAX,
      timeLimitSeconds: GEOGAMERS_PHASE_TIME_LIMIT_SECONDS,
      timeSpentMs: run.timeSpentMs,
      jokerAvailable: false,
      isCurrent: current?.id === run.challengeId,
    }

    if (run.userId && phase === 'identify' && run.gameAttempts.length === 0 && !run.jokerUsed) {
      const used = await deps.jokerRepo.hasUsed(run.userId, seasonMonth(challenge.challengeDate))
      view.jokerAvailable = !used
    }

    if (phase !== 'identify') {
      const metaId = await effectiveMetaId(run, challenge)
      const meta = await deps.screenshotRepo.findMetaById(metaId)
      if (meta) {
        const candidate = await deps.screenshotRepo.findCandidateById(meta.geoScreenshotCandidateId)
        if (candidate) {
          const game = await deps.gameRepo.findById(candidate.gameId)
          if (game) {
            const maps = await deps.mapRepo.listEnabledByGameId(candidate.gameId)
            view.game = { id: game.id, name: game.name }
            view.maps = maps.map(mapToOption)
          }
        }
        if (phase === 'done') {
          const result = await buildResult(run, meta)
          if (result) view.result = result
        }
      }
      view.gamePoints = run.gamePoints ?? 0
    }

    return view
  }

  async function requireRun(runToken: string): Promise<GeoGamersRunRecord> {
    const run = await deps.runRepo.findByToken(runToken)
    if (!run) throw new GeoGamersError('run not found', 'RUN_NOT_FOUND')
    return run
  }

  return {
    async startOrResumeRun({ userId, anonymousSessionId }) {
      const challenge = await deps.challengeRepo.findCurrent()
      if (!challenge) throw new GeoGamersError('no current challenge', 'NO_CHALLENGE')

      if (userId) {
        const existing = await deps.runRepo.findRankedForUser(challenge.id, userId)
        if (existing) return buildView(existing, challenge)
      }

      const runToken = globalThis.crypto.randomUUID()
      let run: GeoGamersRunRecord
      try {
        run = await deps.runRepo.create({
          challengeId: challenge.id,
          userId,
          anonymousSessionId: userId ? null : anonymousSessionId,
          runToken,
        })
      } catch (err) {
        const raced = userId
          ? await deps.runRepo.findRankedForUser(challenge.id, userId)
          : null
        if (!raced) throw err
        return buildView(raced, challenge)
      }
      log.info({ runId: run.id, ranked: !!userId }, 'started geogamers run')
      return buildView(run, challenge)
    },

    async getRunByToken(runToken) {
      const run = await requireRun(runToken)
      const challenge = await loadChallengeForRun(run)
      return buildView(run, challenge)
    },

    async guessGame({ runToken, guess, timeSpentMsDelta }) {
      const run = await requireRun(runToken)
      const challenge = await loadChallengeForRun(run)
      const phase = computeRunPhase(run)
      if (phase !== 'identify') {
        throw new GeoGamersError('game already identified or run over', 'WRONG_PHASE')
      }

      const metaId = await effectiveMetaId(run, challenge)
      const meta = await deps.screenshotRepo.findMetaById(metaId)
      if (!meta) throw new GeoGamersError('challenge screenshot missing', 'NO_CHALLENGE')
      const candidate = await deps.screenshotRepo.findCandidateById(meta.geoScreenshotCandidateId)
      const game = candidate ? await deps.gameRepo.findById(candidate.gameId) : null
      if (!candidate || !game) throw new GeoGamersError('challenge game missing', 'NO_CHALLENGE')

      const evaluation = deps.fuzzyMatch.evaluateMatch(guess, game.name, game.aliases ?? [])
      const correct = evaluation.matched
      const attempts: GeoGamersGameAttempt[] = [
        ...run.gameAttempts,
        {
          guess,
          normalized: guess.trim().toLowerCase(),
          correct,
          at: new Date(now()).toISOString(),
        },
      ]

      const attemptNumber = attempts.length
      const exhausted = attempts.length >= GEOGAMERS_ATTEMPTS_MAX
      let gamePoints: number | null = null
      if (correct) gamePoints = gamePointsForAttempt(attemptNumber)
      else if (exhausted) gamePoints = 0

      const patch: UpdateRunInput = { gameAttempts: attempts }
      if (gamePoints !== null) patch.gamePoints = gamePoints
      if (typeof timeSpentMsDelta === 'number' && timeSpentMsDelta > 0) {
        patch.timeSpentMs = run.timeSpentMs + Math.min(timeSpentMsDelta, 5 * 60_000)
      }
      const updated = await deps.runRepo.updateIfUnchanged(
        run.id,
        { attemptCount: run.gameAttempts.length, gamePoints: run.gamePoints },
        patch,
      )
      if (!updated) {
        throw new GeoGamersError('run changed concurrently, reload and retry', 'WRONG_PHASE')
      }

      const result: GeoGamersGuessGameResult = {
        correct,
        attemptsUsed: attempts.length,
        attemptsRemaining: Math.max(0, GEOGAMERS_ATTEMPTS_MAX - attempts.length),
        run: await buildView(updated, challenge),
      }
      if (gamePoints !== null) result.gamePoints = gamePoints
      if (!correct) {
        const proximity = await guessProximity(guess, game)
        if (proximity) result.proximity = proximity
      }
      return result
    },

    async guessLocation({ runToken, geoMapId, guess, timeSpentMsDelta }) {
      const run = await requireRun(runToken)
      const challenge = await loadChallengeForRun(run)
      if (computeRunPhase(run) !== 'locate') {
        throw new GeoGamersError('not in the locate phase', 'WRONG_PHASE')
      }
      if (!isValidPoint(guess)) throw new GeoGamersError('invalid point', 'INVALID_POINT')

      const metaId = await effectiveMetaId(run, challenge)
      const meta = await deps.screenshotRepo.findMetaById(metaId)
      if (!meta) throw new GeoGamersError('challenge screenshot missing', 'NO_CHALLENGE')
      const candidate = await deps.screenshotRepo.findCandidateById(meta.geoScreenshotCandidateId)
      if (!candidate) throw new GeoGamersError('challenge screenshot missing', 'NO_CHALLENGE')

      const chosenMap = await deps.mapRepo.findEnabledById(candidate.gameId, geoMapId)
      if (!chosenMap) throw new GeoGamersError('invalid map for game', 'INVALID_MAP')
      const wrongMap = chosenMap.id !== meta.geoMapId

      const scored = deps.scoring.scoreLocation(guess, meta.canonical, { wrongMap })
      const gamePoints = run.gamePoints ?? 0
      const totalPoints = gamePoints + scored.locationPoints

      let timeSpentMs = run.timeSpentMs
      if (typeof timeSpentMsDelta === 'number' && timeSpentMsDelta > 0) {
        timeSpentMs += Math.min(timeSpentMsDelta, 5 * 60_000)
      }

      const completedAt = new Date(now()).toISOString()
      const updated = await deps.runRepo.updateIfUnchanged(run.id, {
        attemptCount: run.gameAttempts.length,
        gamePoints: run.gamePoints,
      }, {
        guess,
        distance: scored.distance,
        locationPoints: scored.locationPoints,
        totalPoints,
        scoreVersion: scored.scoreVersion,
        timeSpentMs,
        completedAt,
      })
      if (!updated) {
        throw new GeoGamersError('run changed concurrently, reload and retry', 'WRONG_PHASE')
      }

      const result = await buildResult(updated, meta)
      if (!result) throw new GeoGamersError('run result missing', 'WRONG_PHASE')
      return { ...result, wrongMap }
    },

    async useJoker({ userId, runToken }) {
      const run = await requireRun(runToken)
      if (!run.userId || run.userId !== userId) {
        throw new GeoGamersError('joker requires the run owner', 'NOT_AUTHENTICATED')
      }
      const challenge = await loadChallengeForRun(run)
      if (
        computeRunPhase(run) !== 'identify' ||
        run.gameAttempts.length > 0 ||
        run.jokerUsed
      ) {
        throw new GeoGamersError('joker not allowed now', 'JOKER_NOT_ALLOWED')
      }
      const month = seasonMonth(challenge.challengeDate)
      if (await deps.jokerRepo.hasUsed(userId, month)) {
        throw new GeoGamersError('joker already used this season', 'JOKER_ALREADY_USED')
      }

      const currentMetaId = await effectiveMetaId(run, challenge)
      const alternate = await deps.alternatePicker.pickAlternate({ excludeMetaId: currentMetaId })
      if (!alternate) throw new GeoGamersError('no alternate screenshot available', 'NO_ALTERNATE')

      const outcome = await deps.jokerRepo.rerollRun({
        userId,
        seasonMonth: month,
        challengeId: challenge.id,
        runId: run.id,
        rerolledMetaId: alternate,
      })
      if (outcome.status === 'already_used') {
        throw new GeoGamersError('joker already used this season', 'JOKER_ALREADY_USED')
      }
      if (outcome.status === 'run_changed') {
        throw new GeoGamersError('joker not allowed now', 'JOKER_NOT_ALLOWED')
      }
      log.info({ runId: run.id, alternate }, 'joker re-rolled run')
      return buildView(outcome.run, challenge)
    },

    async claimRun({ userId, runToken }) {
      const run = await requireRun(runToken)
      const challenge = await loadChallengeForRun(run)
      if (run.userId || !run.completedAt || run.claimedAt) {
        throw new GeoGamersError('run is not claimable', 'CLAIM_INVALID')
      }
      const started = Date.parse(run.startedAt)
      const completed = Date.parse(run.completedAt)
      if (
        Number.isFinite(started) &&
        Number.isFinite(completed) &&
        completed - started < GEOGAMERS_MIN_RUN_SECONDS * 1000
      ) {
        throw new GeoGamersError('run completed implausibly fast', 'CLAIM_INVALID')
      }
      const existing = await deps.runRepo.findRankedForUser(challenge.id, userId)
      if (existing) throw new GeoGamersError('account already played today', 'ALREADY_PLAYED')

      const claimed = await deps.runRepo.claimGuestRun({
        guestRunId: run.id,
        userId,
        challengeId: challenge.id,
      })
      if (!claimed) throw new GeoGamersError('claim failed', 'CLAIM_INVALID')
      log.info({ guestRunId: run.id, userId }, 'claimed guest run into account')
      return buildView(claimed, challenge)
    },

    async resolveScreenshotSource(runToken) {
      const run = await deps.runRepo.findByToken(runToken)
      if (!run) return null
      const metaId =
        run.geoScreenshotMetaId ??
        (await deps.challengeRepo.findById(run.challengeId))?.geoScreenshotMetaId ??
        null
      if (metaId == null) return null
      const meta = await deps.screenshotRepo.findMetaById(metaId)
      if (!meta) return null
      const candidate = await deps.screenshotRepo.findCandidateById(meta.geoScreenshotCandidateId)
      if (!candidate) return null
      return { imageUrl: candidate.imageUrl }
    },
  }
}

export type { GeoScreenshotMeta }
