import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { StageBox } from '@/domain/stage-layout'
import type { StageSize } from '@/features/scenes/engine/background'
import type { LivingStage } from '@/features/scenes/engine/living-stage'
import { createStageRenderer, MAX_PIXEL_RATIO } from '@/features/scenes/engine/renderer'
import type { DrawItem, StageView } from '@/features/scenes/engine/renderer-types'
import { blitScene } from '@/features/scenes/engine/still-picture'

// 006 R6, R8 (single surface, new stage model): each stage's still part is painted once into its
// still picture (multisampled, then copied), every frame blits it at the stage's viewport and, when
// the stage moves, poses and renders its live part over it. A frozen stage (still mode, reduced
// motion, not moving) is one blit: its live part is painted into the still at its still time.
// The canvas is read at creation and from a ResizeObserver, never per frame (003 R7).
// WebGLRenderer is a stand-in that records every render (no WebGL in jsdom).

interface Render {
  /** `blit`, or the names of the roots rendered in the shared lit scene. */
  what: string
  /** Null: the canvas; else the target's sample count. */
  target: number | null
}

const gl = vi.hoisted(() => ({
  sizes: [] as [number, number][],
  renders: [] as Render[],
  parallel: false,
  compiles: [] as { what: string; target: boolean }[],
  options: [] as Record<string, unknown>[],
  ratio: 0,
  maxSamples: 4,
}))

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>()
  const describeRoot = (object: InstanceType<typeof actual.Object3D>) =>
    object === blitScene()
      ? 'blit'
      : object.children
          .filter((child) => !(child as InstanceType<typeof actual.Light>).isLight)
          .map((child) => child.name)
          .join('+') || object.name
  class FakeRenderer {
    autoClear = true
    info = { autoReset: true, render: {}, memory: {}, programs: [], reset() {} }
    extensions = { has: () => gl.parallel }
    capabilities = { maxSamples: gl.maxSamples }
    private target: InstanceType<typeof actual.WebGLRenderTarget> | null = null
    private viewport = new actual.Vector4()
    constructor(options: Record<string, unknown>) {
      gl.options.push(options)
    }
    setPixelRatio(ratio: number) {
      gl.ratio = ratio
    }
    getPixelRatio() {
      return 1
    }
    setClearColor() {}
    setSize(w: number, h: number) {
      gl.sizes.push([w, h])
    }
    clear() {}
    setScissorTest() {}
    setViewport(x: number | InstanceType<typeof actual.Vector4>, y = 0, w = 0, h = 0) {
      if (typeof x === 'number') this.viewport.set(x, y, w, h)
      else this.viewport.copy(x)
    }
    getViewport(target: InstanceType<typeof actual.Vector4>) {
      return target.copy(this.viewport)
    }
    getScissor(target: InstanceType<typeof actual.Vector4>) {
      return target
    }
    getCurrentViewport(target: InstanceType<typeof actual.Vector4>) {
      return target.copy(this.viewport)
    }
    setScissor() {}
    getRenderTarget() {
      return this.target
    }
    setRenderTarget(target: InstanceType<typeof actual.WebGLRenderTarget> | null) {
      this.target = target
    }
    render(scene: InstanceType<typeof actual.Object3D>) {
      gl.renders.push({ what: describeRoot(scene), target: this.target ? this.target.samples : null })
    }
    copyFramebufferToTexture() {
      gl.renders.push({ what: 'copy', target: this.target ? this.target.samples : null })
    }
    compile(scene: InstanceType<typeof actual.Object3D>) {
      gl.compiles.push({ what: describeRoot(scene), target: this.target !== null })
    }
    compileAsync(scene: InstanceType<typeof actual.Object3D>) {
      this.compile(scene)
      return Promise.resolve()
    }
    dispose() {}
    forceContextLoss() {}
  }
  return { ...actual, WebGLRenderer: FakeRenderer }
})

