import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { PositionState, PositionStatus } from '@the-box/types'
import {
  enterPosition,
  findNextOpenPosition,
  hasOpenPosition,
  leavePosition,
  restorePositionStates,
} from './positionStates'

function statesOf(...statuses: PositionStatus[]): Record<number, PositionState> {
  return Object.fromEntries(
    statuses.map((status, i) => [i + 1, { position: i + 1, status, isCorrect: status === 'correct' }]),
  )
}

describe('leaving and entering a position', () => {
  it('keeps a left capture playable and stores the time already spent', () => {
    const states = statesOf('correct', 'in_progress', 'not_visited')
    states[2] = { ...states[2]!, timeSpentMs: 4000 }
    const left = enterPosition(leavePosition(states, 2, 1000, 6000), 3)
    assert.equal(left[2]!.status, 'skipped')
    assert.equal(left[2]!.timeSpentMs, 9000)
    assert.equal(left[3]!.status, 'in_progress')
    assert.equal(findNextOpenPosition(left, 3, 3), 2)
  })

  it('charges nothing when the round had not started', () => {
    assert.equal(leavePosition(statesOf('in_progress'), 1, null, 6000)[1]!.timeSpentMs, 0)
  })

  it('never reopens a closed capture', () => {
    const states = statesOf('correct', 'timed_out')
    assert.equal(enterPosition(states, 1)[1]!.status, 'correct')
    assert.equal(enterPosition(states, 2)[2]!.status, 'timed_out')
  })
})

describe('open positions', () => {
  it('returns null once every other capture is solved or timed out', () => {
    const states = statesOf('correct', 'timed_out', 'in_progress')
    assert.equal(findNextOpenPosition(states, 3, 3), null)
    assert.equal(hasOpenPosition(states, 3), true)
    assert.equal(hasOpenPosition(statesOf('correct', 'timed_out'), 2), false)
  })
})

describe('restorePositionStates', () => {
  const base = {
    existingStates: {},
    isSameChallenge: true,
    persistedPosition: 1,
    backendPosition: 1,
    correctPositions: [] as number[],
    totalScreenshots: 4,
  }

  it('keeps the spent time, flags and timed out captures after a refresh', () => {
    const existingStates = statesOf('timed_out', 'in_progress', 'not_visited', 'not_visited')
    existingStates[2] = {
      ...existingStates[2]!,
      timeSpentMs: 43000,
      hasIncorrectGuess: true,
      secondChanceActivated: true,
    }
    const { states, position } = restorePositionStates({ ...base, existingStates, persistedPosition: 2 })
    assert.equal(position, 2)
    assert.equal(states[1]!.status, 'timed_out')
    assert.deepEqual(states[2], { ...existingStates[2], status: 'in_progress' })
  })

  it('moves off a capture that timed out just before the refresh', () => {
    const existingStates = statesOf('timed_out', 'not_visited', 'not_visited', 'not_visited')
    const { states, position } = restorePositionStates({ ...base, existingStates })
    assert.equal(position, 2)
    assert.equal(states[1]!.status, 'timed_out')
  })

  it('ignores the states of another challenge', () => {
    const existingStates = statesOf('timed_out', 'timed_out', 'timed_out', 'timed_out')
    const { states, position } = restorePositionStates({
      ...base,
      existingStates,
      isSameChallenge: false,
      persistedPosition: 4,
      backendPosition: 2,
      correctPositions: [1],
    })
    assert.equal(position, 2)
    assert.deepEqual(Object.values(states).map((s) => s.status), ['correct', 'in_progress', 'not_visited', 'not_visited'])
  })

  it('uses the server position when this device has no state', () => {
    assert.equal(restorePositionStates({ ...base, backendPosition: 3, correctPositions: [1, 2] }).position, 3)
  })

  it('leaves everything closed when nothing is left to play', () => {
    const existingStates = statesOf('timed_out', 'timed_out', 'correct', 'timed_out')
    const { states } = restorePositionStates({ ...base, existingStates, correctPositions: [3] })
    assert.equal(hasOpenPosition(states, 4), false)
  })
})
