// The one WebGL context of the calendar (003 R5, R11): each stage is drawn into its own viewport,
// scissored to the scroller below the weekday header, and a capped rAF loop drives the animation.
// Each renderer owns a frame-time governor (FR-026) fed with the cost of its animated draws, and
// schedules the stages' rare gags (FR-031) on the time it draws them at, never on a still draw.
// An animated frame may draw some stages live and the others as their cached still picture (T090).
import * as THREE from 'three'
import type { Gag, SceneSpec } from '@/domain/scene-spec'
import type { StageBox } from '@/domain/stage-layout'
import { createGovernor, detailOf, type Detail, type DetailLevel } from '@/features/scenes/governor'
import { reportGag } from '@/features/scenes/gag-mirror'
import { SCENE_CLEAR } from '@/domain/golden-hour'
import { whenIdle } from '@/lib/when-idle'
import { gagPlayerOf, playingGag, type GagPlayer } from './activities/gags'
import type { BuiltScene } from './build-scene'
import { sceneLights } from './characters'

export interface DrawItem {
  /** The stage key (`festivalId:segment`), as the overlay markers use it. */
  key: string
  box: StageBox
  freeHeight: number
  built: BuiltScene
  stillTime: number
}

/** How one stage shows in an animated frame (T090): its scene time and how opaque the live picture is over its still one. */
export interface StageMotion {
  time: number
  /** 1: live only; towards 0 the cached still picture covers it (a fade, never a cut). */
  mix: number
  /**
   * Easing back to still: its still picture may be rendered now if missing (after the intro none is).
   * Never while waking: that render poses the stage still, which would end a jump about to start.
   */
  settling: boolean
  /**
   * Fully live for the intro only (not hovered, not played): its missing still picture may be filled
   * now, unseen, so the intro's end finds the cache warm (a wheel on it took ~1.3 s under SwiftShader).
   */
  prefill: boolean
}

export interface StageRenderer {
  /**
   * Draws every item; `time` null draws each at its seeded still time. `gapMs`: ms since the previous
   * animated frame of the same running loop, for the governor. `motion` (animated frames only) says
   * per item how it shows, null for its still picture; without it every item is live at `time`.
   * Gags follow `time` on live items only. Returns the drawn count.
   */
  draw(items: DrawItem[], viewTop: number, time: number | null, gapMs?: number, motion?: (item: DrawItem) => StageMotion | null): number
  /**
   * Compiles the shader programs of `scenes` (instances included) for the canvas, so a kind first
   * scrolled into view compiles nothing mid-scroll (T061), and the still-target variants (linear
   * output) now when `targetsNow` or when the GPU cannot link in parallel, else at idle before still
   * mode is plausible. Returns a promise when the GPU links in parallel (KHR_parallel_shader_compile):
   * draw only once it settles.
   */
  prewarm(scenes: BuiltScene[], targetsNow: boolean): Promise<void> | null
  /** Items with some part inside the canvas below `viewTop`; cached per items, viewTop and size. */
  visibleCount(items: DrawItem[], viewTop: number): number
  /** Some part of `box` is inside the canvas below `viewTop` (no layout read). */
  visible(box: StageBox, viewTop: number): boolean
  /** Drops what was cached for `built` (still picture, mirrored gag): it was recoloured in place. */
  forget(built: BuiltScene): void
  /** Canvas size in CSS pixels, as last observed. */
  readonly width: number
  readonly height: number
  /** What the governor allows now: character cap, frame period, still mode. */
  readonly detail: Detail
  dispose(): void
}

export interface StageRendererOptions {
  /** Called once per step down; level 1 wants `maxCharacters` in the specs, level 2 still mode. */
  onDetail?(level: DetailLevel): void
  /** The canvas changed size (its buffer is cleared): draw again. */
  onResize?(): void
}

export interface FrameLoop {
  start(): void
  stop(): void
  /**
   * An animated frame was drawn outside the loop (a layout change): it counts for the current rAF
   * frame, so the loop waits a full period after it and a scroll frame is never drawn twice (P01).
   * In rAF time, never performance.now: the two may run on different clocks (the perf bench pins one).
   */
  touch(): void
  /** An animated frame was drawn less than one period ago (rAF time): a redraw now can wait (P02). */
  recent(): boolean
}

const MAX_PIXEL_RATIO = 1.5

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

const STILL_FILLS_PER_DRAW = 2

