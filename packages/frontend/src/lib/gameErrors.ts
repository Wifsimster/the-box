export type GameErrorKind =
  | 'finished'
  | 'busy'
  | 'round-not-started'
  | 'out-of-sync'
  | 'time-expired'
  | 'other'

const KINDS: Record<string, GameErrorKind> = {
  SESSION_ALREADY_COMPLETED: 'finished',
  CHALLENGE_ALREADY_COMPLETED: 'finished',
  SESSION_BUSY: 'busy',
  ROUND_NOT_STARTED: 'round-not-started',
  POSITION_ALREADY_SOLVED: 'out-of-sync',
  SCREENSHOT_POSITION_MISMATCH: 'out-of-sync',
  ROUND_TIME_EXPIRED: 'time-expired',
}

export function gameErrorCode(error: unknown): string | null {
  if (!error || typeof error !== 'object' || !('code' in error)) return null
  return typeof error.code === 'string' ? error.code : null
}

export function gameErrorKind(error: unknown): GameErrorKind {
  const code = gameErrorCode(error)
  return (code !== null ? KINDS[code] : undefined) ?? 'other'
}

const BUSY_DELAYS_MS = [300, 700, 1500]

export async function retryWhileBusy<T>(
  run: () => Promise<T>,
  delaysMs: readonly number[] = BUSY_DELAYS_MS,
): Promise<T> {
  try {
    return await run()
  } catch (error) {
    const [delayMs, ...rest] = delaysMs
    if (delayMs === undefined || gameErrorKind(error) !== 'busy') throw error
    await new Promise((resolve) => setTimeout(resolve, delayMs))
    return retryWhileBusy(run, rest)
  }
}
