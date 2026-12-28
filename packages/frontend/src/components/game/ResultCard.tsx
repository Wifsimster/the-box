import { useState, useEffect, useCallback, useRef } from 'react'
import { useEffectEvent } from 'react'
import { m } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useGameStore } from '@/stores/gameStore'
import { toast } from '@/lib/toast'
import { CheckCircle, XCircle, ChevronRight, Target } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ResultGameInfo } from './ResultGameInfo'
import { ResultScoreDisplay } from './ResultScoreDisplay'

const AUTO_CLOSE_SECONDS = 5

function formatTime(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`
  }
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export function ResultCard() {
  const { t } = useTranslation()
  const {
    lastResult,
    currentPosition,
    totalScreenshots,
    setGamePhase,
    findNextOpen,
    endGameAction,
    navigateToPosition,
    positionStates,
    isSessionCompleted,
    showCompletionChoice,
    pendingCompletionChoice,
    setPendingCompletionChoice,
    setShowCompletionChoice,
  } = useGameStore()

  const [countdown, setCountdown] = useState(AUTO_CLOSE_SECONDS)

  const nextButtonRef = useRef<HTMLButtonElement>(null)

  const nextPosition = lastResult ? findNextOpen(currentPosition) : null
  const [isEnding, setIsEnding] = useState(false)

  const handleNext = useCallback(async () => {
    if (pendingCompletionChoice) {
      setPendingCompletionChoice(false)
      setGamePhase('playing')
      setShowCompletionChoice(true)
      return
    }
    if (nextPosition) {
      navigateToPosition(nextPosition)
      setGamePhase('playing')
      return
    }
    if (isSessionCompleted) {
      setGamePhase('challenge_complete')
      return
    }
    if (isEnding) return
    setIsEnding(true)
    try {
      await endGameAction()
    } catch {
      toast.error(t('game.endGame.error'))
    } finally {
      setIsEnding(false)
    }
  }, [
    nextPosition,
    navigateToPosition,
    setGamePhase,
    isSessionCompleted,
    isEnding,
    endGameAction,
    t,
    pendingCompletionChoice,
    setPendingCompletionChoice,
    setShowCompletionChoice,
  ])

  const onAutoAdvance = useEffectEvent(() => {
    if (showCompletionChoice) return
    const shouldAutoNavigate = nextPosition !== null || !isSessionCompleted
    if (shouldAutoNavigate) {
      void handleNext()
    }
  })

  useEffect(() => {
    if (!lastResult) return

    if (showCompletionChoice) return

    const shouldAutoClose = nextPosition !== null || !isSessionCompleted

    if (!shouldAutoClose) return

    let remaining = AUTO_CLOSE_SECONDS
    const timer = setInterval(() => {
      remaining -= 1
      setCountdown(Math.max(remaining, 0))
      if (remaining <= 0) {
        clearInterval(timer)
        onAutoAdvance()
      }
    }, 1000)

    return () => clearInterval(timer)
  }, [lastResult, nextPosition, isSessionCompleted, showCompletionChoice])

  const onEnterKey = useEffectEvent(() => {
    void handleNext()
  })

  useEffect(() => {
    if (!lastResult) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        onEnterKey()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [lastResult])

  useEffect(() => {
    if (lastResult) nextButtonRef.current?.focus({ preventScroll: true })
  }, [lastResult])

  if (!lastResult) return null

  const { isCorrect, correctGame, scoreEarned, timeTakenMs, userGuess, scoreBreakdown, matchPrecision } = lastResult
  const timeTakenSeconds = Math.round(timeTakenMs / 1000)

  const hasSkippedPositions = Object.values(positionStates).some(
    (state) => state.status === 'skipped'
  )

  const timeDisplay = formatTime(timeTakenSeconds)

  const getButtonText = () => {
    if (pendingCompletionChoice) {
      return t('game.continue', 'Continue')
    }
    if (isSessionCompleted || nextPosition === null) {
      return t('game.viewResults')
    }
    if (hasSkippedPositions && nextPosition && nextPosition < currentPosition) {
      return t('game.navigation.reviewSkipped', 'Review Skipped')
    }
    return t('game.nextRound')
  }

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-40 flex overflow-y-auto overscroll-contain bg-background/95 px-4 py-6"
    >
      <m.div
        role="dialog"
        aria-label={t('game.resultDialogLabel', 'Round result')}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="relative m-auto max-w-sm w-full"
      >
        <div role="status" aria-live="polite" className="sr-only">
          {t('game.resultAnnounce', {
            outcome: isCorrect
              ? matchPrecision === 'partial'
                ? t('game.partialMatch')
                : t('game.correct')
              : t('game.incorrect'),
            answer: correctGame?.name ?? '',
            score: scoreEarned,
            defaultValue: `${
              isCorrect ? t('game.correct') : t('game.incorrect')
            } ${correctGame?.name ?? ''} +${scoreEarned}`,
          })}
        </div>
        <Card className="p-(--card-padding)">
          <div className="mb-4 flex items-center justify-between gap-3 text-sm">
            <p
              className={cn(
                'inline-flex items-center gap-2 font-semibold',
                !isCorrect
                  ? 'text-foreground'
                  : matchPrecision === 'partial'
                    ? 'text-score-mid'
                    : 'text-success',
              )}
            >
            {isCorrect ? (
              matchPrecision === 'partial' ? (
                <>
                  <Target className="size-5" aria-hidden="true" />
                  {t('game.partialMatch')}
                </>
              ) : (
                <>
                  <CheckCircle className="size-5" aria-hidden="true" />
                  {t('game.correct')}
                </>
              )
            ) : (
              <>
                <XCircle className="size-5 text-error" aria-hidden="true" />
                {t('game.incorrect')}
              </>
            )}
            </p>
            <p className="shrink-0 tabular-nums text-muted-foreground">
              {t('game.round')} {lastResult.position} / {totalScreenshots}
            </p>
          </div>

        <ResultGameInfo game={correctGame} isCorrect={isCorrect} userGuess={userGuess} />

        <ResultScoreDisplay
          isCorrect={isCorrect}
          scoreEarned={scoreEarned}
          timeTakenSeconds={timeTakenSeconds}
          timeDisplay={timeDisplay}
          scoreBreakdown={scoreBreakdown}
          matchPrecision={matchPrecision}
        />

        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="flex flex-col items-center gap-2"
        >
          <Button
            ref={nextButtonRef}
            size="lg"
            onClick={() => void handleNext()}
            disabled={isEnding}
            aria-busy={isEnding}
            className="w-full gap-2"
          >
            {(nextPosition !== null || !isSessionCompleted) ? (
              <>
                {getButtonText()}
                <span className="tabular-nums" aria-hidden="true">({countdown}s)</span>
              </>
            ) : getButtonText()}
            <ChevronRight className="size-5" aria-hidden="true" />
          </Button>
          <span className="hidden pointer-fine:inline text-xs text-muted-foreground">
            {t('game.pressEnterToContinue', 'Press Enter to continue')}
          </span>
        </m.div>
        </Card>
      </m.div>
    </m.div>
  )
}
