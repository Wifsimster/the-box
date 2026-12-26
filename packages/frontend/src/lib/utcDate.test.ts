import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { computeDayStreak, formatUtcDate, shiftUtcDate, utcDateString, utcTodayAsLocalDate } from './utcDate'

describe('utcDate', () => {
  it('keeps the UTC day when the local day has already changed', () => {
    const justAfterParisMidnight = new Date('2026-12-26T00:30:00+01:00')
    assert.equal(utcDateString(justAfterParisMidnight), '2026-12-25')
    const local = utcTodayAsLocalDate(justAfterParisMidnight)
    assert.deepEqual([local.getFullYear(), local.getMonth(), local.getDate(), local.getHours()], [2026, 11, 25, 0])
  })

  it('shifts across month and year boundaries', () => {
    assert.equal(shiftUtcDate('2027-01-01', -1), '2026-12-31')
    assert.equal(shiftUtcDate('2028-02-28', 1), '2028-02-29')
  })

  it('formats the calendar day of the challenge, whatever the host time zone', () => {
    assert.equal(formatUtcDate('2026-12-25', 'en-US', { day: 'numeric' }), '25')
  })

  it('counts a streak that ends today or yesterday', () => {
    const played = new Set(['2026-12-25', '2026-12-24', '2026-12-22'])
    assert.equal(computeDayStreak(played, '2026-12-25'), 2)
    assert.equal(computeDayStreak(played, '2026-12-26'), 2)
    assert.equal(computeDayStreak(played, '2026-12-27'), 0)
    assert.equal(computeDayStreak(new Set(), '2026-12-25'), 0)
  })
})
