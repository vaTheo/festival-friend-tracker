// Scene overlay of the calendar (003 Story 2, contracts/ui-delta.md "Festival scenes"): the root
// always mirrors the runtime state; on desktop it loads the engine lazily and mirrors each stage
// as an invisible marker for the tests. It sits behind the scroller and never takes the pointer:
// the stage under the pointer is found from the scroller's own pointer events (T090).
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Gag, SceneSpec } from '@/domain/scene-spec'
import type { Attendance, Festival, Person } from '@/domain/types'
import { markScenesReady } from '@/features/shell/page-ready'
import { REDUCED_MOTION_QUERY, SCENES_QUERY, useMediaQuery } from '@/lib/use-media-query'
import { whenIdle } from '@/lib/when-idle'
import { createLossHistory, type DetailLevel, type LossStep } from './governor'
import type { EngineState, HoverEngine } from './engine/scene-engine'
import { watchGags } from './gag-mirror'
import { stageKeyOf, useStages, type SceneStage, type StagesLayout } from './useStages'

type EngineModule = typeof import('./engine/scene-engine')
type SceneState = 'off' | 'loading' | 'unsupported' | EngineState

interface SceneOverlayProps {
  scrollerRef: RefObject<HTMLElement | null>
  festivals: Festival[]
  people: Person[]
  attendance: Attendance[]
  /** The festival rising as a sun now (003 R14): its scene plays once with it, hovered or not. */
  freshFestivalId?: string | null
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

// T090: a new festival's scene plays with its sunrise; a jumping attendee's stage plays its jump.
const FRESH_PLAY_MS = 3000
const JUMP_PLAY_MS = 2000

/** Key of the stage whose day cells contain the scroller point (x, y), below the weekday header. */
function stageAt(layout: StagesLayout | null, x: number, y: number): string | null {
  if (!layout || y < layout.viewTop) return null
  const hit = layout.stages.find(({ box }) => x >= box.left && x < box.right && y >= box.top && y < box.bottom)
  return hit ? stageKeyOf(hit.box) : null
}

// Specs are immutable and kept across scroll frames: count their attendee characters once.
const attendeeCounts = new WeakMap<SceneSpec, number>()

function attendeeCharacters(spec: SceneSpec): number {
  let count = attendeeCounts.get(spec)
  if (count === undefined) {
    count = spec.characters.filter((c) => c.attendee !== null).length
    attendeeCounts.set(spec, count)
  }
  return count
}

type MarkerProps = SceneStage & { jump: boolean; gag: Gag | undefined; active: boolean }

function sameMarker(a: MarkerProps, b: MarkerProps): boolean {
  return (
    a.spec === b.spec &&
    a.jump === b.jump &&
    a.active === b.active &&
    a.gag === b.gag &&
    a.box.festivalId === b.box.festivalId &&
    a.box.segment === b.box.segment &&
    a.box.left === b.box.left &&
    a.box.top === b.box.top &&
    a.box.right === b.box.right &&
    a.box.bottom === b.box.bottom
  )
}

// Test and a11y mirror only: memoised so a gag, a jump or one moved stage re-renders one marker.
const StageMarker = memo(function StageMarker({ box, spec, jump, gag, active }: MarkerProps) {
  return (
    <div
      data-testid="scene-stage"
      data-festival-id={box.festivalId}
      data-segment={box.segment}
      data-scene-kind={spec.kind}
      data-characters={spec.characters.length}
      data-attendee-characters={attendeeCharacters(spec)}
      data-gag-at={spec.gags[0]?.at}
      data-gag={gag}
      data-jump={jump || undefined}
      data-stage-active={active || undefined}
      className="invisible absolute"
      style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }}
    />
  )
}, sameMarker)

