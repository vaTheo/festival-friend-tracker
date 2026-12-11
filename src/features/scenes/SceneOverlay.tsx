// Scene overlay of the calendar (contracts/ui.md "Festival scenes", 006 "Calendar"): the root always
// mirrors the runtime state; on desktop it loads the engine lazily and mirrors each stage as an
// invisible marker for the tests (scene, cast segment, ambiance, walk, reaction). It sits behind the
// scroller and never takes the pointer: the stage under the pointer is found from the scroller's own
// pointer events (T090), and a press on a character is claimed there before the calendar sees it (R10).
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Attendance, Festival, Person } from '@/domain/types'
import { markScenesReady } from '@/features/shell/page-ready'
import { REDUCED_MOTION_QUERY, SCENES_QUERY, useMediaQuery } from '@/lib/use-media-query'
import { whenIdle } from '@/lib/when-idle'
import { createLossHistory, type DetailLevel, type LossStep } from './governor'
import type { EngineState, HoverEngine, StageMarks, StageStatuses } from './engine/scene-engine'
import { NameBubbles, type BubbleTarget, type HeadPoint } from './NameBubbles'
import { stageKeyOf, useStages, type SceneStage, type StagesLayout } from './useStages'

type EngineModule = typeof import('./engine/scene-engine')
type SceneState = 'off' | 'loading' | 'unsupported' | EngineState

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
// A click bubble leaves after this long if no other press or hover replaces it (touch has no hover to clear it).
const CLICK_BUBBLE_MS = 3000

const sameTarget = (a: BubbleTarget | null, b: BubbleTarget | null) => a?.key === b?.key && a?.personId === b?.personId

/** Key of the stage whose day cells contain the scroller point (x, y), below the weekday header. */
function stageAt(layout: StagesLayout | null, x: number, y: number): string | null {
  if (!layout || y < layout.viewTop) return null
  const hit = layout.stages.find(({ box }) => x >= box.left && x < box.right && y >= box.top && y < box.bottom)
  return hit ? stageKeyOf(hit.box) : null
}

type MarkerProps = SceneStage & { marks: StageMarks | undefined }

function sameMarker(a: MarkerProps, b: MarkerProps): boolean {
  const x = a.marks
  const y = b.marks
  return (
    a.cast === b.cast &&
    a.scene === b.scene &&
    a.castHere === b.castHere &&
    a.ambiance === b.ambiance &&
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
const StageMarker = memo(function StageMarker({ box, scene, cast, castHere, ambiance, marks }: MarkerProps) {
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
      data-walking={marks?.walking ?? undefined}
      data-reaction={marks?.reaction ?? undefined}
      data-stage-active={marks?.active || undefined}
      data-fading={marks?.fading || undefined}
      className="invisible absolute"
      style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }}
    />
  )
}, sameMarker)

export function SceneOverlay({ scrollerRef, festivals, people, attendance }: SceneOverlayProps) {
  const scenesOn = useMediaQuery(SCENES_QUERY)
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
  const hovered = useRef<string | null>(null)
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
    engine.current?.hover(key)
  }, [])
  /** Character under the last pointer position, bars and controls excluded by the caller; null when none. */
  const characterAtPointer = useCallback((): BubbleTarget | null => {
    const at = pointer.current
    const box = origin.current
    const hit = at && box ? engine.current?.pick(at.x - box.left, at.y - box.top) : null
    return hit ? { key: hit.key, personId: hit.personId } : null
  }, [])
  const onLayout = useCallback(
    (next: StagesLayout) => {
      latest.current = next
      engine.current?.setStages(next.stages, next.viewTop)
      // A scroll moves the stages under a still pointer.
      resolveHover()
      if (hoverRef.current) setHover(characterAtPointer())
    },
    [resolveHover, setHover, characterAtPointer],
  )
  const layout = useStages(scrollerRef, { festivals, people, attendance, onLayout }, scenesOn)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Read at creation only: a change is applied with `setMode`, without a new context.
  const stillRef = useRef(still)
  const measured = layout !== null

  // Download and evaluate the chunk at the first idle period, while the calendar lays out; the
  // engine itself still waits for the first measure. Never below SCENES_QUERY (R7, R11).
  useEffect(() => {
    if (!scenesOn || engineModule || status.state === 'unsupported') return
    let live = true
    const cancel = whenIdle(
      () => {
        import('./engine/scene-engine')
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
  }, [scenesOn, engineModule, status.state])

  // The canvas exists once the chunk is here and the grid measured; the engine lives as long as it.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!scenesOn || !engineModule || !canvas || gaveUp) return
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
    engine.current.hover(hovered.current)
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
  }, [scenesOn, engineModule, measured, antialias, gaveUp, onLoss])

  useLayoutEffect(() => {
    stillRef.current = still
    engine.current?.setMode(still ? 'still' : 'running')
  }, [still])

  // T090 hover: passive listeners on the scroller, so FullCalendar's clicks and drags are untouched.
  // Touch has no hover.
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scenesOn || !scroller) return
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
  }, [scenesOn, scrollerRef, resolveHover, setHover, characterAtPointer])

  // R10 claim: capture listeners on the scroller run before FullCalendar's and React's. A press on a
  // character plays its reaction and stops this press's events (never preventDefault: native scroll
  // stays); any other press reaches the calendar untouched (FR-021).
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scenesOn || !scroller) return
    let claimed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const showClicked = (next: BubbleTarget | null) => {
      clearTimeout(timer)
      setClickBubble(next)
      if (next) timer = setTimeout(() => setClickBubble(null), CLICK_BUBBLE_MS)
    }
    const onDown = (event: PointerEvent) => {
      claimed = false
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
  }, [scenesOn, scrollerRef])

  const shown: Status = !scenesOn ? { state: 'off', ready: true } : gaveUp ? UNSUPPORTED : status
  const engineOn = shown.state === 'running' || shown.state === 'still' || shown.state === 'paused'
  const withCanvas = scenesOn && measured && engineModule !== null && shown.state !== 'unsupported'
  const mirror = { 'data-scene-state': shown.state, 'data-scenes-ready': String(shown.ready) }
  // T082: the page loader leaves on the first ready (no fade when no scene can ever draw).
  useEffect(() => {
    if (shown.ready) markScenesReady(shown.state === 'unsupported' || shown.state === 'off')
  }, [shown.ready, shown.state])

  return (
    <>
      <div
        data-testid="scene-overlay"
        aria-hidden="true"
        {...mirror}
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
              return <StageMarker key={key} {...stage} marks={statuses.get(key)} />
            })}
      </div>
      <NameBubbles target={hoverBubble ?? clickBubble} people={people} headOf={headOf} />
    </>
  )
}
