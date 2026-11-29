// Layout bail-out of the scene stages (003 perf pass R2/P02, R1): a re-measure that moved nothing
// keeps the previous layout, so the overlay neither re-renders nor redraws; a real change reaches
// the engine sink from the measure frame itself.
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { sceneSpec, type SceneSpec } from '@/domain/scene-spec'
import type { StageBox } from '@/domain/stage-layout'
import type { Attendance, Festival, Person } from '@/domain/types'
import type { GridMeasure } from '@/features/scenes/measure'
import { markStagesDirty, sameLayout, useStages, type StagesLayout } from '@/features/scenes/useStages'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const measure = vi.hoisted(() => ({ next: null as GridMeasure | null }))
vi.mock('@/features/scenes/measure', () => ({ measureGrid: () => measure.next }))

const spec = (festivalId: string, segment = 0): SceneSpec =>
  sceneSpec({ festivalId, camping: false, musicStyle: '', attendeeColors: [], segment, days: 3 })

const box = (festivalId: string, left: number, top = 100): StageBox => ({
  festivalId, segment: 0, days: 3, firstDate: '2027-06-15', left, top, right: left + 480, bottom: top + 130,
})

function layout(viewTop: number, ...stages: [StageBox, SceneSpec, number?][]): StagesLayout {
  return { viewTop, stages: stages.map(([b, s, free]) => ({ box: b, spec: s, freeHeight: free ?? 70 })) }
}

describe('sameLayout', () => {
  const a = spec('f-a')
  const b = spec('f-b')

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

  // Given the same boxes with a re-seeded spec, another order or one stage more
  // When the layouts are compared
  // Then they differ (robustness: identity, order and count all matter)
  test('a new spec object, another order or another count differs', () => {
    const before = layout(40, [box('f-a', 0), a], [box('f-b', 480), b])
    expect(sameLayout(before, layout(40, [box('f-a', 0), spec('f-a')], [box('f-b', 480), b]))).toBe(false)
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
  return { cells, segments, barBottoms: new Map([['2027-06-14', top + 52]]), viewTop: 40 }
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
    document.body.innerHTML = ''
  })

  // Given a measured calendar whose stage did not move
  // When three more passes run (hover, focus, unrelated mutation)
  // Then the sink got one layout and the hook kept returning the same object
  test('identical passes publish nothing', async () => {
    const onLayout = vi.fn()
    const ref = { current: scroller }
    const input = { festivals: [festival], people: [], attendance: [], maxCharacters: undefined, onLayout }
    const { result } = renderHook(() => useStages(ref, input, true))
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
    const input = { festivals: [festival], people: [], attendance: [], maxCharacters: undefined, onLayout }
    const { result } = renderHook(() => {
      rendered = useStages(ref, input, true)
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
  // Then that pass keeps the old scene; the re-seeded one is published only after the frame painted
  test('an attendance change re-seeds after the paint', async () => {
    const onLayout = vi.fn()
    const ref = { current: scroller }
    const people: Person[] = [{ id: 'p1', name: 'Théo', color: '#3A86FF', updatedAt: OLD }]
    const base = { festivals: [festival], people, maxCharacters: undefined, onLayout }
    const { rerender } = renderHook(({ attendance }) => useStages(ref, { ...base, attendance }, true), {
      initialProps: { attendance: [] as Attendance[] },
    })
    await frame()
    rerender({ attendance: [{ festivalId: 'f-a', personId: 'p1', updatedAt: OLD }] })
    markStagesDirty(scroller)
    await frame()
    expect(onLayout).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onLayout).toHaveBeenCalledTimes(2))
    const [{ stages }] = onLayout.mock.calls[1] as [StagesLayout]
    expect(stages[0].spec.characters.some((c) => c.outfit === '#3A86FF')).toBe(true)
  })
})
