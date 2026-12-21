import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Ambiance } from '@/domain/ambiance'
import { FAREWELL_S, type CastMember } from '@/domain/scene-people'
import type { StageBox } from '@/domain/stage-layout'
import { AMBIENT_FPS, createLossHistory, detailOf, HOVER_FPS, type Detail } from '@/features/scenes/engine/governor'
import { createLivingStage, type LivingStage } from '@/features/scenes/engine/living-stage'
import type { DrawItem, StageRenderer, StageRendererOptions } from '@/features/scenes/engine/renderer-types'
import { STILL_TIME } from '@/features/scenes/engine/scenario'
import { createSceneEngine, type SceneEngineOptions, type SceneStage, type StageStatuses } from '@/features/scenes/engine/scene-engine'
import { danceCircle } from '@/features/scenes/scenarios/dance-circle'

// 006 T105 + T108 (R8, R9, R20): the engine drives a stand-in renderer, so what it draws, when, at
// which scene time and frame period is observable without WebGL. The living stages (Le cercle) and
// the frame loop are real. A stage with friends moves on the 12 fps beat without hover, the hovered
// one eases up to 30 and back; empty and decor-only stages are frozen pictures.

interface Draw {
  items: readonly DrawItem[]
  /** Per item, its scene time (null: frozen). */
  times: (number | null)[]
  /** Per item, its cross-fade mix when the draw happened (null: none). */
  fades: (number | null)[]
  periodMs: number | undefined
  gapMs: number | undefined
}

const fake = vi.hoisted(() => ({
  draws: [] as Draw[],
  compiled: 0,
  detail: null as Detail | null,
  visible: true,
  // Festival ids whose stage lies outside the canvas (010 "off canvas").
  offCanvas: new Set<string>(),
  options: [] as StageRendererOptions[],
  // Per still draw, the visible stages it leaves drawn directly (stills not painted yet); 0 when empty.
  unpainted: [] as number[],
  lastUnpainted: 0,
}))

vi.mock('@/features/scenes/engine/renderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/scenes/engine/renderer')>()
  const createStageRenderer = (_canvas: HTMLCanvasElement, options: StageRendererOptions = {}): StageRenderer => {
    fake.options.push(options)
    return {
      draw(items, _viewTop, timeOf, periodMs, gapMs) {
        const still = fake.detail?.still === true
        const times = items.map((item) => (timeOf && !still ? timeOf(item) : null))
        fake.draws.push({ items, times, fades: items.map((item) => item.fade?.mix ?? null), periodMs, gapMs })
        fake.lastUnpainted = fake.unpainted.shift() ?? 0
        return items.length
      },
      get unpainted() {
        return fake.lastUnpainted
      },
      compile(stages) {
        fake.compiled += stages.length
        return null
      },
      visibleCount: (items) => (fake.visible ? items.length : 0),
      visible: (box) => fake.visible && !fake.offCanvas.has(box.festivalId),
      width: 1280,
      height: 800,
      multiDraw: false,
      get detail() {
        return fake.detail ?? detailOf(0)
      },
      dispose() {},
    }
  }
  return { ...actual, createStageRenderer }
})

vi.mock('@/features/scenes/engine/living-stage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/scenes/engine/living-stage')>()
  return { ...actual, createLivingStage: vi.fn(actual.createLivingStage) }
})

const ANNA: CastMember = { personId: 'p-anna', colour: '#DC2626', name: 'Anna', look: '#DC2626|none' }
const BEN: CastMember = { personId: 'p-ben', colour: '#2563EB', name: 'Ben', look: '#2563EB|none' }
const AMBIENT_MS = 1000 / AMBIENT_FPS
const HOVER_MS = 1000 / HOVER_FPS
const HADRA = 'hadra:0'
const OTHER = 'other:0'

function box(left: number, top = 200, festivalId = 'hadra'): StageBox {
  return { festivalId, segment: 0, days: 5, firstDate: '2027-07-12', left, top, right: left + 600, bottom: top + 120 }
}

interface StageOptions {
  left?: number
  top?: number
  festivalId?: string
  cast?: readonly CastMember[]
  castHere?: boolean
  ambiance?: Ambiance
}

const PAIR = [ANNA, BEN]

function stage({ left = 100, top = 200, festivalId = 'hadra', cast = PAIR, castHere = true, ambiance = 'during' }: StageOptions = {}): SceneStage {
  return { box: box(left, top, festivalId), freeHeight: 66, scene: 'dance-circle', cast, castHere, ambiance }
}

let now = 0
let frames: FrameRequestCallback[] = []
let visibility: DocumentVisibilityState = 'visible'

