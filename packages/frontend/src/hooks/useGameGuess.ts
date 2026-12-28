import { useCallback } from 'react'
import type { Game } from '@the-box/types'
import { useGameStore } from '@/stores/gameStore'
import { useAchievementStore } from '@/stores/achievementStore'
import { useDailyLoginStore } from '@/stores/dailyLoginStore'
import type {
  GuessSubmissionRequest,
  GuessSubmissionService,
} from '@/services/guessSubmissionService'
import { gameApi } from '@/lib/api/game'
import { gameErrorKind, retryWhileBusy } from '@/lib/gameErrors'
import {
  getErrorMessageKey,
  AuthenticationError,
  NotFoundError,
  logError,
} from '@/lib/errors'

function failure(error?: string) {
  return { success: false as const, isCorrect: false, scoreEarned: 0, error }
}

async function submitWithRecovery(
  service: GuessSubmissionService,
  request: GuessSubmissionRequest,
  sessionId: string | null,
) {
  try {
    return await retryWhileBusy(() => service.submitGuess(request))
  } catch (error) {
    if (gameErrorKind(error) !== 'round-not-started' || !sessionId) throw error
    await gameApi.getScreenshot(sessionId, request.position)
    return retryWhileBusy(() => service.submitGuess(request))
  }
}

async function recoverFromError(error: unknown, position: number): Promise<string | undefined> {
  const store = useGameStore.getState()
  switch (gameErrorKind(error)) {
    case 'finished':
      store.setIsSessionCompleted(true)
      store.setGamePhase('challenge_complete')
      return undefined
    case 'out-of-sync':
    case 'round-not-started':
      store.resyncSession()
      return 'game.errors.resynced'
    case 'time-expired':
      if (store.currentPosition === position) await store.expireCurrentPosition()
      return 'game.timeUp'
    case 'busy':
      return 'game.errors.unexpected'
    default:
      return getErrorMessageKey(error)
  }
}

export function useGameGuess(submissionService: GuessSubmissionService) {
  const submitGuess = useCallback(
    async (game: Game | null, userInput: string) => {
      const start = useGameStore.getState()
      const position = start.currentPosition
      const tierSessionId = start.tierSessionId
      const screenshot = start.currentScreenshotData

      if (start.isSubmittingGuess) return failure()
      if (!tierSessionId || screenshot?.position !== position || start.roundStartedAt === null) {
        return failure('game.errors.sessionNotInitialized')
      }

      const roundTimeTakenMs =
        (start.positionStates[position]?.timeSpentMs ?? 0) +
        Math.max(0, Date.now() - start.roundStartedAt)
      const guess = game?.name || userInput

      start.setSubmittingGuess(true)
      try {
        const result = await submitWithRecovery(
          submissionService,
          {
            tierSessionId,
            screenshotId: screenshot.screenshotId,
            position,
            gameId: game?.id || null,
            guessText: userInput,
            roundTimeTakenMs,
          },
          start.sessionId,
        )

        if (result.newlyEarnedAchievements && result.newlyEarnedAchievements.length > 0) {
          const achievements = useAchievementStore.getState()
          achievements.addNotifications(result.newlyEarnedAchievements)
          achievements.fetchUserAchievements().catch(console.error)
        }

        const store = useGameStore.getState()
        if (store.tierSessionId !== tierSessionId) return failure()

        store.recordAttempt(position, { guess, isCorrect: result.isCorrect })
        store.setScreenshotsFound(result.screenshotsFound)
        store.updateScore(result.totalScore)

        if (result.isCorrect) {
          store.updatePositionState(position, {
            status: 'correct',
            isCorrect: true,
            proximityHint: undefined,
          })
          store.incrementCorrectAnswers()
        } else {
          store.updatePositionState(position, {
            isCorrect: false,
            hasIncorrectGuess: true,
            ...(result.proximityHint ? { proximityHint: result.proximityHint } : {}),
          })

          const inventory = useDailyLoginStore.getState().inventory
          const ownsSecondChance = (inventory?.powerups['second_chance'] ?? 0) > 0
          const alreadyActive = store.positionStates[position]?.secondChanceActivated === true
          if (ownsSecondChance && !alreadyActive) {
            store.showSecondChancePrompt(position)
          }
        }

        if (result.isCorrect && result.correctGame) {
          store.addGuessResult({
            position,
            isCorrect: true,
            correctGame: result.correctGame,
            userGuess: guess,
            timeTakenMs: roundTimeTakenMs,
            scoreEarned: result.scoreEarned,
            letterPenalty: result.letterPenalty,
            wrongGuessPenalty: result.wrongGuessPenalty,
            streakBonus: result.streakBonus,
            streak: result.streak,
            matchPrecision: result.matchPrecision,
            scoreBreakdown: result.scoreBreakdown,
            attempts: useGameStore.getState().positionAttempts[position] ?? [],
          })
        }

        if (result.isCompleted) {
          store.setIsSessionCompleted(true)
          store.setGamePhase('challenge_complete')
        } else if (result.isCorrect) {
          store.setPendingCompletionChoice(
            store.hasVisitedAllPositions() && store.hasSkippedPositions()
          )
          store.setGamePhase('result')
        }

        return {
          success: true as const,
          isCorrect: result.isCorrect,
          scoreEarned: result.scoreEarned,
          totalScore: result.totalScore,
          screenshotsFound: result.screenshotsFound,
          nextPosition: result.nextPosition,
          isCompleted: result.isCompleted,
          completionReason: result.completionReason,
          shouldAdvance: result.isCorrect,
        }
      } catch (error) {
        logError(error, 'useGameGuess')

        if (error instanceof AuthenticationError) {
          console.warn('Authentication required for guess submission')
        } else if (error instanceof NotFoundError) {
          console.warn('Session or screenshot not found')
        }

        if (useGameStore.getState().tierSessionId !== tierSessionId) return failure()
        return failure(await recoverFromError(error, position))
      } finally {
        useGameStore.getState().setSubmittingGuess(false)
      }
    },
    [submissionService]
  )

  return {
    submitGuess,
  }
}
