import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { sceneSpec, type SceneInput, type SceneSpec } from '@/domain/scene-spec'
import type { StageBox } from '@/domain/stage-layout'
import { detailOf, type Detail } from '@/features/scenes/governor'
import { buildScene } from '@/features/scenes/engine/build-scene'
import type { BuiltScene } from '@/features/scenes/engine/build-scene'
import { createFrameLoop, type DrawItem, type StageRenderer } from '@/features/scenes/engine/renderer'
import { createSceneEngine } from '@/features/scenes/engine/scene-engine'
import type { SceneStage } from '@/features/scenes/useStages'

// 003 perf pass, engine loop (P01, P02, P04, R4): the engine drives a stand-in renderer, so what it
// draws, when and with which gap is observable without WebGL. buildScene and the frame loop are real.

interface Draw {
  items: DrawItem[]
  time: number | null
  gapMs: number | undefined
}

const fake = vi.hoisted(() => ({
  draws: [] as Draw[],
  forgotten: [] as unknown[],
  prewarmed: [] as { count: number; targetsNow: boolean }[],
  detail: null as Detail | null,
}))

vi.mock('@/features/scenes/engine/renderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/scenes/engine/renderer')>()
  const createStageRenderer = (): StageRenderer => ({
    draw(items, _viewTop, time, gapMs) {
      fake.draws.push({ items, time, gapMs })
      return items.length
    },
    prewarm(scenes, targetsNow) {
      fake.prewarmed.push({ count: scenes.length, targetsNow })
      return null
    },
    visibleCount: (items) => items.length,
    forget(built) {
      fake.forgotten.push(built)
    },
    width: 1280,
    height: 800,
    get detail() {
      return fake.detail ?? detailOf(0)
    },
    dispose() {},
  })
  return { ...actual, createStageRenderer }
})

vi.mock('@/features/scenes/engine/build-scene', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/scenes/engine/build-scene')>()
  return { ...actual, buildScene: vi.fn(actual.buildScene) }
})

const PEOPLE = ['#E63946', '#2A9D8F', '#F4A261']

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

/** Runs the queued rAF callbacks at `at` ms (the rAF time and performance.now agree, as in e2e). */
function frameAt(at: number) {
  now = at
  const queued = frames
  frames = []
  for (const callback of queued) callback(at)
}

