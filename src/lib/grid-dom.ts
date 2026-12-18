// DOM reads on the FullCalendar day grid, shared by the calendar (scroll position)
// and the scene overlay's measure pass, so both agree on what "visible" means.
import { startOfWeek } from '@/domain/dates'
import type { IsoDate } from '@/domain/types'

/** Every day cell of the grid, in document order (7 per week row). */
export const DAY_CELLS = '[role=cell][data-date]'

/**
 * Top of the visible days: below the sticky weekday header. A measure pass that already read the
 * scroller box passes its top, so one pass reads it once.
 */
export function visibleTop(scroller: HTMLElement, scrollerTop = scroller.getBoundingClientRect().top): number {
  const header = scroller.querySelector('[role=columnheader]')
  return Math.max(scrollerTop, header?.getBoundingClientRect().bottom ?? 0)
}

/** Index in `cells` of the first cell of the first week row whose bottom is below `top`; -1 without rows. */
export function topWeekIndex(cells: ArrayLike<HTMLElement>, top: number): number {
  const weeks = Math.floor(cells.length / 7)
  if (weeks === 0) return -1
  let lo = 0
  let hi = weeks - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (cells[mid * 7].getBoundingClientRect().bottom > top + 1) hi = mid
    else lo = mid + 1
  }
  return lo * 7
}

/** Monday of the first week row whose bottom is below the visible top. */
export function topWeek(scroller: HTMLElement): IsoDate | null {
  const cells = scroller.querySelectorAll<HTMLElement>(DAY_CELLS)
  const index = topWeekIndex(cells, visibleTop(scroller))
  return index < 0 ? null : (cells[index].dataset.date ?? null)
}

/** Monday of the top visible week row and its distance (px) below the weekday header. */
export interface CalendarPosition {
  date: IsoDate
  offset: number
}

function dayCell(scroller: HTMLElement, date: IsoDate): HTMLElement | null {
  return scroller.querySelector<HTMLElement>(`[role=cell][data-date="${date}"]`)
}

/** Scrolls so the week of `date` is the top row. Returns false when that row is not rendered yet. */
export function scrollToWeek(scroller: HTMLElement, date: IsoDate, behavior: ScrollBehavior): boolean {
  const cell = dayCell(scroller, startOfWeek(date))
  if (!cell) return false
  const delta = cell.getBoundingClientRect().top - visibleTop(scroller)
  scroller.scrollTo({ top: scroller.scrollTop + delta, behavior })
  return true
}

export function topPosition(scroller: HTMLElement): CalendarPosition | null {
  const date = topWeek(scroller)
  const cell = date && dayCell(scroller, date)
  return cell ? { date, offset: cell.getBoundingClientRect().top - visibleTop(scroller) } : null
}

/** Puts the saved week row back at its offset; no-op when that row is not rendered. */
export function restorePosition(scroller: HTMLElement, saved: CalendarPosition) {
  const cell = dayCell(scroller, saved.date)
  if (cell) scroller.scrollTop += cell.getBoundingClientRect().top - visibleTop(scroller) - saved.offset
}
