import { create } from 'zustand'
import { persist, devtools } from 'zustand/middleware'
import type {
  GamePhase,
  GuessAttempt,
  GuessResult,
  TierScreenshot,
  ScreenshotResponse,
  PositionState,
  LetterRevealState
} from '@/types'
import { gameApi } from '@/lib/api/game'
import { gameErrorKind, retryWhileBusy } from '@/lib/gameErrors'
import {
  enterPosition,
  findNextOpenPosition,
  hasOpenPosition,
  leavePosition,
  restorePositionStates,
} from '@/lib/positionStates'
import { shiftUtcDate, utcDateString } from '@/lib/utcDate'

export type RoundError = 'screenshot' | 'end'

interface GameState {
  _hasHydrated: boolean

  sessionId: string | null
  tierSessionId: string | null
  challengeId: number | null
  challengeDate: string | null

  currentPosition: number
  totalScreenshots: number
  currentScreenshot: TierScreenshot | null
  currentScreenshotData: ScreenshotResponse | null

  positionStates: Record<number, PositionState>

  secondChancePrompt: { position: number } | null

  screenshotsFound: number

  roundStartedAt: number | null
  isSubmittingGuess: boolean
  roundError: RoundError | null

  totalScore: number
  correctAnswers: number
  guessResults: GuessResult[]
  positionAttempts: Record<number, GuessAttempt[]>

  personalBests: {
    highestScore: number
    bestPercentile: number
    longestStreak: number
    currentStreak: number
    lastPlayedDate: string | null
  }

  gamePhase: GamePhase
  isLoading: boolean
  lastResult: GuessResult | null
  isSessionCompleted: boolean
  showCompletionChoice: boolean
  pendingCompletionChoice: boolean

  setSessionId: (id: string, tierSessionId: string) => void
  setChallengeId: (id: number, date: string) => void
  setScreenshot: (screenshot: TierScreenshot, position: number, total: number) => void
  setScreenshotData: (data: ScreenshotResponse) => void

  setScreenshotsFound: (count: number) => void
  setRoundStartedAt: (timestamp: number) => void
  commitActiveTime: () => void
  setSubmittingGuess: (submitting: boolean) => void
  setRoundError: (error: RoundError | null) => void

  setGamePhase: (phase: GamePhase) => void
  setLoading: (loading: boolean) => void
  setIsSessionCompleted: (completed: boolean) => void
  setShowCompletionChoice: (value: boolean) => void
  setPendingCompletionChoice: (value: boolean) => void

  addGuessResult: (result: GuessResult) => void
  recordAttempt: (position: number, attempt: GuessAttempt) => void
  updateScore: (totalScore: number) => void
  incrementCorrectAnswers: () => void

  updatePersonalBests: (score: number, percentile?: number) => void

  initializePositionStates: (total: number) => void
  updatePositionState: (position: number, updates: Partial<PositionState>) => void
  skipToNextPosition: () => number | null
  timeOutCurrentPosition: () => number | null
  navigateToPosition: (position: number) => void
  findNextOpen: (fromPosition: number) => number | null
  canNavigateTo: (position: number) => boolean
  hasOpenPositions: () => boolean
  resyncSession: () => void
  expireCurrentPosition: () => Promise<void>

  markIncorrectGuess: (position: number) => void
  setLetterRevealState: (position: number, state: LetterRevealState) => void
  showSecondChancePrompt: (position: number) => void
  dismissSecondChancePrompt: () => void
  markSecondChanceActivated: (position: number) => void

  restoreSessionState: (data: {
    challengeId: number
    correctPositions: number[]
    currentPosition: number
    totalScreenshots: number
    screenshotsFound: number
    totalScore: number
  }) => void

  nextRound: () => void
  resetGame: () => void
  resetGameSession: () => void
  setHasHydrated: (hydrated: boolean) => void

  hasVisitedAllPositions: () => boolean
  hasSkippedPositions: () => boolean
  findFirstSkipped: () => number | null
  endGameAction: () => Promise<void>
}

const initialState = {
  _hasHydrated: false,
  sessionId: null,
  tierSessionId: null,
  challengeId: null,
  challengeDate: null,
  currentPosition: 1,
  totalScreenshots: 10,
  currentScreenshot: null,
  currentScreenshotData: null,
  positionStates: {} as Record<number, PositionState>,
  secondChancePrompt: null,
  screenshotsFound: 0,
  roundStartedAt: null,
  isSubmittingGuess: false,
  roundError: null as RoundError | null,
  totalScore: 0,
  correctAnswers: 0,
  guessResults: [],
  positionAttempts: {} as Record<number, GuessAttempt[]>,
  personalBests: {
    highestScore: 0,
    bestPercentile: 100,
    longestStreak: 0,
    currentStreak: 0,
    lastPlayedDate: null,
  },
  gamePhase: 'idle' as GamePhase,
  isLoading: false,
  lastResult: null,
  isSessionCompleted: false,
  showCompletionChoice: false,
  pendingCompletionChoice: false,
}

