// Stages of the visible weeks (003 R6): any layout or data change marks the grid dirty, and one
// animation frame then measures it, lays out the stages and pairs each with its seeded scene.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { startOfWeek } from '@/domain/dates'
import { sceneSpec, type SceneSpec } from '@/domain/scene-spec'
import { stageSpans, type StageBox } from '@/domain/stage-layout'
import type { Attendance, Festival, IsoDate, Person } from '@/domain/types'
import { visibleTop } from '@/features/calendar/grid-dom'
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
}

/** Identifies a stage across layouts, as the engine and the markers do. */
export const stageKeyOf = (box: StageBox) => `${box.festivalId}:${box.segment}`

/** Registers the jump of the characters wearing the colour of a just-added attendee. */
function askJump(spec: SceneSpec, key: string, input: StagesInput, festivalId: string, added: Set<string>) {
  const onJump = input.onJump
  if (!onJump) return
  const characters = jumpingCharacters(spec, input.people, input.attendance, festivalId, added)
  if (characters.length === 0) return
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

function attendeeColors({ people, attendance }: StagesInput, festivalId: string): string[] {
  // Display order of the bar dots: people order, as RollingCalendar lists attendees.
  return people.filter((p) => attendance.some((a) => a.festivalId === festivalId && a.personId === p.id)).map((p) => p.color)
}

function layoutStages(
  scroller: HTMLElement,
  input: StagesInput,
  cache: Map<string, SceneSpec>,
  added: Map<string, Set<string>>,
): StagesLayout {
  const { cells, segments, barBottoms } = measureGrid(scroller)
  const byId = new Map(input.festivals.map((f) => [f.id, f]))
  const startDates = new Map<string, IsoDate>(input.festivals.map((f) => [f.id, f.startDate]))
  const used = new Map<string, SceneSpec>()
  const stages: SceneStage[] = []
  // The moving festival's preview still owns its cells (no other scene slides under it), unstaged.
  const hidden = scroller.dataset.stagesHidden
  for (const box of stageSpans(cells, segments, startDates)) {
    const festival = byId.get(box.festivalId)
    if (!festival || festival.id === hidden) continue
    const colors = attendeeColors(input, festival.id)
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
  return { stages, viewTop: visibleTop(scroller) - scroller.getBoundingClientRect().top }
}

/**
 * Null until the first measure; afterwards the stages of the visible rows. `enabled` false
 * (below SCENES_QUERY) observes nothing and measures nothing.
 */
export function useStages(
  scrollerRef: RefObject<HTMLElement | null>,
  { festivals, people, attendance, maxCharacters, onJump }: StagesInput,
  enabled: boolean,
): StagesLayout | null {
  const [layout, setLayout] = useState<StagesLayout | null>(null)
  const input = useRef<StagesInput>({ festivals, people, attendance, maxCharacters, onJump })
  // Attendees added since the last measure pass; that pass hands them to the new specs, then forgets.
  const added = useRef(new Map<string, Set<string>>())
  const markDirty = useRef<() => void>(() => {})

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!enabled || !scroller) return
    const cache = new Map<string, SceneSpec>()
    let frame = 0
    // All reads of a frame happen in one pass, after the layout settled (R6, no interleaved writes).
    const dirty = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const pending = added.current
        added.current = new Map()
        setLayout(layoutStages(scroller, input.current, cache, pending))
      })
    }
    markDirty.current = dirty
    scroller.addEventListener('scroll', dirty, { passive: true })
    scroller.addEventListener(STAGES_DIRTY, dirty)
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(dirty)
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
    const before = input.current
    // Without scenes no pass would consume them.
    if (enabled && before.attendance !== attendance) {
      for (const [id, personIds] of addedAttendees(before, { festivals, attendance })) {
        added.current.set(id, new Set([...(added.current.get(id) ?? []), ...personIds]))
      }
    }
    input.current = { festivals, people, attendance, maxCharacters, onJump }
    markDirty.current()
  }, [festivals, people, attendance, maxCharacters, onJump, enabled])

  return layout
}