/** Runs the queued rAF callbacks at `at` ms (the rAF time and performance.now agree, as in e2e). */
function frameAt(at: number) {
  now = at
  const queued = frames
  frames = []
  for (const callback of queued) callback(at)
}

/** Runs 60 Hz display frames from the current time up to `to` (inclusive). */
function runTo(to: number) {
  for (let at = now + 1000 / 60; at <= to; at += 1000 / 60) frameAt(at)
}

beforeEach(() => {
  now = 1000
  frames = []
  visibility = 'visible'
  fake.draws = []
  fake.compiled = 0
  fake.detail = null
  fake.visible = true
  fake.offCanvas = new Set()
  fake.options = []
  fake.unpainted = []
  fake.lastUnpainted = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  // Ids as a browser gives them: cancelling one frame leaves the others queued.
  const queued = new Map<number, FrameRequestCallback>()
  let lastId = 0
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback)
    queued.set(++lastId, callback)
    return lastId
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    const callback = queued.get(id)
    frames = frames.filter((queuedCallback) => queuedCallback !== callback)
  })
  vi.mocked(createLivingStage).mockClear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Two stages of different festivals, moved down by `step` px. */
const PAIR_STAGES = (step = 0) => [stage({ top: 200 + step }), stage({ left: 720, top: 200 + step, festivalId: 'other' })]

function engine(mode: 'running' | 'still' = 'running', extra: Partial<SceneEngineOptions> = {}) {
  const states: string[] = []
  const statuses: StageStatuses[] = []
  const canvas = document.createElement('canvas')
  const created = createSceneEngine(canvas, {
    mode,
    prewarm: false,
    onState: (state, ready) => states.push(`${state}:${ready}`),
    onStatus: (next) => statuses.push(next),
    ...extra,
  })
  /** Keys of the stages moving in the latest report. */
  const active = () => [...(statuses.at(-1) ?? new Map())].filter(([, s]) => s.active).map(([key]) => key).sort()
  return { engine: created, states, statuses, active, canvas }
}

/** Scene time asked for stage `index` in the last draw (null: frozen). */
const lastTime = (index: number) => fake.draws.at(-1)?.times[index] ?? null
/** `time` sits on the beat of `fps`. */
const onBeat = (time: number | null, fps: number) => time !== null && Math.abs(time * fps - Math.round(time * fps)) < 1e-6

