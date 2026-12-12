// The one WebGL context of the calendar (003 R5, R11; 006 R6, R8): each stage is drawn into its own
// viewport, scissored to the scroller below the weekday header. A stage is a still part, painted once
// into its still picture, and a live part posed and rendered over the blitted still while it moves;
// a frozen stage (not moving, reduced motion, still mode) is one blit, and while the canvas runs at 30
// an ambient stage between two of its beats is its last-beat copy (R8 option b). The aligned frame
// loop and the frame-time governor fed by the live draws live here too.
import * as THREE from 'three'
import type { StageBox } from '@/domain/stage-layout'
import { AMBIENT_FPS, createGovernor, detailOf, type Detail, type DetailLevel } from '@/features/scenes/governor'
import { SCENE_CLEAR } from '@/domain/golden-hour'
import type { StageSize } from './background'
import { hasMultiDraw } from './batching'
import { createBeatPicture, holdCamera, holdScene, type BeatPicture, type DeviceRect } from './beat-picture'
import type { PickHooks } from './picking'
import { sceneLights } from './characters'
import { blitCamera, blitScene, createStillPicture, STILL_SAMPLES, type StillPicture } from './still-picture'

/**
 * What the renderer draws of one stage (the 006 living stage fits as is). `still` is painted into the
 * still picture by `paintStill`; `live` is rendered over it after `pose`.
 */
export interface StageView {
  readonly camera: THREE.Camera
  readonly still: THREE.Object3D
  readonly live: THREE.Object3D
  /** The still picture no longer matches `still`: paint it before the next blit. */
  readonly stillDirty: boolean
  /** Moves on every cast build (a new look, a newcomer): a frozen picture of an older cast is stale. */
  readonly castVersion: number
  /** Fits to `size` (CSS px); a no-op for the same size. */
  layout(size: StageSize): void
  /** Poses the live part at scene time `time` (matrices and instances synced); `still`: for a frozen picture. */
  pose(time: number, still?: boolean): void
  /** Lets `draw` render the still part (posed, matrices updated). */
  paintStill(draw: (root: THREE.Object3D, camera: THREE.Camera) => void): void
}

export interface DrawItem {
  /** The stage key (`festivalId:segment`), as the overlay markers use it. */
  key: string
  box: StageBox
  freeHeight: number
  view: StageView
  /** Scene time of its frozen picture. */
  stillTime: number
  /**
   * A cross-fade in flight (FR-026a): `from` is still drawn live under `view`'s frozen picture, which
   * comes in at opacity `mix` (0 to 1, set by the engine each frame).
   */
  fade?: { from: StageView; mix: number }
}

/** Scene time of an item in this frame; null: its frozen picture. */
type TimeOf = (item: DrawItem) => number | null

export interface StageRenderer {
  /**
   * Draws every item; `timeOf` null draws each frozen. `periodMs`: frame period in force (governor
   * budget); `gapMs`: ms since the previous loop frame. Returns the drawn count.
   */
  draw(items: readonly DrawItem[], viewTop: number, timeOf: TimeOf | null, periodMs?: number, gapMs?: number): number
  /**
   * Compiles every program the stages draw (still and frozen paints into a target, live and blit on
   * the canvas), so a kind first scrolled into view compiles nothing mid-scroll (003 T061). Returns a
   * promise when the GPU links in parallel (KHR_parallel_shader_compile): draw once it settles.
   */
  compile(stages: readonly Pick<DrawItem, 'view' | 'stillTime'>[]): Promise<void> | null
  /** Items with some part inside the canvas below `viewTop`; cached per items, viewTop and size. */
  visibleCount(items: readonly DrawItem[], viewTop: number): number
  /** Some part of `box` is inside the canvas below `viewTop` (no layout read). */
  visible(box: StageBox, viewTop: number): boolean
  /** Canvas size in CSS pixels, as last observed. */
  readonly width: number
  readonly height: number
  /** What the governor allows now: rates, still mode. */
  readonly detail: Detail
  /** The context has WEBGL_multi_draw: stages batch their cast (006 R7). */
  readonly multiDraw: boolean
  dispose(): void
}

