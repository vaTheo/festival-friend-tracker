// Stages of the visible weeks (003 R6): any layout or data change marks the grid dirty, and one
// animation frame then measures it, lays out the stages and pairs each with its seeded scene.
// A pass that changes nothing publishes nothing; a new layout reaches the engine in that same frame.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { startOfWeek } from '@/domain/dates'
import { sceneSpec, type SceneSpec } from '@/domain/scene-spec'
import { stageSpans, type StageBox } from '@/domain/stage-layout'
import type { Attendance, Festival, IsoDate, Person } from '@/domain/types'
import { afterPaint } from './after-paint'
import { addedAttendees, JUMP_WINDOW_MS, jumpingCharacters, requestJump } from './jump-request'
import { measureGrid } from './measure'

export interface SceneStage {
  /** Scroller coordinates, the day-cell area of the stage. */
  box: StageBox
  /** Height under the lowest bar of the row: the camera fits the scene there (R19 scaling rule). */
  freeHeight: number
  spec: SceneSpec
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
  /** Governor level 1 cap (FR-026); undefined keeps the stage cap. */
  maxCharacters: number | undefined
  /** A new attendee's character starts (true) or ends (false) its jump on stage `key` (003 R14). */
  onJump?(key: string, playing: boolean): void
  /** Festival `id` has a jump to play: its stages must animate though not hovered (T090). */
  onPlay?(festivalId: string): void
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
  /** Festival id → ids of its attendees. */
  attendees: Map<string, Set<string>>
  /** Festival id → attendee colours, filled on first use by a visible stage. */
  colors: Map<string, string[]>
}

/** Identifies a stage across layouts, as the engine and the markers do. */
export const stageKeyOf = (box: StageBox) => `${box.festivalId}:${box.segment}`

/** Registers the jump of the characters wearing the colour of a just-added attendee. */
function askJump(spec: SceneSpec, key: string, input: StagesInput, festivalId: string, added: Set<string>) {
  const onJump = input.onJump
  if (!onJump) return
  const characters = jumpingCharacters(spec, input.people, input.attendance, festivalId, added)
  if (characters.length === 0) return
  // Before the engine gets the new spec (same frame): the jump starts on its first animated frame.
  input.onPlay?.(festivalId)
  requestJump(spec, {
    characters,
    before: performance.now() + JUMP_WINDOW_MS,
    onStart: () => onJump(key, true),
    onEnd: () => onJump(key, false),
  })
}

// Same key → same spec object, so a scroll re-lays out boxes without re-seeding scenes.
function specKey(festival: Festival, segment: number, days: number, colors: string[], maxCharacters: number | undefined) {
  return [festival.id, segment, days, festival.camping, festival.musicStyle, colors.join(','), maxCharacters].join('|')
}

function derive({ festivals, attendance }: StagesInput): Derived {
  const attendees = new Map<string, Set<string>>()
  for (const { festivalId, personId } of attendance) {
    const ids = attendees.get(festivalId)
    if (ids) ids.add(personId)
    else attendees.set(festivalId, new Set([personId]))
  }
  return {
    byId: new Map(festivals.map((f) => [f.id, f])),
    startDates: new Map(festivals.map((f) => [f.id, f.startDate])),
    attendees,
    colors: new Map(),
  }
}

function attendeeColors(input: StagesInput, derived: Derived, festivalId: string): string[] {
  let colors = derived.colors.get(festivalId)
  if (!colors) {
    const ids = derived.attendees.get(festivalId)
    // Display order of the bar dots: people order, as RollingCalendar lists attendees.
    colors = ids ? input.people.filter((p) => ids.has(p.id)).map((p) => p.color) : []
    derived.colors.set(festivalId, colors)
  }
  return colors
}

const near = (a: number, b: number) => Math.abs(a - b) <= 0.5

/**
 * Same stages (keys in order, spec objects, boxes and free height within 0.5 px) under the same
 * header: a re-measure after a hover or an unrelated mutation must not re-render nor redraw.
 */