describe('scene engine draws', () => {
  // Given animated scenes
  // When the scroll gives a new layout every display frame
  // Then each frame is drawn once, by the measure pass, never a second time by the loop's tick
  test('a scroll frame is drawn once, not again by the loop tick', () => {
    const { engine: e } = engine()
    e.setStages([stage()], 40)
    frameAt(1000)
    const settled = fake.draws.length
    for (let i = 1; i <= 6; i++) {
      frameAt(1000 + i * 16)
      e.setStages([stage({ top: 200 - i * 10 })], 40)
    }
    // Six layout draws, plus the loop's one at the beat of 1083 ms (its tick runs before the layout).
    expect(fake.draws.length - settled).toBe(7)
    expect(fake.draws.slice(settled).filter((draw) => draw.gapMs === undefined)).toHaveLength(6)
    e.dispose()
  })

  // Given animated scenes just drawn
  // When a measure with nothing changed comes within the beat
  // Then nothing is drawn at once and the item list keeps its identity; the loop draws at the next beat
  test('an unchanged layout within a beat is left to the loop', () => {
    const { engine: e } = engine()
    const same = stage()
    e.setStages([same], 40)
    frameAt(1010)
    const drawn = fake.draws.length
    const first = fake.draws[0].items
    frameAt(1030)
    e.setStages([{ ...same }], 40)
    expect(fake.draws).toHaveLength(drawn)
    frameAt(1084)
    expect(fake.draws).toHaveLength(drawn + 1)
    expect(fake.draws.at(-1)?.items).toBe(first)
    e.dispose()
  })

  // Given still scenes already drawn
  // When the same layout comes back (unrelated DOM mutation), then one stage moves by 1 px
  // Then the first draws nothing, the second draws, all frozen, no frame asked
  test('still mode redraws only when a box moved', () => {
    const { engine: e } = engine('still')
    const same = stage()
    e.setStages([same], 40)
    e.setStages([same], 40)
    expect(fake.draws).toHaveLength(1)
    e.setStages([stage({ left: 101 })], 40)
    expect(fake.draws).toHaveLength(2)
    expect(fake.draws.every((draw) => draw.times.every((time) => time === null))).toBe(true)
    expect(frames).toHaveLength(0)
    e.dispose()
  })

  // Given still scenes whose first draw leaves 3 stages drawn directly, the next one 1 (two stills painted per draw)
  // When the display frames run
  // Then it waits one frame after the layout draw, then draws once a frame, not ready, until a draw leaves none; then ready, nothing more asked
  test('still mode is ready only once every visible still is painted', () => {
    const { engine: e, states } = engine('still')
    fake.unpainted = [3, 1]
    e.setStages(PAIR_STAGES(), 40)
    expect([fake.draws.length, states.at(-1)]).toEqual([1, 'still:false'])
    frameAt(now + 16)
    expect([fake.draws.length, states.at(-1)]).toEqual([1, 'still:false'])
    frameAt(now + 16)
    expect([fake.draws.length, states.at(-1)]).toEqual([2, 'still:false'])
    frameAt(now + 16)
    expect([fake.draws.length, states.at(-1)]).toEqual([3, 'still:true'])
    expect(frames).toHaveLength(0)
    // Nothing moved since: the same layout draws nothing more.
    e.setStages(PAIR_STAGES(), 40)
    expect(fake.draws).toHaveLength(3)
    e.dispose()
  })

  // Given still scenes with stills left unpainted (a resize or fling in still mode)
  // When every display frame runs the paint frame and then a measure pass that moves the stages, then the gesture stops
  // Then no frame holds more than one draw (so at most 2 paints), and the stills are finished after the gesture
  test('still mode draws once per frame while layouts and paint frames land together', () => {
    const { engine: e, states } = engine('still')
    fake.unpainted = [3, 3, 3, 3, 3, 1]
    e.setStages(PAIR_STAGES(), 40)
    const perFrame: number[] = []
    for (let i = 1; i <= 4; i++) {
      const before = fake.draws.length
      frameAt(now + 16)
      e.setStages(PAIR_STAGES(i), 40)
      perFrame.push(fake.draws.length - before)
    }
    while (frames.length > 0) {
      const before = fake.draws.length
      frameAt(now + 16)
      perFrame.push(fake.draws.length - before)
    }
    expect(perFrame.every((count) => count <= 1)).toBe(true)
    expect(perFrame.slice(0, 4)).toEqual([1, 1, 1, 1])
    expect(states.at(-1)).toBe('still:true')
    e.dispose()
  })

  // Given still scenes with a paint frame pending
  // When the engine is disposed, or two layouts come before the frame
  // Then dispose leaves no frame queued, and only one paint frame is ever queued
  test('one paint frame at a time, cancelled by dispose', () => {
    const { engine: e } = engine('still')
    fake.unpainted = [3, 3]
    e.setStages(PAIR_STAGES(), 40)
    e.setStages(PAIR_STAGES(1), 40)
    expect(fake.draws).toHaveLength(2)
    expect(frames).toHaveLength(1)
    e.dispose()
    expect(frames).toHaveLength(0)
  })

  // Given still scenes with a paint frame pending
  // When the graphics context is lost
  // Then the completion stops: the frame draws nothing and asks no other frame, and the engine reads lost
  test('a context loss ends the completion of the stills', () => {
    const { engine: e, states, canvas } = engine('still')
    fake.unpainted = [3, 3, 3]
    e.setStages(PAIR_STAGES(), 40)
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    for (let i = 0; i < 3; i++) frameAt(now + 16)
    expect(fake.draws).toHaveLength(1)
    expect(frames).toHaveLength(0)
    expect(states.at(-1)).toBe('lost:false')
    e.dispose()
  })

  // Given still scenes with a paint frame pending
  // When the mode turns to running (reduced motion off)
  // Then the paint frame is cancelled: the next frame holds the loop's draw only
  test('a switch to running cancels the pending paint frame', () => {
    const { engine: e } = engine('still')
    fake.unpainted = [3]
    e.setStages(PAIR_STAGES(), 40)
    e.setMode('running')
    const before = fake.draws.length
    frameAt(now + 100)
    expect(fake.draws.length - before).toBe(1)
    e.dispose()
  })

  // Given a new 600 × 120 px stage of festival hadra with two friends
  // When the engine gets it
  // Then a Le cercle living stage seeded by the festival id is built and laid out at its size at once
  test('a new stage is a living stage built at its real size', () => {
    const { engine: e } = engine('still')
    const s = stage()
    e.setStages([s], 40)
    expect(vi.mocked(createLivingStage).mock.calls.map(([input]) => input)).toEqual([
      { scenario: danceCircle, seed: 'hadra', ambiance: 'during', castHere: true, cast: s.cast, multiDraw: false },
    ])
    const item = fake.draws[0].items[0]
    expect(item.stillTime).toBe(STILL_TIME)
    expect((item.view as LivingStage).characters.map((c) => c.id)).toEqual([ANNA.personId, BEN.personId])
    e.dispose()
  })

  // Given a stage with Anna
  // When Ben comes (a new cast array)
  // Then the same stage plays the change (walking in); nothing is rebuilt
  test('a cast change goes to the same stage; it is ready again after a draw', () => {
    const { engine: e, states, statuses } = engine()
    e.setStages([stage({ cast: [ANNA] })], 40)
    const view = fake.draws[0].items[0].view
    states.length = 0
    e.setStages([stage({ cast: [ANNA, BEN] })], 40)
    expect(createLivingStage).toHaveBeenCalledTimes(1)
    expect(fake.draws.at(-1)?.items[0].view).toBe(view)
    expect(states).toEqual(['running:false', 'running:true'])
    expect(statuses.at(-1)?.get(HADRA)).toEqual({ active: true, fading: false, leavers: 0, walking: 'in', reaction: null })
    e.dispose()
  })

  // Given a stage showing "during"
  // When its ambiance becomes "after", and 0.3 s pass on 60 Hz frames
  // Then a new living stage fades in over the old one (mix 0 to 1, rising), then the old one is disposed
  test('an ambiance change cross-fades from the old picture in about 0.3 s', () => {
    const { engine: e, statuses } = engine()
    e.setStages([stage()], 40)
    const old = fake.draws.at(-1)!.items[0].view as LivingStage
    const dispose = vi.spyOn(old, 'dispose')
    e.setStages([stage({ ambiance: 'after' })], 40)
    expect(createLivingStage).toHaveBeenCalledTimes(2)
    expect(vi.mocked(createLivingStage).mock.calls[1][0].ambiance).toBe('after')
    const first = fake.draws.at(-1)!.items[0]
    expect(first.view).not.toBe(old)
    expect(first.fade?.from).toBe(old)
    expect(dispose).not.toHaveBeenCalled()
    // T125: the marker mirrors the fade in flight, then its end (data-fading).
    expect([...statuses.at(-1)!.values()].map((m) => m.fading)).toEqual([true])
    runTo(now + 400)
    expect([...statuses.at(-1)!.values()].map((m) => m.fading)).toEqual([false])
    const mixes = fake.draws.flatMap((d) => d.fades).filter((m): m is number => m !== null)
    expect(mixes.length).toBeGreaterThan(3)
    expect(mixes[0]).toBe(0)
    expect(mixes).toEqual([...mixes].sort((a, b) => a - b))
    expect(mixes.every((m) => m >= 0 && m <= 1)).toBe(true)
    expect(fake.draws.at(-1)!.fades).toEqual([null])
    expect(fake.draws.at(-1)!.items[0].fade).toBeUndefined()
    expect(dispose).toHaveBeenCalledTimes(1)
    e.dispose()
  })

  // Given a stage fading from "during" to "after"
  // When the fade is cut short by a third ambiance
  // Then the picture the viewer sees fades out, the one before it goes at once, and the stage never keeps two fades
  test('a second ambiance change mid-fade drops the oldest picture', () => {
    const { engine: e } = engine()
    e.setStages([stage()], 40)
    const first = fake.draws.at(-1)!.items[0].view as LivingStage
    const disposeFirst = vi.spyOn(first, 'dispose')
    e.setStages([stage({ ambiance: 'after' })], 40)
    const second = fake.draws.at(-1)!.items[0].view
    runTo(now + 100)
    e.setStages([stage({ ambiance: 'before' })], 40)
    const item = fake.draws.at(-1)!.items[0]
    expect(item.fade?.from).toBe(second)
    expect(disposeFirst).toHaveBeenCalledTimes(1)
    e.dispose()
  })

  // Given a decor-only stage (nobody coming) and a scene change
  // When the scene changes
  // Then the loop runs for the fade, then stops again: the engine is running, then still
  test('a scene change on an empty stage still fades, then the loop stops', () => {
    const { engine: e } = engine()
    e.setStages([stage({ cast: [] })], 40)
    expect(fake.draws.at(-1)!.fades).toEqual([null])
    e.setStages([{ ...stage({ cast: [] }), scene: 'swim' }], 40)
    expect(fake.draws.at(-1)!.items[0].fade).toBeDefined()
    expect(fake.draws.at(-1)!.fades[0]).toBe(0)
    runTo(now + 400)
    expect(fake.draws.at(-1)!.items[0].fade).toBeUndefined()
    const count = fake.draws.length
    runTo(now + 1000)
    expect(fake.draws.length).toBe(count)
    e.dispose()
  })

  // Given still mode (reduced motion)
  // When the ambiance changes
  // Then the picture is swapped at once: no fade, the old stage is disposed
  test('still mode and reduced motion swap without a fade', () => {
    const { engine: e } = engine('still')
    e.setStages([stage()], 40)
    const old = fake.draws.at(-1)!.items[0].view as LivingStage
    const dispose = vi.spyOn(old, 'dispose')
    e.setStages([stage({ ambiance: 'after' })], 40)
    expect(fake.draws.at(-1)!.items[0].fade).toBeUndefined()
    expect(dispose).toHaveBeenCalledTimes(1)
    e.dispose()
  })

  // Given a fade in flight
  // When the engine is disposed
  // Then the outgoing picture is released too
  test('dispose releases the outgoing picture of a fade', () => {
    const { engine: e } = engine()
    e.setStages([stage()], 40)
    const old = fake.draws.at(-1)!.items[0].view as LivingStage
    const dispose = vi.spyOn(old, 'dispose')
    e.setStages([stage({ ambiance: 'after' })], 40)
    e.dispose()
    expect(dispose).toHaveBeenCalledTimes(1)
  })

  // Given a stage with Anna, at 1050 ms (between two 12 fps beats)
  // When Ben comes
  // Then the change is stamped on the beat holding that time, the clock the frames are drawn on (R9)
  test('a cast change time sits on the ambient beat', () => {
    const { engine: e } = engine()
    e.setStages([stage({ cast: [ANNA] })], 40)
    const setCast = vi.spyOn(fake.draws[0].items[0].view as LivingStage, 'setCast')
    now = 1050
    e.setStages([stage({ cast: [ANNA, BEN] })], 40)
    const time = setCast.mock.calls[0][1]
    expect(onBeat(time, AMBIENT_FPS)).toBe(true)
    expect(time).toBeCloseTo(1, 9)
    e.dispose()
  })

  // Given a stage that carries the cast
  // When the cast moves to another segment (castHere false here)
  // Then the stage is built again with the new flag
  test('a cast flag change rebuilds the stage', () => {
    const { engine: e } = engine('still')
    const s = stage()
    e.setStages([s], 40)
    e.setStages([{ ...s, castHere: false }], 40)
    expect(vi.mocked(createLivingStage).mock.calls.map(([input]) => input.castHere)).toEqual([true, false])
    e.dispose()
  })

  // Given a scenario whose build throws
  // When a stage is laid out and its cast changes
  // Then the engine keeps going: the stage draws its decor, frozen, nothing thrown
  test('a scenario error never stops the engine', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(danceCircle, 'build').mockImplementation(() => {
      throw new Error('broken scene')
    })
    const { engine: e, states } = engine()
    expect(() => e.setStages([stage()], 40)).not.toThrow()
    expect(() => e.setStages([stage({ cast: [BEN] })], 40)).not.toThrow()
    expect(states.at(-1)).toBe('still:true')
    expect(error).toHaveBeenCalled()
    e.dispose()
  })

  // Given an engine with prewarm
  // When it is created
  // Then it compiles its sample living stages before drawing
  test('the sample stages are compiled at creation', () => {
    const made = engine('running', { prewarm: true })
    expect(fake.compiled).toBeGreaterThan(0)
    made.engine.dispose()
  })
})

