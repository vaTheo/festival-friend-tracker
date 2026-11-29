// Lazy entry of the scene engine (003 R10/R11), reached only through `import()` from SceneOverlay.
// Owns the runtime states `running` / `still` / `paused` / `lost` and readiness (data-model.md
// "Runtime state"); with renderer.ts and the files it builds on, the only code importing `three`.
// The calendar engine (`hover`) animates a stage only while it is hovered or played, and every stage
// during the intro; each wakes and settles through a fade over its still picture (T090).
import { sameRecord, sceneSpec, type SceneKind, type SceneSpec } from '@/domain/scene-spec'
import type { DetailLevel } from '@/features/scenes/governor'
import type { SceneStage } from '@/features/scenes/useStages'
import { gagPlayerOf } from './activities/gags'
import { buildScene, type BuiltScene } from './build-scene'
import { whenIdle } from '@/lib/when-idle'
import { createFrameLoop, createStageRenderer, type DrawItem, type StageMotion } from './renderer'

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
  /**
   * Calendar (T090): a stage animates only while hovered (`hover`), played (`play`), or during the
   * intro after the first ready; the others show their still picture. Default false: every stage
   * animates (the card stage).
   */
  hover?: boolean
  /** Keys of the stages animating now, easing included; called on every change of that set. */
  onActive?(keys: ReadonlySet<string>): void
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
  /** Every stage of festival `id` animates for `ms`, hovered or not (a jump, a new festival). */
  play(id: string, ms: number): void
  /** The user acts on the calendar (press, wheel, key): the intro ends now, easing out. */
  calm(): void
}

interface Built {
  spec: SceneSpec
  scene: BuiltScene
  /** Built from an uncapped spec that `spec` only caps (governor step, T091): rebuilt at idle once animated. */
  stale: boolean
  days: number
}

/** A stage awake or settling (T090): `mix` 1 is live, 0 its still picture; `lag` slows its scene time as it settles. */
interface Motion {
  mix: number
  lag: number
  settling: boolean
}

// T090 (owner): intro after the first ready, then each stage wakes in ~0.3 s and settles in ~0.5 s.
const INTRO_MS = 2500
const WAKE_S = 0.3
const SETTLE_S = 0.5
// A late frame (busy main thread) must not jump a fade to its end.
const MAX_STEP_S = 0.1

const smooth = (x: number) => x * x * (3 - 2 * x)

/** Who wears which shirt, as `attendee:outfit` (sorted): a capped crowd keeps the same people. */
const attendeesOf = (spec: SceneSpec) =>
  spec.characters
    .filter((c) => c.attendee !== null)
    .map((c) => `${c.attendee}:${c.outfit}`)
    .sort()
    .join()

/**
 * `next` differs from `held` only by a smaller crowd within the governor cap `max` (level 1): same
 * kind, sky, sun, props, gags, still time and attendees (a person removed or recoloured while capped
 * must not stay on a still picture). Days are compared by the caller (they change the count too).
 */
function capsOnly(held: SceneSpec, next: SceneSpec, max: number | undefined): boolean {
  if (max === undefined || next.characters.length > max || next.characters.length >= held.characters.length) return false
  if (next.kind !== held.kind || next.sunX !== held.sunX || next.stillTime !== held.stillTime) return false
  if (next.props.length !== held.props.length || next.props.some((prop, i) => prop !== held.props[i])) return false
  if (!sameRecord(next.sky, held.sky) || next.gags.length !== held.gags.length) return false
  if (next.gags.some((gag, i) => !sameRecord(gag, held.gags[i]))) return false
  return attendeesOf(next) === attendeesOf(held)
}

// Seeded ids tried per kind for the samples: pure spec draws, well under a millisecond in all.
const SAMPLE_SEEDS = 64

const stageKey = ({ box }: SceneStage) => `${box.festivalId}:${box.segment}`