// Longer than this between two animated frames is a resumed tab or a jumped clock, not slowness.
const RESUME_GAP_MS = 1000

// The target variants are only needed by still mode or governor level 2: compiled at idle, bounded.
const IDLE_TIMEOUT_MS = 2000
// A parallel compile that never reports (lost context) must not hold the first draw forever.
const ASYNC_COMPILE_CAP_MS = 3000

interface Cached {
  target: THREE.WebGLRenderTarget
  pw: number
  ph: number
  freeHeight: number
  stillTime: number
}

// Still mode: a stage's picture depends only on its size and still time, so it is rendered once
// into its own sRGB target and each scroll frame blits one textured quad per stage instead of
// every character mesh (software GL in e2e and on machines without a GPU; the 002 drag e2e).
const blitCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const blitGeometry = new THREE.PlaneGeometry(2, 2)

/** Throws when no WebGL2 context can be created (three needs WebGL2). */
export function createStageRenderer(canvas: HTMLCanvasElement, opts: StageRendererOptions = {}): StageRenderer {
  claim(canvas)
  const governor = createGovernor()
  // No MSAA: it cost ~40 % per draw under SwiftShader, and at the stage scale (characters ~25 px)
  // the stepped edges only show when zoomed (T049 screenshot review, research R19 note f).
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
  renderer.setClearColor(SCENE_CLEAR, 0)
  renderer.autoClear = false
  // One drawAll is one frame for the perf bench, whatever number of render calls it makes.
  renderer.info.autoReset = false
  if (navigator.webdriver) {
    // Read by tests/e2e/perf-scenes.spec.ts only; absent outside automation.
    Object.defineProperty(canvas, '__fftSceneInfo', {
      configurable: true,
      value: () => ({ ...renderer.info.render, programs: renderer.info.programs?.length ?? 0, ...renderer.info.memory }),
    })
  }
  // One scene holds the lights for every stage (G2): each stage scene had its own lights state, so
  // three re-resolved every shared material's program once per stage and frame.
  const shared = new THREE.Scene()
  shared.matrixWorldAutoUpdate = false
  shared.add(...sceneLights())
  shared.updateMatrixWorld(true)
  let width = 0
  let height = 0
  const cache = new Map<BuiltScene, Cached>()
  const blitMaterial = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false })
  const blitScene = new THREE.Scene().add(new THREE.Mesh(blitGeometry, blitMaterial))
  // Each stage's gag player (null: its kind registered none) and the gag last mirrored for it.
  const players = new WeakMap<BuiltScene, GagPlayer | null>()
  const shownGags = new Map<BuiltScene, { spec: SceneSpec; kind: Gag }>()
  const area: Area = { left: 0, right: 0, top: 0, bottom: 0 }
  const stageSize = { width: 0, height: 0, freeHeight: 0 }
  let cancelIdle: (() => void) | null = null
  // Real GPUs link programs off the main thread with it; SwiftShader has none (compiles block).
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile')

  /** Starts, moves or stops the gag of `built` for a draw at `time` (null: still, no gag). */
  const gag = (built: BuiltScene, time: number | null) => {
    let player = players.get(built)
    if (player === undefined) {
      player = gagPlayerOf(built.scene.children) ?? null
      players.set(built, player)
    }
    if (!player) return
    const now = time === null ? null : playingGag(player.spec.gags, time)
    player.set(now)
    const shown = shownGags.get(built)
    if (shown?.kind === now?.kind) return
    if (now) shownGags.set(built, { spec: player.spec, kind: now.kind })
    else shownGags.delete(built)
    // A gag mirrored under an older spec (retint) ends there before it starts under the new one.
    if (shown && shown.spec !== player.spec) reportGag(shown.spec, null)
    reportGag(player.spec, now?.kind ?? null)
  }

  /** Mirrors the end of the gags of stages no longer drawn (all of them without `live`). */
  const endGags = (live?: Set<BuiltScene>) => {
    for (const [built, { spec }] of shownGags) {
      if (live?.has(built)) continue
      shownGags.delete(built)
      reportGag(spec, null)
    }
  }

  // The canvas follows the scroller box through CSS; the buffer follows the canvas here, read when
  // the observer reports a change (no layout read per frame, R7) or per draw without an observer.
  const measure = (): boolean => {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (w === width && h === height) return false
    width = w
    height = h
    renderer.setSize(w, h, false)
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
  // A size of 0 is re-read: the card canvas is created detached and appended later (and detached
  // between cards), and the observer would only report its size one task after the first draw.
  const fit = () => {
    if (!observer || width === 0 || height === 0) measure()
  }

  /** Draws one stage root with its instances in the shared scene. */
  const render = (built: BuiltScene) => {
    built.scene.updateMatrixWorld()
    built.instances.sync()
    shared.add(built.scene, built.instances.group)
    renderer.render(shared, built.camera)
    shared.remove(built.scene, built.instances.group)
  }

  // A switch to still mode with ~10 stages filled every target in one frame, ~0.9 s under SwiftShader
  // (T061): each draw fills a few, draws the rest directly, and later draws complete the cache.
  let fillsLeft = 0

  /**
   * The stage rendered at its still time into a target of its device-pixel size; null when it is not
   * cached and this draw has no fill left, the caller then draws it directly (same picture).
   */
  const still = (built: BuiltScene, w: number, h: number, freeHeight: number, stillTime: number, fill = true): THREE.Texture | null => {
    const ratio = renderer.getPixelRatio()
    const pw = Math.max(1, Math.round(w * ratio))
    const ph = Math.max(1, Math.round(h * ratio))
    // The free height re-fits the camera, so it is part of what the picture depends on.
    let entry = cache.get(built)
    if (entry && entry.pw === pw && entry.ph === ph && entry.freeHeight === freeHeight && entry.stillTime === stillTime) return entry.target.texture
    if (fillsLeft === 0 || !fill) return null
    fillsLeft--
    if (!entry) {
      entry = { target: new THREE.WebGLRenderTarget(pw, ph, { colorSpace: THREE.SRGBColorSpace, depthBuffer: true }), pw, ph, freeHeight, stillTime }
      cache.set(built, entry)
    } else {
      entry.target.setSize(pw, ph)
      Object.assign(entry, { pw, ph, freeHeight, stillTime })
    }
    built.update(stillTime, true)
    renderer.setRenderTarget(entry.target)
    renderer.clear()
    render(built)
    renderer.setRenderTarget(null)
    return entry.target.texture
  }

  /** Frees targets of stages that left the item list (rebuilt or gone); only on a new list. */
  let pruned: DrawItem[] | null = null
  const prune = (items: DrawItem[]) => {
    if (items === pruned) return
    pruned = items
    const live = new Set(items.map(({ built }) => built))
    endGags(live)
    for (const [built, entry] of cache) {
      if (live.has(built)) continue
      entry.target.dispose()
      cache.delete(built)
    }
  }

  /** Animated draws only feed the governor: still draws are cached blits, not the scene cost. */
  const govern = (start: number, gapMs: number | undefined) => {
    const before = governor.level
    const after = governor.record(performance.now() - start, gapMs)
    if (after !== before) opts.onDetail?.(after)
  }

  // Every item live at the frame time: the card stage and engines without hover (one object, reused).
  const full: StageMotion = { time: 0, mix: 1, settling: false, prefill: false }
  const everyLive = (time: number) => () => {
    full.time = time
    return full
  }

  /** Draws the frame; `live` counts the stages rendered live (only those feed the governor). */
  let live = 0
  const drawAll = (items: DrawItem[], viewTop: number, time: number | null, motion?: (item: DrawItem) => StageMotion | null) => {
    renderer.info.reset()
    fit()
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    prune(items)
    let drawn = 0
    live = 0
    fillsLeft = STILL_FILLS_PER_DRAW
    const how = time === null ? null : (motion ?? everyLive(time))
    for (const item of items) {
      const { box, freeHeight, built, stillTime } = item
      const m = how?.(item) ?? null
      gag(built, m ? time : null)
      if (!clip(area, box, viewTop, width, height)) continue
      const w = box.right - box.left
      const h = box.bottom - box.top
      stageSize.width = w
      stageSize.height = h
      stageSize.freeHeight = freeHeight
      built.setSize(stageSize)
      const texture = !m ? still(built, w, h, freeHeight, stillTime) : m.mix < 1 ? still(built, w, h, freeHeight, stillTime, m.settling) : null
      if (m?.prefill && m.mix >= 1) still(built, w, h, freeHeight, stillTime)
      // WebGL counts y from the bottom; three takes CSS pixels and applies the pixel ratio.
      renderer.setViewport(box.left, height - box.bottom, w, h)
      renderer.setScissor(area.left, height - area.bottom, area.right - area.left, area.bottom - area.top)
      if (m) {
        built.update(m.time, false)
        render(built)
        live++
      } else if (!texture) {
        built.update(stillTime, true)
        render(built)
      }
      if (texture) {
        // Over the live picture, the still one fades out as the stage wakes (and in as it settles).
        blitMaterial.map = texture
        blitMaterial.opacity = m ? 1 - m.mix : 1
        renderer.render(blitScene, blitCamera)
        blitMaterial.opacity = 1
      }
      drawn++
    }
    return drawn
  }

  /** Compiles every sample root with its instances, each with its own camera, as `render` draws them. */
  const compileSamples = (scenes: BuiltScene[], parallel: boolean): Promise<unknown>[] =>
    scenes.map((built) => {
      built.scene.updateMatrixWorld()
      built.instances.sync()
      shared.add(built.scene, built.instances.group)
      const done = parallel ? renderer.compileAsync(shared, built.camera) : (renderer.compile(shared, built.camera), null)
      shared.remove(built.scene, built.instances.group)
      return done ?? Promise.resolve()
    })

  let counted: { items: DrawItem[]; viewTop: number; width: number; height: number; count: number } | null = null

  return {
    draw(items, viewTop, requested, gapMs, motion) {
      // Level 2 is still mode: even a caller still looping gets the cached still pictures.
      const time = governor.level === 2 ? null : requested
      if (time === null) return drawAll(items, viewTop, null)
      const start = performance.now()
      const drawn = drawAll(items, viewTop, time, motion)
      if (live > 0) govern(start, gapMs)
      return drawn
    },
    prewarm(scenes, targetsNow) {
      cancelIdle?.()
      cancelIdle = null
      // The still targets' colour space: their variants differ from the canvas ones (outputColorSpace).
      const target = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, depthBuffer: true })
      const targets = () => {
        renderer.setRenderTarget(target)
        const done = compileSamples(scenes, parallel)
        renderer.setRenderTarget(null)
        return done
      }
      const pending = compileSamples(scenes, parallel)
      // With a map, as every still blit draws it (USE_MAP): a map-less program would never be used (P15).
      blitMaterial.map = target.texture
      if (parallel) pending.push(renderer.compileAsync(blitScene, blitCamera))
      else renderer.compile(blitScene, blitCamera)
      blitMaterial.map = null
      // Without parallel compile a compile blocks the main thread wherever it runs: at idle it landed
      // on the first drag step after ready (~1 s under SwiftShader), so it stays in the boot.
      if (targetsNow || !parallel) {
        pending.push(...targets())
        target.dispose()
      } else {
        cancelIdle = whenIdle(() => {
          cancelIdle = null
          void Promise.all(targets()).then(() => target.dispose())
        }, IDLE_TIMEOUT_MS)
      }
      if (!parallel) return null
      const cap = new Promise<void>((resolve) => setTimeout(resolve, ASYNC_COMPILE_CAP_MS))
      return Promise.race([Promise.all(pending).then(() => undefined), cap])
    },
    get detail() {
      return detailOf(governor.level)
    },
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
    forget(built) {
      cache.get(built)?.target.dispose()
      cache.delete(built)
      const shown = shownGags.get(built)
      if (!shown) return
      shownGags.delete(built)
      reportGag(shown.spec, null)
    },
    dispose() {
      cancelIdle?.()
      cancelIdle = null
      observer?.disconnect()
      prune([])
      endGags()
      blitMaterial.dispose()
      renderer.dispose()
      loseLater(canvas, renderer)
    },
  }
}

/**
 * rAF loop capped by `frameMs()`, read every frame so a governor step applies at once (32 ms = the
 * mock-up's 30 fps); `frame` gets the rAF timestamp (never `Date.now()`, frozen in e2e) and the ms
 * since the previous frame it ran, undefined on the first frame after `start()` and after a gap
 * over 1 s (research R11, T071: one `page.clock.fastForward` would otherwise count as dozens of
 * late frames and drop the governor to still mode, so the gag it jumps to would never show).
 */
export function createFrameLoop(frame: (now: number, gapMs?: number) => void, frameMs: () => number): FrameLoop {
  let id = 0
  let last = -Infinity
  // rAF time of the latest frame the loop saw, drawn or skipped.
  let seen = -Infinity
  const tick = (now: number) => {
    id = requestAnimationFrame(tick)
    seen = now
    if (now - last < frameMs()) return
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
    },
    touch() {
      last = Math.max(last, seen)
    },
    recent() {
      return seen - last < frameMs()
    },
  }
}
