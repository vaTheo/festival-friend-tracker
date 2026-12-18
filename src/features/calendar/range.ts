// The rolling window of weeks the calendar renders, anchored on today.
import { addDays, startOfWeek } from '@/domain/dates'
import type { IsoDate } from '@/domain/types'

/** Rendered days: `start` is a Monday, `end` is the exclusive Monday after the last week. */
export interface CalendarRange {
  start: IsoDate
  end: IsoDate
}

/** Weeks added when the user scrolls near either end. */
export const EXTEND_WEEKS = 26

/** About 6 months back and 18 months ahead of the week of today. */
export function initialRange(today: IsoDate): CalendarRange {
  const week = startOfWeek(today)
  return { start: addDays(week, -26 * 7), end: addDays(week, 79 * 7) }
}

export function widenRange(range: CalendarRange, side: 'start' | 'end'): CalendarRange {
  return side === 'start'
    ? { ...range, start: addDays(range.start, -EXTEND_WEEKS * 7) }
    : { ...range, end: addDays(range.end, EXTEND_WEEKS * 7) }
}

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "juin 2027": the month holding most of the week, i.e. the month of its Thursday. */
export function monthLabel(weekStart: IsoDate): string {
  return monthFormat.format(new Date(`${addDays(weekStart, 3)}T00:00:00Z`))
}
