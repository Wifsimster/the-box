import type { GuessScoreItems } from '@the-box/types'
import type { MatchPrecision } from './fuzzy-match.service.js'

export const BASE_SCORE = 100

export const MAX_SCREENSHOT_SCORE = 200

export const PARTIAL_MATCH_FACTOR = 0.5

export const LEGACY_PARTIAL_MATCH_FACTOR = 0.4

export const WRONG_GUESS_PENALTY = 10

const FULL_SPEED_MS = 3_000
const SLOWEST_SPEED_MS = 45_000

export const SECOND_CHANCE_FLOOR = 70

export const STREAK_BONUS_TIERS: ReadonlyArray<{ streak: number; bonus: number }> = [
  { streak: 3, bonus: 25 },
  { streak: 5, bonus: 50 },
  { streak: 10, bonus: 100 },
]

export interface StreakBonusInputs {
  position: number
  firstTry: boolean
  firstTrySolvedPositions: ReadonlyArray<number>
}

export interface StreakBonusResult {
  streak: number
  streakBonus: number
}

export function calculateStreakBonus(inputs: StreakBonusInputs): StreakBonusResult {
  if (!inputs.firstTry) return { streak: 0, streakBonus: 0 }

  const solved = new Set(inputs.firstTrySolvedPositions)
  let streak = 1
  while (solved.has(inputs.position - streak)) streak++

  const tier = STREAK_BONUS_TIERS.find((t) => t.streak === streak)
  return { streak, streakBonus: tier?.bonus ?? 0 }
}

function legacySpeedPoints(timeTakenMs: number): number {
  if (timeTakenMs < 3_000) return 200
  if (timeTakenMs < 5_000) return 175
  if (timeTakenMs < 10_000) return 150
  if (timeTakenMs < 20_000) return 125
  return 100
}

export function calculateSpeedPoints(timeTakenMs: number): number {
  const progress =
    (timeTakenMs - FULL_SPEED_MS) / (SLOWEST_SPEED_MS - FULL_SPEED_MS)
  const clamped = Math.min(1, Math.max(0, progress))
  return Math.round(MAX_SCREENSHOT_SCORE - (MAX_SCREENSHOT_SCORE - BASE_SCORE) * clamped)
}

export interface GuessScoreInputs {
  precision: MatchPrecision
  effectiveTimeTakenMs: number
  letterPenaltyPct: number
  secondChanceActive: boolean
  streakBonus?: number
  wrongGuesses?: number
  scoringVersion: number
}

export interface GuessScoreBreakdown {
  scoreEarned: number
  letterPenalty: number
  secondChanceFloorBoost: number | undefined
  streakBonus: number
  items: GuessScoreItems | undefined
}

export function calculateGuessScore(inputs: GuessScoreInputs): GuessScoreBreakdown {
  const { precision, effectiveTimeTakenMs, letterPenaltyPct, secondChanceActive } = inputs

  if (precision === 'none') {
    return {
      scoreEarned: 0,
      letterPenalty: 0,
      secondChanceFloorBoost: undefined,
      streakBonus: 0,
      items: undefined,
    }
  }

  const legacy = inputs.scoringVersion < 2
  const streakBonus = inputs.streakBonus ?? 0
  const speedPoints = legacy
    ? legacySpeedPoints(effectiveTimeTakenMs)
    : calculateSpeedPoints(effectiveTimeTakenMs)

  let score = speedPoints
  if (precision === 'partial') {
    score = Math.round(score * (legacy ? LEGACY_PARTIAL_MATCH_FACTOR : PARTIAL_MATCH_FACTOR))
  }
  const partialPenalty = speedPoints - score

  const letterPenalty = Math.round((score * letterPenaltyPct) / 100)
  score -= letterPenalty

  const wrongGuessPenalty = legacy
    ? 0
    : Math.min(score, (inputs.wrongGuesses ?? 0) * WRONG_GUESS_PENALTY)
  score -= wrongGuessPenalty

  const secondChanceBoost = secondChanceActive ? Math.max(0, SECOND_CHANCE_FLOOR - score) : 0
  score += secondChanceBoost

  return {
    scoreEarned: score + streakBonus,
    letterPenalty,
    secondChanceFloorBoost: secondChanceBoost || undefined,
    streakBonus,
    items: {
      speedPoints,
      partialPenalty,
      letterPenalty,
      wrongGuessPenalty,
      secondChanceBoost,
      streakBonus,
    },
  }
}

export function reconstructLegacyBreakdown(guess: {
  timeTakenMs: number
  scoreEarned: number
  letterPenalty: number
  streakBonus: number
}): GuessScoreItems | undefined {
  const speedPoints = legacySpeedPoints(guess.timeTakenMs)
  const beforeLetters = guess.scoreEarned - guess.streakBonus + guess.letterPenalty
  const partialPoints = Math.round(speedPoints * LEGACY_PARTIAL_MATCH_FACTOR)
  if (beforeLetters !== speedPoints && beforeLetters !== partialPoints) return undefined

  return {
    speedPoints,
    partialPenalty: speedPoints - beforeLetters,
    letterPenalty: guess.letterPenalty,
    wrongGuessPenalty: 0,
    secondChanceBoost: 0,
    streakBonus: guess.streakBonus,
  }
}
