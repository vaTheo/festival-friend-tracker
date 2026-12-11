// Lazy entry of the scene engine (003 R10/R11), reached only through `import()` from SceneOverlay.
// Owns the runtime states `running` / `still` / `paused` / `lost` and readiness (data-model.md
// "Runtime state"); with renderer.ts and the files it builds on, the only code importing `three`.
// Frame scheduling on the one surface (006 R8, R9): every moving stage draws on the shared 12 fps
// beat, the hovered one eases up to 30 and back down, frozen stages are one blit, a hidden tab or
// no visible stage stops the loop. Graphics losses are capped (R6). Until T108 the stages are the
// 003 scenes (legacy-stage.ts), which move only while hovered, played or in the intro.
import { sceneSpec, type SceneKind, type SceneSpec } from '@/domain/scene-spec'
import { AMBIENT_FPS, createLossHistory, HOVER_FPS, type DetailLevel, type LossHistory, type LossStep } from '@/features/scenes/governor'
import type { SceneStage } from '@/features/scenes/useStages'
import { createLegacyStage, type LegacyStage } from './legacy-stage'
import { beatTime, createFrameLoop, createStageRenderer, type DrawItem } from './renderer'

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
  /** Governor step to still mode (level 2). */
  onDetail?(level: DetailLevel): void
  /**
   * Default true. The card stage (R15) passes false: it draws one known scene, and building the three
   * sample kinds would only delay its first frame.
   */
  prewarm?: boolean
  /**
   * Calendar (T090): a 003 stage moves only while hovered (`hover`), played (`play`), or during the
   * intro after the first ready. Default false: every stage moves (the card stage).
   */
  hover?: boolean
  /** Keys of the stages moving now, easing included; called on every change of that set. */
  onActive?(keys: ReadonlySet<string>): void
  /** Default true (FR-034); false for the restart after a second graphics loss. */
  antialias?: boolean
  /** Graphics losses of the page, kept across engines by the overlay; default: this engine's own. */
  losses?: LossHistory
  /**
   * A loss the engine cannot come back from as is: start a new engine on a new canvas without
   * antialiasing, or give the scenes up. Without it every loss waits for the restore.
   */
  onLoss?(step: Exclude<LossStep, 'restore'>): void
}

export interface SceneEngine {
  /** Stages in scroller coordinates; `viewTop` is the weekday header bottom (nothing drawn above). */
  setStages(stages: SceneStage[], viewTop: number): void
  redraw(): void
  setMode(mode: EngineMode): void
  dispose(): void
}

/** What the calendar overlay drives on top of `SceneEngine` (T090). */
export interface HoverEngine extends SceneEngine {
  /** Key of the stage under the pointer, null when none. */
  hover(key: string | null): void
  /** Every stage of festival `id` moves for `ms`, hovered or not (a jump, a new festival). */
  play(id: string, ms: number): void
  /** The user acts on the calendar (press, wheel, key): the intro ends now. */
  calm(): void
}

// T090 (owner): intro after the first ready (003, removed by T108).
const INTRO_MS = 2500
// Hover wake and settle of the rate, 12 → 30 → 12 (R8: the app's easing).
const WAKE_S = 0.3
const SETTLE_S = 0.5
// A late frame (busy main thread) must not jump an easing to its end.
const MAX_STEP_S = 0.1
// A rate easing down may put the beat a little behind the last time drawn: held there, never back.
const MAX_HOLD_S = 0.1

const smooth = (x: number) => x * x * (3 - 2 * x)

/** Frame rate of a stage at hover easing `mix` (0: ambient, 1: hovered). */
const rateOf = (mix: number) => AMBIENT_FPS + (HOVER_FPS - AMBIENT_FPS) * smooth(mix)

// Seeded ids tried per kind for the samples: pure spec draws, well under a millisecond in all.
const SAMPLE_SEEDS = 64

const stageKey = ({ box }: SceneStage) => `${box.festivalId}:${box.segment}`

