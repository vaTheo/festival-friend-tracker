// Lazy entry of the scene engine (003 R10/R11), reached only through `import()` from SceneOverlay.
// Owns the runtime states `running` / `still` / `paused` / `lost` and readiness (data-model.md
// "Runtime state"); with renderer.ts and the files it builds on, the only code importing `three`.
import { sceneSpec, type SceneKind, type SceneSpec } from '@/domain/scene-spec'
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

// Seeded ids tried per kind for the samples: pure spec draws, well under a millisecond in all.
const SAMPLE_SEEDS = 64

const stageKey = ({ box }: SceneStage) => `${box.festivalId}:${box.segment}`

/** The previous item of a stage, when it would draw exactly the same (kept so `items` keeps its identity). */
const sameItem = (item: DrawItem | undefined, stage: SceneStage, built: BuiltScene): item is DrawItem =>
  item !== undefined &&
  item.built === built &&
  item.freeHeight === stage.freeHeight &&
  item.box.left === stage.box.left &&
  item.box.top === stage.box.top &&
  item.box.right === stage.box.right &&
  item.box.bottom === stage.box.bottom

/**
 * One stage per kind, each the first seeded id with the most props of its kind: every optional prop's
 * programs (festoon rope and halos, mandala chords, bushes) are then compiled up front (T061).
 */
export function sampleSpecs(): SceneSpec[] {
  const base = { camping: false, musicStyle: '', attendeeColors: [], segment: 0, days: 7 }
  const variants = [{ camping: true }, { musicStyle: 'Psytrance' }, {}]
  const best = new Map<SceneKind, SceneSpec>()
  for (let i = 0; i < SAMPLE_SEEDS; i++) {
    for (const variant of variants) {
      const spec = sceneSpec({ ...base, ...variant, festivalId: `prewarm-${i}` })
      const held = best.get(spec.kind)
      if (!held || spec.props.length > held.props.length) best.set(spec.kind, spec)
    }
  }
  return [...best.values()]
}

/** Throws when WebGL is unavailable: the overlay turns that into `unsupported`. */
export function createSceneEngine(canvas: HTMLCanvasElement, opts: SceneEngineOptions): SceneEngine {
  // Level 2 turns still through state(); refresh() then stops the loop and draws the still pictures.
  const renderer = createStageRenderer(canvas, {
    onDetail(level) {
      opts.onDetail?.(level)
      refresh()
    },
    onResize() {
      refresh()
    },
  })
  let mode = opts.mode
  let disposed = false
  // Kept alive, never drawn: disposing them would release the shader programs they warmed.
  let samples: BuiltScene[] = []
  // A parallel compile in flight (real GPUs): drawing now would wait for the link on the main thread.
  let warming = false
  let warmed = 0
  const prewarm = () => {
    if (opts.prewarm === false) return
    for (const scene of samples) scene.dispose()
    samples = sampleSpecs().map((spec) => buildScene(spec))
    const pending = renderer.prewarm(samples, mode === 'still')
    if (!pending) return
    warming = true
    const run = ++warmed
    void pending.then(() => {
      if (run !== warmed || disposed) return
      warming = false
      refresh()
    })
  }
  prewarm()
  let built = new Map<string, Built>()
  let currentStages: SceneStage[] = []
  let items: DrawItem[] = []
  let viewTop = 0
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
  // What the last still draw showed (items keep their identity while nothing moved): a measure pass
  // after an unrelated DOM mutation (toast, dialog) would otherwise re-render every stage, in
  // software GL on machines without a GPU.
  let stillItems: DrawItem[] | null = null
  let stillTop = 0
  let stillWidth = 0
  let stillHeight = 0
  /** False when nothing was drawn (lost, hidden, warming, or the same still picture). */
  const draw = (time: number | null, gapMs?: number): boolean => {
    if (lost || hidden() || warming) return false
    if (time === null) {
      const same = stillItems === items && stillTop === viewTop && stillWidth === renderer.width && stillHeight === renderer.height
      if (same && drawn) return false
      stillItems = items
      stillTop = viewTop
      stillWidth = renderer.width
      stillHeight = renderer.height
    } else {
      stillItems = null
    }
    renderer.draw(items, viewTop, time, gapMs)
    drawn = true
    return true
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
  // Loop only while something animates: SC-010 wants it stopped within a frame otherwise. `settled`:
  // nothing changed since the last draw, so a running frame drawn under a period ago can wait (P02).
  const refresh = (settled = false) => {
    const now = state()
    if (now === 'running') loop.start()
    else loop.stop()
    if (now === 'running') {
      if (!settled || !loop.recent()) {
        // The loop then skips its next tick: a scroll frame draws once (P01). No gap for the governor,
        // as before: its lateness comes from the loop's own frames, in rAF time. Only a frame really
        // drawn counts: a skipped one (warming, hidden) must not swallow the loop's next tick.
        if (draw(performance.now() / 1000)) loop.touch()
      }
    } else if (now !== 'lost') {
      // `paused` with no visible stage still draws (a bare clear): the canvas would keep the last
      // scenes over empty weeks otherwise (T078). Hidden or lost tabs draw nothing.
      draw(null)
    }
    report()
  }

  /** Rebuilds what changed; true when the set of stages or one of their specs changed. */
  const sync = (stages: SceneStage[]): boolean => {
    let changed = stages.length !== built.size
    let same = stages.length === items.length
    const keep = new Map<string, Built>()
    const next = stages.map((stage, i) => {
      const key = stageKey(stage)
      let entry = built.get(key)
      const { box, freeHeight, spec } = stage
      if (entry && entry.spec !== spec) {
        changed = true
        // An attendance change recolours the built stage instead of rebuilding it (R4).
        renderer.forget(entry.scene)
        if (entry.scene.retint(spec)) entry.spec = spec
        else entry = undefined
      }
      if (!entry) {
        changed = true
        // Built at its real size: laid out once, the renderer's first setSize is then a no-op (P04).
        entry = { spec, scene: buildScene(spec, { width: box.right - box.left, height: box.bottom - box.top, freeHeight }) }
      }
      keep.set(key, entry)
      const old = items[i]
      if (sameItem(old, stage, entry.scene)) return old
      same = false
      return { box, freeHeight, built: entry.scene, stillTime: spec.stillTime }
    })
    if (!same) items = next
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
  const onVisibility = () => refresh()
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', onVisibility)
  report()

  return {
    setStages(stages, top) {
      currentStages = stages
      const before = items
      const moved = top !== viewTop
      viewTop = top
      const changed = sync(stages)
      if (changed) {
        drawn = false
        report()
      }
      // Drawn in the same frame as the measure pass, so the scenes never lag the scrolled DOM.
      refresh(!changed && !moved && items === before)
    },
    redraw() {
      stillItems = null
      refresh()
    },
    setMode(next) {
      mode = next
      refresh()
    },
    dispose() {
      disposed = true
      loop.stop()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      document.removeEventListener('visibilitychange', onVisibility)
      rebuildAll()
      for (const scene of samples) scene.dispose()
      renderer.dispose()
    },
  }
}
