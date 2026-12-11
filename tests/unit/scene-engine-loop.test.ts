import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { sceneSpec, type SceneInput, type SceneSpec } from '@/domain/scene-spec'
import type { StageBox } from '@/domain/stage-layout'
import { AMBIENT_FPS, createLossHistory, detailOf, HOVER_FPS, type Detail } from '@/features/scenes/governor'
import { buildScene } from '@/features/scenes/engine/build-scene'
import type { BuiltScene } from '@/features/scenes/engine/build-scene'
import type { DrawItem, StageRenderer, StageRendererOptions } from '@/features/scenes/engine/renderer'
import { createSceneEngine, type SceneEngineOptions } from '@/features/scenes/engine/scene-engine'
import type { SceneStage } from '@/features/scenes/useStages'

// 006 T105 (R8, R9): the engine drives a stand-in renderer, so what it draws, when, at which scene
// time and frame period is observable without WebGL. buildScene and the frame loop are real. Until
// T108 the stages are the 003 scenes (legacy-stage.ts): they move while hovered, played or in the
// intro, on the 12 fps beat, the hovered one easing up to 30 and back down.

interface Draw {
  items: readonly DrawItem[]
  /** Per item, its scene time (null: frozen). */
  times: (number | null)[]
  periodMs: number | undefined
  gapMs: number | undefined
}

const fake = vi.hoisted(() => ({
  draws: [] as Draw[],
  compiled: 0,
  detail: null as Detail | null,
  visible: true,
  options: [] as StageRendererOptions[],
}))

vi.mock('@/features/scenes/engine/renderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/scenes/engine/renderer')>()
  const createStageRenderer = (_canvas: HTMLCanvasElement, options: StageRendererOptions = {}): StageRenderer => {
    fake.options.push(options)
    return {
      draw(items, _viewTop, timeOf, periodMs, gapMs) {
        const still = fake.detail?.still === true
        fake.draws.push({ items, times: items.map((item) => (timeOf && !still ? timeOf(item) : null)), periodMs, gapMs })
        return items.length
      },
      compile(stages) {
        fake.compiled += stages.length
        return null
      },
      visibleCount: (items) => (fake.visible ? items.length : 0),
      visible: () => fake.visible,
      width: 1280,
      height: 800,
      get detail() {
        return fake.detail ?? detailOf(0)
      },
      dispose() {},
    }
  }
  return { ...actual, createStageRenderer }
})

vi.mock('@/features/scenes/engine/build-scene', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/scenes/engine/build-scene')>()
  return { ...actual, buildScene: vi.fn(actual.buildScene) }
})

const PEOPLE = ['#E63946', '#2A9D8F', '#F4A261']
const AMBIENT_MS = 1000 / AMBIENT_FPS
const HOVER_MS = 1000 / HOVER_FPS

function input(overrides: Partial<SceneInput> = {}): SceneInput {
  return { festivalId: 'hadra', camping: true, musicStyle: 'Rock', attendeeColors: PEOPLE.slice(0, 2), segment: 0, days: 5, ...overrides }
}

function box(left: number, top = 200): StageBox {
  return { festivalId: 'hadra', segment: 0, days: 5, firstDate: '2027-07-12', left, top, right: left + 600, bottom: top + 120 }
}

