// Layout bail-out of the scene stages (003 perf pass R2/P02, R1): a re-measure that moved nothing
// keeps the previous layout, so the overlay neither re-renders nor redraws; a real change reaches
// the engine sink from the measure frame itself. 006 T108: each stage carries its festival's cast
// (attendance order, by person id), the cast segment flag (R12), the ambiance and the scene.
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { CastMember } from '@/domain/scene-people'
import type { StageBox } from '@/domain/stage-layout'
import type { Attendance, Festival, Person } from '@/domain/types'
import type { SceneStage } from '@/features/scenes/engine/scene-engine'
import type { GridMeasure } from '@/features/scenes/overlay/measure'
import { markStagesDirty, sameLayout, useStages, type StagesLayout } from '@/features/scenes/overlay/use-stages'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const measure = vi.hoisted(() => ({ next: null as GridMeasure | null }))
vi.mock('@/features/scenes/overlay/measure', () => ({ measureGrid: () => measure.next }))

type Look = Omit<SceneStage, 'box' | 'freeHeight'>

const look = (cast: CastMember[] = [], overrides: Partial<Look> = {}): Look => ({
  scene: 'dance-circle', cast, castHere: true, ambiance: 'before', ...overrides,
})

const box = (festivalId: string, left: number, top = 100): StageBox => ({
  festivalId, segment: 0, days: 3, firstDate: '2027-06-15', left, top, right: left + 480, bottom: top + 130,
})

function layout(viewTop: number, ...stages: [StageBox, Look, number?][]): StagesLayout {
  return { viewTop, viewBottom: 600, stages: stages.map(([b, s, free]) => ({ box: b, ...s, freeHeight: free ?? 70 })) }
}

describe('sameLayout', () => {
  const a = look()
  const b = look()

  // Given two measures of the same stages, one 0.4 px off (subpixel scroll rounding)
  // When they are compared
  // Then they are the same layout
  test('equal keys, specs and boxes within 0.5 px are the same', () => {
    const before = layout(40, [box('f-a', 0), a], [box('f-b', 480), b])
    const after = layout(40, [{ ...box('f-a', 0.4), top: 100.4 }, a, 70.3], [box('f-b', 480), b])
    expect(sameLayout(before, after)).toBe(true)
  })

  // Given a stage that moved by one pixel, or a header that moved
  // When the layouts are compared
  // Then they differ, so the scenes follow the DOM
  test('a moved box, free height or header differs', () => {
    const before = layout(40, [box('f-a', 0), a])
    expect(sameLayout(before, layout(40, [box('f-a', 1), a]))).toBe(false)
    expect(sameLayout(before, layout(40, [box('f-a', 0, 99), a]))).toBe(false)
    expect(sameLayout(before, layout(40, [box('f-a', 0), a, 71]))).toBe(false)
    expect(sameLayout(before, layout(41, [box('f-a', 0), a]))).toBe(false)
  })

  // Given the same stages under a scroller that got shorter (a panel opened, the phone rotated)
  // When the layouts are compared
  // Then they differ, so the visible band follows the scroller height (FR-001)
  test('a new view bottom differs, a bottom within 0.5 px does not', () => {
    const before = layout(40, [box('f-a', 0), a])
    expect(sameLayout(before, { ...before, viewBottom: 500 })).toBe(false)
    expect(sameLayout(before, { ...before, viewBottom: 600.4 })).toBe(true)
  })

  // Given the same boxes with a new cast array, another cast segment, ambiance or scene, another order or one stage more
  // When the layouts are compared
  // Then they differ (robustness: identity, order and count all matter)
  test('a new cast, cast flag, ambiance or scene, another order or another count differs', () => {
    const before = layout(40, [box('f-a', 0), a], [box('f-b', 480), b])
    expect(sameLayout(before, layout(40, [box('f-a', 0), look([])], [box('f-b', 480), b]))).toBe(false)
    expect(sameLayout(before, layout(40, [box('f-a', 0), { ...a, castHere: false }], [box('f-b', 480), b]))).toBe(false)
    expect(sameLayout(before, layout(40, [box('f-a', 0), { ...a, ambiance: 'during' }], [box('f-b', 480), b]))).toBe(false)
    expect(sameLayout(before, layout(40, [box('f-a', 0), { ...a, scene: 'camp' }], [box('f-b', 480), b]))).toBe(false)
    expect(sameLayout(before, layout(40, [box('f-b', 480), b], [box('f-a', 0), a]))).toBe(false)
    expect(sameLayout(before, layout(40, [box('f-a', 0), a]))).toBe(false)
    expect(sameLayout(layout(40), layout(40))).toBe(true)
  })
})

