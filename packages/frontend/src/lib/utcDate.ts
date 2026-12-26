export function utcDateString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10)
}

export function shiftUtcDate(dateStr: string, days: number): string {
  const date = new Date(`${dateStr}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return utcDateString(date)
}

export function utcTodayAsLocalDate(now: Date = new Date()): Date {
  return new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
}

export function formatUtcDate(
  dateStr: string,
  locale: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  },
): string {
  return new Date(dateStr).toLocaleDateString(locale, { ...options, timeZone: 'UTC' })
}

export function computeDayStreak(playedDates: ReadonlySet<string>, today: string): number {
  let cursor = playedDates.has(today) ? today : shiftUtcDate(today, -1)
  let count = 0
  while (playedDates.has(cursor)) {
    count += 1
    cursor = shiftUtcDate(cursor, -1)
  }
  return count
}
