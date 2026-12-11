// Stages of the visible weeks (003 R6): any layout or data change marks the grid dirty, and one
// animation frame then measures it, lays out the stages and gives each its festival's cast, scene,
// ambiance and cast flag (006 R12). A pass that changes nothing publishes nothing; a new layout
// reaches the engine in that same frame, and the engine turns a new cast into a walk-in or a farewell.
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Ambiance } from '@/domain/ambiance'
import { startOfWeek, toIsoDate } from '@/domain/dates'
import { castOf, type CastMember } from '@/domain/scene-people'
import { effectiveScene, type SceneKey } from '@/domain/scene-pick'
import { castSegment, stageSpans, type StageBox } from '@/domain/stage-layout'
import type { Attendance, Festival, IsoDate, Person } from '@/domain/types'
import { afterPaint } from './after-paint'
import { ambianceOf, subscribeAmbiance } from './ambiance-store'
import { measureGrid } from './measure'

export interface SceneStage {
  /** Scroller coordinates, the day-cell area of the stage. */
  box: StageBox
  /** Height under the lowest bar of the row: the camera fits the scene there (R19 scaling rule). */
  freeHeight: number
  scene: SceneKey
  /** The festival's whole cast, in attendance order; the same array while it is unchanged. */
  cast: readonly CastMember[]
  /** This segment carries the cast (R12); the other segments of the festival are decor only. */
  castHere: boolean
  ambiance: Ambiance
}

export interface StagesLayout {
  stages: SceneStage[]
  /** Bottom of the sticky weekday header, in scroller coordinates: nothing is drawn above it. */
  viewTop: number
}

// Calendar → stages signals on the scroller element, so FullCalendar callbacks reach the hook
// without sharing React state (a new prop identity would re-render ~105 weeks, ADR-0004).
const STAGES_DIRTY = 'fft:stages-dirty'

/** Asks for a re-measure in the next frame (drag start/stop, stretch, range growth). */
export function markStagesDirty(scroller: HTMLElement) {
  scroller.dispatchEvent(new Event(STAGES_DIRTY))
}

/** Hides the stage(s) of festival `id` while its bar moves; null shows them again (spec edge case "while dragging"). */
export function hideStagesOf(scroller: HTMLElement, id: string | null) {
  if (id === null) delete scroller.dataset.stagesHidden
  else scroller.dataset.stagesHidden = id
  markStagesDirty(scroller)
}

interface StagesInput {
  festivals: Festival[]
  people: Person[]
  attendance: Attendance[]
  /**
   * Called from the measure frame itself with each new layout, before React renders it: the engine
   * draws in the frame the cells scrolled in, never one frame behind them (003 R1 of the perf pass).
   */
  onLayout?(layout: StagesLayout): void
}

/** Lookups derived from the input arrays, rebuilt only when one of them changes identity. */
interface Derived {
  byId: Map<string, Festival>
  startDates: Map<string, IsoDate>
  /** Festival id → cast, filled on first use by a visible stage. */
  casts: Map<string, readonly CastMember[]>
}

/** Identifies a stage across layouts, as the engine and the markers do. */
export const stageKeyOf = (box: StageBox) => `${box.festivalId}:${box.segment}`

function derive({ festivals }: StagesInput): Derived {
  return {
    byId: new Map(festivals.map((f) => [f.id, f])),
    startDates: new Map(festivals.map((f) => [f.id, f.startDate])),
    casts: new Map(),
  }
}

/** Milliseconds from `now` to the next local midnight, when ambiances and cast segments can change. */
function msToMidnight(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()
}

const sameCast = (a: readonly CastMember[], b: readonly CastMember[]) =>
  a.length === b.length && a.every((m, i) => m.personId === b[i].personId && m.colour === b[i].colour && m.name === b[i].name)

/**
 * The festival's cast, the array published before when nothing in it changed: an unrelated edit
 * re-derives every lookup, and a new array would read as a cast change to the stage comparison.
 */
function castFor(input: StagesInput, derived: Derived, shown: Map<string, readonly CastMember[]>, festivalId: string) {
  let cast = derived.casts.get(festivalId)
  if (!cast) {
    const next = castOf(input, festivalId)
    const before = shown.get(festivalId)
    cast = before && sameCast(before, next) ? before : next
    derived.casts.set(festivalId, cast)
  }
  return cast
}

const near = (a: number, b: number) => Math.abs(a - b) <= 0.5

/**
 * Same stages (keys in order, casts by identity, scene, flags, boxes and free height within 0.5 px)
 * under the same header: a re-measure after a hover or an unrelated mutation must not re-render nor redraw.
 */
export function sameLayout(a: StagesLayout, b: StagesLayout): boolean {
  if (a.viewTop !== b.viewTop || a.stages.length !== b.stages.length) return false
  return a.stages.every((s, i) => {
    const t = b.stages[i]
    const x = s.box
    const y = t.box
    return (
      s.cast === t.cast &&
      s.scene === t.scene &&
      s.castHere === t.castHere &&
      s.ambiance === t.ambiance &&
      x.festivalId === y.festivalId &&
      x.segment === y.segment &&
      x.days === y.days &&
      x.firstDate === y.firstDate &&
      near(x.left, y.left) &&
      near(x.top, y.top) &&
      near(x.right, y.right) &&
      near(x.bottom, y.bottom) &&
      near(s.freeHeight, t.freeHeight)
    )
  })
}

