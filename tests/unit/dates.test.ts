import { describe, expect, test } from 'vitest'
import {
  addDays,
  dayCount,
  displayToIso,
  formatDateRange,
  isoToDisplay,
  isValidIsoDate,
  startOfWeek,
  toIsoDate,
} from '@/domain/dates'

describe('dayCount (inclusive)', () => {
  test('counts both the first and the last day', () => {
    expect(dayCount('2027-06-18', '2027-06-21')).toBe(4)
    expect(dayCount('2027-06-18', '2027-06-18')).toBe(1)
  })

  test('crosses months, years and daylight-saving changes', () => {
    expect(dayCount('2027-06-28', '2027-07-03')).toBe(6)
    expect(dayCount('2027-12-30', '2028-01-02')).toBe(4)
    expect(dayCount('2027-03-27', '2027-03-29')).toBe(3)
  })
})

describe('ISO ↔ dd/MM/yyyy', () => {
  test('formats an ISO date for display', () => {
    expect(isoToDisplay('2027-06-18')).toBe('18/06/2027')
  })

  test('parses a displayed date back to ISO', () => {
    expect(displayToIso('18/06/2027')).toBe('2027-06-18')
    expect(displayToIso(' 1/6/2027 ')).toBe('2027-06-01')
  })

  test('returns null for an unreadable or impossible date', () => {
    expect(displayToIso('2027-06-18')).toBeNull()
    expect(displayToIso('31/02/2027')).toBeNull()
    expect(displayToIso('')).toBeNull()
  })

  test('validates ISO dates', () => {
    expect(isValidIsoDate('2028-02-29')).toBe(true)
    expect(isValidIsoDate('2027-02-29')).toBe(false)
    expect(isValidIsoDate('2027-6-1')).toBe(false)
  })
})

describe('week and day arithmetic', () => {
  test('weeks start on Monday', () => {
    expect(startOfWeek('2027-05-31')).toBe('2027-05-31') // Monday
    expect(startOfWeek('2027-06-01')).toBe('2027-05-31') // Tuesday
    expect(startOfWeek('2027-06-06')).toBe('2027-05-31') // Sunday
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28') // Friday, previous year
  })

  test('adds days across month ends', () => {
    expect(addDays('2027-06-30', 1)).toBe('2027-07-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })

  test('turns a local Date into an ISO date', () => {
    expect(toIsoDate(new Date(2027, 5, 1, 23, 30))).toBe('2027-06-01')
  })
})

describe('formatDateRange', () => {
  test('"du … au …" for a multi-day festival', () => {
    expect(formatDateRange({ startDate: '2027-06-18', endDate: '2027-06-21' })).toBe(
      'du 18/06/2027 au 21/06/2027',
    )
  })

  test('adds the times when set', () => {
    expect(
      formatDateRange({
        startDate: '2027-06-18',
        endDate: '2027-06-21',
        startTime: '14:00',
        endTime: '02:00',
      }),
    ).toBe('du 18/06/2027 à 14h00 au 21/06/2027 à 02h00')
    expect(
      formatDateRange({ startDate: '2027-06-18', endDate: '2027-06-21', startTime: '14:00' }),
    ).toBe('du 18/06/2027 à 14h00 au 21/06/2027')
  })

  test('a one-day festival reads "le …"', () => {
    expect(formatDateRange({ startDate: '2027-06-18', endDate: '2027-06-18' })).toBe(
      'le 18/06/2027',
    )
    expect(
      formatDateRange({
        startDate: '2027-06-18',
        endDate: '2027-06-18',
        startTime: '14:00',
        endTime: '23:00',
      }),
    ).toBe('le 18/06/2027 de 14h00 à 23h00')
    expect(
      formatDateRange({ startDate: '2027-06-18', endDate: '2027-06-18', endTime: '23:00' }),
    ).toBe("le 18/06/2027 jusqu'à 23h00")
  })
})
