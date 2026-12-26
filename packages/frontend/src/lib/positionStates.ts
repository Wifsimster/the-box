import type { PositionState, PositionStatus } from '@/types'
import { pickRestorePosition } from './restorePosition'

type PositionStates = Record<number, PositionState>

export function isOpenStatus(status: PositionStatus | undefined): boolean {
  return status !== 'correct' && status !== 'timed_out'
}

export function findNextOpenPosition(
  states: PositionStates,
  fromPosition: number,
  totalScreenshots: number,
): number | null {
  for (let offset = 1; offset < totalScreenshots; offset++) {
    const candidate = ((fromPosition - 1 + offset) % totalScreenshots) + 1
    if (isOpenStatus(states[candidate]?.status)) return candidate
  }
  return null
}

export function hasOpenPosition(states: PositionStates, totalScreenshots: number): boolean {
  for (let position = 1; position <= totalScreenshots; position++) {
    if (isOpenStatus(states[position]?.status)) return true
  }
  return false
}

export function leavePosition(
  states: PositionStates,
  position: number,
  roundStartedAt: number | null,
  now: number,
): PositionStates {
  const current = states[position]
  if (!current) return states
  const segment = roundStartedAt === null ? 0 : Math.max(0, now - roundStartedAt)
  return {
    ...states,
    [position]: {
      ...current,
      status: current.status === 'in_progress' ? 'skipped' : current.status,
      proximityHint: undefined,
      timeSpentMs: (current.timeSpentMs ?? 0) + segment,
    },
  }
}

export function enterPosition(states: PositionStates, position: number): PositionStates {
  const current = states[position]
  if (current && !isOpenStatus(current.status)) return states
  return {
    ...states,
    [position]: { ...current, position, status: 'in_progress', isCorrect: false },
  }
}

export interface RestoreInput {
  existingStates: PositionStates
  isSameChallenge: boolean
  persistedPosition: number
  backendPosition: number
  correctPositions: readonly number[]
  totalScreenshots: number
}

export function restorePositionStates({
  existingStates,
  isSameChallenge,
  persistedPosition,
  backendPosition,
  correctPositions,
  totalScreenshots,
}: RestoreInput): { states: PositionStates; position: number } {
  const known = isSameChallenge && Object.keys(existingStates).length > 0 ? existingStates : {}
  const solved = new Set(correctPositions)
  const states: PositionStates = {}

  for (let i = 1; i <= totalScreenshots; i++) {
    const previous = known[i]
    const isCorrect = solved.has(i)
    let status: PositionStatus
    if (isCorrect) {
      status = 'correct'
    } else if (previous && previous.status !== 'correct') {
      status = previous.status === 'in_progress' ? 'skipped' : previous.status
    } else {
      status = i <= backendPosition ? 'skipped' : 'not_visited'
    }
    states[i] = { ...previous, position: i, status, isCorrect }
  }

  const closed = new Set(
    Object.values(states)
      .filter((state) => !isOpenStatus(state.status))
      .map((state) => state.position),
  )
  const position = pickRestorePosition({
    persistedPosition,
    isSameChallenge: Object.keys(known).length > 0,
    backendPosition,
    correctPositions: closed,
    totalScreenshots,
  })

  return { states: enterPosition(states, position), position }
}
