import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
    GeoGamersGuessLocationResult,
    GeoGamersRunView,
    GeoPoint,
} from '@the-box/types'
import { geoGamersApi, GeoGamersApiError } from '../lib/api/geogamers'
import { getApiErrorMessage } from '../lib/api-errors'

type Phase =
    | 'idle'
    | 'loading'
    | 'identify'
    | 'locate'
    | 'result'
    | 'error'

interface GeoGamersState {
    phase: Phase
    errorMessage: string | null
    run: GeoGamersRunView | null

    guessText: string
    lastCorrect: boolean | null
    lastProximity: 'far' | 'close' | 'very_close' | null

    selectedMapId: number | null
    pendingPin: GeoPoint | null

    result: GeoGamersGuessLocationResult | null

    guestRunToken: string | null

    claimed: boolean
    submitting: boolean

    start: (isRealAccount: boolean) => Promise<void>
    setGuessText: (v: string) => void
    submitGameGuess: () => Promise<void>
    selectMap: (id: number) => void
    setPendingPin: (p: GeoPoint | null) => void
    submitLocation: () => Promise<void>
    useJoker: () => Promise<void>
}

function deriveUiPhase(run: GeoGamersRunView): Phase {
    if (run.phase === 'identify') return 'identify'
    if (run.phase === 'locate') return 'locate'
    return 'result'
}

type RunState = Pick<
    GeoGamersState,
    'run' | 'phase' | 'result' | 'selectedMapId' | 'pendingPin'
>

function hydrate(run: GeoGamersRunView): RunState {
    const result = run.result ?? null
    return {
        run,
        phase: deriveUiPhase(run),
        result,
        selectedMapId: result?.correctMapId ?? run.maps?.[0]?.id ?? null,
        pendingPin: null,
    }
}

function isRefused(err: unknown): boolean {
    if (!(err instanceof GeoGamersApiError) || !err.status) return false
    return err.status >= 400 && err.status < 500 && err.status !== 429
}

async function claimGuestRun(token: string): Promise<boolean> {
    try {
        await geoGamersApi.claimRun(token)
        return true
    } catch (err) {
        if (isRefused(err)) return false
        throw err
    }
}

async function resumeGuestRun(token: string): Promise<GeoGamersRunView | null> {
    try {
        const run = await geoGamersApi.getRun(token)
        return run.isCurrent ? run : null
    } catch (err) {
        if (isRefused(err)) return null
        throw err
    }
}

async function recoverFrom(
    err: unknown,
    run: GeoGamersRunView,
): Promise<Partial<GeoGamersState>> {
    const errorMessage = getApiErrorMessage(err)
    if (!(err instanceof GeoGamersApiError) || err.code !== 'WRONG_PHASE') {
        return { errorMessage }
    }
    try {
        return hydrate(await geoGamersApi.getRun(run.runToken))
    } catch {
        return { errorMessage }
    }
}

export const useGeoGamersStore = create<GeoGamersState>()(
    persist(
        (set, get) => ({
            phase: 'idle',
            errorMessage: null,
            run: null,
            guessText: '',
            lastCorrect: null,
            lastProximity: null,
            selectedMapId: null,
            pendingPin: null,
            result: null,
            guestRunToken: null,
            claimed: false,
            submitting: false,

            async start(isRealAccount) {
                set({ phase: 'loading', errorMessage: null, result: null, claimed: false })
                try {
                    const token = get().guestRunToken
                    if (isRealAccount) {
                        const claimed = token ? await claimGuestRun(token) : false
                        set({ guestRunToken: null })
                        const run = await geoGamersApi.startRun()
                        set({ ...hydrate(run), claimed })
                        return
                    }
                    const resumed = token ? await resumeGuestRun(token) : null
                    const run = resumed ?? (await geoGamersApi.startRun())
                    set({ ...hydrate(run), guestRunToken: run.runToken })
                } catch (err) {
                    set({ phase: 'error', errorMessage: getApiErrorMessage(err) })
                }
            },

            setGuessText(v) {
                set({ guessText: v })
            },

            async submitGameGuess() {
                const { run, guessText, submitting } = get()
                if (!run || submitting || !guessText.trim()) return
                set({ submitting: true, errorMessage: null })
                try {
                    const res = await geoGamersApi.guessGame({
                        runToken: run.runToken,
                        guess: guessText.trim(),
                    })
                    set({
                        ...hydrate(res.run),
                        lastCorrect: res.correct,
                        lastProximity: res.proximity ?? null,
                        guessText: '',
                    })
                } catch (err) {
                    set(await recoverFrom(err, run))
                } finally {
                    set({ submitting: false })
                }
            },

            selectMap(id) {
                if (id !== get().selectedMapId) {
                    set({ selectedMapId: id, pendingPin: null })
                }
            },

            setPendingPin(p) {
                set({ pendingPin: p })
            },

            async submitLocation() {
                const { run, selectedMapId, pendingPin, submitting } = get()
                if (!run || submitting || !selectedMapId || !pendingPin) return
                set({ submitting: true, errorMessage: null })
                try {
                    const result = await geoGamersApi.guessLocation({
                        runToken: run.runToken,
                        geoMapId: selectedMapId,
                        guess: pendingPin,
                    })
                    set(hydrate({ ...run, phase: 'done', result }))
                } catch (err) {
                    set(await recoverFrom(err, run))
                } finally {
                    set({ submitting: false })
                }
            },

            async useJoker() {
                const { run, submitting } = get()
                if (!run || submitting) return
                set({ submitting: true, errorMessage: null })
                try {
                    set({
                        ...hydrate(await geoGamersApi.useJoker(run.runToken)),
                        guessText: '',
                        lastCorrect: null,
                        lastProximity: null,
                    })
                } catch (err) {
                    set(await recoverFrom(err, run))
                } finally {
                    set({ submitting: false })
                }
            },
        }),
        {
            name: 'geogamers-run',
            version: 1,
            partialize: (s) => ({ guestRunToken: s.guestRunToken }),
            migrate: () => ({ guestRunToken: null }),
        },
    ),
)