/** A calendar with two stages with friends. */
function twoStages() {
  const made = engine('running')
  made.engine.setStages([stage(), stage({ left: 800, festivalId: 'other' })], 40)
  runTo(1600)
  return made
}

describe('frame scheduling (R8)', () => {
  // Given stages with friends and no hover
  // When one second runs
  // Then each is drawn 12 times, on the shared 12 fps beat, both reported active
  test('stages with friends move 12 times a second on the shared beat, without hover', () => {
    const { engine: e, states, active } = engine('running')
    e.setStages([stage(), stage({ left: 800, festivalId: 'other' })], 40)
    expect(states.at(-1)).toBe('running:true')
    const before = fake.draws.length
    runTo(2000)
    const loopDraws = fake.draws.slice(before)
    expect(loopDraws).toHaveLength(12)
    expect(loopDraws.every((draw) => onBeat(draw.times[0], 12) && draw.times[0] === draw.times[1] && draw.periodMs === AMBIENT_MS)).toBe(true)
    expect(active()).toEqual([HADRA, OTHER])
    e.dispose()
  })

  // Given an empty festival's stage and a decor-only segment
  // When they are drawn, even hovered
  // Then both are frozen pictures, still, and no frame is asked
  test('empty and decor-only stages stay frozen, even hovered', () => {
    const { engine: e, states, active } = engine('running')
    e.setStages([stage({ cast: [] }), stage({ left: 800, festivalId: 'other', castHere: false })], 40)
    e.hover(HADRA)
    expect(states.at(-1)).toBe('still:true')
    expect(frames).toHaveLength(0)
    expect(fake.draws.at(-1)?.times).toEqual([null, null])
    expect(active()).toEqual([])
    e.dispose()
  })

  // Given two moving stages
  // When the pointer enters one
  // Then the canvas runs at 30; that stage wakes from the 12 beat to the 30 one in about 0.3 s, the
  //      other keeps its 12 beat (re-rendered at its held beat)
  test('the hovered stage wakes from 12 to 30, the others stay on 12', () => {
    const { engine: e } = twoStages()
    e.hover(HADRA)
    runTo(1700)
    expect(fake.draws.at(-1)?.periodMs).toBe(HOVER_MS)
    runTo(2200)
    const awake = fake.draws.slice(-5)
    expect(awake.every((draw) => onBeat(draw.times[0], 30) && onBeat(draw.times[1], 12))).toBe(true)
    const before = fake.draws.length
    runTo(3200)
    expect(fake.draws.length - before).toBe(30)
    e.dispose()
  })

  // Given a hovered, awake stage
  // When the pointer leaves
  // Then it eases back to the 12 beat in about 0.5 s and the canvas goes back to 12 a second, still moving
  test('leaving eases the stage back to the ambient beat', () => {
    const { engine: e, states } = twoStages()
    e.hover(HADRA)
    runTo(2200)
    e.hover(null)
    runTo(2900)
    expect(states.at(-1)).toBe('running:true')
    expect(fake.draws.at(-1)?.periodMs).toBe(AMBIENT_MS)
    expect(onBeat(lastTime(0), 12)).toBe(true)
    e.dispose()
  })

  // Given a stage with Anna alone
  // When Anna leaves
  // Then the stage keeps moving for her farewell, reported walking out with one leaver, then freezes
  test('the last leaver keeps the stage moving for the farewell, then it freezes', () => {
    const { engine: e, states, statuses } = engine('running')
    e.setStages([stage({ cast: [ANNA] })], 40)
    runTo(1200)
    e.setStages([stage({ cast: [] })], 40)
    expect(statuses.at(-1)?.get(HADRA)).toEqual({ active: true, fading: false, leavers: 1, walking: 'out', reaction: null })
    expect(states.at(-1)).toBe('running:true')
    runTo(1200 + FAREWELL_S * 1000 + 100)
    expect(states.at(-1)).toBe('still:true')
    expect(statuses.at(-1)?.get(HADRA)).toEqual({ active: false, fading: false, leavers: 0, walking: null, reaction: null })
    expect(frames).toHaveLength(0)
    e.dispose()
  })

  // Given reduced motion
  // When the stages are drawn, hovered, and a friend leaves
  // Then nothing moves and the change is instant: no walk, no leaver
  test('reduced motion: frozen, hover ignored, changes instant', () => {
    const { engine: e, states, statuses } = engine('still')
    e.setStages([stage()], 40)
    e.hover(HADRA)
    e.setStages([stage({ cast: [BEN] })], 40)
    expect(states.at(-1)).toBe('still:true')
    expect(frames).toHaveLength(0)
    expect(statuses.at(-1)?.get(HADRA)).toEqual({ active: false, fading: false, leavers: 0, walking: null, reaction: null })
    e.dispose()
  })

  // Given moving stages
  // When the tab is hidden
  // Then the loop stops (paused) and nothing is drawn; visible again, it runs
  test('a hidden tab stops the loop', () => {
    const { engine: e, states } = engine('running')
    e.setStages([stage()], 40)
    visibility = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
    expect(states.at(-1)).toBe('paused:true')
    expect(frames).toHaveLength(0)
    const drawn = fake.draws.length
    runTo(2000)
    expect(fake.draws).toHaveLength(drawn)
    visibility = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
    expect(states.at(-1)).toBe('running:true')
    e.dispose()
  })

  // Given moving stages
  // When none is inside the canvas any more
  // Then the engine pauses and asks no frame
  test('no visible stage pauses the loop', () => {
    const { engine: e, states } = engine('running')
    e.setStages([stage()], 40)
    fake.visible = false
    e.setStages([stage({ top: 2000 })], 40)
    expect(states.at(-1)).toBe('paused:true')
    expect(frames).toHaveLength(0)
    e.dispose()
  })
})