export interface StageRendererOptions {
  /** Default true (FR-034); false after a second graphics loss (R6). */
  antialias?: boolean
  /** Called once on the step to still mode. */
  onDetail?(level: DetailLevel): void
  /** The canvas changed size (its buffer is cleared): draw again. */
  onResize?(): void
  /** Picking added to the `__fftSceneInfo` hook (automation only). */
  info?: PickHooks
}

interface FrameLoop {
  start(): void
  stop(): void
  /**
   * A frame was drawn outside the loop (a layout change): it counts for the beat of the latest rAF
   * frame. In rAF time, never performance.now: the two may run on different clocks (the perf bench pins one).
   */
  touch(): void
  /** The beat of the latest rAF frame is already drawn: a redraw now can wait (P02). */
  recent(): boolean
}

/** Full density up to 2x (FR-034, ADR-0009): no optimisation may lower it. */
export const MAX_PIXEL_RATIO = 2

// A disposed renderer loses its context one microtask later, unless a new engine claims the same
// canvas first: React StrictMode (and HMR) dispose and recreate on the same element, and a context
// lost by force could not be reused there (getContext returns the lost one).
const pendingLoss = new WeakMap<HTMLCanvasElement, () => void>()

function claim(canvas: HTMLCanvasElement) {
  pendingLoss.delete(canvas)
}

function loseLater(canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer) {
  const lose = () => {
    if (pendingLoss.get(canvas) !== lose) return
    pendingLoss.delete(canvas)
    renderer.forceContextLoss()
  }
  pendingLoss.set(canvas, lose)
  queueMicrotask(lose)
}

interface Area {
  left: number
  right: number
  top: number
  bottom: number
}

/** Writes into `area` the part of `box` inside the drawable area; false when nothing of it shows. */
function clip(area: Area, box: StageBox, viewTop: number, width: number, height: number): boolean {
  area.left = Math.max(box.left, 0)
  area.right = Math.min(box.right, width)
  area.top = Math.max(box.top, viewTop)
  area.bottom = Math.min(box.bottom, height)
  return area.right > area.left && area.bottom > area.top
}

// A switch to still mode with ~10 stages painted every still in one frame, ~0.9 s under SwiftShader
// (003 T061): each draw paints a few, draws the rest directly, and later draws complete them.
const PAINTS_PER_DRAW = 2

// Longer than this between two loop frames is a resumed tab or a jumped clock, not slowness.
const RESUME_GAP_MS = 1000

// A parallel compile that never reports (lost context) must not hold the first draw forever.
const ASYNC_COMPILE_CAP_MS = 3000

/** One stage's still picture and what it was painted for. */
interface Painted {
  still: StillPicture
  /** Device size of the picture. */
  width: number
  height: number
  /** The live part is in it, posed at `stillTime`. */
  frozen: boolean
  stillTime: number
  /** `castVersion` of the cast frozen into it. */
  cast: number
}

/** `time` (s) starts a beat of the ambient rate: a stage drawn at it keeps that picture until its next beat. */
const onAmbientBeat = (time: number) => Math.abs(time * AMBIENT_FPS - Math.round(time * AMBIENT_FPS)) < 1e-6

/** Scene time in seconds at the start of the beat of `fps` holding `nowMs`: every stage on that rate shares it (R9). */
export function beatTime(nowMs: number, fps: number): number {
  return Math.floor((nowMs * fps) / 1000) / fps
}

/** Device pixels per CSS pixel to draw at: the screen's, up to 2 (ADR-0009). */
const densityNow = () => Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)

