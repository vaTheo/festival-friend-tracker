import { describe, expect, test } from 'vitest'
import { EXTEND_WEEKS, initialRange, monthLabel, widenRange } from '@/features/calendar/range'

describe('calendar range', () => {
  test('starts 26 weeks before and ends 79 weeks after the week of today, on Mondays', () => {
    // Tuesday 1 June 2027; its week starts Monday 31 May.
    expect(initialRange('2027-06-01')).toEqual({ start: '2026-11-30', end: '2028-12-04' })
  })

  test('widens by whole weeks at either end', () => {
    const range = { start: '2026-11-30', end: '2028-12-04' }
    expect(EXTEND_WEEKS).toBe(26)
    expect(widenRange(range, 'start')).toEqual({ start: '2026-06-01', end: '2028-12-04' })
    expect(widenRange(range, 'end')).toEqual({ start: '2026-11-30', end: '2029-06-04' })
  })
})

describe('monthLabel', () => {
  test('names the month and year of the Thursday of the week', () => {
    expect(monthLabel('2027-05-31')).toBe('juin 2027')
    expect(monthLabel('2027-06-28')).toBe('juillet 2027')
    expect(monthLabel('2027-12-27')).toBe('décembre 2027')
    expect(monthLabel('2028-12-25')).toBe('décembre 2028')
    expect(monthLabel('2029-12-31')).toBe('janvier 2030')
  })
})
