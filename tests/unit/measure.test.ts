// DOM read pass of the scenes (003 R6, R19): a fake grid with stubbed rects stands in for
// FullCalendar, since jsdom has no layout.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { addDays } from '@/domain/dates'
import { DAY_CELLS, topWeek, visibleTop } from '@/features/calendar/grid-dom'
import { measureGrid } from '@/features/scenes/measure'

const SCROLLER = { left: 20, top: 100, width: 1120, height: 600 }
const HEADER_BOTTOM = 140
const ROW_H = 130
const CELL_W = 160
const BAR_H = 28
// Rows start 200 px above the header: row 0 is scrolled out, rows 1-5 show, row 6 is below the fold.
const ROWS = 7
const SCROLLED = 200
const FIRST_MONDAY = '2027-06-07'

interface Rect { left: number; top: number; width: number; height: number }

const rects = new Map<Element, Rect>()
const reads = new Set<Element>()

function domRect({ left, top, width, height }: Rect): DOMRect {
  return {
    x: left, y: top, left, top, width, height, right: left + width, bottom: top + height,
    toJSON: () => ({}),
  }
}

function rowTop(row: number): number {
  return HEADER_BOTTOM - SCROLLED + row * ROW_H
}

function monday(row: number): string {
  return addDays(FIRST_MONDAY, row * 7)
}

interface BarSpec { row: number; col: number; days: number; lane: number; id: string; onWrapper?: boolean; hidden?: boolean }

/** Bars live in the cell of their first day, as FullCalendar renders them; `lane` stacks them. */
function buildGrid(bars: BarSpec[], rows = ROWS): HTMLElement {
  const scroller = document.createElement('div')
  rects.set(scroller, SCROLLER)
  const header = document.createElement('div')
  header.setAttribute('role', 'columnheader')
  rects.set(header, { left: SCROLLER.left, top: SCROLLER.top, width: SCROLLER.width, height: HEADER_BOTTOM - SCROLLER.top })
  scroller.append(header)
  const table = document.createElement('table')
  const body = document.createElement('tbody')
  table.append(body)
  scroller.append(table)
  for (let row = 0; row < rows; row++) {
    const tr = document.createElement('tr')
    tr.setAttribute('role', 'row')
    body.append(tr)
    for (let col = 0; col < 7; col++) {
      const td = document.createElement('td')
      td.setAttribute('role', 'cell')
      td.dataset.date = addDays(monday(row), col)
      rects.set(td, { left: SCROLLER.left + col * CELL_W, top: rowTop(row), width: CELL_W, height: ROW_H })
      tr.append(td)
    }
  }
  for (const bar of bars) {
    const cell = body.rows[bar.row].cells[bar.col]
    const el = document.createElement('div')
    el.dataset.testid = 'festival-bar'
    rects.set(el, {
      left: SCROLLER.left + bar.col * CELL_W + 2,
      top: rowTop(bar.row) + 24 + bar.lane * (BAR_H + 2),
      width: bar.days * CELL_W - 4,
      height: BAR_H,
    })
    // FullCalendar puts its own link around the bar: the id may sit on an ancestor.
    if (bar.onWrapper) {
      const link = document.createElement('a')
      link.dataset.festivalId = bar.id
      link.append(el)
      cell.append(link)
    } else {
      el.dataset.festivalId = bar.id
      cell.append(el)
    }
    // FullCalendar's measuring copies: a hidden ancestor, yet a real box.
    if (bar.hidden) {
      const harness = document.createElement('div')
      harness.style.visibility = 'hidden'
      cell.append(harness)
      harness.append(el.parentElement === cell ? el : el.parentElement as HTMLElement)
    }
  }
  document.body.append(scroller)
  return scroller
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    reads.add(this)
    return domRect(rects.get(this) ?? { left: 0, top: 0, width: 0, height: 0 })
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  rects.clear()
  reads.clear()
  document.body.innerHTML = ''
})

const BARS: BarSpec[] = [
  { row: 0, col: 0, days: 7, lane: 0, id: 'f-hidden-above' },
  { row: 2, col: 1, days: 3, lane: 0, id: 'f-hellfest', onWrapper: true },
  { row: 2, col: 2, days: 4, lane: 1, id: 'f-hadra' },
  { row: 3, col: 0, days: 2, lane: 0, id: 'f-hellfest', onWrapper: true },
  { row: 6, col: 3, days: 2, lane: 0, id: 'f-hidden-below' },
]

