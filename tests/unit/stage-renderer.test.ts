import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { sceneSpec } from '@/domain/scene-spec'
import type { StageBox } from '@/domain/stage-layout'
import { buildScene } from '@/features/scenes/engine/build-scene'
import { createStageRenderer, type DrawItem } from '@/features/scenes/engine/renderer'

// 003 perf pass, renderer sizing (R7 + integration review): the canvas size is read at creation and
// then from a ResizeObserver, never per frame. The card canvas is created detached and appended
// later, so a size of 0 must be re-read at the next draw. WebGLRenderer is a stand-in (no WebGL).

const gl = vi.hoisted(() => ({ sizes: [] as [number, number][], renders: 0, targets: 0, parallel: false, compiles: 0, asyncCompiles: 0 }))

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
    setRenderTarget(target: unknown) {
      if (target) gl.targets++
    }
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
  return { key: 'f-card:-1', box: BOX, freeHeight: 104, built: buildScene(spec, { width: 600, height: 160, freeHeight: 104 }), stillTime: spec.stillTime }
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
  gl.targets = 0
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

describe('stage renderer motion (T090)', () => {
  /** A second stage beside the card one, in the same canvas. */
  function besideItem(): DrawItem {
    const spec = sceneSpec({ festivalId: 'f-other', camping: true, musicStyle: '', attendeeColors: [], segment: 0, days: 7 })
    const box = { ...BOX, festivalId: 'f-other', segment: 0, left: 600, right: 1200 }
    return { key: 'f-other:0', box, freeHeight: 104, built: buildScene(spec, { width: 600, height: 160, freeHeight: 104 }), stillTime: spec.stillTime }
  }

  // Given deux scènes dans le canvas du calendrier, une survolée
  // When une image animée est dessinée avec le mouvement de chacune
  // Then la survolée est posée au temps de la scène, l'autre seulement à son temps immobile (jamais animée)
  test('an animated frame poses only the moving stage live', () => {
    const canvas = sizedCanvas({ width: 1280, height: 400 })
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    const live = cardItem()
    const still = besideItem()
    const liveUpdate = vi.spyOn(live.built, 'update')
    const stillUpdate = vi.spyOn(still.built, 'update')
    renderer.draw([live, still], 0, 5, undefined, (item) => (item === live ? { time: 4.5, mix: 1, settling: false, prefill: false } : null))
    expect(liveUpdate).toHaveBeenCalledWith(4.5, false)
    expect(stillUpdate.mock.calls.every(([time, isStill]) => time === still.stillTime && isStill === true)).toBe(true)
    renderer.dispose()
  })

  // Given des images animées où aucune scène ne bouge (toutes immobiles), chacune lente à dessiner
  // When le gouverneur reçoit ces images
  // Then il ne descend pas : seules les scènes rendues en direct comptent ; avec une scène en direct, il descend
  test('only frames with a live stage feed the governor', () => {
    const canvas = sizedCanvas({ width: 1280, height: 400 })
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    const item = cardItem()
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 30))
    for (let i = 0; i < 80; i++) renderer.draw([item], 0, i, 32, () => null)
    expect(renderer.detail.maxCharacters).toBeUndefined()
    for (let i = 0; i < 80; i++) renderer.draw([item], 0, i, 32, () => ({ time: i, mix: 1, settling: false, prefill: false }))
    expect(renderer.detail.maxCharacters).toBe(3)
    vi.restoreAllMocks()
    renderer.dispose()
  })

  // Given une scène sans image immobile en cache (tout était animé pendant l'intro)
  // When elle s'éveille, puis quand elle revient à l'immobile
  // Then en s'éveillant rien n'est rendu dans une cible (cela poserait la scène immobile et couperait un
  //      saut) ; en revenant, son image immobile est rendue pour le fondu
  test('a settling stage renders its missing still picture, a waking one never does', () => {
    const canvas = sizedCanvas({ width: 1280, height: 400 })
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    const item = cardItem()
    renderer.draw([item], 0, 1, undefined, () => ({ time: 1, mix: 0.4, settling: false, prefill: false }))
    expect(gl.targets).toBe(0)
    renderer.draw([item], 0, 2, undefined, () => ({ time: 2, mix: 0.4, settling: true, prefill: false }))
    expect(gl.targets).toBe(1)
    renderer.dispose()
  })

  // Given une scène entièrement animée pendant l'intro, sans image immobile en cache
  // When elle est dessinée avec prefill, puis sans
  // Then son image immobile est remplie une fois (non affichée) pour que la fin de l'intro la trouve prête ;
  //      sans prefill (survolée ou jouée) aucune cible n'est rendue
  test('an intro stage fills its still picture once while live; without prefill none is rendered', () => {
    const canvas = sizedCanvas({ width: 1280, height: 400 })
    document.body.append(canvas)
    const renderer = createStageRenderer(canvas)
    const item = cardItem()
    renderer.draw([item], 0, 1, undefined, () => ({ time: 1, mix: 1, settling: false, prefill: false }))
    expect(gl.targets).toBe(0)
    renderer.draw([item], 0, 2, undefined, () => ({ time: 2, mix: 1, settling: false, prefill: true }))
    renderer.draw([item], 0, 3, undefined, () => ({ time: 3, mix: 1, settling: false, prefill: true }))
    expect(gl.targets).toBe(1)
    renderer.dispose()
  })
})