function stage(spec: SceneSpec, left = 100, top = 200): SceneStage {
  return { box: box(left, top), freeHeight: 66, spec }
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
  fake.options = []
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = []
  })
  vi.mocked(buildScene).mockClear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function engine(mode: 'running' | 'still' = 'running', hover = false, extra: Partial<SceneEngineOptions> = {}) {
  const states: string[] = []
  const active: string[][] = []
  const created = createSceneEngine(document.createElement('canvas'), {
    mode,
    prewarm: false,
    hover,
    onState: (state, ready) => states.push(`${state}:${ready}`),
    onActive: (keys) => active.push([...keys].sort()),
    ...extra,
  })
  return { engine: created, states, active }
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
    const spec = sceneSpec(input())
    e.setStages([stage(spec, 100, 200)], 40)
    frameAt(1000)
    const settled = fake.draws.length
    // Each frame: the loop's tick, then the measure pass of the scrolled grid (useStages rAF).
    for (let i = 1; i <= 6; i++) {
      frameAt(1000 + i * 16)
      e.setStages([stage(spec, 100, 200 - i * 10)], 40)
    }
    // Six layout draws, plus the loop's one at the beat of 1083 ms (its tick runs before the layout).
    expect(fake.draws.length - settled).toBe(7)
    // Layout draws report no gap: the governor reads lateness from the loop's own frames only.
    expect(fake.draws.slice(settled).filter((draw) => draw.gapMs === undefined)).toHaveLength(6)
    e.dispose()
  })

  // Given animated scenes just drawn
  // When a measure with nothing changed comes within the beat
  // Then nothing is drawn at once and the item list keeps its identity; the loop draws at the next beat
  test('an unchanged layout within a beat is left to the loop', () => {
    const { engine: e } = engine()
    const spec = sceneSpec(input())
    e.setStages([stage(spec)], 40)
    frameAt(1010)
    const drawn = fake.draws.length
    const first = fake.draws[0].items
    frameAt(1030)
    e.setStages([stage(spec)], 40)
    expect(fake.draws).toHaveLength(drawn)
    frameAt(1084)
    expect(fake.draws).toHaveLength(drawn + 1)
    expect(fake.draws.at(-1)?.items).toBe(first)
    e.dispose()
  })

  // Given still scenes already drawn
  // When the same layout comes back (unrelated DOM mutation), then one stage moves by 1 px
  // Then the first draws nothing, the second draws
  test('still mode redraws only when a box moved', () => {
    const { engine: e } = engine('still')
    const spec = sceneSpec(input())
    e.setStages([stage(spec, 100)], 40)
    e.setStages([stage(spec, 100)], 40)
    expect(fake.draws).toHaveLength(1)
    e.setStages([stage(spec, 101)], 40)
    expect(fake.draws).toHaveLength(2)
    expect(fake.draws.every((draw) => draw.times.every((time) => time === null))).toBe(true)
    expect(frames).toHaveLength(0)
    e.dispose()
  })

  // Given a new 600 × 120 px stage
  // When the engine builds it
  // Then it is built at its size at once (one layout)
  test('a new stage is built at its real size', () => {
    const { engine: e } = engine('still')
    const spec = sceneSpec(input())
    e.setStages([stage(spec)], 40)
    expect(buildScene).toHaveBeenCalledWith(spec, { width: 600, height: 120, freeHeight: 66 })
    e.dispose()
  })

  // Given a stage built with two attendees
  // When a third comes (only the outfits change in the SceneSpec)
  // Then it is recoloured in place (no rebuild), its still is repainted, and it is ready again after a draw
  test('an attendance change recolours the stage instead of rebuilding it', () => {
    const { engine: e, states } = engine('still')
    e.setStages([stage(sceneSpec(input()))], 40)
    const view = fake.draws[0].items[0].view
    ;(view as { stillDirty: boolean }).stillDirty = false
    states.length = 0
    e.setStages([stage(sceneSpec(input({ attendeeColors: PEOPLE })))], 40)
    expect(buildScene).toHaveBeenCalledTimes(1)
    expect(fake.draws).toHaveLength(2)
    expect(fake.draws[1].items[0].view).toBe(view)
    expect(view.stillDirty).toBe(true)
    expect(states).toEqual(['still:false', 'still:true'])
    e.dispose()
  })

  // Given an engine with sample stages to compile
  // When it is created
  // Then it compiles one stage per 003 kind before drawing
  test('the sample stages are compiled at creation', () => {
    const made = engine('running', false, { prewarm: true })
    expect(fake.compiled).toBe(3)
    made.engine.dispose()
  })
})

const HADRA = 'hadra:0'
const OTHER = 'other:0'