beforeEach(() => {
  now = 1000
  frames = []
  fake.draws = []
  fake.forgotten = []
  fake.prewarmed = []
  fake.detail = null
  vi.spyOn(performance, 'now').mockImplementation(() => now)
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

function engine(mode: 'running' | 'still' = 'running') {
  const states: string[] = []
  const created = createSceneEngine(document.createElement('canvas'), {
    mode,
    prewarm: false,
    onState: (state, ready) => states.push(`${state}:${ready}`),
  })
  return { engine: created, states }
}

describe('frame loop touch (P01)', () => {
  // Given la boucle d'animation qui a vu l'image de 1000 ms (temps rAF)
  // When une image est dessinée hors de la boucle (passe de mesure du défilement) pendant cette image
  // Then la boucle saute son image suivante à moins d'une période, et rapporte l'écart depuis ce dessin
  test('a frame drawn outside the loop delays its next tick by a full period', () => {
    const seen: [number, number | undefined][] = []
    const loop = createFrameLoop((at, gap) => seen.push([at, gap]), () => 32)
    loop.start()
    frameAt(966)
    frameAt(1000)
    loop.touch()
    expect(loop.recent()).toBe(true)
    frameAt(1016)
    frameAt(1033)
    loop.stop()
    expect(seen).toEqual([[966, undefined], [1000, 34], [1033, 33]])
    expect(loop.recent()).toBe(false)
  })

  // Given la boucle dont la dernière image vue date de 1016 ms, sans dessin depuis 1000 ms
  // When la mise en page dessine à son tour (avant le tick de l'image suivante)
  // Then le tick de cette image suivante est sauté, et performance.now n'entre jamais en jeu (horloge du banc épinglée)
  test('the touch counts in rAF time, whatever performance.now says', () => {
    const seen: [number, number | undefined][] = []
    const loop = createFrameLoop((at, gap) => seen.push([at, gap]), () => 32)
    loop.start()
    frameAt(1000)
    frameAt(1016)
    now = 90_000
    loop.touch()
    frameAt(1033)
    frameAt(1049)
    loop.stop()
    expect(seen).toEqual([[1000, undefined], [1049, 33]])
  })
})

describe('scene engine draws', () => {
  // Given des scènes animées
  // When le défilement donne une nouvelle mise en page à chaque image
  // Then chaque image est dessinée une fois, par la passe de mesure, jamais une seconde fois par la boucle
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
    expect(fake.draws.length - settled).toBe(6)
    expect(fake.draws.every((draw) => draw.time !== null)).toBe(true)
    // Layout draws report no gap: the governor reads lateness from the loop's own frames only.
    expect(fake.draws.slice(settled).map((draw) => draw.gapMs)).toEqual(Array(6).fill(undefined))
    // Scrolling stops: the loop takes over a full period after the last layout draw.
    frameAt(1112)
    frameAt(1128)
    expect(fake.draws.length - settled).toBe(7)
    expect(fake.draws.at(-1)?.gapMs).toBe(32)
    e.dispose()
  })

  // Given des scènes animées dessinées à l'instant
  // When une mesure sans rien de changé arrive (survol, classe basculée) avant la fin de la période
  // Then rien n'est redessiné tout de suite et la liste d'éléments garde son identité ; la boucle redessine ensuite
  test('an unchanged layout within a period is left to the loop', () => {
    const { engine: e } = engine()
    const spec = sceneSpec(input())
    e.setStages([stage(spec)], 40)
    frameAt(1000)
    const drawn = fake.draws.length
    const first = fake.draws[0].items
    frameAt(1016)
    e.setStages([stage(spec)], 40)
    expect(fake.draws).toHaveLength(drawn)
    frameAt(1033)
    expect(fake.draws).toHaveLength(drawn + 1)
    expect(fake.draws.at(-1)?.items).toBe(first)
    e.dispose()
  })

  // Given des scènes immobiles déjà dessinées
  // When la même mise en page revient (mutation DOM sans rapport) puis une scène bouge de 1 px
  // Then la première ne redessine rien, la seconde redessine
  test('still mode redraws only when a box moved', () => {
    const { engine: e } = engine('still')
    const spec = sceneSpec(input())
    e.setStages([stage(spec, 100)], 40)
    e.setStages([stage(spec, 100)], 40)
    expect(fake.draws).toHaveLength(1)
    e.setStages([stage(spec, 101)], 40)
    expect(fake.draws).toHaveLength(2)
    expect(fake.draws.every((draw) => draw.time === null)).toBe(true)
    expect(frames).toHaveLength(0)
    e.dispose()
  })

  // Given une nouvelle scène de 600 × 120 px
  // When le moteur la construit
  // Then elle est construite directement à sa taille (une seule mise en page)
  test('a new stage is built at its real size', () => {
    const { engine: e } = engine('still')
    const spec = sceneSpec(input())
    e.setStages([stage(spec)], 40)
    expect(buildScene).toHaveBeenCalledWith(spec, { width: 600, height: 120, freeHeight: 66 })
    e.dispose()
  })

  // Given une scène construite avec deux participants
  // When un troisième participant vient (seules les tenues changent dans le SceneSpec)
  // Then la scène est recolorée en place (aucune reconstruction), son image immobile oubliée, et prête de nouveau après un dessin
  test('an attendance change recolours the stage instead of rebuilding it', () => {
    const { engine: e, states } = engine('still')
    const before = sceneSpec(input())
    e.setStages([stage(before)], 40)
    const built = fake.draws[0].items[0].built
    const after = sceneSpec(input({ attendeeColors: PEOPLE }))
    states.length = 0
    e.setStages([stage(after)], 40)
    expect(buildScene).toHaveBeenCalledTimes(1)
    expect(fake.forgotten).toEqual([built])
    expect(fake.draws).toHaveLength(2)
    expect(fake.draws[1].items[0].built).toBe(built)
    expect(states).toEqual(['still:false', 'still:true'])
    e.dispose()
  })

  // Given une scène construite
  // When le gouverneur réduit le nombre de personnages (le SceneSpec change de foule)
  // Then la scène est reconstruite, pas recolorée
  test('a crowd change still rebuilds', () => {
    const { engine: e } = engine('still')
    e.setStages([stage(sceneSpec(input()))], 40)
    e.setStages([stage(sceneSpec(input({ maxCharacters: 3 })))], 40)
    expect(buildScene).toHaveBeenCalledTimes(2)
    e.dispose()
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
