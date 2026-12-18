// The card stage's warm engine (003 R15, perf pass G13/R5): one canvas and one context reused from
// card to card, parked (loop stopped) while no card is open, freed after 30 s idle, on a hidden tab,
// and on a lost context. The engine module is a fake: no WebGL in jsdom.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { HoverEngine, SceneEngineOptions } from '@/features/scenes/engine/scene-engine'
import type { SceneStage } from '@/features/scenes/overlay/useStages'
import { acquireWarmEngine, CARD_IDLE_MS, disposeCardEngine, type CardOwner } from '@/features/scenes/overlay/card-engine'

type EngineModule = typeof import('@/features/scenes/engine/scene-engine')

interface FakeEngine extends HoverEngine {
  canvas: HTMLCanvasElement
  opts: SceneEngineOptions
  stages: SceneStage[][]
  /** Every `hover` call, in order. */
  hovers: (string | null)[]
  disposed: boolean
}

let engines: FakeEngine[] = []

function fakeModule(fail = false): EngineModule {
  const createSceneEngine = (canvas: HTMLCanvasElement, opts: SceneEngineOptions): HoverEngine => {
    if (fail) throw new Error('no WebGL')
    const engine: FakeEngine = {
      canvas,
      opts,
      stages: [],
      hovers: [],
      disposed: false,
      setStages(stages) {
        engine.stages.push(stages)
      },
      redraw() {},
      setMode() {},
      pick: () => null,
      head: () => null,
      click: () => false,
      hover(key) {
        engine.hovers.push(key)
      },
      dispose() {
        engine.disposed = true
        // The real renderer loses its context on dispose.
        canvas.dispatchEvent(new Event('webglcontextlost'))
      },
    }
    // The real engine reports its first state from inside createSceneEngine.
    opts.onState('paused', true)
    engines.push(engine)
    return engine
  }
  // Cast: card-engine only calls createSceneEngine; the rest of the real module needs WebGL.
  return { createSceneEngine } as unknown as EngineModule
}

const owner = (): CardOwner & { states: boolean[] } => {
  const states: boolean[] = []
  return { states, onState: (_s, ready) => states.push(ready) }
}

const stage = (festivalId: string): SceneStage => ({
  box: { left: 0, top: 0, right: 600, bottom: 160, festivalId, segment: -1, days: 7, firstDate: '2027-06-14' },
  freeHeight: 104,
  scene: 'dance-circle',
  cast: [{ personId: 'p-anna', colour: '#DC2626', name: 'Anna', look: '#DC2626|none' }],
  castHere: true,
  ambiance: 'before',
})

beforeEach(() => {
  vi.useFakeTimers()
  engines = []
})