/** A canvas whose CSS size is `size` while attached, 0 × 0 while detached (as in a browser). */
function sizedCanvas(size: { width: number; height: number }): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  Object.defineProperty(canvas, 'clientWidth', { configurable: true, get: () => (canvas.isConnected ? size.width : 0) })
  Object.defineProperty(canvas, 'clientHeight', { configurable: true, get: () => (canvas.isConnected ? size.height : 0) })
  return canvas
}

function attached(size = { width: 1280, height: 400 }): HTMLCanvasElement {
  const canvas = sizedCanvas(size)
  document.body.append(canvas)
  return canvas
}

interface FakeView extends StageView {
  name: string
  stillDirty: boolean
  castVersion: number
  poses: [number, boolean | undefined][]
  layouts: StageSize[]
  paints: number
}

/** A stage view that records what the renderer asks of it; `still` false: an empty still part (003 stage). */
function fakeView(name: string, still = true): FakeView {
  const stillRoot = new THREE.Group()
  stillRoot.name = `${name}:still`
  if (still) stillRoot.add(new THREE.Mesh())
  const live = new THREE.Group()
  live.name = `${name}:live`
  const camera = new THREE.OrthographicCamera()
  return {
    name,
    camera,
    still: stillRoot,
    live,
    stillDirty: true,
    castVersion: 0,
    poses: [],
    layouts: [],
    paints: 0,
    layout(size) {
      this.layouts.push(size)
    },
    pose(time, isStill) {
      this.poses.push([time, isStill])
    },
    paintStill(draw) {
      draw(stillRoot, camera)
      this.stillDirty = false
      this.paints++
    },
  }
}

const BOX: StageBox = { left: 0, top: 0, right: 600, bottom: 160, festivalId: 'f-a', segment: 0, days: 7, firstDate: '2027-06-14' }

function item(view: StageView, left = 0, top = 0): DrawItem {
  return { key: `${(view as FakeView).name}:0`, box: { ...BOX, left, right: left + 600, top, bottom: top + 160 }, freeHeight: 104, view, stillTime: 2 }
}

// An observer that fires only when the test says so: the first draw after append must not wait for it.
const observers: (() => void)[] = []
class ManualObserver {
  constructor(callback: () => void) {
    observers.push(callback)
  }
  observe() {}
  disconnect() {}
}
const fireObservers = () => observers.forEach((callback) => callback())

const live = (time: number) => () => time

/** jsdom has no WebGL: one stand-in context per canvas, as a browser returns the same one each call. */
const contexts = new WeakMap<HTMLCanvasElement, RenderingContext>()
function contextOf(this: HTMLCanvasElement, kind: string): RenderingContext | null {
  if (kind !== 'webgl2') return null
  // Cast: three is mocked, so the context is only passed along and compared by identity.
  if (!contexts.has(this)) contexts.set(this, { canvas: this } as unknown as WebGL2RenderingContext)
  return contexts.get(this) ?? null
}

