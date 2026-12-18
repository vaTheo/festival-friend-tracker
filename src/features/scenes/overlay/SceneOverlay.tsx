// Scene overlay of the calendar (contracts/ui.md "Festival scenes", 006 "Calendar"): the root always
// mirrors the runtime state; at every width (006 T129) it loads the engine lazily and mirrors each stage as an
// invisible marker for the tests (scene, cast segment, ambiance, walk, reaction). It sits behind the
// scroller and never takes the pointer: the stage under the pointer is found from the scroller's own
// pointer events (T090), and a press on a character is claimed there before the calendar sees it (R10).
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { outfitsMarker } from '@/domain/scene-people'
import { pickBoostedStage, type Box } from '@/domain/stage-layout'
import type { Attendance, Festival, Person } from '@/domain/types'
import { createLossHistory, type DetailLevel, type LossStep } from '@/features/scenes/engine/governor'
import type { EngineState, HoverEngine, SceneStage, StageMarks, StageStatuses } from '@/features/scenes/engine/scene-engine'
import { markScenesReady } from '@/lib/page-ready'
import { ANY_COARSE_QUERY, REDUCED_MOTION_QUERY, useMediaQuery } from '@/lib/use-media-query'
import { whenIdle } from '@/lib/when-idle'
import { CLICK_BUBBLE_MS, NameBubbles, sameTarget, type BubbleTarget, type HeadPoint } from './NameBubbles'
import { stageKeyOf, useStages, type StagesLayout } from './useStages'

type EngineModule = typeof import('@/features/scenes/engine/scene-engine')
type SceneState = 'loading' | 'unsupported' | EngineState
/** `touch`: the topmost fully visible stage gets the smooth rate when no mouse hovers one (010 R8). */
type BoostMode = 'touch' | 'mouse'

interface SceneOverlayProps {
  scrollerRef: RefObject<HTMLElement | null>
  festivals: Festival[]
  people: Person[]
  attendance: Attendance[]
}

interface Status {
  state: SceneState
  ready: boolean
}

const LOADING: Status = { state: 'loading', ready: false }
const UNSUPPORTED: Status = { state: 'unsupported', ready: true }
// Fallback where `requestIdleCallback` is missing (Safari): first paint is long done by then (R11).
const IDLE_FALLBACK_MS = 200
// A busy boot never starves the idle callback: the 5 s loader cap is not the only bound (perf R6).
const IDLE_TIMEOUT_MS = 1500

// Never claimed: bars (open, drag, stretch), "+N" and every other control keep their press (R10).
const OWN_PRESS = '[data-testid="festival-bar"], button, a, [role="button"]'
// What the calendar listens to after a press: FullCalendar (mousedown, touchstart, click) and React.
const CLAIMED_EVENTS = ['mousedown', 'touchstart', 'click'] as const
const CAPTURE = { capture: true, passive: true } as const
// The boost moves only once the page has stood still this long: a fling never re-picks (010 FR-004, R5).
const BOOST_SETTLE_MS = 300

function modeAtStart(): BoostMode {
  return typeof window.matchMedia === 'function' && window.matchMedia(ANY_COARSE_QUERY).matches ? 'touch' : 'mouse'
}

/** Box bounding every open `[role=dialog]`, in scroller coordinates; null when none shows (010 R7). */
function coveredBox(scroller: HTMLElement): Box | null {
  let cover: Box | null = null
  for (const el of document.querySelectorAll('[role="dialog"]')) {
    const r = el.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) continue
    cover = cover
      ? { left: Math.min(cover.left, r.left), top: Math.min(cover.top, r.top), right: Math.max(cover.right, r.right), bottom: Math.max(cover.bottom, r.bottom) }
      : { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
  }
  if (!cover) return null
  const o = scroller.getBoundingClientRect()
  return { left: cover.left - o.left, top: cover.top - o.top, right: cover.right - o.left, bottom: cover.bottom - o.top }
}

/** Key of the stage whose day cells contain the scroller point (x, y), below the weekday header. */
function stageAt(layout: StagesLayout | null, x: number, y: number): string | null {
  if (!layout || y < layout.viewTop) return null
  const hit = layout.stages.find(({ box }) => x >= box.left && x < box.right && y >= box.top && y < box.bottom)
  return hit ? stageKeyOf(hit.box) : null
}

type MarkerProps = SceneStage & { marks: StageMarks | undefined; boosted: boolean }

