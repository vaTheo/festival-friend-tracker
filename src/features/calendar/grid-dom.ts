// DOM reads on the FullCalendar day grid, shared by the calendar (scroll position)
// and the scene overlay's measure pass, so both agree on what "visible" means.
import type { IsoDate } from '@/domain/types'

/** Top of the visible days: below the sticky weekday header. */
export function visibleTop(scroller: HTMLElement): number {
  const header = scroller.querySelector('[role=columnheader]')
  return Math.max(scroller.getBoundingClientRect().top, header?.getBoundingClientRect().bottom ?? 0)
}

/** Monday of the first week row whose bottom is below the visible top. */
export function topWeek(scroller: HTMLElement): IsoDate | null {
  const cells = scroller.querySelectorAll<HTMLElement>('[role=cell][data-date]')
  const weeks = Math.floor(cells.length / 7)
  if (weeks === 0) return null
  const top = visibleTop(scroller) + 1
  let lo = 0
  let hi = weeks - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (cells[mid * 7].getBoundingClientRect().bottom > top) hi = mid
    else lo = mid + 1
  }
  return cells[lo * 7].dataset.date ?? null
}