/** The previous item of a stage, when it would draw exactly the same (kept so `items` keeps its identity). */
const sameItem = (item: DrawItem | undefined, key: string, stage: SceneStage, view: LegacyStage): item is DrawItem =>
  item !== undefined &&
  item.key === key &&
  item.view === view &&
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
export function createSceneEngine(canvas: HTMLCanvasElement, opts: SceneEngineOptions): HoverEngine {
  // Still mode turns still through state(); refresh() then stops the loop and draws the frozen pictures.
  const renderer = createStageRenderer(canvas, {
    antialias: opts.antialias,
    onDetail(level) {
      opts.onDetail?.(level)
      refresh()
    },
    onResize() {
      refresh()
    },
  })
  const losses = opts.losses ?? createLossHistory()
  let mode = opts.mode
  let disposed = false
  // Kept alive, never drawn: disposing them would release the shader programs they warmed.
  let samples: LegacyStage[] = []
  // A parallel compile in flight (real GPUs): drawing now would wait for the link on the main thread.
  let warming = false
  let warmed = 0
  const hover = opts.hover === true
  const prewarm = () => {
    if (opts.prewarm === false) return
    for (const sample of samples) sample.dispose()
    samples = sampleSpecs().map((spec) => createLegacyStage(spec))
    const pending = renderer.compile(samples.map((view) => ({ view, stillTime: view.spec.stillTime })))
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
  let stages = new Map<string, LegacyStage>()
  let currentStages: SceneStage[] = []
  let items: DrawItem[] = []
  let viewTop = 0
  let lost = false
  // A complete draw of every visible stage happened since the stage set last changed.
  let drawn = false
  let last = ''
  let lastActive = ''

  // Hover easing by stage key: 0 ambient, 1 hovered (absent: 0).
  const mixes = new Map<string, number>()
  // Scene time last drawn per stage key (an easing rate never draws it back in time).
  const held = new Map<string, number>()
  let hovered: string | null = null
  // Festival id → performance.now() until which its stages play.
  const holds = new Map<string, number>()
  // Infinity until the first ready starts the intro clock; 0 once calmed.
  let introUntil = hover ? Infinity : 0
  let everReady = false
  // rAF time of the previous loop tick, null while the loop is stopped (easings step in rAF time).
  let lastTick: number | null = null

  const hidden = () => document.visibilityState === 'hidden'
  /** Animation allowed at all: reduced motion and governor still mode keep everything frozen. */
  const allowed = () => mode === 'running' && !renderer.detail.still
  const wants = (item: DrawItem, at: number) =>
    !hover || at < introUntil || item.key === hovered || (holds.get(item.box.festivalId) ?? 0) > at
  /** Drawn live: wanted, or still easing down from a hover. */
  const moving = (item: DrawItem, at: number) => allowed() && (wants(item, at) || (mixes.get(item.key) ?? 0) > 0)
  const animating = () => {
    const at = performance.now()
    return items.some((item) => moving(item, at) && renderer.visible(item.box, viewTop))
  }
  const state = (): EngineState => {
    if (lost) return 'lost'
    if (hidden() || renderer.visibleCount(items, viewTop) === 0) return 'paused'
    return animating() ? 'running' : 'still'
  }
  /** The canvas runs at 30 while a stage is hovered or easing, else on the ambient beat. */
  const loopFps = () => (mixes.size > 0 ? HOVER_FPS : AMBIENT_FPS)
  const NONE: ReadonlySet<string> = new Set()
  const report = () => {
    const now = state()
    const ready = now === 'paused' || (now !== 'lost' && drawn)
    // The intro clock starts on the first complete draw of real stages (a paused ready draws none).
    if (!everReady && drawn && (now === 'running' || now === 'still')) {
      everReady = true
      if (introUntil === Infinity) introUntil = performance.now() + INTRO_MS
    }
    if (opts.onActive) {
      const at = performance.now()
      const keys = now === 'running' ? new Set(items.filter((item) => moving(item, at)).map((item) => item.key)) : NONE
      const signature = [...keys].join(' ')
      if (signature !== lastActive) {
        lastActive = signature
        opts.onActive(keys)
      }
    }
    const key = `${now}:${ready}`
    if (key === last) return
    last = key
    opts.onState(now, ready)
  }

  /** Moves each hover easing by one loop tick of rAF time `nowMs`. */
  const step = (nowMs: number) => {
    const dt = lastTick === null ? 0 : Math.min(MAX_STEP_S, (nowMs - lastTick) / 1000)
    lastTick = nowMs
    const at = performance.now()
    for (const [id, until] of holds) if (until <= at) holds.delete(id)
    for (const [key, mix] of mixes) {
      const next = key === hovered ? Math.min(1, mix + dt / WAKE_S) : Math.max(0, mix - dt / SETTLE_S)
      if (next === 0 && key !== hovered) mixes.delete(key)
      else mixes.set(key, next)
    }
  }

  // The frame's clock: rAF ms for loop frames, performance.now() ms for layout draws.
  let frameNow = 0
  let frameAt = 0
  /** Scene time of `item` in this frame, on its beat; null: its frozen picture (its gag ends). */
  const timeOf = (item: DrawItem): number | null => {
    const view = stages.get(item.key)
    if (!moving(item, frameAt)) {
      view?.rest()
      return null
    }
    let time = beatTime(frameNow, rateOf(mixes.get(item.key) ?? 0))
    const before = held.get(item.key)
    if (before !== undefined && time < before && before - time < MAX_HOLD_S) time = before
    held.set(item.key, time)
    return time
  }

  // What the last still draw showed (items keep their identity while nothing moved): a measure pass
  // after an unrelated DOM mutation (toast, dialog) would otherwise draw every stage again.
  let stillItems: DrawItem[] | null = null
  let stillTop = 0
  let stillWidth = 0
  let stillHeight = 0
  /** False when nothing was drawn (lost, hidden, warming, or the same frozen picture). */
  const draw = (nowMs: number | null, gapMs?: number): boolean => {
    if (lost || hidden() || warming) return false
    if (nowMs === null) {
      const same = stillItems === items && stillTop === viewTop && stillWidth === renderer.width && stillHeight === renderer.height
      if (same && drawn) return false
      stillItems = items
      stillTop = viewTop
      stillWidth = renderer.width
      stillHeight = renderer.height
      renderer.draw(items, viewTop, null)
      for (const view of stages.values()) view.rest()
    } else {
      stillItems = null
      frameNow = nowMs
      frameAt = performance.now()
      renderer.draw(items, viewTop, timeOf, 1000 / loopFps(), gapMs)
    }
    drawn = true
    return true
  }
  const loop = createFrameLoop((now, gapMs) => {
    // Self-stopping guard (SC-010): a pause no event announced still cancels rAF within a frame.
    if (state() !== 'running') return refresh()
    step(now)
    draw(now, gapMs)
    report()
    // The last stage just froze: stop the loop and keep the frozen pictures.
    if (state() !== 'running') refresh()
  }, loopFps)
  // Loop only while something moves: SC-010 wants it stopped within a frame otherwise. `settled`:
  // nothing changed since the last draw, so a frame whose beat is already drawn can wait (P02).
  const refresh = (settled = false) => {
    // Reduced motion or still mode: no easing, every stage frozen at once.
    if (!allowed()) mixes.clear()
    const now = state()
    if (now === 'running') loop.start()
    else {
      loop.stop()
      lastTick = null
    }
    if (now === 'running') {
      // The loop then skips the rest of this beat: a scroll frame draws once (P01). No gap for the
      // governor: its lateness comes from the loop's own frames, in rAF time. Only a frame really
      // drawn counts: a skipped one (warming, hidden) must not swallow the loop's next beat.
      if ((!settled || !loop.recent()) && draw(performance.now())) loop.touch()
    } else if (now !== 'lost') {
      // `paused` with no visible stage still draws (a bare clear): the canvas would keep the last
      // scenes over empty weeks otherwise (T078). Hidden or lost tabs draw nothing.
      draw(null)
    }
    report()
  }

  /** Rebuilds what changed; true when the set of stages or one of their specs changed. */
  const sync = (next: SceneStage[]): boolean => {
    let changed = next.length !== stages.size
    let same = next.length === items.length
    const keep = new Map<string, LegacyStage>()
    const list = next.map((stage, i) => {
      const key = stageKey(stage)
      let view = stages.get(key)
      const { box, freeHeight, spec } = stage
      if (view && view.spec !== spec) {
        changed = true
        // An attendance change recolours the built stage instead of rebuilding it (R4).
        if (!view.retint(spec)) view = undefined
      }
      if (!view) {
        changed = true
        // Built at its real size: laid out once, the renderer's first layout is then a no-op (P04).
        view = createLegacyStage(spec, { width: box.right - box.left, height: box.bottom - box.top, freeHeight })
      }
      keep.set(key, view)
      const old = items[i]
      if (sameItem(old, key, stage, view)) return old
      same = false
      return { key, box, freeHeight, view, stillTime: spec.stillTime }
    })
    if (!same) items = list
    for (const [key, old] of stages) if (keep.get(key) !== old) old.dispose()
    for (const key of [...mixes.keys(), ...held.keys()]) {
      if (keep.has(key)) continue
      mixes.delete(key)
      held.delete(key)
    }
    stages = keep
    return changed
  }
  const rebuildAll = () => {
    for (const view of stages.values()) view.dispose()
    stages.clear()
  }

  // three's own listener prevents the default too; this one moves the state machine.
  const onLost = (event: Event) => {
    event.preventDefault()
    lost = true
    drawn = false
    refresh()
    // 2nd loss within a minute: restart without antialiasing; 3rd: give up (R6).
    const step = losses.record(performance.now())
    if (step !== 'restore') opts.onLoss?.(step)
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
    setStages(next, top) {
      currentStages = next
      const before = items
      const moved = top !== viewTop
      viewTop = top
      const changed = sync(next)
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
    hover(key) {
      if (key === hovered) return
      hovered = key
      // The canvas goes to 30 at once; the stage's own rate eases up from 12.
      if (key !== null && allowed()) mixes.set(key, mixes.get(key) ?? 0)
      refresh(true)
    },
    play(id, ms) {
      holds.set(id, Math.max(holds.get(id) ?? 0, performance.now() + ms))
      refresh(true)
    },
    calm() {
      if (!hover || introUntil === 0) return
      introUntil = 0
      refresh(true)
    },
    dispose() {
      disposed = true
      loop.stop()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      document.removeEventListener('visibilitychange', onVisibility)
      rebuildAll()
      for (const sample of samples) sample.dispose()
      renderer.dispose()
    },
  }
}