const festival: Festival = {
  id: 'f-a', name: 'A', startDate: '2027-06-15', endDate: '2027-06-17', startTime: null, endTime: null,
  camping: false, musicStyle: '', volunteering: false, eventUrl: null, ticketUrl: null, notes: '',
  createdAt: '2027-05-01T10:00:00.000Z', updatedAt: '2027-05-01T10:00:00.000Z',
}

function gridAt(top: number): GridMeasure {
  const cells = Array.from({ length: 7 }, (_, col) => ({
    left: col * 160, right: (col + 1) * 160, top, bottom: top + 130,
    date: `2027-06-${String(14 + col).padStart(2, '0')}`, rowMonday: '2027-06-14',
  }))
  const segments = [{ festivalId: 'f-a', left: 162, right: 638, top: top + 24, bottom: top + 52 }]
  return { cells, segments, barBottoms: new Map([['2027-06-14', top + 52]]), viewTop: 40, viewBottom: 600 }
}

const frame = () => act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))

describe('useStages publishing', () => {
  let scroller: HTMLElement
  beforeEach(() => {
    scroller = document.createElement('div')
    document.body.append(scroller)
    measure.next = gridAt(100)
  })
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  // Given a measured calendar whose stage did not move
  // When three more passes run (hover, focus, unrelated mutation)
  // Then the sink got one layout and the hook kept returning the same object
  test('identical passes publish nothing', async () => {
    const onLayout = vi.fn()
    const ref = { current: scroller }
    const input = { festivals: [festival], people: [], attendance: [], onLayout }
    const { result } = renderHook(() => useStages(ref, input))
    await frame()
    const first = result.current
    expect(first?.stages).toHaveLength(1)
    for (let i = 0; i < 3; i++) {
      markStagesDirty(scroller)
      await frame()
    }
    expect(onLayout).toHaveBeenCalledTimes(1)
    expect(onLayout).toHaveBeenCalledWith(first)
    expect(result.current).toBe(first)
  })

  // Given a measured calendar
  // When it scrolls by 30 px
  // Then the sink gets the moved layout in the measure frame, before React re-renders
  test('a moved stage reaches the sink in the measure frame', async () => {
    const seen: (StagesLayout | null)[] = []
    let rendered: StagesLayout | null = null
    const onLayout = (next: StagesLayout) => seen.push(rendered === next ? null : next)
    const ref = { current: scroller }
    const input = { festivals: [festival], people: [], attendance: [], onLayout }
    const { result } = renderHook(() => {
      rendered = useStages(ref, input)
      return rendered
    })
    await frame()
    measure.next = gridAt(70)
    markStagesDirty(scroller)
    await frame()
    expect(seen).toHaveLength(2)
    expect(seen[1]?.stages[0].box.top).toBe(70)
    expect(result.current).toBe(seen[1])
  })

  // Given a measured calendar, then a "Je viens" click adding an attendee (T083)
  // When the grid mutates in that same frame (the bar's new dot)
  // Then that pass keeps the old cast; the new one is published only after the frame painted
  test('an attendance change reaches the stages after the paint', async () => {
    const onLayout = vi.fn()
    const ref = { current: scroller }
    const people: Person[] = [{ id: 'p1', name: 'Théo', color: '#3A86FF', updatedAt: OLD }]
    const base = { festivals: [festival], people, onLayout }
    const { rerender } = renderHook(({ attendance }) => useStages(ref, { ...base, attendance }), {
      initialProps: { attendance: [] as Attendance[] },
    })
    await frame()
    rerender({ attendance: [{ festivalId: 'f-a', personId: 'p1', updatedAt: OLD }] })
    markStagesDirty(scroller)
    await frame()
    expect(onLayout).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onLayout).toHaveBeenCalledTimes(2))
    const [{ stages }] = onLayout.mock.calls[1] as [StagesLayout]
    expect(stages[0].cast).toEqual([{ personId: 'p1', colour: '#3A86FF', name: 'Théo', look: '#3A86FF|none' }])
  })

  // Given two people coming in attendance order (Léa first) and a third person not coming
  // When the stage is measured
  // Then its cast lists them by person id in attendance order, its stored scene, before the festival
  test('a stage carries the cast in attendance order, the scene and the ambiance', async () => {
    const onLayout = vi.fn()
    const people: Person[] = [
      { id: 'p1', name: 'Théo', color: '#3A86FF', updatedAt: OLD },
      { id: 'p2', name: 'Léa', color: '#3A86FF', updatedAt: OLD },
      { id: 'p3', name: 'Sam', color: '#FB5607', updatedAt: OLD },
    ]
    const attendance: Attendance[] = [
      { festivalId: 'f-a', personId: 'p2', updatedAt: OLD },
      { festivalId: 'f-a', personId: 'p1', updatedAt: OLD },
    ]
    renderHook(() => useStages({ current: scroller }, { festivals: [{ ...festival, scene: 'games' }], people, attendance, onLayout }))
    await frame()
    const [{ stages }] = onLayout.mock.calls[0] as [StagesLayout]
    expect(stages.map(({ scene, castHere, ambiance, cast }) => ({ scene, castHere, ambiance, ids: cast.map((m) => m.personId) }))).toEqual([
      { scene: 'games', castHere: true, ambiance: 'before', ids: ['p2', 'p1'] },
    ])
  })

  // Given the same festival, once with a stored scene and once with a long run (Automatique)
  // When the stages are measured
  // Then the stored choice wins, and Automatique follows the pick rules (T118, FR-028)
  test('the stored scene wins over the automatic pick', async () => {
    const stored = vi.fn()
    const auto = vi.fn()
    const long = { ...festival, endDate: '2027-06-19' }
    const input = { people: [], attendance: [] }
    renderHook(() => useStages({ current: scroller }, { ...input, festivals: [{ ...festival, scene: 'swim' }], onLayout: stored }))
    renderHook(() => useStages({ current: scroller }, { ...input, festivals: [long], onLayout: auto }))
    await frame()
    expect((stored.mock.calls[0][0] as StagesLayout).stages.map((x) => x.scene)).toEqual(['swim'])
    expect((auto.mock.calls[0][0] as StagesLayout).stages.map((x) => x.scene)).toEqual(['living-festival'])
  })

  // Given a festival on two rows: a 3-day run and a 1-day run 40 px wide (under MIN_CAST_WIDTH)
  // When the stages are measured
  // Then only the wide one carries the cast; the narrow one is decor only (R12)
  test('only one segment of a festival carries the cast', async () => {
    const onLayout = vi.fn()
    const two = gridAt(100)
    const second = Array.from({ length: 7 }, (_, col) => ({
      left: col * 40, right: (col + 1) * 40, top: 230, bottom: 360,
      date: `2027-06-${String(21 + col).padStart(2, '0')}`, rowMonday: '2027-06-21',
    }))
    measure.next = {
      ...two,
      cells: [...two.cells, ...second],
      segments: [...two.segments, { festivalId: 'f-a', left: 2, right: 38, top: 254, bottom: 282 }],
      barBottoms: new Map([...two.barBottoms, ['2027-06-21', 282]]),
    }
    const long = { ...festival, endDate: '2027-06-21' }
    renderHook(() => useStages({ current: scroller }, { festivals: [long], people: [], attendance: [], onLayout }))
    await frame()
    const [{ stages }] = onLayout.mock.calls[0] as [StagesLayout]
    expect(stages.map((s) => [s.box.segment, s.castHere])).toEqual([[0, true], [1, false]])
  })

  // Given a festival Fri 18 → Mon 21 June on two rows (3 days, then 1 day), the 3-day row scrolled
  // out of view (only Monday's row is measured)
  // When the stages are measured
  // Then the visible Monday keeps its decor only: the cast stays with the wider row, so scrolling
  // never makes characters pop in or out (FR-005, FR-008; T136)
  test('the cast segment does not follow the scroll', async () => {
    const onLayout = vi.fn()
    const monday = Array.from({ length: 7 }, (_, col) => ({
      left: col * 160, right: (col + 1) * 160, top: 100, bottom: 230,
      date: `2027-06-${String(21 + col).padStart(2, '0')}`, rowMonday: '2027-06-21',
    }))
    measure.next = {
      cells: monday,
      segments: [{ festivalId: 'f-a', left: 2, right: 158, top: 124, bottom: 152 }],
      barBottoms: new Map([['2027-06-21', 152]]),
      viewTop: 40,
      viewBottom: 600,
    }
    const long = { ...festival, startDate: '2027-06-18', endDate: '2027-06-21' }
    renderHook(() => useStages({ current: scroller }, { festivals: [long], people: [], attendance: [], onLayout }))
    await frame()
    const [{ stages }] = onLayout.mock.calls[0] as [StagesLayout]
    expect(stages.map((s) => [s.box.segment, s.castHere])).toEqual([[1, false]])
  })

  // Given a measured stage, then an edit of another festival (new festivals array, same attendance)
  // When the stage is measured again
  // Then its cast keeps its identity: the engine sees no cast change
  test('an unrelated edit keeps the cast array', async () => {
    const onLayout = vi.fn()
    const people: Person[] = [{ id: 'p1', name: 'Théo', color: '#3A86FF', updatedAt: OLD }]
    const attendance: Attendance[] = [{ festivalId: 'f-a', personId: 'p1', updatedAt: OLD }]
    const other = { ...festival, id: 'f-b', startDate: '2027-09-01', endDate: '2027-09-02' }
    const ref = { current: scroller }
    const { rerender } = renderHook(({ festivals }) => useStages(ref, { festivals, people, attendance, onLayout }), {
      initialProps: { festivals: [festival, other] },
    })
    await frame()
    rerender({ festivals: [festival, { ...other, name: 'B' }] })
    measure.next = gridAt(90)
    markStagesDirty(scroller)
    await frame()
    const calls = onLayout.mock.calls as [StagesLayout][]
    expect(calls).toHaveLength(2)
    expect(calls[1][0].stages[0].cast).toBe(calls[0][0].stages[0].cast)
  })

  // Given a measured stage, then a saved outfit for its only attendee (007 T145, FR-008)
  // When the stage is measured again
  // Then a new cast carries the new look key: the engine rebuilds the character
  test('a saved outfit publishes a new cast with the new look', async () => {
    const onLayout = vi.fn()
    const theo: Person = { id: 'p1', name: 'Théo', color: '#3A86FF', updatedAt: OLD }
    const attendance: Attendance[] = [{ festivalId: 'f-a', personId: 'p1', updatedAt: OLD }]
    const ref = { current: scroller }
    const { rerender } = renderHook(({ people }) => useStages(ref, { festivals: [festival], people, attendance, onLayout }), {
      initialProps: { people: [theo] },
    })
    await frame()
    rerender({ people: [{ ...theo, outfit: { shirt: 'bare', item: 'elf-hat' } }] })
    markStagesDirty(scroller)
    await frame()
    const calls = onLayout.mock.calls as [StagesLayout][]
    expect(calls.map(([layout]) => layout.stages[0].cast[0].look)).toEqual(['#3A86FF|none', 'bare|elf-hat'])
  })

  // Given a calendar measured at 23:59 the day before the festival (ambiance "before")
  // When midnight passes and the grid is measured again, with no data edit
  // Then the stage takes the "during" ambiance: today is read per pass, not per data change
  test('a pass after midnight uses the new day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 5, 14, 23, 59))
    // One input for every render: a new array would re-derive and hide the bug.
    const input = { festivals: [festival], people: [], attendance: [], onLayout: vi.fn() }
    const ref = { current: scroller }
    renderHook(() => useStages(ref, input))
    await frame()
    vi.setSystemTime(new Date(2027, 5, 15, 0, 1))
    markStagesDirty(scroller)
    await frame()
    const calls = input.onLayout.mock.calls as [StagesLayout][]
    expect(calls.map(([{ stages }]) => stages[0].ambiance)).toEqual(['before', 'during'])
  })

  // Given a calendar left open at 23:59 the day before the festival, nobody touching it
  // When the clock reaches midnight (no scroll, no edit, no mutation)
  // Then the stages are measured again on their own and the ambiance turns to "during"
  test('midnight re-measures the stages by itself', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(2027, 5, 14, 23, 59))
    // One input for every render: a new array would re-derive and hide the bug.
    const input = { festivals: [festival], people: [], attendance: [], onLayout: vi.fn() }
    const ref = { current: scroller }
    renderHook(() => useStages(ref, input))
    await frame()
    await act(async () => {
      vi.advanceTimersByTime(2 * 60_000)
    })
    await frame()
    const calls = input.onLayout.mock.calls as [StagesLayout][]
    expect(calls.map(([{ stages }]) => stages[0].ambiance)).toEqual(['before', 'during'])
  })
})

describe('useStages view bottom', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  // Given a measure that reports a 600 px scroller, then a 420 px one with every box unchanged
  // When the hook measures twice
  // Then the layout carries the scroller height and the height-only change is published
  test('viewBottom follows the scroller height and a height-only change publishes', async () => {
    const scroller = document.createElement('div')
    document.body.append(scroller)
    measure.next = gridAt(100)
    const onLayout = vi.fn()
    const input = { festivals: [festival], people: [], attendance: [], onLayout }
    const ref = { current: scroller }
    const { result } = renderHook(() => useStages(ref, input))
    await frame()
    expect(result.current?.viewBottom).toBe(600)
    measure.next = { ...gridAt(100), viewBottom: 420 }
    markStagesDirty(scroller)
    await frame()
    expect(onLayout).toHaveBeenCalledTimes(2)
    expect(result.current?.viewBottom).toBe(420)
  })
})