function layoutStages(scroller: HTMLElement, input: StagesInput, derived: Derived, shown: Map<string, readonly CastMember[]>): StagesLayout {
  const { cells, segments, barBottoms, viewTop } = measureGrid(scroller)
  const { byId, startDates } = derived
  // Read per pass, not per data change: a calendar left open past midnight takes the new day.
  const today = toIsoDate(new Date())
  // The moving festival's preview still owns its cells (no other scene slides under it), unstaged.
  const hidden = scroller.dataset.stagesHidden
  const spans = stageSpans(cells, segments, startDates).filter((box) => byId.has(box.festivalId) && box.festivalId !== hidden)
  const byFestival = new Map<string, StageBox[]>()
  for (const box of spans) byFestival.set(box.festivalId, [...(byFestival.get(box.festivalId) ?? []), box])
  const castBoxes = new Set([...byFestival.values()].map((boxes) => castSegment(boxes, today)))
  const stages = spans.map((box): SceneStage => {
    const festival = byId.get(box.festivalId)!
    const barBottom = barBottoms.get(startOfWeek(box.firstDate)) ?? box.top
    return {
      box,
      freeHeight: box.bottom - Math.max(box.top, barBottom),
      scene: effectiveScene(festival),
      cast: castFor(input, derived, shown, festival.id),
      castHere: castBoxes.has(box),
      ambiance: ambianceOf(festival, today),
    }
  })
  return { stages, viewTop }
}

/**
 * Null until the first measure; afterwards the stages of the visible rows. `enabled` false
 * (below SCENES_QUERY) observes nothing and measures nothing.
 */
export function useStages(
  scrollerRef: RefObject<HTMLElement | null>,
  { festivals, people, attendance, onLayout }: StagesInput,
  enabled: boolean,
): StagesLayout | null {
  const [layout, setLayout] = useState<StagesLayout | null>(null)
  const input = useRef<StagesInput>({ festivals, people, attendance, onLayout })
  const derived = useRef<Derived | null>(null)
  const markDirty = useRef<() => void>(() => {})

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!enabled || !scroller) return
    let frame = 0
    let shown: StagesLayout | null = null
    // A resized canvas must be redrawn even when every box stayed put (still mode has no loop).
    let resized = false
    // All reads of a frame happen in one pass, after the layout settled (R6, no interleaved writes).
    const dirty = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        derived.current ??= derive(input.current)
        const casts = new Map(shown?.stages.map((stage) => [stage.box.festivalId, stage.cast]))
        const next = layoutStages(scroller, input.current, derived.current, casts)
        if (!resized && shown && sameLayout(shown, next)) return
        resized = false
        shown = next
        input.current.onLayout?.(next)
        setLayout(next)
      })
    }
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      resized = true
      dirty()
    })
    markDirty.current = dirty
    // A card switch changes a festival's ambiance with no box moving (FR-025).
    const unsubscribe = subscribeAmbiance(dirty)
    scroller.addEventListener('scroll', dirty, { passive: true })
    scroller.addEventListener(STAGES_DIRTY, dirty)
    resize?.observe(scroller)
    // Row heights change inside a fixed-size scroller: watch the grid box too.
    if (scroller.firstElementChild) resize?.observe(scroller.firstElementChild)
    // Range growth, drag preview, "+N" and `--row-height` changes (style on the scroller itself).
    const mutations = new MutationObserver(dirty)
    mutations.observe(scroller, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] })
    // An untouched calendar still turns "before" into "during" at midnight (FR-023).
    let midnight = 0
    const atMidnight = () => {
      dirty()
      midnight = window.setTimeout(atMidnight, msToMidnight(new Date()))
    }
    midnight = window.setTimeout(atMidnight, msToMidnight(new Date()))
    dirty()
    return () => {
      markDirty.current = () => {}
      unsubscribe()
      cancelAnimationFrame(frame)
      clearTimeout(midnight)
      scroller.removeEventListener('scroll', dirty)
      scroller.removeEventListener(STAGES_DIRTY, dirty)
      resize?.disconnect()
      mutations.disconnect()
      setLayout(null)
    }
  }, [scrollerRef, enabled])

  // Festival or people edits change casts, colours and ambiances even when no box moves.
  useEffect(() => {
    const apply = () => {
      const before = input.current
      const changed = before.festivals !== festivals || before.people !== people || before.attendance !== attendance
      if (changed) derived.current = null
      input.current = { festivals, people, attendance, onLayout }
      markDirty.current()
    }
    const now = input.current
    // T083: a "Je viens" click reaches the scenes only once its label has painted; until then every
    // pass (the bar's new dot mutates the grid) still uses the previous attendance.
    const attendanceOnly =
      enabled &&
      now.attendance !== attendance &&
      now.festivals === festivals &&
      now.people === people
    if (attendanceOnly) return afterPaint(apply)
    apply()
  }, [festivals, people, attendance, onLayout, enabled])

  return layout
}
