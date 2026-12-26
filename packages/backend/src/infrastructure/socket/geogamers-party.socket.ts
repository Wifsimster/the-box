import { createHash } from 'node:crypto'
import type { Server as SocketIOServer, Socket } from 'socket.io'
import type { GeoGamersParty, GeoGamersPartyView, GeoPoint } from '@the-box/types'
import { logger } from '../logger/logger.js'
import { getSocketSession } from './socket.js'
import { createKeyedQueue } from './keyed-queue.js'
import {
  geoGamersPartyStore,
  resolvePartyRoundContents,
} from '../repositories/geogamers-party.store.js'
import { geoMapRepository } from '../repositories/geo-map.repository.js'
import { createFuzzyMatchService } from '../../domain/services/fuzzy-match.service.js'
import { geoDistance } from '../../domain/services/geo-scoring.service.js'
import { GEOGAMERS_ATTEMPTS_MAX } from '../../domain/services/geogamers-scoring.service.js'
import {
  createParty,
  joinParty,
  leaveParty,
  startParty,
  submitGameGuess,
  submitLocation,
  revealRound,
  advanceRound,
  expireRound,
  roundDeadline,
  allConnectedDone,
  scoreboard,
  PartyError,
  PARTY_MAX_PLAYERS,
} from '../../domain/services/geogamers-party.service.js'

const log = logger.child({ module: 'geogamers-party-socket' })
const fuzzyMatch = createFuzzyMatchService({ logger: log })

const NS = '/geogamers-party'
const room = (code: string) => `party:${code}`

const DEADLINE_GRACE_MS = 300
const MIN_GUEST_SECRET_LENGTH = 16
const MAX_NAME_LENGTH = 40

const runExclusive = createKeyedQueue()
const deadlineTimers = new Map<string, NodeJS.Timeout>()

interface PartyIdentity {
  playerId: string
  name: string
}

interface PartySocketData extends PartyIdentity {
  code?: string
}

function guestPlayerId(socket: Socket): string {
  const secret: unknown = socket.handshake.auth?.['guestSecret']
  if (typeof secret !== 'string' || secret.length < MIN_GUEST_SECRET_LENGTH) {
    return `guest_${socket.id}`
  }
  return `guest_${createHash('sha256').update(secret).digest('hex').slice(0, 24)}`
}

function codeOf(payload: { code?: unknown } | undefined): string {
  return String(payload?.code ?? '').trim().toUpperCase()
}

function nameOf(payload: { name?: unknown } | undefined, fallback: string): string {
  const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
  return (name || fallback).slice(0, MAX_NAME_LENGTH)
}

async function loadParty(code: string): Promise<GeoGamersParty | null> {
  const party = await geoGamersPartyStore.get(code)
  return party ? expireRound(party, Date.now()) : null
}

function scheduleDeadline(io: SocketIOServer, party: GeoGamersParty): void {
  const pending = deadlineTimers.get(party.code)
  if (pending) clearTimeout(pending)
  deadlineTimers.delete(party.code)

  const deadline = roundDeadline(party)
  if (deadline === null) return
  const timer = setTimeout(() => {
    deadlineTimers.delete(party.code)
    runExclusive(party.code, async () => {
      const current = await loadParty(party.code)
      if (current && current.currentRound === party.currentRound && current.status === 'reveal') {
        await broadcast(io, current)
      }
    }).catch((err) => log.error({ err: String(err), code: party.code }, 'party deadline failed'))
  }, Math.max(0, deadline - Date.now()) + DEADLINE_GRACE_MS)
  timer.unref()
  deadlineTimers.set(party.code, timer)
}

function isPoint(p: unknown): p is GeoPoint {
  const q = p as GeoPoint
  return !!q && typeof q.x === 'number' && typeof q.y === 'number' &&
    q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1
}

