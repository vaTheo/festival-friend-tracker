import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { sceneSpec } from '@/domain/scene-spec'
import type { StageBox } from '@/domain/stage-layout'
import { buildScene } from '@/features/scenes/engine/build-scene'
import { createStageRenderer, type DrawItem } from '@/features/scenes/engine/renderer'

// 003 perf pass, renderer sizing (R7 + integration review): the canvas size is read at creation and
// then from a ResizeObserver, never per frame. The card canvas is created detached and appended
// later, so a size of 0 must be re-read at the next draw. WebGLRenderer is a stand-in (no WebGL).

const gl = vi.hoisted(() => ({ sizes: [] as [number, number][], renders: 0, parallel: false, compiles: 0, asyncCompiles: 0 }))

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>()
  class FakeRenderer {
    autoClear = true
    info = { autoReset: true, render: {}, memory: {}, programs: [], reset() {} }
    extensions = { has: () => gl.parallel }
    setPixelRatio() {}
    getPixelRatio() {
      return 1
    }
    setClearColor() {}
    setSize(w: number, h: number) {
      gl.sizes.push([w, h])
    }
    clear() {}
    setScissorTest() {}
    setViewport() {}
    setScissor() {}
    setRenderTarget() {}
    render() {
      gl.renders++
    }
    compile() {
      gl.compiles++
    }
    compileAsync() {
      gl.asyncCompiles++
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

const BOX: StageBox = { left: 0, top: 0, right: 600, bottom: 160, festivalId: 'f-card', segment: -1, days: 7, firstDate: '2027-06-14' }

function cardItem(): DrawItem {
  const spec = sceneSpec({ festivalId: 'f-card', camping: false, musicStyle: '', attendeeColors: [], segment: -1, days: 7 })
  return { box: BOX, freeHeight: 104, built: buildScene(spec, { width: 600, height: 160, freeHeight: 104 }), stillTime: spec.stillTime }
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

beforeEach(() => {
  gl.sizes = []
  gl.renders = 0
  gl.parallel = false
  gl.compiles = 0
  gl.asyncCompiles = 0
  observers.length = 0
  vi.stubGlobal('ResizeObserver', ManualObserver)
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('stage renderer sizing', () => {
  // Given une scène de fiche dont le canvas est créé hors du document puis ajouté à la boîte
  // When la première image est demandée juste après l'ajout, avant tout rappel de l'observateur
  // Then le canvas est mesuré à sa vraie taille et la scène est dessinée tout de suite (pas d'image vide)
  test('a canvas created detached is measured at its first draw once appended', () => {
    const canvas = sizedCanvas({ width: 600, height: 160 })
    const renderer = createStageRenderer(canvas)
    expect([renderer.width, renderer.height]).toEqual([0, 0])
    document.body.append(canvas)
    const item = cardItem()
    expect(renderer.visibleCount([item], 0)).toBe(1)
    expect(renderer.draw([item], 0, 1)).toBe(1)
    expect([renderer.width, renderer.height]).toEqual([600, 160])
    expect(gl.renders).toBeGreaterThan(0)
    renderer.dispose()
  })

  // Given la scène de fiche fermée (canvas détaché, taille 0) puis une autre fiche ouverte
  // When le canvas revient dans le document à une autre largeur et dessine
  // Then la nouvelle taille est lue au premier dessin, une seule fois tant qu'elle ne change pas
  test('reopening after a detach re-reads the size once, not on every frame', () => {
    const size = { width: 600, height: 160 }
    const canvas = sizedCanvas(size)
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    const item = cardItem()
    canvas.remove()
    // The browser reports the detached canvas at 0 × 0.
    fireObservers()
    expect(renderer.width).toBe(0)
    size.width = 420
    document.body.append(canvas)
    renderer.draw([item], 0, 1)
    renderer.draw([item], 0, 2)
    expect([renderer.width, renderer.height]).toEqual([420, 160])
    expect(gl.sizes.filter(([w]) => w === 420)).toHaveLength(1)
    renderer.dispose()
  })

  // Given un canvas attaché dont la taille est connue
  // When plusieurs images sont dessinées sans changement de taille signalé
  // Then aucune lecture de taille n'est refaite (R7 : pas de lecture de mise en page par image)
  test('a sized canvas is not re-measured per frame', () => {
    const canvas = sizedCanvas({ width: 600, height: 160 })
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    const reads = vi.spyOn(canvas, 'clientWidth', 'get')
    const item = cardItem()
    for (let i = 0; i < 5; i++) renderer.draw([item], 0, i)
    expect(reads).not.toHaveBeenCalled()
    renderer.dispose()
  })
})

describe('stage renderer prewarm', () => {
  // Given un GPU sans compilation parallèle (SwiftShader en e2e, beaucoup de machines)
  // When le moteur préchauffe ses scènes témoins hors mode immobile
  // Then les variantes des cibles immobiles sont compilées tout de suite, pas au premier temps
  //      libre : là, la compilation bloquante tombait sur le premier pas d'un glisser (~1 s)
  test('without parallel compile the still-target variants compile at once, not at idle', () => {
    const idle = vi.fn()
    vi.stubGlobal('requestIdleCallback', idle)
    const canvas = sizedCanvas({ width: 600, height: 160 })
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    expect(renderer.prewarm([cardItem().built], false)).toBeNull()
    // Canvas sample, blit quad, still-target sample.
    expect(gl.compiles).toBe(3)
    expect(idle).not.toHaveBeenCalled()
    renderer.dispose()
  })

  // Given un GPU qui lie les programmes en parallèle
  // When le moteur préchauffe ses scènes témoins hors mode immobile
  // Then le canevas est compilé tout de suite et les cibles immobiles au premier temps libre
  test('with parallel compile the still-target variants wait for an idle period', async () => {
    gl.parallel = true
    let runIdle: (() => void) | null = null
    vi.stubGlobal('requestIdleCallback', (run: () => void) => {
      runIdle = run
      return 1
    })
    vi.stubGlobal('cancelIdleCallback', () => {})
    const canvas = sizedCanvas({ width: 600, height: 160 })
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    const pending = renderer.prewarm([cardItem().built], false)
    expect(pending).not.toBeNull()
    expect(gl.asyncCompiles).toBe(2)
    expect(runIdle).not.toBeNull()
    runIdle!()
    expect(gl.asyncCompiles).toBe(3)
    await pending
    renderer.dispose()
  })
})