/** The last `count` draws put stage `fast` on the 30 beat and stage `slow` on the 12 one, canvas at 30. */
const oneSmooth = (fast: number, slow: number, count = 3) =>
  fake.draws.slice(-count).every((draw) => draw.periodMs === HOVER_MS && onBeat(draw.times[fast], 30) && onBeat(draw.times[slow], 12))

/** Smooth marks of the latest report, by stage key (absent: false). */
const smoothMarks = (statuses: StageStatuses[]) => Object.fromEntries([...(statuses.at(-1) ?? new Map())].map(([key, marks]) => [key, marks.smooth === true]))

describe('touch focus (010)', () => {
  // Given two moving stages on the ambient beat
  // When one becomes the focus
  // Then it wakes to the 30 beat within 0.3 s, the other stays on 12, and only the focus is marked smooth
  test('the focus wakes to 30 within 0.3 s, the other stays on the 12 beat', () => {
    const { engine: e, statuses } = twoStages()
    e.hover(HADRA)
    // 0.3 s of easing, plus the tick it ends on and the one after it.
    runTo(1600 + 300 + 2 * HOVER_MS)
    expect(oneSmooth(0, 1, 2)).toBe(true)
    expect(smoothMarks(statuses)).toEqual({ [HADRA]: true, [OTHER]: false })
    e.dispose()
  })

  // Given the focus awake on A
  // When it moves to B
  // Then B wakes within 0.3 s, A eases down within 0.5 s, then only B is on the 30 beat
  test('focus A to B: A eases down within 0.5 s, B up within 0.3 s', () => {
    const { engine: e, statuses } = twoStages()
    e.hover(HADRA)
    runTo(2200)
    e.hover(OTHER)
    runTo(2200 + 300 + 2 * HOVER_MS)
    expect(fake.draws.slice(-2).every((draw) => onBeat(draw.times[1], 30))).toBe(true)
    runTo(2200 + 500 + 2 * HOVER_MS)
    expect(oneSmooth(1, 0)).toBe(true)
    expect(smoothMarks(statuses)).toEqual({ [HADRA]: false, [OTHER]: true })
    e.dispose()
  })

  // Given the focus set on a stage not laid out yet (gap A)
  // When setStages brings it, with friends
  // Then it wakes to 30
  test('a focus set before its stage exists wakes when the stage comes', () => {
    const { engine: e } = engine('running')
    e.setStages([stage({ left: 800, festivalId: 'other' })], 40)
    runTo(1600)
    e.hover(HADRA)
    e.setStages([stage(), stage({ left: 800, festivalId: 'other' })], 40)
    runTo(2200)
    expect(oneSmooth(0, 1)).toBe(true)
    e.dispose()
  })

  // Given a focused empty stage, frozen (gap A)
  // When a friend comes
  // Then it wakes to 30 while the friend walks in
  test('a focused empty stage that gains a friend wakes', () => {
    const { engine: e } = engine('running')
    e.setStages([stage({ cast: [] }), stage({ left: 800, festivalId: 'other' })], 40)
    runTo(1600)
    e.hover(HADRA)
    runTo(1800)
    expect(fake.draws.at(-1)?.periodMs).toBe(AMBIENT_MS)
    e.setStages([stage(), stage({ left: 800, festivalId: 'other' })], 40)
    runTo(2400)
    expect(oneSmooth(0, 1)).toBe(true)
    e.dispose()
  })

  // Given the focus awake
  // When reduced motion starts, then ends
  // Then everything freezes with no frame asked, and the focus wakes again afterwards (gap A)
  test('reduced motion clears the focus, which wakes again when it ends', () => {
    const { engine: e, states, statuses } = twoStages()
    e.hover(HADRA)
    runTo(2200)
    e.setMode('still')
    expect(states.at(-1)).toBe('still:true')
    expect(frames).toHaveLength(0)
    expect(smoothMarks(statuses)).toEqual({ [HADRA]: false, [OTHER]: false })
    e.setMode('running')
    runTo(2800)
    expect(oneSmooth(0, 1)).toBe(true)
    e.dispose()
  })

  // Given the focus awake on a stage whose last friend leaves (gap B)
  // When the farewell ends
  // Then the focus eases down and the canvas goes back to the 12 beat, the other stage still moving
  test('the focus farewell ends and the canvas goes back to 12', () => {
    const { engine: e, states, statuses } = twoStages()
    e.hover(HADRA)
    runTo(2200)
    e.setStages([stage({ cast: [] }), stage({ left: 800, festivalId: 'other' })], 40)
    runTo(2200 + FAREWELL_S * 1000 + 500 + 2 * AMBIENT_MS)
    expect(states.at(-1)).toBe('running:true')
    const last = fake.draws.at(-1)
    expect(last?.periodMs).toBe(AMBIENT_MS)
    expect(last?.times[0]).toBeNull()
    expect(onBeat(last?.times[1] ?? null, 12)).toBe(true)
    expect(smoothMarks(statuses)).toEqual({ [HADRA]: false, [OTHER]: false })
    e.dispose()
  })

  // Given moving stages and governor still mode (level 2)
  // When a stage becomes the focus
  // Then no frame is asked and nothing is marked smooth
  test('governor still mode: the focus gets no frame', () => {
    const { engine: e, states, statuses } = engine('running')
    e.setStages([stage(), stage({ left: 800, festivalId: 'other' })], 40)
    fake.detail = detailOf(2)
    fake.options[0].onDetail?.(2)
    e.hover(HADRA)
    runTo(2000)
    expect(states.at(-1)).toBe('still:true')
    expect(frames).toHaveLength(0)
    expect(smoothMarks(statuses)).toEqual({ [HADRA]: false, [OTHER]: false })
    e.dispose()
  })

  // Given moving stages on a hidden page
  // When a stage becomes the focus
  // Then the engine stays paused: no frame, nothing drawn, nothing smooth
  test('hidden page: the focus gets no frame', () => {
    const { engine: e, states, statuses } = twoStages()
    visibility = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
    const drawn = fake.draws.length
    e.hover(HADRA)
    runTo(2600)
    expect(states.at(-1)).toBe('paused:true')
    expect(frames).toHaveLength(0)
    expect(fake.draws).toHaveLength(drawn)
    expect(smoothMarks(statuses)).toEqual({ [HADRA]: false, [OTHER]: false })
    e.dispose()
  })

  // Given a focus with friends whose box lies outside the canvas, and an empty stage in view ("off canvas")
  // When it is the focus
  // Then nothing runs: no frame is asked, nothing is drawn live, nothing smooth
  test('a focus off the canvas is never drawn', () => {
    const { engine: e, states, statuses } = engine('running')
    fake.offCanvas.add('hadra')
    e.setStages([stage({ top: 2000 }), stage({ left: 800, festivalId: 'other', cast: [] })], 40)
    e.hover(HADRA)
    runTo(2000)
    expect(states.at(-1)).toBe('still:true')
    expect(frames).toHaveLength(0)
    expect(fake.draws.every((draw) => draw.times.every((time) => time === null))).toBe(true)
    expect(smoothMarks(statuses)).toEqual({ [HADRA]: false, [OTHER]: false })
    e.dispose()
  })

  // Given a focused empty stage next to a moving one
  // When the loop runs
  // Then the empty focus is not marked smooth and the canvas stays on the 12 beat
  test('an empty focus is not smooth', () => {
    const { engine: e, statuses } = engine('running')
    e.setStages([stage({ cast: [] }), stage({ left: 800, festivalId: 'other' })], 40)
    e.hover(HADRA)
    runTo(2000)
    expect(fake.draws.at(-1)?.periodMs).toBe(AMBIENT_MS)
    expect(smoothMarks(statuses)).toEqual({ [HADRA]: false, [OTHER]: false })
    e.dispose()
  })
})