export const useGameStore = create<GameState>()(
  devtools(
    persist(
      (set, get) => ({
        ...initialState,

        setSessionId: (id, tierSessionId) => set({ sessionId: id, tierSessionId }),

        setChallengeId: (id, date) => set({
          challengeId: id,
          challengeDate: date
        }),

        setScreenshot: (screenshot, position, total) => set({
          currentScreenshot: screenshot,
          currentPosition: position,
          totalScreenshots: total,
        }),

        setScreenshotData: (data) => set((state) => {
          const now = Date.now()
          const prevPos = state.currentScreenshotData?.position
          let positionStates = state.positionStates

          if (prevPos != null && state.roundStartedAt != null) {
            const segment = Math.max(0, now - state.roundStartedAt)
            const prevState = positionStates[prevPos]
            if (prevState) {
              positionStates = {
                ...positionStates,
                [prevPos]: {
                  ...prevState,
                  timeSpentMs: (prevState.timeSpentMs ?? 0) + segment,
                },
              }
            }
          }

          if (data.letterReveal) {
            positionStates = {
              ...positionStates,
              [data.position]: {
                ...(positionStates[data.position] ?? {
                  position: data.position,
                  status: 'in_progress',
                  isCorrect: false,
                }),
                letterReveal: data.letterReveal,
              },
            }
          }

          const serverTimeSpentMs = data.timeSpentMs ?? 0
          const target = positionStates[data.position]
          if (serverTimeSpentMs > (target?.timeSpentMs ?? 0)) {
            positionStates = {
              ...positionStates,
              [data.position]: {
                ...(target ?? {
                  position: data.position,
                  status: 'in_progress',
                  isCorrect: false,
                }),
                timeSpentMs: serverTimeSpentMs,
              },
            }
          }

          return {
            currentScreenshotData: data,
            currentPosition: data.position,
            roundStartedAt: now,
            roundError: null,
            positionStates,
          }
        }),

        setScreenshotsFound: (count) => set({ screenshotsFound: count }),

        setRoundStartedAt: (timestamp) => set({ roundStartedAt: timestamp }),

        commitActiveTime: () => set((state) => {
          const position = state.currentScreenshotData?.position
          const current = position == null ? undefined : state.positionStates[position]
          if (position == null || state.roundStartedAt == null || current?.status !== 'in_progress') return state
          const now = Date.now()
          return {
            roundStartedAt: now,
            positionStates: {
              ...state.positionStates,
              [position]: {
                ...current,
                timeSpentMs: (current.timeSpentMs ?? 0) + Math.max(0, now - state.roundStartedAt),
              },
            },
          }
        }),

        setSubmittingGuess: (submitting) => set({ isSubmittingGuess: submitting }),
        setRoundError: (error) => set({ roundError: error }),

        setGamePhase: (phase) => set({ gamePhase: phase }),
        setIsSessionCompleted: (completed) => set({ isSessionCompleted: completed }),
        setShowCompletionChoice: (value) => set({ showCompletionChoice: value }),
        setPendingCompletionChoice: (value) => set({ pendingCompletionChoice: value }),

        setLoading: (loading) => set({ isLoading: loading }),

        addGuessResult: (result) => set((state) => ({
          guessResults: [...state.guessResults, result],
          lastResult: result,
        })),

        recordAttempt: (position, attempt) => set((state) => ({
          positionAttempts: {
            ...state.positionAttempts,
            [position]: [...(state.positionAttempts[position] ?? []), attempt],
          },
        })),

        updateScore: (totalScore) => set({ totalScore }),

        incrementCorrectAnswers: () => set((state) => ({
          correctAnswers: state.correctAnswers + 1,
        })),

        updatePersonalBests: (score, percentile) => {
          const state = get()
          const today = utcDateString()
          const lastPlayed = state.personalBests.lastPlayedDate

          let newStreak = state.personalBests.currentStreak
          if (lastPlayed) {
            const yesterday = shiftUtcDate(today, -1)
            if (lastPlayed === yesterday) {
              newStreak += 1
            } else if (lastPlayed !== today) {
              newStreak = 1
            }
          } else {
            newStreak = 1
          }

          set((state) => ({
            personalBests: {
              highestScore: Math.max(state.personalBests.highestScore, score),
              bestPercentile: percentile !== undefined
                ? Math.min(state.personalBests.bestPercentile, percentile)
                : state.personalBests.bestPercentile,
              longestStreak: Math.max(state.personalBests.longestStreak, newStreak),
              currentStreak: newStreak,
              lastPlayedDate: today,
            },
          }))
        },

        restoreSessionState: (data) => {
          const { challengeId, correctPositions, currentPosition: backendPosition, totalScreenshots, screenshotsFound, totalScore } = data

          const { positionStates, currentPosition, challengeId: persistedChallengeId } = get()
          const { states, position: restoredPosition } = restorePositionStates({
            existingStates: positionStates,
            isSameChallenge: persistedChallengeId === challengeId,
            persistedPosition: currentPosition,
            backendPosition,
            correctPositions,
            totalScreenshots,
          })

          set({
            challengeId,
            positionStates: states,
            currentPosition: restoredPosition,
            totalScreenshots,
            screenshotsFound,
            correctAnswers: screenshotsFound,
            totalScore,
            currentScreenshotData: null,
            roundStartedAt: null,
            roundError: null,
          })
        },

        initializePositionStates: (total) => {
          const states: Record<number, PositionState> = {}
          for (let i = 1; i <= total; i++) {
            states[i] = {
              position: i,
              status: i === 1 ? 'in_progress' : 'not_visited',
              isCorrect: false,
            }
          }
          set({
            positionStates: states,
            currentPosition: 1,
            currentScreenshotData: null,
            roundStartedAt: null,
            roundError: null,
            isSessionCompleted: false,
          })
        },

        updatePositionState: (position, updates) => {
          set((state) => ({
            positionStates: {
              ...state.positionStates,
              [position]: {
                ...state.positionStates[position],
                ...updates,
              },
            },
          }))
        },

        findNextOpen: (fromPosition) => {
          const { positionStates, totalScreenshots } = get()
          return findNextOpenPosition(positionStates, fromPosition, totalScreenshots)
        },

        hasOpenPositions: () => {
          const { positionStates, totalScreenshots } = get()
          return hasOpenPosition(positionStates, totalScreenshots)
        },

        resyncSession: () => {
          get().commitActiveTime()
          set({
            gamePhase: 'idle',
            currentScreenshotData: null,
            roundStartedAt: null,
            roundError: null,
            lastResult: null,
            secondChancePrompt: null,
            pendingCompletionChoice: false,
            showCompletionChoice: false,
          })
        },

        canNavigateTo: (position) => {
          const { positionStates, currentPosition } = get()
          const state = positionStates[position]
          if (!state) return false
          if (position === currentPosition) return false
          return state.status === 'skipped' ||
            state.status === 'in_progress' ||
            state.status === 'not_visited' ||
            state.status === 'correct'
        },

        skipToNextPosition: () => {
          const { currentPosition, positionStates, roundStartedAt, isSubmittingGuess } = get()
          const nextPos = get().findNextOpen(currentPosition)
          if (nextPos === null || isSubmittingGuess) return null

          set({
            currentPosition: nextPos,
            lastResult: null,
            roundStartedAt: null,
            roundError: null,
            positionStates: enterPosition(
              leavePosition(positionStates, currentPosition, roundStartedAt, Date.now()),
              nextPos
            ),
          })
          return nextPos
        },

        timeOutCurrentPosition: () => {
          const { currentPosition, positionStates, roundStartedAt, totalScreenshots } = get()
          const currentState = positionStates[currentPosition]

          if (!currentState || currentState.status !== 'in_progress') {
            return currentPosition
          }

          const states: Record<number, PositionState> = {
            ...leavePosition(positionStates, currentPosition, roundStartedAt, Date.now()),
          }
          states[currentPosition] = { ...states[currentPosition]!, status: 'timed_out' }
          const nextPos = findNextOpenPosition(states, currentPosition, totalScreenshots)

          set({
            currentPosition: nextPos ?? currentPosition,
            positionStates: nextPos === null ? states : enterPosition(states, nextPos),
            roundStartedAt: null,
            lastResult: null,
            secondChancePrompt: null,
          })
          return nextPos
        },

        expireCurrentPosition: async () => {
          if (get().timeOutCurrentPosition() !== null) return
          try {
            await get().endGameAction()
          } catch {
            set({ roundError: 'end' })
          }
        },

        navigateToPosition: (position) => {
          const { positionStates, currentPosition, roundStartedAt, isSubmittingGuess } = get()
          const target = positionStates[position]

          if (!target || target.status === 'timed_out' || isSubmittingGuess) return
          if (position === currentPosition) {
            set({ lastResult: null, positionStates: enterPosition(positionStates, position) })
            return
          }

          set({
            currentPosition: position,
            lastResult: null,
            roundStartedAt: null,
            roundError: null,
            positionStates: enterPosition(
              leavePosition(positionStates, currentPosition, roundStartedAt, Date.now()),
              position
            ),
          })
        },

        nextRound: () => {
          const { currentPosition, totalScreenshots } = get()
          if (currentPosition < totalScreenshots) {
            set({
              currentPosition: currentPosition + 1,
              lastResult: null,
            })
          } else {
            set({ gamePhase: 'challenge_complete' })
          }
        },

        resetGame: () => set({ ...initialState, _hasHydrated: true }),

        resetGameSession: () => {
          const { personalBests } = get()
          set({
            ...initialState,
            _hasHydrated: true,
            personalBests,
          })
        },

        setHasHydrated: (hydrated) => set({ _hasHydrated: hydrated }),

        hasVisitedAllPositions: () => {
          const { positionStates, totalScreenshots } = get()
          for (let i = 1; i <= totalScreenshots; i++) {
            const state = positionStates[i]
            if (!state || state.status === 'not_visited') {
              return false
            }
          }
          return true
        },

        hasSkippedPositions: () => {
          const { positionStates, totalScreenshots } = get()
          for (let i = 1; i <= totalScreenshots; i++) {
            const state = positionStates[i]
            if (state?.status === 'skipped') {
              return true
            }
          }
          return false
        },

        findFirstSkipped: () => {
          const { positionStates, totalScreenshots } = get()
          for (let i = 1; i <= totalScreenshots; i++) {
            const state = positionStates[i]
            if (state?.status === 'skipped') {
              return i
            }
          }
          return null
        },

        markIncorrectGuess: (position) => {
          set((state) => ({
            positionStates: {
              ...state.positionStates,
              [position]: {
                ...state.positionStates[position],
                hasIncorrectGuess: true,
              },
            },
          }))
        },

        setLetterRevealState: (position, letterReveal) => {
          set((state) => ({
            positionStates: {
              ...state.positionStates,
              [position]: {
                ...state.positionStates[position],
                letterReveal,
              },
            },
          }))
        },

        showSecondChancePrompt: (position) => {
          set({ secondChancePrompt: { position } })
        },

        dismissSecondChancePrompt: () => {
          set({ secondChancePrompt: null })
        },

        markSecondChanceActivated: (position) => {
          set((state) => ({
            secondChancePrompt: null,
            positionStates: {
              ...state.positionStates,
              [position]: {
                ...state.positionStates[position],
                secondChanceActivated: true,
              },
            },
          }))
        },

        endGameAction: async () => {
          const { sessionId, updateScore, setScreenshotsFound, setGamePhase, setIsSessionCompleted, guessResults, positionAttempts } = get()
          if (!sessionId) {
            const error = new Error('No active game session')
            console.error('Failed to end game:', error)
            throw error
          }

          set({ roundError: null })

          try {
            const result = await retryWhileBusy(() => gameApi.endGame(sessionId))
            updateScore(result.totalScore)
            setScreenshotsFound(result.screenshotsFound)
            setIsSessionCompleted(true)

            if (result.unfoundGames && result.unfoundGames.length > 0) {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Backend response shape varies
              const unfoundResults: GuessResult[] = result.unfoundGames.map((unfound: any) => {
                const attempts = positionAttempts[unfound.position] ?? []
                const lastWrong = attempts.length > 0 ? attempts[attempts.length - 1].guess : null
                return {
                  position: unfound.position,
                  isCorrect: false,
                  correctGame: unfound.game,
                  userGuess: lastWrong,
                  timeTakenMs: 0,
                  scoreEarned: 0,
                  screenshot: unfound.screenshot,
                  attempts,
                }
              })

              const listed = new Set(guessResults.map((result) => result.position))
              const missing = unfoundResults.filter((result) => !listed.has(result.position))
              const allResults = [...guessResults, ...missing].sort((a, b) => a.position - b.position)
              set({ guessResults: allResults })
            }

            setGamePhase('challenge_complete')
          } catch (err) {
            if (gameErrorKind(err) === 'finished') {
              setIsSessionCompleted(true)
              setGamePhase('challenge_complete')
              return
            }
            console.error('Failed to end game:', err)
            throw err
          }
        },
      }),
      {
        name: 'game-session',
        partialize: (state) => ({
          sessionId: state.sessionId,
          tierSessionId: state.tierSessionId,
          challengeId: state.challengeId,
          challengeDate: state.challengeDate,
          totalScore: state.totalScore,
          positionStates: Object.fromEntries(
            Object.entries(state.positionStates).map(([key, value]) => [
              key,
              { ...value, proximityHint: undefined },
            ])
          ),
          currentPosition: state.currentPosition,
          screenshotsFound: state.screenshotsFound,
          guessResults: state.guessResults,
          positionAttempts: state.positionAttempts,
          personalBests: state.personalBests,
        }),
        onRehydrateStorage: () => (state) => {
          state?.setHasHydrated(true)
        },
      }
    ),
    { name: 'GameStore' }
  )
)

if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __gameStore?: typeof useGameStore }).__gameStore =
    useGameStore
}