export function SceneOverlay({ scrollerRef, festivals, people, attendance, freshFestivalId = null }: SceneOverlayProps) {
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
  // Stages whose new attendee is jumping, as the scene builder reports start and landing (R14).
  const [jumping, setJumping] = useState<ReadonlySet<string>>(() => new Set())
  const onJump = useCallback((key: string, playing: boolean) => {
    setJumping((current) => {
      if (current.has(key) === playing) return current
      const next = new Set(current)
      if (playing) next.add(key)
      else next.delete(key)
      return next
    })
  }, [])
  // Gag each stage's scene plays now, as the renderer reports it (FR-031), keyed by its spec.
  const [gags, setGags] = useState<ReadonlyMap<SceneSpec, Gag>>(() => new Map())
  useEffect(
    () =>
      watchGags((spec, gag) =>
        setGags((current) => {
          const next = new Map(current)
          if (gag) next.set(spec, gag)
          else next.delete(spec)
          return next
        }),
      ),
    [],
  )
  // Stages animating now (hovered, played, intro or settling), as the engine reports them (T090).
  const [active, setActive] = useState<ReadonlySet<string>>(() => new Set())
  const engine = useRef<HoverEngine | null>(null)
  // Latest layout of the measure frame (the `layout` state renders one task later).
  const latest = useRef<StagesLayout | null>(null)
  // Last pointer position over the scroller in client pixels, null when outside (T090).
  const pointer = useRef<{ x: number; y: number } | null>(null)
  // Scroller box origin, read once per pointer entry or window resize: never during a scroll.
  const origin = useRef<DOMRect | null>(null)
  const hovered = useRef<string | null>(null)
  // The user pressed, wheeled or typed on the calendar: no intro, even for an engine created later.
  const calmed = useRef(false)
  /** Re-finds the hovered stage from the last pointer position: box math only, no layout read. */
  const resolveHover = useCallback(() => {
    const at = pointer.current
    const box = origin.current
    const key = at && box ? stageAt(latest.current, at.x - box.left, at.y - box.top) : null
    if (key === hovered.current) return
    hovered.current = key
    engine.current?.hover(key)
  }, [])
  const onLayout = useCallback(
    (next: StagesLayout) => {
      latest.current = next
      engine.current?.setStages(next.stages, next.viewTop)
      // A scroll moves the stages under a still pointer.
      resolveHover()
    },
    [resolveHover],
  )
  const onPlay = useCallback((festivalId: string) => engine.current?.play(festivalId, JUMP_PLAY_MS), [])
  const layout = useStages(scrollerRef, { festivals, people, attendance, onJump, onLayout, onPlay }, scenesOn)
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
        hover: true,
        antialias,
        losses: losses.current,
        onLoss,
        onState: (state, ready) => setStatus({ state, ready }),
        onDetail: setDetail,
        onActive: setActive,
      })
    } catch {
      setStatus(UNSUPPORTED)
      return
    }
    // Before the first stages: a calmed calendar must not even draw an intro frame.
    if (calmed.current) engine.current.calm()
    engine.current.hover(hovered.current)
    // Later layouts arrive through onLayout; the one measured before the engine existed, here.
    if (latest.current) engine.current.setStages(latest.current.stages, latest.current.viewTop)
    return () => {
      engine.current?.dispose()
      engine.current = null
      setActive(new Set())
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
  // Touch has no hover; a press, wheel or key ends the intro (the user is busy with the calendar).
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scenesOn || !scroller) return
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      pointer.current = { x: event.clientX, y: event.clientY }
      origin.current ??= scroller.getBoundingClientRect()
      resolveHover()
    }
    const onLeave = () => {
      pointer.current = null
      origin.current = null
      resolveHover()
    }
    const onResize = () => {
      origin.current = null
    }
    const calm = () => {
      calmed.current = true
      engine.current?.calm()
    }
    scroller.addEventListener('pointermove', onMove, { passive: true })
    scroller.addEventListener('pointerleave', onLeave, { passive: true })
    scroller.addEventListener('pointerdown', calm, { passive: true })
    scroller.addEventListener('wheel', calm, { passive: true })
    scroller.addEventListener('keydown', calm, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })
    return () => {
      scroller.removeEventListener('pointermove', onMove)
      scroller.removeEventListener('pointerleave', onLeave)
      scroller.removeEventListener('pointerdown', calm)
      scroller.removeEventListener('wheel', calm)
      scroller.removeEventListener('keydown', calm)
      window.removeEventListener('resize', onResize)
      onLeave()
    }
  }, [scenesOn, scrollerRef, resolveHover])

  // The sunrise of a just-added festival: its scene plays along once (T090).
  useEffect(() => {
    if (freshFestivalId) engine.current?.play(freshFestivalId, FRESH_PLAY_MS)
  }, [freshFestivalId])

  const shown: Status = !scenesOn ? { state: 'off', ready: true } : gaveUp ? UNSUPPORTED : status
  const engineOn = shown.state === 'running' || shown.state === 'still' || shown.state === 'paused'
  const withCanvas = scenesOn && measured && engineModule !== null && shown.state !== 'unsupported'
  const mirror = { 'data-scene-state': shown.state, 'data-scenes-ready': String(shown.ready) }
  // T082: the page loader leaves on the first ready (no fade when no scene can ever draw).
  useEffect(() => {
    if (shown.ready) markScenesReady(shown.state === 'unsupported' || shown.state === 'off')
  }, [shown.ready, shown.state])

  return (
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
            // A paused or still engine draws no gag, whatever it last reported.
            const gag = shown.state === 'running' ? gags.get(stage.spec) : undefined
            return <StageMarker key={key} {...stage} jump={jumping.has(key)} gag={gag} active={active.has(key)} />
          })}
    </div>
  )
}