function otherStage(spec: SceneSpec): SceneStage {
  return { box: { ...box(800), festivalId: 'other' }, freeHeight: 66, spec }
}

/** A calendar engine with two stages, past its intro (calmed at once). */
function calmCalendar() {
  const made = engine('running', true)
  made.engine.setStages([stage(sceneSpec(input())), otherStage(sceneSpec(input({ festivalId: 'other' })))], 40)
  made.engine.calm()
  runTo(1600)
  return made
}

describe('frame scheduling (R8)', () => {
  // Given the calendar, intro over, nothing hovered
  // When nothing happens
  // Then the stages are frozen pictures and no frame is asked
  test('without hover the calendar stages stay still and request no frame', () => {
    const { engine: e, states } = calmCalendar()
    expect(states.at(-1)).toBe('still:true')
    expect(frames).toHaveLength(0)
    expect(fake.draws.at(-1)?.times).toEqual([null, null])
    e.dispose()
  })

  // Given the card engine (no hover): its stage always moves
  // When one second runs
  // Then it is drawn 12 times, each on the shared 12 fps beat
  test('ambient stages draw 12 times a second on the shared beat', () => {
    const { engine: e } = engine('running')
    e.setStages([stage(sceneSpec(input()))], 40)
    const before = fake.draws.length
    runTo(2000)
    const loopDraws = fake.draws.slice(before)
    expect(loopDraws).toHaveLength(12)
    expect(loopDraws.every((draw) => onBeat(draw.times[0], 12) && draw.periodMs === AMBIENT_MS)).toBe(true)
    e.dispose()
  })

  // Given the calm calendar
  // When the pointer enters a stage
  // Then that stage alone moves at once (running, active marker), the canvas runs at 30, the stage
  //      wakes from the 12 beat to the 30 one in about 0.3 s; the other stays frozen
  test('the hovered stage alone moves, waking from 12 to 30', () => {
    const { engine: e, states, active } = calmCalendar()
    e.hover(HADRA)
    expect(states.at(-1)).toBe('running:true')
    expect(active.at(-1)).toEqual([HADRA])
    expect(onBeat(lastTime(0), 12)).toBe(true)
    expect(lastTime(1)).toBeNull()
    runTo(1700)
    expect(fake.draws.at(-1)?.periodMs).toBe(HOVER_MS)
    // Awake ~0.3 s after the loop's first tick.
    runTo(2200)
    const awake = fake.draws.slice(-5)
    expect(awake.every((draw) => onBeat(draw.times[0], 30) && draw.times[1] === null)).toBe(true)
    // 30 a second once awake.
    const before = fake.draws.length
    runTo(3200)
    expect(fake.draws.length - before).toBe(30)
    e.dispose()
  })

  // Given a hovered, awake stage
  // When the pointer leaves
  // Then it keeps moving while it eases back down (~0.5 s), then all is still and the loop stops
  test('leaving eases the stage back down, then it freezes', () => {
    const { engine: e, states, active } = calmCalendar()
    e.hover(HADRA)
    runTo(2200)
    e.hover(null)
    runTo(2300)
    expect(lastTime(0)).not.toBeNull()
    expect(states.at(-1)).toBe('running:true')
    runTo(2900)
    expect(states.at(-1)).toBe('still:true')
    expect(active.at(-1)).toEqual([])
    expect(frames).toHaveLength(0)
    expect(fake.draws.at(-1)?.times).toEqual([null, null])
    e.dispose()
  })

  // Given the calendar just opened
  // When the stages are ready
  // Then all move ~2.5 s on the ambient beat (intro), then freeze
  test('every stage moves for the intro after the first ready, then freezes', () => {
    const { engine: e, states } = engine('running', true)
    e.setStages([stage(sceneSpec(input())), otherStage(sceneSpec(input({ festivalId: 'other' })))], 40)
    expect(states.at(-1)).toBe('running:true')
    runTo(3400)
    expect(onBeat(lastTime(0), 12) && onBeat(lastTime(1), 12)).toBe(true)
    expect(fake.draws.at(-1)?.periodMs).toBe(AMBIENT_MS)
    runTo(3700)
    expect(states.at(-1)).toBe('still:true')
    expect(frames).toHaveLength(0)
    e.dispose()
  })

  // Given the intro running
  // When the user acts on the calendar (calm)
  // Then the intro ends at once
  test('a user action ends the intro early', () => {
    const { engine: e, states } = engine('running', true)
    e.setStages([stage(sceneSpec(input()))], 40)
    runTo(1200)
    e.calm()
    expect(states.at(-1)).toBe('still:true')
    e.dispose()
  })

  // Given the calm calendar
  // When a festival must play (an added attendee jumping, a festival just added)
  // Then its stages move without hover for the asked time, from their very first frame, then freeze
  test('play moves one festival without hover for the asked time', () => {
    const { engine: e, states, active } = calmCalendar()
    e.play('other', 1000)
    expect(states.at(-1)).toBe('running:true')
    expect(active.at(-1)).toEqual([OTHER])
    expect(lastTime(1)).not.toBeNull()
    expect(lastTime(0)).toBeNull()
    runTo(2500)
    expect(lastTime(1)).not.toBeNull()
    runTo(2700)
    expect(states.at(-1)).toBe('still:true')
    e.dispose()
  })

  // Given a hovered stage under reduced motion
  // When the engine draws
  // Then nothing moves
  test('reduced motion ignores hover', () => {
    const { engine: e, states } = engine('still', true)
    e.setStages([stage(sceneSpec(input()))], 40)
    e.hover(HADRA)
    expect(states.at(-1)).toBe('still:true')
    expect(frames).toHaveLength(0)
    e.dispose()
  })

  // Given the card engine moving
  // When the tab is hidden
  // Then the loop stops (paused) and nothing is drawn; visible again, it runs
  test('a hidden tab stops the loop', () => {
    const { engine: e, states } = engine('running')
    e.setStages([stage(sceneSpec(input()))], 40)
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
    e.setStages([stage(sceneSpec(input()))], 40)
    fake.visible = false
    e.setStages([stage(sceneSpec(input()), 100, 2000)], 40)
    expect(states.at(-1)).toBe('paused:true')
    expect(frames).toHaveLength(0)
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
})

/** Per character: its meshes' material ids, in graph order (cached per colour: the same id is the same picture). */
function looks(built: BuiltScene): string[][] {
  const characters: THREE.Object3D[] = []
  built.scene.traverse((child) => {
    if (child.name === 'character') characters.push(child)
  })
  return characters.map((character) => {
    const materials: string[] = []
    character.traverse((child) => {
      if (child instanceof THREE.Mesh) materials.push((child.material as THREE.Material).uuid)
    })
    return materials
  })
}

/** World matrix of every mesh of the stage after an update at `time`. */
function poses(built: BuiltScene, time: number): number[][] {
  built.update(time)
  built.scene.updateMatrixWorld()
  const all: number[][] = []
  built.scene.traverse((child) => {
    if (child instanceof THREE.Mesh) all.push(child.matrixWorld.toArray())
  })
  return all
}

describe('retint (R4)', () => {
  const KINDS: [string, Partial<SceneInput>][] = [
    ['river', { camping: true }],
    ['dancefloor', { camping: false, musicStyle: 'Psytrance' }],
  ]
  const ids = Array.from({ length: 24 }, (_, i) => `festival-${i}`)

  // Given des scènes de chaque genre (cirque compris) construites avec un participant
  // When deux participants s'ajoutent et la scène est recolorée en place
  // Then chaque personnage porte les mêmes matériaux, aux mêmes poses, qu'une scène reconstruite ; sinon retint refuse
  test('a retinted stage wears exactly what a fresh build of the new spec wears', () => {
    let retinted = 0
    let refused = 0
    const cases = [...KINDS.map(([, o]) => ({ festivalId: 'hadra', ...o })), ...ids.map((festivalId) => ({ festivalId, camping: false, musicStyle: 'Rock' }))]
    for (const overrides of cases) {
      const one = sceneSpec(input({ ...overrides, attendeeColors: PEOPLE.slice(0, 1) }))
      const three = sceneSpec(input({ ...overrides, attendeeColors: PEOPLE }))
      const built = buildScene(one)
      if (!built.retint(three)) {
        refused++
        // Only a stilt walker painting its stilts in a changed shirt colour forces a rebuild.
        expect(three.characters.some((c, i) => c.activity === 'stilts' && c.outfit !== one.characters[i].outfit)).toBe(true)
        continue
      }
      retinted++
      const fresh = buildScene(three)
      expect(looks(built)).toEqual(looks(fresh))
      expect(poses(built, 3.3)).toEqual(poses(fresh, 3.3))
    }
    expect(retinted).toBeGreaterThan(10)
    expect(retinted + refused).toBe(cases.length)
  })

  // Given une scène construite
  // When on lui demande de porter un SceneSpec d'une autre foule
  // Then retint refuse et ne change rien
  test('retint refuses a spec that differs by more than the outfits', () => {
    const one = sceneSpec(input())
    const built = buildScene(one)
    const before = looks(built)
    expect(built.retint(sceneSpec(input({ maxCharacters: 2 })))).toBe(false)
    expect(looks(built)).toEqual(before)
  })
})

/** A material as a draw sees it: per-stage materials (sky, water) are new objects in every build. */
function describeMaterial(material: THREE.Material): string {
  const color: unknown = (material as THREE.Material & { color?: unknown }).color
  const uniforms =
    material instanceof THREE.ShaderMaterial
      ? Object.entries(material.uniforms).map(([name, { value }]) => `${name}=${value instanceof THREE.Vector2 || value instanceof THREE.Vector3 || value instanceof THREE.Color ? value.toArray().map((v) => v.toFixed(5)).join('/') : typeof value === 'number' ? value.toFixed(5) : ''}`)
      : []
  return `${material.type}:${color instanceof THREE.Color ? color.getHexString() : ''}:${material.opacity}:${uniforms.join(';')}`
}

describe('built at its size (P04)', () => {
  /** Every mesh's world matrix and material id after an update at `time`: what a draw would show. */
  function picture(built: BuiltScene, time: number): string[] {
    built.update(time, true)
    built.scene.updateMatrixWorld()
    const parts: string[] = []
    built.scene.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points || child instanceof THREE.LineSegments) {
        parts.push(`${child.name}:${child.visible}:${child.matrixWorld.toArray().map((v) => v.toFixed(5)).join(',')}:${describeMaterial(child.material as THREE.Material)}:${child.geometry.getAttribute('position').count}`)
      }
    })
    return parts
  }

  // Given des scènes de chaque genre à plusieurs tailles de rangée et de carte
  // When elles sont construites directement à leur taille, ou à la taille par défaut puis redimensionnées
  // Then elles montrent exactement le même dessin (aucun tirage ne dépend du nombre de mises en page)
  test('a stage built at its size draws what a resized default build draws', () => {
    const sizes = [{ width: 600, height: 120, freeHeight: 66 }, { width: 1300, height: 190, freeHeight: 110 }, { width: 72, height: 120, freeHeight: 60 }]
    const ids = ['hadra', ...Array.from({ length: 10 }, (_, i) => `festival-${i}`)]
    for (const festivalId of ids) {
      for (const overrides of [{ camping: true }, { camping: false, musicStyle: 'Psytrance' }, { camping: false, musicStyle: 'Rock' }]) {
        const spec = sceneSpec(input({ festivalId, ...overrides }))
        for (const size of sizes) {
          const direct = buildScene(spec, size)
          const resized = buildScene(spec)
          resized.setSize(size)
          expect(picture(direct, spec.stillTime), `${festivalId} ${spec.kind} ${size.width}`).toEqual(picture(resized, spec.stillTime))
        }
      }
    }
  })
})
