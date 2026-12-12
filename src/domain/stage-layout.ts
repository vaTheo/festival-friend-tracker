// Where scenes go (data-model.md "Stage layout", research R6/R8): pure rect rules, no DOM.
// measure.ts reads the boxes; this module decides which festival owns which cells.
import { addDays, dayCount, startOfWeek } from './dates'
import type { Festival, IsoDate } from './types'

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export interface CellBox extends Box {
  date: IsoDate
  rowMonday: IsoDate
}

export interface SegmentBox extends Box {
  festivalId: string
}

export interface StageBox extends Box {
  festivalId: string
  segment: number
  days: number
  firstDate: IsoDate
}

// FR-016, R12: below these a scene cannot read; thresholds are inclusive. A phone one-day cell
// (about 49 px) must still get its decor, but a cast needs room to be seen.
export const MIN_DECOR_WIDTH = 40
export const MIN_CAST_WIDTH = 90
const MIN_STAGE_HEIGHT = 56

/** Every day of every festival, start and end included. */
export function coveredDays(festivals: Festival[]): Set<IsoDate> {
  const days = new Set<IsoDate>()
  for (const f of festivals) {
    for (let d = f.startDate; d <= f.endDate; d = addDays(d, 1)) days.add(d)
  }
  return days
}

/** Week rows between the festival's start week and the row starting on `rowMonday` (0, 1, …). */
export function weekIndex(startDate: IsoDate, rowMonday: IsoDate): number {
  return Math.round((dayCount(startOfWeek(startDate), rowMonday) - 1) / 7)
}

// The top bar (smallest top, then smallest left) covering the cell's centre in the cell's own row.
function ownerOf(cell: CellBox, segments: SegmentBox[]): SegmentBox | null {
  const x = (cell.left + cell.right) / 2
  let owner: SegmentBox | null = null
  for (const s of segments) {
    const y = (s.top + s.bottom) / 2
    if (x < s.left || x > s.right || y < cell.top || y >= cell.bottom) continue
    if (!owner || s.top < owner.top || (s.top === owner.top && s.left < owner.left)) owner = s
  }
  return owner
}

interface Run {
  festivalId: string
  cells: CellBox[]
}

// Consecutive cells of one row with the same owner, then the widest run per festival (first on a tie).
function widestRuns(row: CellBox[], segments: SegmentBox[]): Run[] {
  const runs: Run[] = []
  let previous: string | null = null
  for (const cell of row) {
    const owner = ownerOf(cell, segments)?.festivalId ?? null
    if (owner && owner === previous) runs[runs.length - 1].cells.push(cell)
    else if (owner) runs.push({ festivalId: owner, cells: [cell] })
    previous = owner
  }
  const widest = new Map<string, Run>()
  for (const run of runs) {
    const kept = widest.get(run.festivalId)
    if (!kept || run.cells.length > kept.cells.length) widest.set(run.festivalId, run)
  }
  return runs.filter((run) => widest.get(run.festivalId) === run)
}

/** One stage per festival per visible week row: the union of the cells where its bar is on top. */
export function stageSpans(cells: CellBox[], segments: SegmentBox[], startDates: Map<string, IsoDate>): StageBox[] {
  const rows = new Map<IsoDate, CellBox[]>()
  for (const cell of cells) rows.set(cell.rowMonday, [...(rows.get(cell.rowMonday) ?? []), cell])

  const stages: StageBox[] = []
  for (const [rowMonday, row] of rows) {
    row.sort((a, b) => a.left - b.left)
    for (const { festivalId, cells: run } of widestRuns(row, segments)) {
      const startDate = startDates.get(festivalId)
      if (!startDate) continue
      const first = run[0]
      const last = run[run.length - 1]
      const top = Math.min(...run.map((c) => c.top))
      const bottom = Math.max(...run.map((c) => c.bottom))
      if (last.right - first.left < MIN_DECOR_WIDTH || bottom - top < MIN_STAGE_HEIGHT) continue
      stages.push({
        festivalId,
        // Counted from the start week, not the rendered range, so it holds when earlier rows appear.
        segment: weekIndex(startDate, rowMonday),
        days: run.length,
        firstDate: first.date,
        left: first.left,
        top,
        right: last.right,
        bottom,
      })
    }
  }
  return stages
}

export type WidthClass = 'narrow' | 'medium' | 'wide'

/** Scene width class (R12): narrow under 260 px, medium under 700 px, wide beyond. */
export function widthClass(width: number): WidthClass {
  return width < 260 ? 'narrow' : width < 700 ? 'medium' : 'wide'
}

/**
 * Week row (segment number, as `StageBox.segment`) of the festival that carries the cast (R12): among
 * the rows at least MIN_CAST_WIDTH wide, the one holding `today`, else the one with the most days
 * (first on a tie); null means card stage only. Computed from the dates, never from the rows in view,
 * so scrolling never moves the cast (FR-005, FR-008); all day cells share `dayWidth`.
 */
export function castSegmentOf(festival: Pick<Festival, 'startDate' | 'endDate'>, dayWidth: number, today: IsoDate): number | null {
  let widest: { segment: number; days: number } | null = null
  const firstMonday = startOfWeek(festival.startDate)
  for (let segment = 0, monday = firstMonday; monday <= festival.endDate; segment++, monday = addDays(monday, 7)) {
    const first = monday < festival.startDate ? festival.startDate : monday
    const sunday = addDays(monday, 6)
    const last = sunday > festival.endDate ? festival.endDate : sunday
    const days = dayCount(first, last)
    if (days * dayWidth < MIN_CAST_WIDTH) continue
    if (today >= first && today <= last) return segment
    if (!widest || days > widest.days) widest = { segment, days }
  }
  return widest?.segment ?? null
}

/** The part of the scroller the user sees: under the weekday header, above the scroller bottom. */
export interface ViewBand {
  top: number
  bottom: number
}

// Sub-pixel rounding must not drop a stage that looks whole (same slack as the markers' header test).
export const ENTER_SLACK = 1

// Overlap deeper than the slack on both axes: a box that only touches the edge does not cover.
function overlaps(a: Box, b: Box): boolean {
  return Math.min(a.right, b.right) - Math.max(a.left, b.left) > ENTER_SLACK
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > ENTER_SLACK
}

/** Topmost stage fully inside the view band and not under `covered` (FR-001, FR-002, FR-009); null when none. */
export function pickBoostedStage(stages: readonly StageBox[], view: ViewBand, covered: Box | null): StageBox | null {
  let best: StageBox | null = null
  for (const s of stages) {
    if (s.top < view.top - ENTER_SLACK || s.bottom > view.bottom + ENTER_SLACK) continue
    if (covered && overlaps(s, covered)) continue
    // Tie-break in reading order: stages of one row share their top, so the leftmost wins and stays put.
    if (!best || s.top < best.top || (s.top === best.top && s.left < best.left)) best = s
  }
  return best
}
