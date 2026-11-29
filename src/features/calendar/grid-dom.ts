// DOM reads on the FullCalendar day grid, shared by the calendar (scroll position)
// and the scene overlay's measure pass, so both agree on what "visible" means.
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