beforeEach(() => {
  gl.sizes = []
  gl.renders = []
  gl.parallel = false
  gl.compiles = []
  gl.options = []
  gl.ratio = 0
  gl.maxSamples = 4
  observers.length = 0
  vi.stubGlobal('ResizeObserver', ManualObserver)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(contextOf)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('stage renderer quality floor (R6)', () => {
  // Given a 3x screen
  // When the renderer is created
  // Then it draws with antialiasing at 2 device pixels per CSS pixel (FR-034), without when asked
  test('antialias on and pixel ratio capped at 2', () => {
    vi.stubGlobal('devicePixelRatio', 3)
    createStageRenderer(attached()).dispose()
    expect(MAX_PIXEL_RATIO).toBe(2)
    expect(gl.ratio).toBe(2)
    expect(gl.options[0]).toMatchObject({ antialias: true, alpha: true })
    createStageRenderer(attached(), { antialias: false }).dispose()
    expect(gl.options[1]).toMatchObject({ antialias: false })
  })

  // Given a browser where WebGL2 is blocked (the e2e default since T108)
  // When the renderer is created
  // Then it throws before three runs, so three logs no console error (the overlay shows unsupported)
  test('no WebGL2 context throws before three', () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
    expect(() => createStageRenderer(attached())).toThrow(/WebGL2/)
    expect(gl.options).toHaveLength(0)
  })

  // Given a renderer asked without antialiasing
  // When it is created
  // Then three gets the context made with the renderer's own attributes
  test('three gets the context created with the renderer attributes', () => {
    const canvas = attached()
    createStageRenderer(canvas, { antialias: false }).dispose()
    expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalledWith('webgl2', expect.objectContaining({ alpha: true, antialias: false, powerPreference: 'low-power' }))
    expect(gl.options[0].context).toBe(canvas.getContext('webgl2'))
  })

  // Given a GPU with at most 2 samples
  // When a still picture is painted
  // Then its throw-away target asks for 2, never more than the GPU has
  test('the still is painted with at most the GPU samples', () => {
    gl.maxSamples = 2
    const renderer = createStageRenderer(attached())
    renderer.draw([item(fakeView('a'))], 0, live(1))
    expect(gl.renders[0]).toEqual({ what: 'a:still', target: 2 })
    renderer.dispose()
  })
})

describe('stage renderer sizing', () => {
  // Given a card canvas created detached and then appended
  // When the first picture is asked right after, before any observer callback
  // Then the canvas is measured at its real size and the stage drawn at once (no empty picture)
  test('a canvas created detached is measured at its first draw once appended', () => {
    const canvas = sizedCanvas({ width: 600, height: 160 })
    const renderer = createStageRenderer(canvas)
    expect([renderer.width, renderer.height]).toEqual([0, 0])
    document.body.append(canvas)
    const one = item(fakeView('a'))
    expect(renderer.visibleCount([one], 0)).toBe(1)
    expect(renderer.draw([one], 0, live(1))).toBe(1)
    expect([renderer.width, renderer.height]).toEqual([600, 160])
    expect(gl.renders.length).toBeGreaterThan(0)
    renderer.dispose()
  })

  // Given the card canvas detached (size 0) then shown again at another width
  // When it draws
  // Then the new size is read at the first draw, once while it does not change
  test('reopening after a detach re-reads the size once, not on every frame', () => {
    const size = { width: 600, height: 160 }
    const canvas = sizedCanvas(size)
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    const one = item(fakeView('a'))
    canvas.remove()
    fireObservers()
    expect(renderer.width).toBe(0)
    size.width = 420
    document.body.append(canvas)
    renderer.draw([one], 0, live(1))
    renderer.draw([one], 0, live(2))
    expect([renderer.width, renderer.height]).toEqual([420, 160])
    expect(gl.sizes.filter(([w]) => w === 420)).toHaveLength(1)
    renderer.dispose()
  })

  // Given an attached canvas of known size
  // When several pictures are drawn with no size change reported
  // Then no size is read again (no layout read per frame)
  test('a sized canvas is not re-measured per frame', () => {
    const canvas = attached({ width: 600, height: 160 })
    const renderer = createStageRenderer(canvas)
    const reads = vi.spyOn(canvas, 'clientWidth', 'get')
    const one = item(fakeView('a'))
    for (let i = 0; i < 5; i++) renderer.draw([one], 0, live(i))
    expect(reads).not.toHaveBeenCalled()
    renderer.dispose()
  })
})

/** A `matchMedia` whose `(resolution: …)` lists fire `change` when the test moves the window to another screen. */
function densityMedia() {
  const lists: { media: string; listeners: Set<() => void> }[] = []
  vi.stubGlobal('matchMedia', (media: string) => {
    const list = { media, listeners: new Set<() => void>() }
    lists.push(list)
    return {
      media,
      matches: true,
      addEventListener: (_: string, listener: () => void) => list.listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => list.listeners.delete(listener),
    }
  })
  return {
    /** Sets the screen density and fires the lists that no longer match, as a browser does. */
    moveTo(ratio: number) {
      vi.stubGlobal('devicePixelRatio', ratio)
      for (const list of lists.filter((l) => l.media.includes('resolution') && !l.media.includes(`${ratio}dppx`))) {
        for (const listener of [...list.listeners]) listener()
      }
    },
    listening: () => lists.reduce((n, l) => n + l.listeners.size, 0),
  }
}

describe('stage renderer screen density (FR-034, edge case "zooming")', () => {
  // Given a 1x window drawn at 1280 CSS px
  // When the browser zooms to 200 % (the density doubles, the canvas becomes 640 CSS px)
  // Then the buffer follows both: density 2 and the new size, and the engine is told to redraw
  test('a browser zoom redraws at the new density, not only the new size', () => {
    vi.stubGlobal('devicePixelRatio', 1)
    densityMedia()
    const size = { width: 1280, height: 400 }
    const onResize = vi.fn()
    const renderer = createStageRenderer(attached(size), { onResize })
    expect(gl.ratio).toBe(1)
    vi.stubGlobal('devicePixelRatio', 2)
    size.width = 640
    size.height = 200
    fireObservers()
    expect(gl.ratio).toBe(2)
    expect(gl.sizes.at(-1)).toEqual([640, 200])
    expect(onResize).toHaveBeenCalledTimes(1)
    renderer.dispose()
  })

  // Given a window on a 1x screen
  // When it moves to a 2x screen, then to a 3x one (no CSS size change, so no resize report)
  // Then the density follows at once, capped at 2, and the renderer stops listening once disposed
  test('a window moved to a denser screen redraws at its density, capped at 2', () => {
    vi.stubGlobal('devicePixelRatio', 1)
    const media = densityMedia()
    const onResize = vi.fn()
    const renderer = createStageRenderer(attached(), { onResize })
    media.moveTo(2)
    expect(gl.ratio).toBe(2)
    expect(onResize).toHaveBeenCalledTimes(1)
    media.moveTo(3)
    expect(gl.ratio).toBe(2)
    renderer.dispose()
    expect(media.listening()).toBe(0)
  })
})

describe('stage renderer draws (still + live)', () => {
  // Given a moving stage
  // When two frames are drawn
  // Then its still is painted once (into a target), and every frame blits it, poses the live part at the frame time and renders it
  test('a moving stage: still painted once, then blit + live each frame', () => {
    const renderer = createStageRenderer(attached())
    const view = fakeView('a')
    renderer.draw([item(view)], 0, live(5))
    renderer.draw([item(view)], 0, live(5.1))
    expect(view.paints).toBe(1)
    expect(gl.renders).toEqual([
      { what: 'a:still', target: 4 },
      { what: 'blit', target: 0 },
      { what: 'blit', target: null },
      { what: 'a:live', target: null },
      { what: 'blit', target: null },
      { what: 'a:live', target: null },
    ])
    expect(view.poses).toEqual([
      [5, undefined],
      [5.1, undefined],
    ])
    expect(view.layouts[0]).toEqual({ width: 600, height: 160, freeHeight: 104 })
    renderer.dispose()
  })

  // Given a stage fading in over another (an ambiance change)
  // When it is drawn moving
  // Then the outgoing view is laid out, posed and drawn live, then the incoming one's frozen picture is blitted over it
  test('a cross-fade draws the outgoing view live, then blits the incoming still on top', () => {
    const renderer = createStageRenderer(attached())
    const from = fakeView('old')
    const view = fakeView('new')
    renderer.draw([{ ...item(view), fade: { from, mix: 0.4 } }], 0, live(5))
    expect(from.layouts[0]).toEqual({ width: 600, height: 160, freeHeight: 104 })
    expect(from.poses).toEqual([[5, undefined]])
    // The incoming picture is posed frozen at its still time, never live.
    expect(view.poses).toEqual([[2, true]])
    expect(gl.renders.at(-1)).toEqual({ what: 'blit', target: null })
    const onCanvas = gl.renders.filter((r) => r.target === null).map((r) => r.what)
    expect(onCanvas).toContain('old:live')
    expect(onCanvas).not.toContain('new:live')
    renderer.dispose()
  })

  // Given the fade ended and the item list changed
  // When the next frame is drawn
  // Then only the incoming view draws, live on the canvas: the outgoing one is not drawn any more
  test('after the fade only the incoming view draws', () => {
    const renderer = createStageRenderer(attached())
    const from = fakeView('old')
    const view = fakeView('new')
    renderer.draw([{ ...item(view), fade: { from, mix: 0.5 } }], 0, live(5))
    const before = gl.renders.length
    renderer.draw([item(view)], 0, live(5.1))
    const after = gl.renders.slice(before).filter((r) => r.target === null).map((r) => r.what)
    expect(after).toEqual(['blit', 'new:live'])
    renderer.dispose()
  })

  // Given the governor in still mode (no time given) and a fade in the item
  // When it is drawn
  // Then the fade is ignored: one frozen picture of the incoming view
  test('a frozen draw ignores a fade', () => {
    const renderer = createStageRenderer(attached())
    const from = fakeView('old')
    const view = fakeView('new')
    renderer.draw([{ ...item(view), fade: { from, mix: 0.5 } }], 0, null)
    expect(from.poses).toEqual([])
    expect(gl.renders.map((r) => r.what)).not.toContain('old:live')
    renderer.dispose()
  })

  // Given a frozen stage (still mode, reduced motion, nothing moves)
  // When it is drawn, then drawn again (a scroll)
  // Then its live part is posed at its still time and painted into the still with it; later frames are one blit
  test('a frozen stage is one blit after its paint', () => {
    const renderer = createStageRenderer(attached())
    const view = fakeView('a')
    renderer.draw([item(view)], 0, null)
    renderer.draw([item(view, 0, 20)], 0, null)
    expect(view.poses).toEqual([[2, true]])
    expect(gl.renders).toEqual([
      { what: 'a:still', target: 4 },
      { what: 'a:live', target: 4 },
      { what: 'blit', target: 0 },
      { what: 'blit', target: null },
      { what: 'blit', target: null },
    ])
    renderer.dispose()
  })

  // Given a stage drawn frozen
  // When it starts moving, then freezes again
  // Then each switch repaints its still: without the live part while it moves, with it once frozen
  test('switching between moving and frozen repaints the still', () => {
    const renderer = createStageRenderer(attached())
    const view = fakeView('a')
    renderer.draw([item(view)], 0, null)
    renderer.draw([item(view)], 0, live(7))
    renderer.draw([item(view)], 0, null)
    const painted = gl.renders.filter((r) => r.target === 4).map((r) => r.what)
    expect(painted).toEqual(['a:still', 'a:live', 'a:still', 'a:still', 'a:live'])
    renderer.dispose()
  })

  // Given a stage whose still part changed (stillDirty: a new decor, accents frozen back)
  // When it is drawn
  // Then its still is painted again
  test('a dirty still is painted again', () => {
    const renderer = createStageRenderer(attached())
    const view = fakeView('a')
    renderer.draw([item(view)], 0, live(1))
    view.stillDirty = true
    renderer.draw([item(view)], 0, live(2))
    expect(view.paints).toBe(2)
    renderer.dispose()
  })

  // Given a frozen stage (reduced motion) whose cast was rebuilt: a new look or person, decor untouched
  // When it is drawn frozen again
  // Then its frozen picture is painted again with the new cast (007 T156: the preview and FR-008 stills)
  test('a frozen picture follows a rebuilt cast', () => {
    const renderer = createStageRenderer(attached())
    const view = fakeView('a')
    renderer.draw([item(view)], 0, null)
    renderer.draw([item(view)], 0, null)
    expect(view.paints).toBe(1)
    view.castVersion++
    renderer.draw([item(view)], 0, null)
    expect(view.paints).toBe(2)
    // A moving stage renders its cast live: no repaint of the still for a new cast.
    renderer.draw([item(view)], 0, live(1))
    view.castVersion++
    renderer.draw([item(view)], 0, live(2))
    expect(view.paints).toBe(3)
    renderer.dispose()
  })

  // Given a moving 003 stage (its whole picture is live, its still part empty)
  // When it is drawn
  // Then nothing is painted nor blitted: only its live part is rendered
  test('an empty still part is never painted while the stage moves', () => {
    const renderer = createStageRenderer(attached())
    const view = fakeView('a', false)
    renderer.draw([item(view)], 0, live(1))
    expect(gl.renders).toEqual([{ what: 'a:live', target: null }])
    renderer.dispose()
  })

  // Given a stage below the canvas
  // When a frame is drawn
  // Then it is neither laid out, posed nor drawn, and not counted
  test('an off-screen stage is not drawn', () => {
    const renderer = createStageRenderer(attached({ width: 1280, height: 400 }))
    const view = fakeView('a')
    expect(renderer.draw([item(view, 0, 500)], 0, live(1))).toBe(0)
    expect(view.layouts).toEqual([])
    expect(view.poses).toEqual([])
    expect(gl.renders).toEqual([])
    renderer.dispose()
  })

  // Given three stages with no still picture yet (a switch to still mode under software GL)
  // When one frame is drawn
  // Then two are painted, the third is drawn directly (still and live parts on the canvas) and painted by a later frame
  test('at most two stills are painted per frame', () => {
    const renderer = createStageRenderer(attached({ width: 1900, height: 400 }))
    const views = ['a', 'b', 'c'].map((name) => fakeView(name))
    const items = views.map((view, i) => item(view, i * 620))
    renderer.draw(items, 0, null)
    expect(views.map((view) => view.paints)).toEqual([1, 1, 0])
    expect(gl.renders.filter((r) => r.target === null).map((r) => r.what)).toEqual(['blit', 'blit', 'c:still', 'c:live'])
    renderer.draw(items, 0, null)
    expect(views.map((view) => view.paints)).toEqual([1, 1, 1])
    renderer.dispose()
  })

  // Given five visible stages with no still picture yet, and a sixth below the canvas
  // When still frames are drawn one after the other
  // Then each says how many visible stages it drew directly (3, 1, then 0), so the engine knows the picture is not final
  test('a still draw reports the visible stages it left unpainted', () => {
    const renderer = createStageRenderer(attached({ width: 3200, height: 400 }))
    const views = ['a', 'b', 'c', 'd', 'e', 'off'].map((name) => fakeView(name))
    const items = views.map((view, i) => (view.name === 'off' ? item(view, 0, 600) : item(view, i * 620)))
    const unpainted: number[] = []
    for (let i = 0; i < 4; i++) {
      renderer.draw(items, 0, null)
      unpainted.push(renderer.unpainted)
    }
    expect(unpainted).toEqual([3, 1, 0, 0])
    expect(views.find((view) => view.name === 'off')?.paints).toBe(0)
    renderer.dispose()
  })
})

// 006 R8 option b (T132): while a stage is hovered the canvas runs at 30, but an ambient stage only
// changes on its 12 fps beat. Its last-beat picture is copied from the canvas once, and the frames
// in between copy it back instead of posing and rendering its live part again.
const HOVER_MS = 1000 / 30
const AMBIENT_MS = 1000 / 12
const onCanvas = () => gl.renders.filter((r) => r.target === null).map((r) => r.what)

describe('stage renderer last-beat pictures (R8 option b)', () => {
  // Given two ambient stages on the same beat while another stage is hovered (canvas at 30)
  // When three frames are drawn before the next ambient beat
  // Then each ambient stage is rendered live once, copied once, and held (one copy back) on the next frames
  test('an ambient stage on a held beat is copied back, not rendered again', () => {
    const renderer = createStageRenderer(attached({ width: 1900, height: 400 }))
    const a = fakeView('a')
    const b = fakeView('b')
    const hovered = fakeView('h')
    const items = [item(a), item(b, 620), item(hovered, 1240)]
    const frames = [1 / 30, 2 / 30, 3 / 30]
    frames.forEach((t, i) => {
      if (i === 1) gl.renders = []
      renderer.draw(items, 0, (it) => (it.view === hovered ? t : 0), HOVER_MS)
    })
    expect(a.poses).toEqual([[0, undefined]])
    expect(b.poses).toEqual([[0, undefined]])
    expect(hovered.poses.map(([t]) => t)).toEqual(frames)
    expect(onCanvas()).toEqual(['hold', 'hold', 'blit', 'h:live', 'hold', 'hold', 'blit', 'h:live'])
    renderer.dispose()
  })

  // Given the first hovered frame
  // When it is drawn
  // Then the ambient stages on a 12 fps beat are copied after the draws; the hovered one off that beat is not
  test('only stages on an ambient beat are copied', () => {
    const renderer = createStageRenderer(attached({ width: 1900, height: 400 }))
    const a = fakeView('a')
    const hovered = fakeView('h')
    renderer.draw([item(a), item(hovered, 620)], 0, (it) => (it.view === hovered ? 1 / 30 : 0), HOVER_MS)
    expect(onCanvas()).toEqual(['blit', 'a:live', 'blit', 'h:live', 'copy'])
    renderer.dispose()
  })

  // Given no stage hovered (canvas at 12: every frame is a new beat)
  // When frames are drawn, even at the same time
  // Then nothing is copied nor held: the ambient page pays nothing for option b
  test('at the ambient rate nothing is copied nor held', () => {
    const renderer = createStageRenderer(attached())
    const a = fakeView('a')
    renderer.draw([item(a)], 0, live(0), AMBIENT_MS)
    renderer.draw([item(a)], 0, live(0), AMBIENT_MS)
    expect(onCanvas()).toEqual(['blit', 'a:live', 'blit', 'a:live'])
    renderer.dispose()
  })

  // Given an ambient stage copied while hovering
  // When the page scrolls (the stage moves on the canvas) at the same beat
  // Then it is rendered live again at its new place, not copied back from the old one
  test('a stage that moved is drawn live, not held', () => {
    const renderer = createStageRenderer(attached({ width: 1280, height: 400 }))
    const a = fakeView('a')
    renderer.draw([item(a, 0, 40)], 0, live(0), HOVER_MS)
    gl.renders = []
    renderer.draw([item(a, 0, 20)], 0, live(0), HOVER_MS)
    expect(onCanvas()).toEqual(['blit', 'a:live', 'copy'])
    renderer.dispose()
  })

  // Given an ambient stage held while hovering
  // When its next beat comes, or its still is dirty, or a fade starts
  // Then it is rendered live again
  test('a new beat, a dirty still or a fade draws live again', () => {
    const renderer = createStageRenderer(attached())
    const a = fakeView('a')
    renderer.draw([item(a)], 0, live(0), HOVER_MS)
    renderer.draw([item(a)], 0, live(1 / 12), HOVER_MS)
    a.stillDirty = true
    renderer.draw([item(a)], 0, live(1 / 12), HOVER_MS)
    gl.renders = []
    renderer.draw([{ ...item(a), fade: { from: fakeView('old'), mix: 0.5 } }], 0, live(1 / 12), HOVER_MS)
    expect(a.poses.map(([t]) => t)).toEqual([0, 1 / 12, 1 / 12, 2])
    expect(onCanvas()).not.toContain('hold')
    renderer.dispose()
  })

  // Given the canvas resized while hovering (its buffer cleared, the copies the wrong size)
  // When the same beat is drawn again
  // Then the stage is rendered live, never copied back from before the resize
  test('a resize drops the held pictures', () => {
    const size = { width: 1280, height: 400 }
    const canvas = sizedCanvas(size)
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    const a = fakeView('a')
    renderer.draw([item(a)], 0, live(0), HOVER_MS)
    size.width = 1000
    fireObservers()
    gl.renders = []
    renderer.draw([item(a)], 0, live(0), HOVER_MS)
    expect(onCanvas()).toEqual(['blit', 'a:live', 'copy'])
    renderer.dispose()
  })

  // Given sixteen ambient stages held while hovering, then the hover ends
  // When frames come back at the ambient rate
  // Then their copies are freed (no picture kept while nothing is hovered)
  test('leaving the hover frees the copies', () => {
    const renderer = createStageRenderer(attached({ width: 1280, height: 4000 }))
    const views = Array.from({ length: 16 }, (_, i) => fakeView(`s${i}`))
    const items = views.map((view, i) => item(view, 0, i * 200))
    // Two stills painted per frame: eight ambient frames paint them all.
    for (let i = 0; i < 8; i++) renderer.draw(items, 0, live(-1), AMBIENT_MS)
    gl.renders = []
    renderer.draw(items, 0, live(0), HOVER_MS)
    renderer.draw(items, 0, live(0), HOVER_MS)
    expect(onCanvas().filter((w) => w === 'hold')).toHaveLength(16)
    const disposed = vi.spyOn(THREE.FramebufferTexture.prototype, 'dispose')
    renderer.draw(items, 0, live(1 / 12), AMBIENT_MS)
    expect(disposed).toHaveBeenCalledTimes(16)
    renderer.dispose()
  })
})

describe('stage renderer governor', () => {
  // Given frames where nothing moves, each slow to draw
  // When the governor is fed
  // Then it does not step down: only frames with a live stage count; with one, it goes still and every stage freezes
  test('only frames with a live stage feed the governor, and level 2 freezes every stage', () => {
    const levels: number[] = []
    const renderer = createStageRenderer(attached(), { onDetail: (level) => levels.push(level) })
    const view = fakeView('a')
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 60))
    for (let i = 0; i < 80; i++) renderer.draw([item(view)], 0, null, 1000 / 12, 1000 / 12)
    expect(renderer.detail.still).toBe(false)
    for (let i = 0; i < 80; i++) renderer.draw([item(view)], 0, live(i), 1000 / 12, 1000 / 12)
    expect(renderer.detail.still).toBe(true)
    expect(levels).toEqual([2])
    // Frozen since the step: a live time asked now draws the frozen picture, one blit.
    view.poses = []
    gl.renders = []
    renderer.draw([item(view)], 0, live(99), 1000 / 12)
    expect(view.poses).toEqual([])
    expect(gl.renders).toEqual([{ what: 'blit', target: null }])
    renderer.dispose()
  })
})