function sameMarker(a: MarkerProps, b: MarkerProps): boolean {
  const x = a.marks
  const y = b.marks
  return (
    a.cast === b.cast &&
    a.scene === b.scene &&
    a.castHere === b.castHere &&
    a.ambiance === b.ambiance &&
    a.boosted === b.boosted &&
    x?.smooth === y?.smooth &&
    x?.active === y?.active &&
    x?.fading === y?.fading &&
    x?.leavers === y?.leavers &&
    x?.walking === y?.walking &&
    x?.reaction === y?.reaction &&
    a.box.festivalId === b.box.festivalId &&
    a.box.segment === b.box.segment &&
    a.box.left === b.box.left &&
    a.box.top === b.box.top &&
    a.box.right === b.box.right &&
    a.box.bottom === b.box.bottom
  )
}

// Test and a11y mirror only: memoised so a walk, a reaction or one moved stage re-renders one marker.
const StageMarker = memo(function StageMarker({ box, scene, cast, castHere, ambiance, marks, boosted }: MarkerProps) {
  const attendees = castHere ? cast.length : 0
  return (
    <div
      data-testid="scene-stage"
      data-festival-id={box.festivalId}
      data-segment={box.segment}
      data-scene={scene}
      data-cast={castHere || undefined}
      data-ambiance={ambiance}
      data-characters={attendees + (marks?.leavers ?? 0)}
      data-attendee-characters={attendees}
      data-outfits={castHere ? outfitsMarker(cast) : undefined}
      data-walking={marks?.walking ?? undefined}
      data-reaction={marks?.reaction ?? undefined}
      data-stage-active={marks?.active || undefined}
      data-fading={marks?.fading || undefined}
      data-boosted={boosted || undefined}
      data-smooth={marks?.smooth || undefined}
      className="invisible absolute"
      style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }}
    />
  )
}, sameMarker)

