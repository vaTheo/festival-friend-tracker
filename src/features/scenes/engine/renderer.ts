// The one WebGL context of the calendar (003 R5, R11): each stage is drawn into its own viewport,
// scissored to the scroller below the weekday header, and a capped rAF loop drives the animation.
// Each renderer owns a frame-time governor (FR-026) fed with the cost of its animated draws, and
// schedules the stages' rare gags (FR-031) on the time it draws them at, never on a still draw.
import * as THREE from 'three'
import type { Gag } from '@/domain/scene-spec'
import type { StageBox } from '@/domain/stage-layout'
import { createGovernor, detailOf, type Detail, type DetailLevel } from '@/features/scenes/governor'
import { reportGag } from '@/features/scenes/gag-mirror'
import { gagPlayerOf, playingGag, type GagPlayer } from './activities/gags'
import type { BuiltScene } from './build-scene'

export interface DrawItem {
  box: StageBox
  freeHeight: number
  built: BuiltScene
  stillTime: number
}

export interface StageRenderer {
  /**
   * Draws every item; `time` null draws each at its seeded still time. `gapMs`: ms since the previous
   * animated frame of the same running loop, for the governor. Returns the drawn count.
   */
  draw(items: DrawItem[], viewTop: number, time: number | null, gapMs?: number): number
  /**
   * Compiles the shader programs of `scenes` for the canvas and for a still target (linear output, its
   * own program variants), so a kind first scrolled into view or a switch to still mode compiles
   * nothing mid-scroll (T061). Programs stay cached while the scenes live.
   */
  prewarm(scenes: BuiltScene[]): void
  /** Items with some part inside the canvas below `viewTop`. */
  visibleCount(items: DrawItem[], viewTop: number): number
  /** What the governor allows now: character cap, frame period, still mode. */
  readonly detail: Detail
  dispose(): void
}

export interface StageRendererOptions {
  /** Called once per step down; level 1 wants `maxCharacters` in the specs, level 2 still mode. */
  onDetail?(level: DetailLevel): void
}