describe('stage renderer compile', () => {
  // Given a GPU without parallel compile (SwiftShader in e2e)
  // When the engine compiles its sample stages
  // Then every variant compiles at once: the still and live parts for a target, the live part and the blit for the canvas, and the blit for a target
  test('without parallel compile everything compiles at once', () => {
    const renderer = createStageRenderer(attached())
    const view = fakeView('a')
    expect(renderer.compile([{ view, stillTime: 2 }])).toBeNull()
    expect(view.poses).toEqual([[2, true]])
    expect(gl.compiles).toEqual([
      { what: 'a:still', target: true },
      { what: 'a:live', target: true },
      { what: 'blit', target: true },
      { what: 'a:live', target: false },
      { what: 'blit', target: false },
      { what: 'hold', target: false },
    ])
    renderer.dispose()
  })

  // Given a GPU that links programs in parallel
  // When the engine compiles
  // Then it gets a promise to wait on before its first draw
  test('with parallel compile it returns a promise', async () => {
    gl.parallel = true
    const renderer = createStageRenderer(attached())
    const pending = renderer.compile([{ view: fakeView('a'), stillTime: 2 }])
    expect(pending).not.toBeNull()
    await pending
    expect(gl.compiles).toHaveLength(6)
    renderer.dispose()
  })
})

describe('stage model', () => {
  // Given the living stage of T104
  // When typed as what the renderer draws
  // Then it fits without an adapter (checked by the compiler)
  test('a living stage is a stage view', () => {
    const fits = (stage: LivingStage): StageView => stage
    expect(typeof fits).toBe('function')
  })
})