async function buildView(party: GeoGamersParty, playerId: string): Promise<GeoGamersPartyView> {
  const view: GeoGamersPartyView = {
    code: party.code,
    status: party.status,
    config: party.config,
    hostId: party.hostId,
    players: party.players,
    currentRound: party.currentRound,
    totalRounds: party.rounds.length,
    maxPlayers: PARTY_MAX_PLAYERS,
    scoreboard: scoreboard(party).map((s) => ({ playerId: s.playerId, name: s.name, total: s.total })),
  }

  if (party.status === 'in_round') {
    const round = party.rounds[party.currentRound]
    if (round) {
      const result = round.results[playerId]
      const attemptsUsed = result?.attemptsUsed ?? 0
      const resolved = !!result && (result.solvedGame || attemptsUsed >= GEOGAMERS_ATTEMPTS_MAX)
      view.you = {
        attemptsUsed,
        attemptsLeft: Math.max(0, GEOGAMERS_ATTEMPTS_MAX - attemptsUsed),
        resolvedPhase1: resolved,
        done: result?.done ?? false,
      }
      view.round = {
        index: round.index,
        screenshotUrl: `/api/geogamers/party/${party.code}/round/${round.index}/image`,
      }
      if (round.deadlineMs != null) {
        view.round.remainingMs = Math.max(0, round.deadlineMs - Date.now())
      }
      if (resolved) {
        view.round.gameName = round.gameName
        const maps = await geoMapRepository.listEnabledByGameId(round.gameId)
        view.round.maps = maps.map((m) => ({
          id: m.id,
          region: m.region,
          imageUrl: m.imageUrl,
          widthPx: m.widthPx,
          heightPx: m.heightPx,
          kind: m.kind,
          tiles: m.tiles,
        }))
      }
    }
  }

  if (party.status === 'reveal' || party.status === 'finished') {
    const round = party.rounds[party.currentRound]
    if (round) {
      view.reveal = {
        index: round.index,
        gameName: round.gameName,
        canonical: round.canonical,
        pins: party.players.map((p) => {
          const r = round.results[p.id]
          return { playerId: p.id, name: p.name, guess: r?.guess ?? null, points: r?.totalPoints ?? 0 }
        }),
      }
    }
  }

  return view
}

async function broadcast(io: SocketIOServer, party: GeoGamersParty): Promise<void> {
  await geoGamersPartyStore.save(party)
  scheduleDeadline(io, party)
  const ns = io.of(NS)
  const sockets = await ns.in(room(party.code)).fetchSockets()
  for (const s of sockets) {
    const pid = (s.data as { playerId?: string }).playerId
    if (!pid) continue
    s.emit('party:state', await buildView(party, pid))
  }
}

