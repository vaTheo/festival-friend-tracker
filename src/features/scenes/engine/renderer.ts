// The one WebGL context of the calendar (003 R5, R11): each stage is drawn into its own viewport,
// scissored to the scroller below the weekday header, and a capped rAF loop drives the animation.
import * as THREE from 'three'
import type { StageBox } from '@/domain/stage-layout'
import type { BuiltScene } from './build-scene'

export interface DrawItem {
  box: StageBox
  freeHeight: number
  built: BuiltScene
  stillTime: number
}

export interface StageRenderer {
  /** Draws every item; `time` null draws each at its seeded still time. Returns the drawn count. */
  draw(items: DrawItem[], viewTop: number, time: number | null): number
  /** Items with some part inside the canvas below `viewTop`. */
  visibleCount(items: DrawItem[], viewTop: number): number
  dispose(): void
}

export interface FrameLoop {
  start(): void
  stop(): void
}

const MAX_PIXEL_RATIO = 1.5
// 30 fps: a frame is skipped while less than ~one 30 fps period has passed (mock-up rule).
const FRAME_MS = 32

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
export function createStageRenderer(canvas: HTMLCanvasElement): StageRenderer {
  claim(canvas)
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

  // The canvas follows the scroller box through CSS; the buffer follows the canvas here.
  const fit = () => {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (w === width && h === height) return
    width = w
    height = h
    renderer.setSize(w, h, false)
  }

  /** The stage rendered at its still time into a target of its device-pixel size. */
  const still = (built: BuiltScene, w: number, h: number, freeHeight: number, stillTime: number): THREE.Texture => {
    const ratio = renderer.getPixelRatio()
    const pw = Math.max(1, Math.round(w * ratio))
    const ph = Math.max(1, Math.round(h * ratio))
    // The free height re-fits the camera, so it is part of what the picture depends on.
    const key = `${pw}x${ph}:${freeHeight}@${stillTime}`
    let entry = cache.get(built)
    if (entry && entry.key === key) return entry.target.texture
    if (!entry) {
      entry = { target: new THREE.WebGLRenderTarget(pw, ph, { colorSpace: THREE.SRGBColorSpace, depthBuffer: true }), key: '' }
      cache.set(built, entry)
    } else {
      entry.target.setSize(pw, ph)
    }
    entry.key = key
    built.update(stillTime)
    renderer.setRenderTarget(entry.target)
    renderer.clear()
    renderer.render(built.scene, built.camera)
    renderer.setRenderTarget(null)
    return entry.target.texture
  }

  /** Frees targets of stages that left the item list (rebuilt or gone). */
  const prune = (items: DrawItem[]) => {
    const live = new Set(items.map(({ built }) => built))
    for (const [built, entry] of cache) {
      if (live.has(built)) continue
      entry.target.dispose()
      cache.delete(built)
    }
  }

  return {
    draw(items, viewTop, time) {
      fit()
      renderer.setScissorTest(false)
      renderer.clear()
      renderer.setScissorTest(true)
      prune(items)
      let drawn = 0
      for (const { box, freeHeight, built, stillTime } of items) {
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
          built.update(time ?? stillTime)
          renderer.render(built.scene, built.camera)
        }
        drawn++
      }
      return drawn
    },
    visibleCount(items, viewTop) {
      fit()
      return items.filter(({ box }) => clip(box, viewTop, width, height) !== null).length
    },
    dispose() {
      prune([])
      blitMaterial.dispose()
      renderer.dispose()
      loseLater(canvas, renderer)
    },
  }
}

/** rAF loop capped at 30 fps; `frame` gets the rAF timestamp (never `Date.now()`, frozen in e2e). */
export function createFrameLoop(frame: (now: number) => void): FrameLoop {
  let id = 0
  let last = -Infinity
  const tick = (now: number) => {
    id = requestAnimationFrame(tick)
    if (now - last < FRAME_MS) return
    last = now
    frame(now)
  }
  return {
    start() {
      if (!id) id = requestAnimationFrame(tick)
    },
    stop() {
      cancelAnimationFrame(id)
      id = 0
    },
  }
}
