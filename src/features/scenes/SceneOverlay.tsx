// Scene overlay of the calendar (003 Story 2, contracts/ui-delta.md "Festival scenes"): the root
// always mirrors the runtime state; on desktop it loads the engine lazily and mirrors each stage
// as an invisible marker for the tests. It sits behind the scroller and never takes the pointer.
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Gag, SceneSpec } from '@/domain/scene-spec'
import type { Attendance, Festival, Person } from '@/domain/types'
import { markScenesReady } from '@/features/shell/page-ready'
import { REDUCED_MOTION_QUERY, SCENES_QUERY, useMediaQuery } from '@/lib/use-media-query'
import { detailOf, type DetailLevel } from './governor'
import type { EngineState, SceneEngine } from './engine/scene-engine'
import { watchGags } from './gag-mirror'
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

/** Runs `run` once the browser is idle; returns the cancel function. */
function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(run, IDLE_FALLBACK_MS)
  return () => window.clearTimeout(id)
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

type MarkerProps = SceneStage & { jump: boolean; gag: Gag | undefined }

function sameMarker(a: MarkerProps, b: MarkerProps): boolean {
  return (
    a.spec === b.spec &&
    a.jump === b.jump &&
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
const StageMarker = memo(function StageMarker({ box, spec, jump, gag }: MarkerProps) {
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
  // Governor level of the live engine (FR-026); level 1 re-seeds the specs with fewer characters.
  const [detail, setDetail] = useState<DetailLevel>(0)
  const { maxCharacters } = detailOf(detail)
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
  const engine = useRef<SceneEngine | null>(null)
  // Latest layout of the measure frame (the `layout` state renders one task later).
  const latest = useRef<StagesLayout | null>(null)
  const onLayout = useCallback((next: StagesLayout) => {
    latest.current = next
    engine.current?.setStages(next.stages, next.viewTop)
  }, [])
  const layout = useStages(scrollerRef, { festivals, people, attendance, maxCharacters, onJump, onLayout }, scenesOn)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Read at creation only: a change is applied with `setMode`, without a new context.
  const stillRef = useRef(still)
  const measured = layout !== null

  // Download and evaluate the chunk at the first idle period, while the calendar lays out; the
  // engine itself still waits for the first measure. Never below SCENES_QUERY (R7, R11).
  useEffect(() => {
    if (!scenesOn || engineModule || status.state === 'unsupported') return
    let live = true
    const cancel = whenIdle(() => {
      import('./engine/scene-engine')
        .then((mod) => live && setEngineModule(mod))
        .catch(() => live && setStatus(UNSUPPORTED))
    })
    return () => {
      live = false
      cancel()
    }
  }, [scenesOn, engineModule, status.state])

  // The canvas exists once the chunk is here and the grid measured; the engine lives as long as it.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!scenesOn || !engineModule || !canvas) return
    try {
      engine.current = engineModule.createSceneEngine(canvas, {
        mode: stillRef.current ? 'still' : 'running',
        onState: (state, ready) => setStatus({ state, ready }),
        onDetail: setDetail,
      })
    } catch {
      setStatus(UNSUPPORTED)
      return
    }
    // Later layouts arrive through onLayout; the one measured before the engine existed, here.
    if (latest.current) engine.current.setStages(latest.current.stages, latest.current.viewTop)
    return () => {
      engine.current?.dispose()
      engine.current = null
      // A disposed engine never reports again: the root must not keep its stale running state.
      // Its governor goes with it, so the next engine starts at full detail.
      setStatus(LOADING)
      setDetail(0)
    }
  }, [scenesOn, engineModule, measured])

  useLayoutEffect(() => {
    stillRef.current = still
    engine.current?.setMode(still ? 'still' : 'running')
  }, [still])

  const shown: Status = scenesOn ? status : { state: 'off', ready: true }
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
        <canvas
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
            return <StageMarker key={key} {...stage} jump={jumping.has(key)} gag={gag} />
          })}
    </div>
  )
}