export function ensureGeoGamersPartyNamespace(io: SocketIOServer): void {
  const ns = io.of(NS)
  if ((ns as unknown as { _wired?: boolean })._wired) return

  ns.use(async (socket, next) => {
    const session = await getSocketSession(socket)
    const playerId = session?.user?.id ?? guestPlayerId(socket)
    const name = session?.user?.name ?? 'Invité'
    socket.data = { ...(socket.data ?? {}), playerId, name } satisfies PartyIdentity & Record<string, unknown>
    next()
  })

  ns.on('connection', (socket: Socket) => {
    const id = () => socket.data as PartyIdentity

    socket.emit('party:identity', { playerId: (socket.data as PartyIdentity).playerId })

    const safe = (fn: () => Promise<void>) =>
      fn().catch((err) => {
        const code = err instanceof PartyError ? err.code : 'ERROR'
        socket.emit('party:error', { code, message: String(err instanceof Error ? err.message : err) })
      })

    const joinRoom = (code: string) => {
      socket.join(room(code))
      ;(socket.data as PartySocketData).code = code
    }

    const leaveCurrent = async (exceptCode?: string) => {
      const { code, playerId } = socket.data as PartySocketData
      if (!code || code === exceptCode) return
      delete (socket.data as PartySocketData).code
      socket.leave(room(code))
      await runExclusive(code, async () => {
        const party = await loadParty(code)
        if (party) await maybeAdvanceAndBroadcast(io, leaveParty(party, playerId))
      })
    }

    const withParty = (
      payload: { code?: unknown } | undefined,
      handler: (party: GeoGamersParty) => Promise<void>,
    ) =>
      safe(() => {
        const code = codeOf(payload)
        return runExclusive(code, async () => {
          const party = await loadParty(code)
          if (party) await handler(party)
        })
      })

    socket.on('party:create', (payload: { rounds?: number; timerSeconds?: number; name?: string }) =>
      safe(async () => {
        const { playerId, name } = id()
        await leaveCurrent()
        const created = await geoGamersPartyStore.create(
          createParty({
            code: '',
            host: { id: playerId, name: nameOf(payload, name) },
            config: { rounds: payload?.rounds ?? 5, timerSeconds: payload?.timerSeconds ?? 45 },
            nowMs: Date.now(),
          }),
        )
        joinRoom(created.code)
        socket.emit('party:created', { code: created.code })
        await runExclusive(created.code, async () => {
          const party = await loadParty(created.code)
          if (party) await broadcast(io, party)
        })
      }),
    )

    socket.on('party:join', (payload: { code: string; name?: string }) =>
      safe(async () => {
        const { playerId, name } = id()
        const code = codeOf(payload)
        await leaveCurrent(code)
        await runExclusive(code, async () => {
          const party = await loadParty(code)
          if (!party) {
            socket.emit('party:error', { code: 'NOT_FOUND', message: 'party not found' })
            return
          }
          const next = joinParty(party, { id: playerId, name: nameOf(payload, name) })
          if (!socket.connected) return
          joinRoom(code)
          await broadcast(io, next)
        })
      }),
    )

    socket.on('party:start', (payload: { code: string }) =>
      withParty(payload, async (party) => {
        if (party.hostId !== id().playerId) {
          socket.emit('party:error', { code: 'NOT_HOST', message: 'only the host can start' })
          return
        }
        if (party.status !== 'lobby') return
        const contents = await resolvePartyRoundContents(party.config.rounds)
        if (contents.length < party.config.rounds) {
          socket.emit('party:error', { code: 'NOT_ENOUGH_CONTENT', message: 'not enough content' })
          return
        }
        await broadcast(io, startParty(party, contents, Date.now()))
      }),
    )

    socket.on('party:guess_game', (payload: { code: string; guess: string }) =>
      withParty(payload, async (party) => {
        const round = party.rounds[party.currentRound]
        if (party.status !== 'in_round' || !round) return
        const correct = fuzzyMatch.evaluateMatch(
          String(payload.guess ?? '').slice(0, 200),
          round.gameName,
          round.gameAliases ?? [],
        ).matched
        const next = submitGameGuess(party, id().playerId, correct)
        socket.emit('party:guess_result', { correct })
        await maybeAdvanceAndBroadcast(io, next)
      }),
    )

    socket.on('party:guess_location', (payload: { code: string; geoMapId: number; guess: GeoPoint }) =>
      withParty(payload, async (party) => {
        const round = party.rounds[party.currentRound]
        if (party.status !== 'in_round' || !round || !isPoint(payload.guess)) return
        const wrongMap = payload.geoMapId !== round.geoMapId
        const distance = wrongMap ? 1 : geoDistance(payload.guess, round.canonical)
        const next = submitLocation(party, id().playerId, payload.guess, distance, wrongMap)
        await maybeAdvanceAndBroadcast(io, next)
      }),
    )

    socket.on('party:force_reveal', (payload: { code: string }) =>
      withParty(payload, async (party) => {
        if (party.status !== 'in_round') return
        if (party.hostId !== id().playerId) {
          socket.emit('party:error', { code: 'NOT_HOST', message: 'only the host can close a round' })
          return
        }
        await broadcast(io, revealRound(party))
      }),
    )

    socket.on('party:advance', (payload: { code: string }) =>
      withParty(payload, async (party) => {
        if (party.status !== 'reveal' || party.hostId !== id().playerId) return
        await broadcast(io, advanceRound(party, Date.now()))
      }),
    )

    socket.on('party:leave', () => safe(() => leaveCurrent()))

    socket.on('disconnect', () =>
      safe(async () => {
        const { playerId, code } = socket.data as PartySocketData
        log.debug({ socketId: socket.id, code }, 'party client disconnected')
        if (!code) return
        await runExclusive(code, async () => {
          const others = await ns.in(room(code)).fetchSockets()
          if (others.some((s) => s.id !== socket.id && (s.data as PartySocketData).playerId === playerId)) {
            return
          }
          const party = await loadParty(code)
          if (party) await maybeAdvanceAndBroadcast(io, leaveParty(party, playerId))
        })
      }),
    )
  })
  ;(ns as unknown as { _wired?: boolean })._wired = true
}

async function maybeAdvanceAndBroadcast(io: SocketIOServer, party: GeoGamersParty): Promise<void> {
  const next = allConnectedDone(party) ? revealRound(party) : party
  await broadcast(io, next)
}
