// DOM read pass of the scenes (003 R6): boxes of the visible week rows and of their festival
// bars, in scroller coordinates (the canvas covers the scroller box). Reads only, never writes.
import type { IsoDate } from '@/domain/types'
import type { CellBox, SegmentBox } from '@/domain/stage-layout'
import { topWeek } from '@/features/calendar/grid-dom'

export interface GridMeasure {
  cells: CellBox[]
  segments: SegmentBox[]
  /** Keyed by rowMonday: lowest bar bottom of the rows that hold a bar. */
  barBottoms: Map<IsoDate, number>
}

// FullCalendar keeps hidden measuring copies of bars with a real box; they must not own a stage.
// jsdom lacks checkVisibility, hence the computed-style fallback (visibility inherits).
function isHidden(el: Element): boolean {
  return typeof el.checkVisibility === 'function'
    ? !el.checkVisibility({ visibilityProperty: true })
    : getComputedStyle(el).visibility === 'hidden'
}

function relative(el: Element, origin: DOMRect) {
  const r = el.getBoundingClientRect()
  return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top }
}

export function measureGrid(scroller: HTMLElement): GridMeasure {
  const result: GridMeasure = { cells: [], segments: [], barBottoms: new Map() }
  const first = topWeek(scroller)
  if (first === null) return result
  const origin = scroller.getBoundingClientRect()
  const all = scroller.querySelectorAll<HTMLElement>('[role=cell][data-date]')
  let start = 0
  while (start < all.length && all[start].dataset.date !== first) start += 7
  // Only the row's first cell is probed before the row is known visible: hidden rows cost one read.
  for (let row = start; row + 7 <= all.length; row += 7) {
    const head = relative(all[row], origin)
    if (head.top >= origin.height) break
    const rowMonday = all[row].dataset.date as IsoDate
    for (let col = 0; col < 7; col++) {
      const cell = all[row + col]
      const box = col === 0 ? head : relative(cell, origin)
      result.cells.push({ ...box, date: cell.dataset.date as IsoDate, rowMonday })
      for (const bar of cell.querySelectorAll('[data-testid="festival-bar"]')) {
        const festivalId = bar.closest('[data-festival-id]')?.getAttribute('data-festival-id')
        if (!festivalId || isHidden(bar)) continue
        const seg = relative(bar, origin)
        // Bars collapsed behind "+N" have no box: they must not own a stage (R6 edge case).
        if (seg.right <= seg.left || seg.bottom <= seg.top) continue
        result.segments.push({ ...seg, festivalId })
        result.barBottoms.set(rowMonday, Math.max(result.barBottoms.get(rowMonday) ?? -Infinity, seg.bottom))
      }
    }
  }
  return result
}