/** Throws when no WebGL2 context can be created (three needs WebGL2). */
export function createStageRenderer(canvas: HTMLCanvasElement, opts: StageRendererOptions = {}): StageRenderer {
  claim(canvas)
  const governor = createGovernor()
  // Smooth edges on the characters and moving parts (FR-034, owner D69); the stills get theirs from
  // their multisampled paint.
  const attributes = { alpha: true, antialias: opts.antialias !== false, powerPreference: 'low-power' } as const
  // Three's own defaults for the rest. Created here so a blocked WebGL2 throws before three, which
  // would log a console.error first (noise in every WebGL-off e2e run, hiding real errors).
  const context = canvas.getContext('webgl2', { ...attributes, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false })
  if (!context) throw new Error('WebGL2 unavailable')
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...attributes })
  let density = densityNow()
  renderer.setPixelRatio(density)
  renderer.setClearColor(SCENE_CLEAR, 0)
  renderer.autoClear = false
  // One drawAll is one frame for the perf bench, whatever number of render calls it makes.
  renderer.info.autoReset = false
  if (navigator.webdriver) {
    // Read by tests/e2e/perf-scenes.spec.ts (call) and f6-click.spec.ts (pick, heads); absent outside automation.
    const info = () => ({ ...renderer.info.render, programs: renderer.info.programs?.length ?? 0, ...renderer.info.memory })
    Object.defineProperty(canvas, '__fftSceneInfo', { configurable: true, value: Object.assign(info, opts.info) })
  }
  const samples = Math.min(STILL_SAMPLES, renderer.capabilities.maxSamples)
  // One scene holds the lights for every stage (G2): each stage scene had its own lights state, so
  // three re-resolved every shared material's program once per stage and frame.
  const shared = new THREE.Scene()
  shared.matrixWorldAutoUpdate = false
  shared.add(...sceneLights())
  shared.updateMatrixWorld(true)
  let width = 0
  let height = 0
  const painted = new Map<StageView, Painted>()
  // R8 option b: last-beat copies of the ambient stages, kept only while the canvas runs faster than their beat.
  const beats = new Map<StageView, BeatPicture>()
  const captures: [StageView, DeviceRect, number][] = []
  const rect: DeviceRect = { x: 0, y: 0, width: 0, height: 0 }
  const dropBeats = () => {
    for (const beat of beats.values()) beat.dispose()
    beats.clear()
  }
  const area: Area = { left: 0, right: 0, top: 0, bottom: 0 }
  const size: StageSize = { width: 0, height: 0, freeHeight: 0 }
  const viewport = new THREE.Vector4()
  const origin = new THREE.Vector2()
  // Real GPUs link programs off the main thread with it; SwiftShader has none (compiles block).
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile')

  // The canvas follows the scroller box through CSS; the buffer follows the canvas here, read when
  // the observer reports a change (no layout read per frame, R7) or per draw without an observer.
  const measure = (): boolean => {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    const d = densityNow()
    if (w === width && h === height && d === density) return false
    if (d !== density) renderer.setPixelRatio((density = d))
    width = w
    height = h
    renderer.setSize(w, h, false)
    // The copies are the old size and the cleared buffer is not what they show any more.
    dropBeats()
    return true
  }
  measure()
  const observer =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
          if (measure()) opts.onResize?.()
        })
      : null
  observer?.observe(canvas)
  // A zoom also resizes the canvas, but a window moved to a denser screen does not (FR-034): the
  // density is watched on its own, one `(resolution)` query at a time.
  let densityQuery: MediaQueryList | null = null
  const onDensity = () => {
    watchDensity()
    if (measure()) opts.onResize?.()
  }
  const watchDensity = () => {
    densityQuery?.removeEventListener('change', onDensity)
    densityQuery = typeof window.matchMedia === 'function' ? window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`) : null
    densityQuery?.addEventListener('change', onDensity)
  }
  watchDensity()
  // A size of 0 is re-read: the card canvas is created detached and appended later (and detached
  // between cards), and the observer would only report its size one task after the first draw.
  const fit = () => {
    if (!observer || width === 0 || height === 0) measure()
  }

  /** Renders `root` (matrices up to date) with the shared lights into the current target. */
  const render = (root: THREE.Object3D, camera: THREE.Camera) => {
    const parent = root.parent
    shared.add(root)
    renderer.render(shared, camera)
    shared.remove(root)
    parent?.add(root)
  }

  /** Paints the still of `view`, with its live part posed at `stillTime` when `frozen`. */
  const paint = (view: StageView, entry: Painted, frozen: boolean, stillTime: number) => {
    if (frozen) view.pose(stillTime, true)
    view.paintStill((root, camera) =>
      entry.still.paint(renderer, entry.width, entry.height, () => {
        render(root, camera)
        if (frozen) render(view.live, camera)
      }),
    )
    entry.frozen = frozen
    entry.stillTime = stillTime
    entry.cast = view.castVersion
  }

  /** Frees the stills of stages that left the item list (rebuilt or gone); only on a new list. */
  let pruned: readonly DrawItem[] | null = null
  const prune = (items: readonly DrawItem[]) => {
    if (items === pruned) return
    pruned = items
    const kept = new Set(items.flatMap(({ view, fade }) => (fade ? [view, fade.from] : [view])))
    for (const [view, entry] of painted) {
      if (kept.has(view)) continue
      entry.still.dispose()
      painted.delete(view)
    }
    for (const [view, beat] of beats) {
      if (kept.has(view)) continue
      beat.dispose()
      beats.delete(view)
    }
  }

  /** The picture slot of `view`, created on first use. */
  const entryOf = (view: StageView): Painted => {
    let entry = painted.get(view)
    if (!entry) {
      entry = { still: createStillPicture(samples), width: 0, height: 0, frozen: false, stillTime: NaN, cast: NaN }
      painted.set(view, entry)
    }
    return entry
  }

  const isStale = (view: StageView, entry: Painted, frozen: boolean, stillTime: number) =>
    view.stillDirty || entry.frozen !== frozen || entry.width !== viewport.z || entry.height !== viewport.w || (frozen && (entry.stillTime !== stillTime || entry.cast !== view.castVersion))

  /** Blends the frozen picture of the item's view over what the viewport holds, at `opacity` (FR-026a). */
  const blitFrozen = ({ view, stillTime }: DrawItem, opacity: number) => {
    renderer.getCurrentViewport(viewport)
    origin.set(viewport.x, viewport.y)
    const entry = entryOf(view)
    if (isStale(view, entry, true, stillTime)) {
      entry.width = viewport.z
      entry.height = viewport.w
      paint(view, entry, true, stillTime)
    }
    entry.still.blit(renderer, origin, opacity)
  }

  let paintsLeft = 0
  /** Draws one visible stage in the current viewport; true when its live part was rendered. */
  const drawStage = (item: DrawItem, time: number | null): boolean => {
    const { view, stillTime } = item
    const frozen = time === null
    renderer.getCurrentViewport(viewport)
    origin.set(viewport.x, viewport.y)
    const entry = entryOf(view)
    // A stage moving with nothing still has its whole picture live.
    const withStill = frozen || view.still.children.length > 0
    const stale = isStale(view, entry, frozen, stillTime)
    if (withStill && stale && paintsLeft > 0) {
      paintsLeft--
      entry.width = viewport.z
      entry.height = viewport.w
      paint(view, entry, frozen, stillTime)
    } else if (withStill && stale) {
      // No paint left in this frame: the same picture, drawn directly.
      view.still.updateMatrixWorld()
      render(view.still, view.camera)
      view.pose(time ?? stillTime, frozen || undefined)
      render(view.live, view.camera)
      return !frozen
    }
    if (withStill) entry.still.blit(renderer, origin)
    if (frozen) return false
    view.pose(time)
    render(view.live, view.camera)
    return true
  }

  /** Device rectangle of `area`, rounded as three rounds the scissor. */
  const deviceRect = (out: DeviceRect): DeviceRect => {
    const ratio = renderer.getPixelRatio()
    out.x = Math.round(area.left * ratio)
    out.y = Math.round((height - area.bottom) * ratio)
    out.width = Math.round((area.right - area.left) * ratio)
    out.height = Math.round((area.bottom - area.top) * ratio)
    return out
  }

  /** Copies, after the frame's draws, the stages drawn on an ambient beat (one resolve of the canvas). */
  const capture = () => {
    for (const [view, at, time] of captures) {
      let beat = beats.get(view)
      if (!beat) beats.set(view, (beat = createBeatPicture()))
      beat.capture(renderer, at, time)
    }
    captures.length = 0
  }

  const drawAll = (items: readonly DrawItem[], viewTop: number, timeOf: TimeOf | null, hold: boolean): { drawn: number; live: number } => {
    renderer.info.reset()
    fit()
    renderer.setRenderTarget(null)
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    prune(items)
    // At the ambient rate every frame is a new beat: nothing to hold, no copy kept.
    if (!hold || !timeOf) dropBeats()
    let drawn = 0
    let live = 0
    paintsLeft = PAINTS_PER_DRAW
    for (const item of items) {
      // Asked of every item, drawn or not: the engine keeps per-stage state on it.
      const time = timeOf ? timeOf(item) : null
      const { box, freeHeight, view } = item
      if (!clip(area, box, viewTop, width, height)) continue
      size.width = box.right - box.left
      size.height = box.bottom - box.top
      size.freeHeight = freeHeight
      try {
        view.layout(size)
      } catch (error) {
        // A scenario that throws on this size keeps its decor; the other stages still draw.
        console.error(error)
      }
      // WebGL counts y from the bottom; three takes CSS pixels and applies the pixel ratio.
      renderer.setViewport(box.left, height - box.bottom, size.width, size.height)
      renderer.setScissor(area.left, height - area.bottom, area.right - area.left, area.bottom - area.top)
      const beat = hold && time !== null && !item.fade && !view.stillDirty ? beats.get(view) : undefined
      if (beat?.holds(deviceRect(rect), time ?? NaN)) {
        // Same beat, same place: its picture is already on the copy (R8 option b).
        beat.blit(renderer)
        drawn++
        continue
      }
      if (item.fade && time !== null) {
        // The outgoing picture plays on, the incoming one comes in over it, frozen for the fade.
        try {
          item.fade.from.layout(size)
        } catch (error) {
          console.error(error)
        }
        drawStage({ ...item, view: item.fade.from, fade: undefined }, time)
        blitFrozen(item, item.fade.mix)
        live++
      } else if (drawStage(item, time)) {
        live++
        if (hold && time !== null && onAmbientBeat(time)) captures.push([view, { ...deviceRect(rect) }, time])
      }
      drawn++
    }
    capture()
    return { drawn, live }
  }

  /** Compiles `root` as it is drawn: with the shared lights, into the current target. */
  const compileRoot = (root: THREE.Object3D, camera: THREE.Camera): Promise<unknown> => {
    if (parallel) return renderer.compileAsync(root, camera, shared)
    renderer.compile(root, camera, shared)
    return Promise.resolve()
  }

  let counted: { items: readonly DrawItem[]; viewTop: number; width: number; height: number; count: number } | null = null

  return {
    draw(items, viewTop, requested, periodMs = 1000 / detailOf(0).ambientFps, gapMs) {
      // Still mode: even a caller still looping gets the frozen pictures.
      const timeOf = governor.level === 2 ? null : requested
      const start = performance.now()
      // Faster than the ambient beat (a stage hovered or easing): ambient stages hold their last beat.
      const hold = periodMs < 1000 / AMBIENT_FPS - 1
      const { drawn, live } = drawAll(items, viewTop, timeOf, hold)
      // Frozen frames are cached blits, not the scenes' cost.
      if (live > 0) {
        const before = governor.level
        const after = governor.record(performance.now() - start, periodMs, gapMs)
        if (after !== before) opts.onDetail?.(after)
      }
      return drawn
    },
    compile(stages) {
      // The still targets' colour space: their variants differ from the canvas ones (outputColorSpace).
      const target = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, depthBuffer: true })
      const jobs: Promise<unknown>[] = []
      const previous = renderer.getRenderTarget()
      renderer.setRenderTarget(target)
      for (const { view, stillTime } of stages) {
        view.pose(stillTime, true)
        view.still.updateMatrixWorld()
        jobs.push(compileRoot(view.still, view.camera), compileRoot(view.live, view.camera))
      }
      jobs.push(compileRoot(blitScene(), blitCamera))
      renderer.setRenderTarget(previous)
      for (const { view } of stages) jobs.push(compileRoot(view.live, view.camera))
      jobs.push(compileRoot(blitScene(), blitCamera), compileRoot(holdScene(), holdCamera))
      if (!parallel) {
        target.dispose()
        return null
      }
      let timer = 0
      const cap = new Promise<void>((resolve) => {
        timer = window.setTimeout(resolve, ASYNC_COMPILE_CAP_MS)
      })
      return Promise.race([Promise.all(jobs), cap]).then(() => {
        window.clearTimeout(timer)
        target.dispose()
      })
    },
    get detail() {
      return detailOf(governor.level)
    },
    multiDraw: hasMultiDraw(renderer),
    get width() {
      return width
    },
    get height() {
      return height
    },
    visible(box, viewTop) {
      fit()
      return clip(area, box, viewTop, width, height)
    },
    visibleCount(items, viewTop) {
      fit()
      const last = counted
      if (last && last.items === items && last.viewTop === viewTop && last.width === width && last.height === height) return last.count
      let count = 0
      for (const { box } of items) if (clip(area, box, viewTop, width, height)) count++
      counted = { items, viewTop, width, height, count }
      return count
    },
    dispose() {
      observer?.disconnect()
      densityQuery?.removeEventListener('change', onDensity)
      prune([])
      dropBeats()
      renderer.dispose()
      loseLater(canvas, renderer)
    },
  }
}

/**
 * rAF loop on an aligned beat (006 R8, opt `alignticks`): a frame is drawn when `floor(now / period)`
 * changes, the period read from `fps()` every frame (12 ambient, 30 while a stage is hovered), so every
 * stage of every loop shares one beat. `frame` gets the rAF timestamp (never `Date.now()`, frozen in
 * e2e) and the ms since the previous frame it ran, undefined on the first frame after `start()` and
 * after a gap over 1 s (003 T071: one `page.clock.fastForward` must not read as dozens of late frames).
 */
export function createFrameLoop(frame: (now: number, gapMs?: number) => void, fps: () => number): FrameLoop {
  let id = 0
  let last = -Infinity
  // rAF time of the latest frame the loop saw, drawn or skipped.
  let seen = -Infinity
  // Beat (and the rate it was counted at) last drawn, by the loop or a layout draw.
  let beat = NaN
  let beatFps = NaN
  const beatOf = (now: number, rate: number) => Math.floor((now * rate) / 1000)
  const tick = (now: number) => {
    id = requestAnimationFrame(tick)
    seen = now
    const rate = fps()
    const current = beatOf(now, rate)
    if (current === beat && rate === beatFps) return
    beat = current
    beatFps = rate
    const gap = now - last <= RESUME_GAP_MS ? now - last : undefined
    last = now
    frame(now, gap)
  }
  return {
    start() {
      if (!id) id = requestAnimationFrame(tick)
    },
    stop() {
      cancelAnimationFrame(id)
      id = 0
      // A resumed loop must not report the pause as one late frame.
      last = -Infinity
      seen = -Infinity
      beat = NaN
      beatFps = NaN
    },
    touch() {
      if (seen === -Infinity) return
      last = Math.max(last, seen)
      beatFps = fps()
      beat = beatOf(seen, beatFps)
    },
    recent() {
      return seen !== -Infinity && beatOf(seen, fps()) === beat && fps() === beatFps
    },
  }
}
