export const RAWG_PAGE_SIZE = 40

export function resumePosition(gamesProcessed: number): { page: number; offset: number } {
  const processed = Math.max(0, gamesProcessed)
  return {
    page: Math.floor(processed / RAWG_PAGE_SIZE) + 1,
    offset: processed % RAWG_PAGE_SIZE,
  }
}