/** The previous item of a stage, when it would draw exactly the same (kept so `items` keeps its identity). */
const sameItem = (item: DrawItem | undefined, key: string, stage: SceneStage, built: BuiltScene): item is DrawItem =>
  item !== undefined &&
  item.key === key &&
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
export function createSceneEngine(canvas: HTMLCanvasElement, opts: SceneEngineOptions): HoverEngine {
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
  const hover = opts.hover === true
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
  let lastActive = ''

  // T090 motion of the calendar stages, by stage key (absent: its still picture).
  const motions = new Map<string, Motion>()
  let hovered: string | null = null
  // Festival id → performance.now() until which its stages play.
  const holds = new Map<string, number>()
  // Infinity until the first ready starts the intro clock; 0 once calmed.
  let introUntil = hover ? Infinity : 0
  let everReady = false
  // rAF time of the previous loop tick, null while the loop is stopped (fades step in rAF time).
  let lastTick: number | null = null
  let cancelRebuild: (() => void) | null = null

  const hidden = () => document.visibilityState === 'hidden'
  /** Animation allowed at all: reduced motion and governor level 2 keep everything still. */
  const allowed = () => mode === 'running' && !renderer.detail.still
  const wants = (item: DrawItem, at: number) =>
    !hover || at < introUntil || item.key === hovered || (holds.get(item.box.festivalId) ?? 0) > at
  /** Awake or settling: drawn live at least partly. */
  const moving = (item: DrawItem, at: number) => wants(item, at) || (motions.get(item.key)?.mix ?? 0) > 0
  const animating = () => {
    if (!allowed()) return false
    const at = performance.now()
    return items.some((item) => moving(item, at) && renderer.visible(item.box, viewTop))
  }
  const state = (): EngineState => {
    if (lost) return 'lost'
    if (hidden() || renderer.visibleCount(items, viewTop) === 0) return 'paused'
    return animating() ? 'running' : 'still'
  }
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

  /**
   * A stage starts moving: under its still picture (mix 0), or fully live for the boot frame, when no
   * still picture was shown yet. Live from this very frame: a still frame would drop a jump (R14).
   */
  const wake = (item: DrawItem): Motion => {
    const motion = { mix: everReady ? 0 : 1, lag: 0, settling: false }
    motions.set(item.key, motion)
    return motion
  }

  /** Moves each stage's fade towards what it wants by one loop tick of rAF time `nowMs`. */
  const step = (nowMs: number) => {
    const dt = lastTick === null ? 0 : Math.min(MAX_STEP_S, (nowMs - lastTick) / 1000)
    lastTick = nowMs
    const at = performance.now()
    if (items.some((item) => built.get(item.key)?.stale && moving(item, at))) scheduleRebuild()
    if (!hover) return
    for (const [id, until] of holds) if (until <= at) holds.delete(id)
    for (const item of items) {
      const want = wants(item, at)
      let motion = motions.get(item.key)
      if (!motion) {
        if (!want) continue
        motion = wake(item)
      }
      motion.settling = !want
      motion.mix = want ? Math.min(1, motion.mix + dt / WAKE_S) : Math.max(0, motion.mix - dt / SETTLE_S)
      // Scene time runs at the eased mix: the moves slow down as the stage settles, never a cut.
      motion.lag += dt * (1 - smooth(motion.mix))
      if (motion.mix === 0 && !want) motions.delete(item.key)
    }
  }
  // One object reused for every item of every frame: the renderer reads it at once.
  const shown: StageMotion = { time: 0, mix: 1, settling: false, prefill: false }
  let frameTime = 0
  // performance.now() of the frame, read before the renderer times its draw (governor).
  let frameAt = 0
  const motionOf = (item: DrawItem): StageMotion | null => {
    if (!hover) {
      shown.time = frameTime
      shown.mix = 1
      shown.settling = false
      shown.prefill = false
      return shown
    }
    let motion = motions.get(item.key)
    if (!motion) {
      // Just hovered or played, before the loop's next tick.
      if (!wants(item, frameAt)) return null
      motion = wake(item)
    }
    shown.time = frameTime - motion.lag
    shown.mix = smooth(motion.mix)
    shown.settling = motion.settling
    // Intro only: a hovered or played stage may hold a jump, which a still pose would end (R14).
    shown.prefill = frameAt < introUntil && item.key !== hovered && (holds.get(item.box.festivalId) ?? 0) <= frameAt
    return shown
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
      frameTime = time
      frameAt = performance.now()
    }
    renderer.draw(items, viewTop, time, gapMs, time === null ? undefined : motionOf)
    drawn = true
    return true
  }
  const loop = createFrameLoop(
    (now, gapMs) => {
      // Self-stopping guard (SC-010): a pause no event announced still cancels rAF within a frame.
      if (state() !== 'running') return refresh()
      step(now)
      draw(now / 1000, gapMs)
      report()
      // The last stage just settled: stop the loop and keep the still pictures.
      if (state() !== 'running') refresh()
    },
    () => renderer.detail.frameMs,
  )
  // Loop only while something animates: SC-010 wants it stopped within a frame otherwise. `settled`:
  // nothing changed since the last draw, so a running frame drawn under a period ago can wait (P02).
  const refresh = (settled = false) => {
    // Reduced motion or governor still: no fade, every stage is its still picture at once.
    if (!allowed()) motions.clear()
    const now = state()
    if (now === 'running') loop.start()
    else {
      loop.stop()
      lastTick = null
    }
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
      if (entry && entry.spec !== spec && entry.days === box.days && capsOnly(entry.spec, spec, renderer.detail.maxCharacters)) {
        // T091: a governor step keeps the built scene and its still picture (no rebuild of every
        // stage on the critical path, e.g. the first drag step); an animated one is rebuilt at idle.
        entry.spec = spec
        entry.stale = true
        // The overlay matches a gag to its stage by spec object (gag-mirror); the gags are the same.
        const player = gagPlayerOf(entry.scene.scene.children)
        if (player) player.spec = spec
      }
      if (entry && entry.spec !== spec) {
        changed = true
        // An attendance change recolours the built stage instead of rebuilding it (R4).
        renderer.forget(entry.scene)
        if (!entry.stale && entry.scene.retint(spec)) entry.spec = spec
        else entry = undefined
      }
      if (!entry) {
        changed = true
        // Built at its real size: laid out once, the renderer's first setSize is then a no-op (P04).
        entry = { spec, scene: buildScene(spec, { width: box.right - box.left, height: box.bottom - box.top, freeHeight }), stale: false, days: box.days }
      }
      keep.set(key, entry)
      const old = items[i]
      if (sameItem(old, key, stage, entry.scene)) return old
      same = false
      return { key, box, freeHeight, built: entry.scene, stillTime: spec.stillTime }
    })
    if (!same) items = next
    for (const [key, old] of built) if (keep.get(key) !== old) old.scene.dispose()
    for (const key of motions.keys()) if (!keep.has(key)) motions.delete(key)
    built = keep
    return changed
  }
  /** At idle: the stale stages still animated get their capped scene (T091); still ones keep theirs. */
  const scheduleRebuild = () => {
    if (cancelRebuild) return
    cancelRebuild = whenIdle(() => {
      cancelRebuild = null
      if (disposed || lost) return
      let rebuilt = false
      const at = performance.now()
      for (const item of items) {
        const entry = built.get(item.key)
        if (!entry?.stale || !moving(item, at)) continue
        const { box, freeHeight } = item
        const old = entry.scene
        entry.scene = buildScene(entry.spec, { width: box.right - box.left, height: box.bottom - box.top, freeHeight })
        entry.stale = false
        old.dispose()
        rebuilt = true
      }
      if (!rebuilt) return
      sync(currentStages)
      refresh()
    })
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
    hover(key) {
      if (key === hovered) return
      hovered = key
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
      cancelRebuild?.()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      document.removeEventListener('visibilitychange', onVisibility)
      rebuildAll()
      for (const scene of samples) scene.dispose()
      renderer.dispose()
    },
  }
}
