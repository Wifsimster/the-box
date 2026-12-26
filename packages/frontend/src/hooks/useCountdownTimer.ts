import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGameStore } from '@/stores/gameStore'
import { toast } from '@/lib/toast'
import {
  computeRemainingMs,
  remainingSeconds as toSeconds,
  remainingFraction,
  getTimerPhase,
  DEFAULT_TIME_LIMIT_SECONDS,
  type TimerPhase,
} from '@/lib/countdown'

const TICK_MS = 250
const COMMIT_MS = 5000

export interface CountdownState {
  seconds: number
  limitSeconds: number
  phase: TimerPhase
  isExpired: boolean
  fraction: number
  isActive: boolean
}

export function useCountdownTimer(): CountdownState {
  const roundStartedAt = useGameStore((s) => s.roundStartedAt)
  const gamePhase = useGameStore((s) => s.gamePhase)
  const currentPosition = useGameStore((s) => s.currentPosition)
  const screenshotPosition = useGameStore((s) => s.currentScreenshotData?.position)
  const limitSeconds = useGameStore(
    (s) => s.currentScreenshotData?.timeLimitSeconds ?? DEFAULT_TIME_LIMIT_SECONDS
  )
  const timeSpentMs = useGameStore(
    (s) => s.positionStates[s.currentPosition]?.timeSpentMs ?? 0
  )

  const isActive =
    gamePhase === 'playing' &&
    roundStartedAt != null &&
    screenshotPosition === currentPosition

  const limitMs = limitSeconds * 1000

  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!isActive) return
    const id = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(id)
  }, [roundStartedAt, limitMs, isActive])

  const remainingMs = computeRemainingMs(now, roundStartedAt, limitMs, timeSpentMs)
  const seconds = toSeconds(remainingMs)

  return {
    seconds,
    limitSeconds,
    phase: getTimerPhase(seconds),
    isExpired: isActive && remainingMs <= 0,
    fraction: remainingFraction(remainingMs, limitMs),
    isActive,
  }
}

export function useRoundTimer(): CountdownState {
  const state = useCountdownTimer()
  const { t } = useTranslation()
  const isSubmittingGuess = useGameStore((s) => s.isSubmittingGuess)

  useEffect(() => {
    if (!state.isExpired || isSubmittingGuess) return

    const store = useGameStore.getState()
    if (store.positionStates[store.currentPosition]?.status !== 'in_progress') return

    toast.error(t('game.timeUp'))
    void store.expireCurrentPosition()
  }, [state.isExpired, isSubmittingGuess, t])

  useEffect(() => {
    const commit = () => useGameStore.getState().commitActiveTime()
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') commit()
    }
    const id = setInterval(commit, COMMIT_MS)
    window.addEventListener('pagehide', commit)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      clearInterval(id)
      window.removeEventListener('pagehide', commit)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      commit()
    }
  }, [])

  return state
}