export function SceneOverlay({ scrollerRef, festivals, people, attendance }: SceneOverlayProps) {
  const still = useMediaQuery(REDUCED_MOTION_QUERY)
  const [engineModule, setEngineModule] = useState<EngineModule | null>(null)
  const [status, setStatus] = useState<Status>(LOADING)
  // Governor level of the live engine (0 or 2, still mode), mirrored for the tests.
  const [detail, setDetail] = useState<DetailLevel>(0)
  // Graphics losses of this page, across engines (006 R6): the 2nd restarts the canvas without
  // antialiasing, the 3rd gives the scenes up.
  const losses = useRef(createLossHistory())
  const [antialias, setAntialias] = useState(true)
  const [gaveUp, setGaveUp] = useState(false)
  const onLoss = useCallback((step: Exclude<LossStep, 'restore'>) => {
    if (step === 'no-antialias') setAntialias(false)
    else setGaveUp(true)
  }, [])
  // What each stage plays now, as the engine reports it (markers only).
  const [statuses, setStatuses] = useState<StageStatuses>(() => new Map())
  const engine = useRef<HoverEngine | null>(null)
  // Latest layout of the measure frame (the `layout` state renders one task later).
  const latest = useRef<StagesLayout | null>(null)
  // Last pointer position over the scroller in client pixels, null when outside (T090).
  const pointer = useRef<{ x: number; y: number } | null>(null)
  // Scroller box origin, read once per pointer entry or window resize: never during a scroll.
  const origin = useRef<DOMRect | null>(null)
  // Stage under a mouse pointer (touch never sets it).
  const hovered = useRef<string | null>(null)
  // Touch boost (010): the input mode never goes back to mouse; the boosted key changes only in pick().
  const [boostMode, setBoostMode] = useState<BoostMode>(modeAtStart)
  const mode = useRef(boostMode)
  const boosted = useRef<string | null>(null)
  const [boostedKey, setBoostedKey] = useState<string | null>(null)
  const pickTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // The one focus key the engine got (010 R1): the mouse key wins, else the boost in touch mode.
  const focus = useRef<string | null>(null)
  const applyRate = useCallback(() => {
    const key = hovered.current ?? (mode.current === 'touch' ? boosted.current : null)
    if (key === focus.current) return
    focus.current = key
    engine.current?.hover(key)
  }, [])
  // Bubble of the character under a fine pointer, and of the last one clicked or tapped (R11).
  const [hoverBubble, setHoverBubble] = useState<BubbleTarget | null>(null)
  const [clickBubble, setClickBubble] = useState<BubbleTarget | null>(null)
  const hoverRef = useRef<BubbleTarget | null>(null)
  const setHover = useCallback((next: BubbleTarget | null) => {
    if (sameTarget(hoverRef.current, next)) return
    hoverRef.current = next
    setHoverBubble(next)
  }, [])
  const headOf = useCallback((key: string, personId: string): HeadPoint | null => engine.current?.head(key, personId) ?? null, [])
  /** Re-finds the hovered stage from the last pointer position: box math only, no layout read. */
  const resolveHover = useCallback(() => {
    const at = pointer.current
    const box = origin.current
    const key = at && box ? stageAt(latest.current, at.x - box.left, at.y - box.top) : null
    if (key === hovered.current) return
    hovered.current = key
    applyRate()
  }, [applyRate])
  /** Character under the last pointer position, bars and controls excluded by the caller; null when none. */
  const characterAtPointer = useCallback((): BubbleTarget | null => {
    const at = pointer.current
    const box = origin.current
    const hit = at && box ? engine.current?.pick(at.x - box.left, at.y - box.top) : null
    return hit ? { key: hit.key, personId: hit.personId } : null
  }, [])
  /** Topmost fully visible stage of the settled page becomes the boost (010 FR-001, FR-009). */
  const pick = useCallback(() => {
    pickTimer.current = undefined
    const at = latest.current
    const scroller = scrollerRef.current
    if (!at || !scroller) return
    const chosen = pickBoostedStage(at.stages.map((s) => s.box), { top: at.viewTop, bottom: at.viewBottom }, coveredBox(scroller))
    const key = chosen ? stageKeyOf(chosen) : null
    if (key !== boosted.current) {
      boosted.current = key
      setBoostedKey(key)
    }
    applyRate()
  }, [scrollerRef, applyRate])
  // Every change restarts the wait, so no pick (and no dialog read) ever runs in a scroll frame. A mouse
  // device returns here: no timer, nothing new per layout (FR-005).
  const schedulePick = useCallback(() => {
    if (mode.current !== 'touch') return
    clearTimeout(pickTimer.current)
    pickTimer.current = setTimeout(pick, BOOST_SETTLE_MS)
  }, [pick])
  const enterTouch = useCallback(() => {
    if (mode.current === 'touch') return
    mode.current = 'touch'
    setBoostMode('touch')
    schedulePick()
  }, [schedulePick])
  const onLayout = useCallback(
    (next: StagesLayout) => {
      latest.current = next
      engine.current?.setStages(next.stages, next.viewTop)
      // A scroll moves the stages under a still pointer.
      resolveHover()
      if (hoverRef.current) setHover(characterAtPointer())
      schedulePick()
    },
    [resolveHover, setHover, characterAtPointer, schedulePick],
  )
  const layout = useStages(scrollerRef, { festivals, people, attendance, onLayout })
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Read at creation only: a change is applied with `setMode`, without a new context.
  const stillRef = useRef(still)
  const measured = layout !== null

  // Download and evaluate the chunk at the first idle period, while the calendar lays out; the
  // engine itself still waits for the first measure (R11).
  useEffect(() => {
    if (engineModule || status.state === 'unsupported') return
    let live = true
    const cancel = whenIdle(
      () => {
        import('@/features/scenes/engine/scene-engine')
          .then((mod) => live && setEngineModule(mod))
          .catch(() => live && setStatus(UNSUPPORTED))
      },
      IDLE_TIMEOUT_MS,
      IDLE_FALLBACK_MS,
    )
    return () => {
      live = false
      cancel()
    }
  }, [engineModule, status.state])

  // The canvas exists once the chunk is here and the grid measured; the engine lives as long as it.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!engineModule || !canvas || gaveUp) return
    try {
      engine.current = engineModule.createSceneEngine(canvas, {
        mode: stillRef.current ? 'still' : 'running',
        antialias,
        losses: losses.current,
        onLoss,
        onState: (state, ready) => setStatus({ state, ready }),
        onDetail: setDetail,
        onStatus: setStatuses,
      })
    } catch {
      setStatus(UNSUPPORTED)
      return
    }
    // A new engine starts with no focus: send it the current one.
    focus.current = null
    applyRate()
    // Later layouts arrive through onLayout; the one measured before the engine existed, here.
    if (latest.current) engine.current.setStages(latest.current.stages, latest.current.viewTop)
    return () => {
      engine.current?.dispose()
      engine.current = null
      setStatuses(new Map())
      // A disposed engine never reports again: the root must not keep its stale running state.
      // Its governor goes with it, so the next engine starts at full detail.
      setStatus(LOADING)
      setDetail(0)
    }
  }, [engineModule, measured, antialias, gaveUp, onLoss, applyRate])

  // A card or sheet mounts or leaves as a child of the body (Radix portal): the covered box changes (R7).
  useEffect(() => {
    if (boostMode !== 'touch') return
    const watcher = new MutationObserver(schedulePick)
    watcher.observe(document.body, { childList: true })
    return () => {
      watcher.disconnect()
      clearTimeout(pickTimer.current)
    }
  }, [boostMode, schedulePick])

  useLayoutEffect(() => {
    stillRef.current = still
    engine.current?.setMode(still ? 'still' : 'running')
  }, [still])

  // T090 hover: passive listeners on the scroller, so FullCalendar's clicks and drags are untouched.
  // Touch has no hover.
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      pointer.current = { x: event.clientX, y: event.clientY }
      origin.current ??= scroller.getBoundingClientRect()
      resolveHover()
      setHover((event.target as Element).closest(OWN_PRESS) ? null : characterAtPointer())
    }
    const onLeave = () => {
      pointer.current = null
      origin.current = null
      resolveHover()
      setHover(null)
    }
    const onResize = () => {
      origin.current = null
    }
    scroller.addEventListener('pointermove', onMove, { passive: true })
    scroller.addEventListener('pointerleave', onLeave, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })
    return () => {
      scroller.removeEventListener('pointermove', onMove)
      scroller.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('resize', onResize)
      onLeave()
    }
  }, [scrollerRef, resolveHover, setHover, characterAtPointer])

  // R10 claim: capture listeners on the scroller run before FullCalendar's and React's. A press on a
  // character plays its reaction and stops this press's events (never preventDefault: native scroll
  // stays); any other press reaches the calendar untouched (FR-021).
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    let claimed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const showClicked = (next: BubbleTarget | null) => {
      clearTimeout(timer)
      setClickBubble(next)
      if (next) timer = setTimeout(() => setClickBubble(null), CLICK_BUBBLE_MS)
    }
    const onDown = (event: PointerEvent) => {
      claimed = false
      // A finger or a pen on the calendar: the device has touch even if the media query hid it (R8).
      if (event.pointerType === 'touch' || event.pointerType === 'pen') enterTouch()
      if (!event.isPrimary) return
      const live = engine.current
      const box = scroller.getBoundingClientRect()
      const hit = live && !(event.target as Element).closest(OWN_PRESS) ? live.pick(event.clientX - box.left, event.clientY - box.top) : null
      // The next press replaces the bubble, or clears it when it is not on a character (R10).
      showClicked(hit && { key: hit.key, personId: hit.personId })
      if (!live || !hit) return
      claimed = true
      event.stopPropagation()
      live.click(hit)
    }
    const swallow = (event: Event) => {
      // A keyboard click (detail 0) is not part of the press, even one that never clicked.
      if (!claimed || (event instanceof MouseEvent && event.type === 'click' && event.detail === 0)) return
      event.stopPropagation()
      if (event.type === 'click') claimed = false
    }
    // A tap that turns into a native pan ends the claim but keeps the name: the reaction already played.
    const release = () => {
      claimed = false
    }
    scroller.addEventListener('pointerdown', onDown, CAPTURE)
    scroller.addEventListener('pointercancel', release, CAPTURE)
    for (const type of CLAIMED_EVENTS) scroller.addEventListener(type, swallow, CAPTURE)
    return () => {
      scroller.removeEventListener('pointerdown', onDown, CAPTURE)
      scroller.removeEventListener('pointercancel', release, CAPTURE)
      for (const type of CLAIMED_EVENTS) scroller.removeEventListener(type, swallow, CAPTURE)
      clearTimeout(timer)
    }
  }, [scrollerRef, enterTouch])

  const shown: Status = gaveUp ? UNSUPPORTED : status
  const engineOn = shown.state === 'running' || shown.state === 'still' || shown.state === 'paused'
  const withCanvas = measured && engineModule !== null && shown.state !== 'unsupported'
  const mirror = { 'data-scene-state': shown.state, 'data-scenes-ready': String(shown.ready) }
  // T082: the page loader leaves on the first ready (no fade when no scene can ever draw).
  useEffect(() => {
    if (shown.ready) markScenesReady(shown.state === 'unsupported')
  }, [shown.ready, shown.state])

  return (
    <>
      <div
        data-testid="scene-overlay"
        aria-hidden="true"
        {...mirror}
        data-boost-mode={boostMode}
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {withCanvas && (
          // A restart without antialiasing needs a new context, so a new canvas element.
          <canvas
            key={antialias ? 'smooth' : 'plain'}
            ref={canvasRef}
            data-testid="scene-canvas"
            aria-hidden="true"
            role="presentation"
            data-scene-detail={detail}
            {...mirror}
            className="pointer-events-none absolute inset-0 size-full"
          />
        )}
        {/* Partly scrolled-under top rows keep their drawing (clipped) but get no marker:
            a marker box is the whole stage and must stay below the weekday header. */}
        {engineOn &&
          layout?.stages
            .filter(({ box }) => box.top >= layout.viewTop - 1)
            .map((stage) => {
              const key = stageKeyOf(stage.box)
              return <StageMarker key={key} {...stage} marks={statuses.get(key)} boosted={key === boostedKey} />
            })}
      </div>
      <NameBubbles target={hoverBubble ?? clickBubble} people={people} headOf={headOf} />
    </>
  )
}
