import { create } from 'zustand'
import { io, type Socket } from 'socket.io-client'
import type { GeoGamersPartyView, GeoPoint } from '@the-box/types'

const SOCKET_URL = import.meta.env.VITE_API_URL || undefined

const GUEST_SECRET_KEY = 'geogamers-party-guest'

let socket: Socket | null = null

function createGuestSecret(): string {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
        b.toString(16).padStart(2, '0'),
    ).join('')
}

function guestSecret(): string {
    try {
        const stored = localStorage.getItem(GUEST_SECRET_KEY)
        if (stored) return stored
        const created = createGuestSecret()
        localStorage.setItem(GUEST_SECRET_KEY, created)
        return created
    } catch {
        return createGuestSecret()
    }
}

function getSocket(): Socket {
    if (socket) return socket
    const path = SOCKET_URL ? `${SOCKET_URL}/geogamers-party` : '/geogamers-party'
    socket = io(path, {
        autoConnect: false,
        auth: { guestSecret: guestSecret() },
        path: '/socket.io',
        withCredentials: true,
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
    })
    return socket
}

interface PartyState {
    connected: boolean
    view: GeoGamersPartyView | null
    code: string | null
    errorCode: string | null
    deadlineAt: number | null
    playerId: string | null
    lastGuessCorrect: boolean | null
    pendingPin: GeoPoint | null
    selectedMapId: number | null

    connect: () => void
    create: (opts: { rounds: number; timerSeconds: number; name?: string }) => void
    join: (code: string, name?: string) => void
    start: () => void
    guessGame: (guess: string) => void
    setPendingPin: (p: GeoPoint | null) => void
    selectMap: (id: number) => void
    submitLocation: () => void
    advance: () => void
    forceReveal: () => void
    leave: () => void
}

export const useGeoGamersPartyStore = create<PartyState>()((set, get) => ({
    connected: false,
    view: null,
    code: null,
    errorCode: null,
    deadlineAt: null,
    playerId: null,
    lastGuessCorrect: null,
    pendingPin: null,
    selectedMapId: null,

    connect() {
        const s = getSocket()
        if ((s as unknown as { _wired?: boolean })._wired) {
            if (!s.connected) s.connect()
            return
        }
        s.on('connect', () => {
            set({ connected: true, errorCode: null })
            const code = get().code
            if (code) s.emit('party:join', { code })
        })
        s.on('party:identity', (e: { playerId: string }) => set({ playerId: e.playerId }))
        s.on('disconnect', () => set({ connected: false }))
        s.on('party:created', (e: { code: string }) => set({ code: e.code }))
        s.on('party:state', (view: GeoGamersPartyView) => {
            set((prev) => ({
                view,
                code: view.code,
                errorCode: null,
                deadlineAt:
                    view.round?.remainingMs != null ? Date.now() + view.round.remainingMs : null,
                pendingPin: prev.view?.round?.index !== view.round?.index ? null : prev.pendingPin,
                lastGuessCorrect:
                    prev.view?.round?.index !== view.round?.index ? null : prev.lastGuessCorrect,
                selectedMapId: view.round?.maps?.some((m) => m.id === prev.selectedMapId)
                    ? prev.selectedMapId
                    : (view.round?.maps?.[0]?.id ?? null),
            }))
        })
        s.on('party:guess_result', (e: { correct: boolean }) =>
            set({ lastGuessCorrect: e.correct }),
        )
        s.on('party:error', (e: { code: string; message: string }) =>
            set(
                e.code === 'NOT_FOUND'
                    ? { errorCode: e.code, view: null, code: null }
                    : { errorCode: e.code },
            ),
        )
        ;(s as unknown as { _wired?: boolean })._wired = true
        s.connect()
    },

    create(opts) {
        set({ errorCode: null })
        get().connect()
        getSocket().emit('party:create', opts)
    },

    join(code, name) {
        set({ errorCode: null })
        get().connect()
        getSocket().emit('party:join', { code: code.toUpperCase(), name })
    },

    start() {
        const code = get().code
        if (code) getSocket().emit('party:start', { code })
    },

    guessGame(guess) {
        const code = get().code
        if (code) getSocket().emit('party:guess_game', { code, guess })
    },

    setPendingPin(p) {
        set({ pendingPin: p })
    },

    selectMap(id) {
        if (id !== get().selectedMapId) set({ selectedMapId: id, pendingPin: null })
    },

    submitLocation() {
        const { code, selectedMapId, pendingPin } = get()
        if (code && selectedMapId && pendingPin) {
            getSocket().emit('party:guess_location', { code, geoMapId: selectedMapId, guess: pendingPin })
        }
    },

    advance() {
        const code = get().code
        if (code) getSocket().emit('party:advance', { code })
    },

    forceReveal() {
        const code = get().code
        if (code) getSocket().emit('party:force_reveal', { code })
    },

    leave() {
        const code = get().code
        if (code) getSocket().emit('party:leave', { code })
        set({ view: null, code: null, pendingPin: null, lastGuessCorrect: null, errorCode: null })
    },
}))
