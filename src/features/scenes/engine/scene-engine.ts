// Lazy entry of the scene engine (003 R10/R11), reached only through `import()` from SceneOverlay.
// Owns the runtime states `running` / `still` / `paused` / `lost` and readiness (data-model.md
// "Runtime state"); with renderer.ts and the files it builds on, the only code importing `three`.
import { sceneSpec, type SceneSpec } from '@/domain/scene-spec'
import type { DetailLevel } from '@/features/scenes/governor'
import type { SceneStage } from '@/features/scenes/useStages'
import { buildScene, type BuiltScene } from './build-scene'
import { createFrameLoop, createStageRenderer, type DrawItem } from './renderer'

/** States the engine reports; `off`, `loading` and `unsupported` belong to the overlay. */
export type EngineState = 'running' | 'still' | 'paused' | 'lost'
export type EngineMode = 'running' | 'still'

export interface SceneEngineOptions {
  mode: EngineMode
  /**
   * Called on every state or readiness change. `setStages` with a different stage set reports
   * `ready = false` synchronously, then `true` after a complete draw.
   */
  onState(state: EngineState, ready: boolean): void
  /** Governor step down (FR-026): level 1 asks the overlay for specs capped at 3 characters. */
  onDetail?(level: DetailLevel): void
  /**
   * Default true. The card stage (R15) passes false: it draws one known scene, and building the three
   * sample kinds would only delay its first frame.
   */
  prewarm?: boolean
}

export interface SceneEngine {
  /** Stages in scroller coordinates; `viewTop` is the weekday header bottom (nothing drawn above). */
  setStages(stages: SceneStage[], viewTop: number): void
  redraw(): void
  setMode(mode: EngineMode): void
  dispose(): void
}

interface Built {
  spec: SceneSpec
  scene: BuiltScene
}

const stageKey = ({ box }: SceneStage) => `${box.festivalId}:${box.segment}`

function drawKey(items: DrawItem[], viewTop: number, canvas: HTMLCanvasElement): string {
  const boxes = items.map(({ box, freeHeight }) => `${box.left},${box.top},${box.right},${box.bottom},${freeHeight}`)
  return `${canvas.clientWidth}x${canvas.clientHeight}|${viewTop}|${boxes.join(';')}`
}

/** One stage per kind: river and dancefloor by rule, circus from the first seeded id that rolls it. */
function sampleSpecs(): SceneSpec[] {
  const base = { festivalId: 'prewarm', camping: false, musicStyle: '', attendeeColors: [], segment: 0, days: 7 }
  const specs = [sceneSpec({ ...base, camping: true }), sceneSpec({ ...base, musicStyle: 'Psytrance' })]
  for (let i = 0; i < 64 && !specs.some((spec) => spec.kind === 'circus'); i++) {
    const spec = sceneSpec({ ...base, festivalId: `prewarm-${i}` })
    if (spec.kind === 'circus') specs.push(spec)
  }
  return specs
}

/** Throws when WebGL is unavailable: the overlay turns that into `unsupported`. */
export function createSceneEngine(canvas: HTMLCanvasElement, opts: SceneEngineOptions): SceneEngine {
  // Level 2 turns still through state(); refresh() then stops the loop and draws the still pictures.
  const renderer = createStageRenderer(canvas, {
    onDetail(level) {
      opts.onDetail?.(level)
      refresh()
    },
  })
  // Kept alive, never drawn: disposing them would release the shader programs they warmed.
  let samples: BuiltScene[] = []
  const prewarm = () => {
    if (opts.prewarm === false) return
    for (const scene of samples) scene.dispose()
    samples = sampleSpecs().map((spec) => buildScene(spec))
    renderer.prewarm(samples)
  }
  prewarm()
  let built = new Map<string, Built>()
  let currentStages: SceneStage[] = []
  let items: DrawItem[] = []
  let viewTop = 0
  let mode = opts.mode
  let lost = false
  // A complete draw of every visible stage happened since the stage set last changed.
  let drawn = false
  let last = ''

  const hidden = () => document.visibilityState === 'hidden'
  const state = (): EngineState => {
    if (lost) return 'lost'
    if (hidden() || renderer.visibleCount(items, viewTop) === 0) return 'paused'
    return renderer.detail.still ? 'still' : mode
  }
  const report = () => {
    const now = state()
    const ready = now === 'paused' || (now !== 'lost' && drawn)
    const key = `${now}:${ready}`
    if (key === last) return
    last = key
    opts.onState(now, ready)
  }
  // What the last still draw showed: a measure pass after an unrelated DOM mutation (toast,
  // dialog) would otherwise re-render every stage, in software GL on machines without a GPU.
  let shown = ''
  const draw = (time: number | null, gapMs?: number) => {
    if (lost || hidden()) return
    const key = time === null ? drawKey(items, viewTop, canvas) : ''
    if (key && drawn && key === shown) return
    shown = key
    renderer.draw(items, viewTop, time, gapMs)
    drawn = true
  }
  const loop = createFrameLoop(
    (now, gapMs) => {
      // Self-stopping guard (SC-010): a pause no event announced still cancels rAF within a frame.
      if (state() !== 'running') return refresh()
      draw(now / 1000, gapMs)
      report()
    },
    () => renderer.detail.frameMs,
  )
  // Loop only while something animates: SC-010 wants it stopped within a frame otherwise.
  const refresh = () => {
    const now = state()
    if (now === 'running') loop.start()
    else loop.stop()
    // `paused` with no visible stage still draws (a bare clear): the canvas would keep the last
    // scenes over empty weeks otherwise (T078). Hidden or lost tabs draw nothing.
    if (now === 'running') draw(performance.now() / 1000)
    else if (now !== 'lost') draw(null)
    report()
  }

  /** Rebuilds what changed; true when the set of stages or one of their specs changed. */
  const sync = (stages: SceneStage[]): boolean => {
    let changed = stages.length !== built.size
    const keep = new Map<string, Built>()
    items = stages.map((stage) => {
      const key = stageKey(stage)
      let entry = built.get(key)
      if (!entry || entry.spec !== stage.spec) {
        changed = true
        entry = { spec: stage.spec, scene: buildScene(stage.spec) }
      }
      keep.set(key, entry)
      const { box, freeHeight, spec } = stage
      return { box, freeHeight, built: entry.scene, stillTime: spec.stillTime }
    })
    for (const [key, old] of built) if (keep.get(key) !== old) old.scene.dispose()
    built = keep
    return changed
  }
  const rebuildAll = () => {
    for (const { scene } of built.values()) scene.dispose()
    built.clear()
  }

  // three's own listener prevents the default too; this one moves the state machine.
  const onLost = (event: Event) => {
    event.preventDefault()
    lost = true
    drawn = false
    refresh()
  }
  const onRestored = () => {
    lost = false
    // Programs and buffers died with the context: rebuild every scene from its spec (FR-024).
    rebuildAll()
    prewarm()
    sync(currentStages)
    refresh()
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', refresh)
  report()

  return {
    setStages(stages, top) {
      currentStages = stages
      viewTop = top
      if (sync(stages)) {
        drawn = false
        report()
      }
      // Drawn in the same frame as the measure pass, so the scenes never lag the scrolled DOM.
      refresh()
    },
    redraw() {
      shown = ''
      refresh()
    },
    setMode(next) {
      mode = next
      refresh()
    },
    dispose() {
      loop.stop()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      document.removeEventListener('visibilitychange', refresh)
      rebuildAll()
      for (const scene of samples) scene.dispose()
      renderer.dispose()
    },
  }
}