export interface FrameLoop {
  start(): void
  stop(): void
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

/** Part of `box` inside the drawable area, or null when nothing of it shows. */
function clip(box: StageBox, viewTop: number, width: number, height: number) {
  const left = Math.max(box.left, 0)
  const right = Math.min(box.right, width)
  const top = Math.max(box.top, viewTop)
  const bottom = Math.min(box.bottom, height)
  return right > left && bottom > top ? { left, right, top, bottom } : null
}

const STILL_FILLS_PER_DRAW = 2

// Longer than this between two animated frames is a resumed tab or a jumped clock, not slowness.
const RESUME_GAP_MS = 1000

interface Cached {
  target: THREE.WebGLRenderTarget
  key: string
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
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
  renderer.setClearColor(0x000000, 0)
  renderer.autoClear = false
  let width = 0
  let height = 0
  const cache = new Map<BuiltScene, Cached>()
  const blitMaterial = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false })
  const blitScene = new THREE.Scene().add(new THREE.Mesh(blitGeometry, blitMaterial))
  // Each stage's gag player (null: its kind registered none) and the gag last mirrored for it.
  const players = new WeakMap<BuiltScene, GagPlayer | null>()
  const shownGags = new Map<BuiltScene, { player: GagPlayer; kind: Gag }>()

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
    if (now) shownGags.set(built, { player, kind: now.kind })
    else shownGags.delete(built)
    reportGag(player.spec, now?.kind ?? null)
  }

  /** Mirrors the end of the gags of stages no longer drawn (all of them without `live`). */
  const endGags = (live?: Set<BuiltScene>) => {
    for (const [built, { player }] of shownGags) {
      if (live?.has(built)) continue
      shownGags.delete(built)
      reportGag(player.spec, null)
    }
  }

  // The canvas follows the scroller box through CSS; the buffer follows the canvas here.
  const fit = () => {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (w === width && h === height) return
    width = w
    height = h
    renderer.setSize(w, h, false)
  }

  // A switch to still mode with ~10 stages filled every target in one frame, ~0.9 s under SwiftShader
  // (T061): each draw fills a few, draws the rest directly, and later draws complete the cache.
  let fillsLeft = 0

  /**
   * The stage rendered at its still time into a target of its device-pixel size; null when it is not
   * cached and this draw has no fill left, the caller then draws it directly (same picture).
   */
  const still = (built: BuiltScene, w: number, h: number, freeHeight: number, stillTime: number): THREE.Texture | null => {
    const ratio = renderer.getPixelRatio()
    const pw = Math.max(1, Math.round(w * ratio))
    const ph = Math.max(1, Math.round(h * ratio))
    // The free height re-fits the camera, so it is part of what the picture depends on.
    const key = `${pw}x${ph}:${freeHeight}@${stillTime}`
    let entry = cache.get(built)
    if (entry && entry.key === key) return entry.target.texture
    if (fillsLeft === 0) return null
    fillsLeft--
    if (!entry) {
      entry = { target: new THREE.WebGLRenderTarget(pw, ph, { colorSpace: THREE.SRGBColorSpace, depthBuffer: true }), key: '' }
      cache.set(built, entry)
    } else {
      entry.target.setSize(pw, ph)
    }
    entry.key = key
    built.update(stillTime, true)
    renderer.setRenderTarget(entry.target)
    renderer.clear()
    renderer.render(built.scene, built.camera)
    renderer.setRenderTarget(null)
    return entry.target.texture
  }

  /** Frees targets of stages that left the item list (rebuilt or gone). */
  const prune = (items: DrawItem[]) => {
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

  const drawAll = (items: DrawItem[], viewTop: number, time: number | null) => {
    fit()
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    prune(items)
    let drawn = 0
    fillsLeft = STILL_FILLS_PER_DRAW
    for (const { box, freeHeight, built, stillTime } of items) {
      gag(built, time)
      const area = clip(box, viewTop, width, height)
      if (!area) continue
      const w = box.right - box.left
      const h = box.bottom - box.top
      built.setSize({ width: w, height: h, freeHeight })
      const texture = time === null ? still(built, w, h, freeHeight, stillTime) : null
      // WebGL counts y from the bottom; three takes CSS pixels and applies the pixel ratio.
      renderer.setViewport(box.left, height - box.bottom, w, h)
      renderer.setScissor(area.left, height - area.bottom, area.right - area.left, area.bottom - area.top)
      if (texture) {
        blitMaterial.map = texture
        renderer.render(blitScene, blitCamera)
      } else {
        built.update(time ?? stillTime, time === null)
        renderer.render(built.scene, built.camera)
      }
      drawn++
    }
    return drawn
  }

  return {
    draw(items, viewTop, requested, gapMs) {
      // Level 2 is still mode: even a caller still looping gets the cached still pictures.
      const time = governor.level === 2 ? null : requested
      if (time === null) return drawAll(items, viewTop, null)
      const start = performance.now()
      const drawn = drawAll(items, viewTop, time)
      if (drawn > 0) govern(start, gapMs)
      return drawn
    },
    prewarm(scenes) {
      const target = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, depthBuffer: true })
      for (const { scene, camera } of scenes) {
        renderer.compile(scene, camera)
        renderer.setRenderTarget(target)
        renderer.compile(scene, camera)
        renderer.setRenderTarget(null)
      }
      renderer.compile(blitScene, blitCamera)
      target.dispose()
    },
    get detail() {
      return detailOf(governor.level)
    },
    visibleCount(items, viewTop) {
      fit()
      return items.filter(({ box }) => clip(box, viewTop, width, height) !== null).length
    },
    dispose() {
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
  const tick = (now: number) => {
    id = requestAnimationFrame(tick)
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
    },
  }
}