describe('measureGrid', () => {
  // Given a grid of 7 week rows where only rows 1-5 cross the area under the weekday header
  // When the scenes measure it
  // Then exactly the 7 cells of each visible row come back, in order
  test('returns the cells of the visible rows only', () => {
    const { cells } = measureGrid(buildGrid(BARS))
    const expected = [1, 2, 3, 4, 5].flatMap((row) => Array.from({ length: 7 }, (_, col) => addDays(monday(row), col)))
    expect(cells.map((c) => c.date)).toEqual(expected)
  })

  // Given the same grid
  // When the scenes measure it
  // Then the hidden rows' cells (beyond the first cell the week search probes) and bars are never read
  test('does not measure cells or bars of hidden rows', () => {
    const scroller = buildGrid(BARS)
    measureGrid(scroller)
    const hidden = [0, 6].flatMap((row) => Array.from(scroller.querySelectorAll<HTMLElement>('tbody tr')[row].querySelectorAll('td')))
    const probed = hidden.filter((td, i) => i % 7 !== 0 && reads.has(td))
    expect(probed).toEqual([])
    const hiddenBars = Array.from(scroller.querySelectorAll('[data-testid="festival-bar"]'))
      .filter((bar) => bar.closest('[data-festival-id]')?.getAttribute('data-festival-id')?.startsWith('f-hidden'))
    expect(hiddenBars.filter((bar) => reads.has(bar))).toEqual([])
  })

  // Given a scroller whose box starts at (20, 100) in the viewport
  // When the scenes measure it
  // Then every box is in scroller coordinates, the space of the canvas sized to the scroller
  test('boxes are relative to the scroller', () => {
    const { cells, segments } = measureGrid(buildGrid(BARS))
    const first = cells.find((c) => c.date === monday(2))
    expect(first).toMatchObject({ left: 0, top: rowTop(2) - SCROLLER.top, right: CELL_W, bottom: rowTop(2) + ROW_H - SCROLLER.top })
    const last = cells.find((c) => c.date === addDays(monday(2), 6))
    expect(last).toMatchObject({ left: 6 * CELL_W, right: 7 * CELL_W })
    const hadra = segments.find((s) => s.festivalId === 'f-hadra')
    expect(hadra).toEqual({
      festivalId: 'f-hadra',
      left: 2 * CELL_W + 2,
      right: 6 * CELL_W - 2,
      top: rowTop(2) + 24 + BAR_H + 2 - SCROLLER.top,
      bottom: rowTop(2) + 24 + 2 * BAR_H + 2 - SCROLLER.top,
    })
  })

  // Given week rows whose first cell is a Monday
  // When the scenes measure the grid
  // Then each cell carries the date of its row's first cell as rowMonday (segment index, R6)
  test('rowMonday is the date of the row first cell', () => {
    const { cells } = measureGrid(buildGrid(BARS))
    for (const cell of cells) {
      const row = cells.filter((c) => c.rowMonday === cell.rowMonday)
      expect(row).toHaveLength(7)
      expect(row[0].date).toBe(cell.rowMonday)
    }
    expect(new Set(cells.map((c) => c.rowMonday))).toEqual(new Set([1, 2, 3, 4, 5].map(monday)))
  })

  // Given bars in visible rows, one row scrolled out above and one below the fold
  // When the scenes measure the grid
  // Then only the visible rows' bars become segments, the id read from the bar or its ancestor
  test('segments come only from bars inside visible rows', () => {
    const { segments } = measureGrid(buildGrid(BARS))
    expect(segments.map((s) => s.festivalId).sort()).toEqual(['f-hadra', 'f-hellfest', 'f-hellfest'])
    const hellfest = segments.filter((s) => s.festivalId === 'f-hellfest').map((s) => s.top)
    expect(hellfest).toEqual(expect.arrayContaining([rowTop(2) + 24 - SCROLLER.top, rowTop(3) + 24 - SCROLLER.top]))
  })

  // Given two stacked bars in one row and a single bar in the next
  // When the scenes measure the grid
  // Then each row reports the bottom of its lowest bar (free height of the scaling rule, R19)
  test('reports the lowest bar bottom per row', () => {
    const { barBottoms } = measureGrid(buildGrid(BARS))
    expect(barBottoms.get(monday(2))).toBe(rowTop(2) + 24 + 2 * BAR_H + 2 - SCROLLER.top)
    expect(barBottoms.get(monday(3))).toBe(rowTop(3) + 24 + BAR_H - SCROLLER.top)
    // Rows without bars have no stage, so no entry; hidden rows are never measured.
    expect(barBottoms.has(monday(1))).toBe(false)
    expect(barBottoms.has(monday(0))).toBe(false)
    expect(barBottoms.has(monday(6))).toBe(false)
  })

  // Given a grid watched by a MutationObserver
  // When the scenes measure it
  // Then nothing in the DOM changes: the pass only reads (no layout thrash, R6)
  test('never writes to the DOM', () => {
    const scroller = buildGrid(BARS)
    const observer = new MutationObserver(() => {})
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
    measureGrid(scroller)
    const records = observer.takeRecords()
    observer.disconnect()
    expect(records).toEqual([])
  })

  // Given a hidden measuring copy of a bar (visibility hidden on an ancestor, real box) above a visible bar
  // When the scenes measure the grid
  // Then the copy is no segment, so it cannot steal days from the visible bar (160 % zoom regression)
  test('ignores bars hidden by visibility', () => {
    const { segments, barBottoms } = measureGrid(buildGrid([
      { row: 2, col: 0, days: 2, lane: 0, id: 'f-download', hidden: true },
      { row: 2, col: 0, days: 3, lane: 1, id: 'f-hellfest', onWrapper: true },
    ]))
    expect(segments.map((s) => s.festivalId)).toEqual(['f-hellfest'])
    expect(barBottoms.get(monday(2))).toBe(rowTop(2) + 24 + 2 * BAR_H + 2 - SCROLLER.top)
  })

  // Given hidden copies of every bar of a busy row (robustness: several lanes, wrapper ids)
  // When the scenes measure the grid
  // Then the row has no segment and no bar bottom
  test('a row of hidden copies only gives no segment', () => {
    const { segments, barBottoms } = measureGrid(buildGrid([
      { row: 3, col: 0, days: 2, lane: 0, id: 'f-a', hidden: true },
      { row: 3, col: 2, days: 3, lane: 1, id: 'f-b', hidden: true, onWrapper: true },
      { row: 3, col: 4, days: 3, lane: 2, id: 'f-c', hidden: true },
    ]))
    expect(segments).toEqual([])
    expect(barBottoms.has(monday(3))).toBe(false)
  })

  // Given a calendar that has not rendered any week yet
  // When the scenes measure it
  // Then the result is empty instead of throwing
  test('an empty grid gives no boxes', () => {
    const result = measureGrid(buildGrid([], 0))
    expect(result.cells).toEqual([])
    expect(result.segments).toEqual([])
    expect(result.barBottoms.size).toBe(0)
  })

  // Given the 7-row grid under a weekday header ending 40 px below the scroller top
  // When the scenes measure it
  // Then the pass reports that header bottom in scroller coordinates, as visibleTop sees it
  test('reports the header bottom as viewTop', () => {
    const scroller = buildGrid(BARS)
    const { viewTop } = measureGrid(scroller)
    expect(viewTop).toBe(HEADER_BOTTOM - SCROLLER.top)
    expect(viewTop).toBe(visibleTop(scroller) - SCROLLER.top)
  })

  // Given the 7-row grid in a 600 px scroller
  // When the scenes measure it
  // Then the pass reports the scroller height as viewBottom (FR-001, R3)
  test('reports the scroller height as viewBottom', () => {
    expect(measureGrid(buildGrid(BARS)).viewBottom).toBe(SCROLLER.height)
  })

  // Given the same grid
  // When the scenes measure it once
  // Then the day cells and the bars are each queried once, and the scroller box read once
  test('one query of cells and bars per pass', () => {
    const scroller = buildGrid(BARS)
    const queries = vi.spyOn(Element.prototype, 'querySelectorAll')
    const before = vi.mocked(Element.prototype.getBoundingClientRect).mock.contexts.filter((el) => el === scroller).length
    measureGrid(scroller)
    const selectors = queries.mock.calls.map(([selector]) => selector)
    expect(selectors.filter((s) => s === DAY_CELLS)).toHaveLength(1)
    expect(selectors.filter((s) => s === '[data-testid="festival-bar"]')).toHaveLength(1)
    expect(vi.mocked(Element.prototype.getBoundingClientRect).mock.contexts.filter((el) => el === scroller).length - before).toBe(1)
  })

  // Given grids scrolled to each row in turn (robustness: first row, middle, last row)
  // When the scenes measure them
  // Then the first measured row is the calendar's top week, as RollingCalendar reads it
  test('starts at the same week as topWeek', () => {
    for (const scrolled of [0, 200, 7 * ROW_H - 40]) {
      document.body.innerHTML = ''
      rects.clear()
      const scroller = buildGrid(BARS)
      for (const [el, rect] of rects) if (el.getAttribute('role') === 'cell') rects.set(el, { ...rect, top: rect.top + SCROLLED - scrolled })
      const { cells } = measureGrid(scroller)
      expect(cells[0]?.date).toBe(topWeek(scroller))
    }
  })
})