afterEach(() => {
  disposeCardEngine()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('card engine', () => {
  // Given a card that opened, closed, and another card that opens
  // When both borrow the card engine
  // Then one engine and one canvas served both: no second context, no recompile
  test('card to card reuses one engine and one canvas', () => {
    const mod = fakeModule()
    const first = acquireWarmEngine(mod, 'running', owner())
    first.setStages([stage('f-a')])
    first.release()
    const second = acquireWarmEngine(mod, 'running', owner())
    second.setStages([stage('f-b')])
    expect(engines).toHaveLength(1)
    expect(second.canvas).toBe(first.canvas)
    expect(engines[0].opts.prewarm).toBe(false)
    expect(second.canvas.getAttribute('role')).toBe('presentation')
    expect(second.canvas.className).toContain('opacity-0')
  })

  // Given an open card drawing its stage
  // When the card closes
  // Then the canvas leaves the box and the stage is parked off view (loop stopped, SC-010)
  test('release detaches the canvas and parks the stage out of view', () => {
    const lease = acquireWarmEngine(fakeModule(), 'running', owner())
    const box = document.createElement('div')
    document.body.append(box)
    box.append(lease.canvas)
    lease.canvas.classList.add('opacity-100')
    lease.setStages([stage('f-a')])
    lease.release()
    expect(lease.canvas.isConnected).toBe(false)
    expect(lease.canvas.classList.contains('opacity-100')).toBe(false)
    const parked = engines[0].stages.at(-1)!
    expect(parked).toHaveLength(1)
    expect(parked[0].box.bottom).toBeLessThanOrEqual(0)
    expect(parked[0].cast).toBe(engines[0].stages[0][0].cast)
    expect(engines[0].disposed).toBe(false)
  })

  // Given a closed card
  // When 30 s pass without a new card, or a card opens just before that
  // Then the engine is freed only in the first case
  test('idle for 30 s frees the context, a new open cancels it', () => {
    const mod = fakeModule()
    acquireWarmEngine(mod, 'running', owner()).release()
    vi.advanceTimersByTime(CARD_IDLE_MS - 1)
    const lease = acquireWarmEngine(mod, 'running', owner())
    vi.advanceTimersByTime(CARD_IDLE_MS)
    expect(engines[0].disposed).toBe(false)
    lease.release()
    vi.advanceTimersByTime(CARD_IDLE_MS)
    expect(engines[0].disposed).toBe(true)
    acquireWarmEngine(mod, 'running', owner())
    expect(engines).toHaveLength(2)
  })

  // Given a closed card's warm engine
  // When the tab is hidden, or its context is lost
  // Then it is freed at once; an open card keeps it until it closes (robustness)
  test('hidden tab and lost context free an idle engine', () => {
    const mod = fakeModule()
    acquireWarmEngine(mod, 'running', owner()).release()
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(engines[0].disposed).toBe(true)
    visibility.mockReturnValue('visible')

    const open = acquireWarmEngine(mod, 'running', owner())
    open.canvas.dispatchEvent(new Event('webglcontextlost'))
    expect(engines[1].disposed).toBe(false)
    open.release()
    expect(engines[1].disposed).toBe(true)
  })

  // Given the card engine (006 R18: no governor coupling since T129)
  // When a card closes
  // Then the lease never listened to the governor and the engine stays warm for the next card
  test('the card lease ignores the governor', () => {
    const mod = fakeModule()
    const lease = acquireWarmEngine(mod, 'running', owner())
    expect(engines[0].opts.onDetail).toBeUndefined()
    lease.release()
    expect(engines[0].disposed).toBe(false)
  })

  // Given StrictMode's mount, unmount, mount of one card, then a second card taking over an open one
  // When each borrows the engine
  // Then one engine exists, reports reach only the current owner and a stale release does nothing
  test('double mount and takeover keep one engine and route reports to the owner', () => {
    const mod = fakeModule()
    const a = owner()
    acquireWarmEngine(mod, 'running', a).release()
    const again = acquireWarmEngine(mod, 'running', a)
    const b = owner()
    const taken = acquireWarmEngine(mod, 'still', b)
    again.release()
    again.setStages([stage('f-a')])
    engines[0].opts.onState('running', true)
    expect(engines).toHaveLength(1)
    expect(b.states).toEqual([true])
    expect(a.states).toEqual([])
    expect(engines[0].stages.flat()).toEqual([])
    expect(engines[0].disposed).toBe(false)
    taken.release()
  })

  // Given a card that closed, then the outfit picker's preview (007 R22: the warm engine's second owner)
  // When the preview leases the engine with the portrait stage
  // Then the same engine and canvas draw it: still two WebGL contexts at most on the page
  test('the outfit preview reuses the card engine with its portrait stage', () => {
    const mod = fakeModule()
    const card = acquireWarmEngine(mod, 'running', owner())
    card.setStages([stage('f-a')])
    card.release()
    const preview = acquireWarmEngine(mod, 'running', owner())
    preview.setStages([{ ...stage('outfit-preview'), scene: 'portrait', ambiance: 'during' }])
    expect(engines).toHaveLength(1)
    expect(preview.canvas).toBe(card.canvas)
    expect(engines[0].stages.at(-1)!.map((s) => s.scene)).toEqual(['portrait'])
    preview.release()
  })

  // Given the outfit preview, an owner that asks to be driven like a hovered stage (007 R22, 30 fps)
  // When it sets its stage, switches mode and lets go; and a card that does not ask
  // Then the engine hovers the preview's stage after each, hovers nothing on release, and never for the card
  test('a hovered owner drives its stage at the hover rate until released', () => {
    const mod = fakeModule()
    const card = acquireWarmEngine(mod, 'running', owner())
    card.setStages([stage('f-a')])
    card.setMode('still')
    expect(engines[0].hovers).toEqual([])
    const preview = acquireWarmEngine(mod, 'running', { ...owner(), hovered: true })
    preview.setStages([{ ...stage('outfit-preview'), scene: 'portrait' }])
    expect(engines[0].hovers.at(-1)).toBe('outfit-preview:-1')
    preview.setMode('running')
    // A mode switch hovers again from scratch: the engine only starts easing a stage that moves.
    expect(engines[0].hovers.slice(-2)).toEqual([null, 'outfit-preview:-1'])
    preview.release()
    expect(engines[0].hovers.at(-1)).toBeNull()
  })

  // Given a browser without WebGL
  // When a card asks for the engine
  // Then the error reaches the card (gradient only) and nothing is kept
  test('creation failure throws and keeps nothing', () => {
    expect(() => acquireWarmEngine(fakeModule(true), 'running', owner())).toThrow()
    acquireWarmEngine(fakeModule(), 'running', owner())
    expect(engines).toHaveLength(1)
  })
})