export function sameLayout(a: StagesLayout, b: StagesLayout): boolean {
  if (a.viewTop !== b.viewTop || a.stages.length !== b.stages.length) return false
  return a.stages.every((s, i) => {
    const t = b.stages[i]
    const x = s.box
    const y = t.box
    return (
      s.spec === t.spec &&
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

function layoutStages(
  scroller: HTMLElement,
  input: StagesInput,
  derived: Derived,
  cache: Map<string, SceneSpec>,
  added: Map<string, Set<string>>,
): StagesLayout {
  const { cells, segments, barBottoms, viewTop } = measureGrid(scroller)
  const { byId, startDates } = derived
  const used = new Map<string, SceneSpec>()
  const stages: SceneStage[] = []
  // The moving festival's preview still owns its cells (no other scene slides under it), unstaged.
  const hidden = scroller.dataset.stagesHidden
  for (const box of stageSpans(cells, segments, startDates)) {
    const festival = byId.get(box.festivalId)
    if (!festival || festival.id === hidden) continue
    const colors = attendeeColors(input, derived, festival.id)
    const key = specKey(festival, box.segment, box.days, colors, input.maxCharacters)
    const cached = cache.get(key)
    const spec =
      cached ??
      sceneSpec({
        festivalId: festival.id,
        camping: festival.camping,
        musicStyle: festival.musicStyle,
        attendeeColors: colors,
        segment: box.segment,
        days: box.days,
        maxCharacters: input.maxCharacters,
      })
    const fresh = added.get(festival.id)
    if (!cached && fresh) askJump(spec, stageKeyOf(box), input, festival.id, fresh)
    used.set(key, spec)
    const barBottom = barBottoms.get(startOfWeek(box.firstDate)) ?? box.top
    stages.push({ box, freeHeight: box.bottom - Math.max(box.top, barBottom), spec })
  }
  // Keep only what is on screen: the cache never grows with the scrolled range.
  cache.clear()
  for (const [key, spec] of used) cache.set(key, spec)
  return { stages, viewTop }
}

/**
 * Null until the first measure; afterwards the stages of the visible rows. `enabled` false
 * (below SCENES_QUERY) observes nothing and measures nothing.
 */
export function useStages(
  scrollerRef: RefObject<HTMLElement | null>,
  { festivals, people, attendance, maxCharacters, onJump, onLayout, onPlay }: StagesInput,
  enabled: boolean,
): StagesLayout | null {
  const [layout, setLayout] = useState<StagesLayout | null>(null)
  const input = useRef<StagesInput>({ festivals, people, attendance, maxCharacters, onJump, onLayout, onPlay })
  const derived = useRef<Derived | null>(null)
  // Attendees added since the last measure pass; that pass hands them to the new specs, then forgets.
  const added = useRef(new Map<string, Set<string>>())
  const markDirty = useRef<() => void>(() => {})

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!enabled || !scroller) return
    const cache = new Map<string, SceneSpec>()
    let frame = 0
    let shown: StagesLayout | null = null
    // A resized canvas must be redrawn even when every box stayed put (still mode has no loop).
    let resized = false
    // All reads of a frame happen in one pass, after the layout settled (R6, no interleaved writes).
    const dirty = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const pending = added.current
        added.current = new Map()
        derived.current ??= derive(input.current)
        const next = layoutStages(scroller, input.current, derived.current, cache, pending)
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
    scroller.addEventListener('scroll', dirty, { passive: true })
    scroller.addEventListener(STAGES_DIRTY, dirty)
    resize?.observe(scroller)
    // Row heights change inside a fixed-size scroller: watch the grid box too.
    if (scroller.firstElementChild) resize?.observe(scroller.firstElementChild)
    // Range growth, drag preview, "+N" and `--row-height` changes (style on the scroller itself).
    const mutations = new MutationObserver(dirty)
    mutations.observe(scroller, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] })
    dirty()
    return () => {
      markDirty.current = () => {}
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', dirty)
      scroller.removeEventListener(STAGES_DIRTY, dirty)
      resize?.disconnect()
      mutations.disconnect()
      setLayout(null)
    }
  }, [scrollerRef, enabled])

  // Festival or people edits and a governor step change kinds, colours and counts even when no box moves.
  useEffect(() => {
    const apply = () => {
      const before = input.current
      // Without scenes no pass would consume them.
      if (enabled && before.attendance !== attendance) {
        for (const [id, personIds] of addedAttendees(before, { festivals, attendance })) {
          added.current.set(id, new Set([...(added.current.get(id) ?? []), ...personIds]))
        }
      }
      const changed = before.festivals !== festivals || before.people !== people || before.attendance !== attendance
      if (changed) derived.current = null
      input.current = { festivals, people, attendance, maxCharacters, onJump, onLayout, onPlay }
      markDirty.current()
    }
    const now = input.current
    // T083: a "Je viens" click re-seeds that festival's scenes only once its label has painted; until
    // then every pass (the bar's new dot mutates the grid) still uses the previous attendance.
    const attendanceOnly =
      enabled &&
      now.attendance !== attendance &&
      now.festivals === festivals &&
      now.people === people &&
      now.maxCharacters === maxCharacters
    if (attendanceOnly) return afterPaint(apply)
    apply()
  }, [festivals, people, attendance, maxCharacters, onJump, onLayout, onPlay, enabled])

  return layout
}