describe('graphics loss (R6 retry cap)', () => {
  const lose = (canvas: HTMLCanvasElement) => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))

  // Given the calendar engine with the page's loss history
  // When the context is lost three times within a minute (the 2nd on a new engine without antialiasing)
  // Then the 1st waits for the restore, the 2nd asks for a restart without antialias, the 3rd gives up
  test('1st restore, 2nd no antialias, 3rd unsupported', () => {
    const losses = createLossHistory()
    const steps: string[] = []
    const canvas = document.createElement('canvas')
    const states: string[] = []
    const first = createSceneEngine(canvas, { mode: 'running', prewarm: false, losses, onLoss: (step) => steps.push(step), onState: (state) => states.push(state) })
    lose(canvas)
    expect(states.at(-1)).toBe('lost')
    expect(steps).toEqual([])
    canvas.dispatchEvent(new Event('webglcontextrestored'))
    now += 10_000
    lose(canvas)
    expect(steps).toEqual(['no-antialias'])
    first.dispose()
    expect(fake.options.map((o) => o.antialias)).toEqual([undefined])
    const next = document.createElement('canvas')
    const second = createSceneEngine(next, { mode: 'running', prewarm: false, antialias: false, losses, onLoss: (step) => steps.push(step), onState: () => {} })
    expect(fake.options.at(-1)?.antialias).toBe(false)
    now += 10_000
    lose(next)
    expect(steps).toEqual(['no-antialias', 'unsupported'])
    second.dispose()
  })

  // Given a stage drawn before a loss
  // When the context comes back
  // Then a new living stage is built for it (programs and buffers died with the context)
  test('a restore rebuilds every stage', () => {
    const canvas = document.createElement('canvas')
    const e = createSceneEngine(canvas, { mode: 'still', prewarm: false, onState: () => {} })
    e.setStages([stage()], 40)
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    canvas.dispatchEvent(new Event('webglcontextrestored'))
    expect(createLivingStage).toHaveBeenCalledTimes(2)
    e.dispose()
  })
})
