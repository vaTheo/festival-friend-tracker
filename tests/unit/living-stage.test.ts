import * as THREE from 'three'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { SAND, SCENE_SKIES, TERRACOTTA } from '@/domain/golden-hour'
import type { ResolvedOutfit } from '@/domain/outfit'
import type { CastMember } from '@/domain/scene-people'
import { FAREWELL_S } from '@/domain/scene-people'
import { WATER_Y } from '@/features/scenes/engine/background'
import * as characters from '@/features/scenes/engine/characters'
import { createLivingStage, CLICK_KEEP_S, COMPILE_CAP_MS, type StageCompiler } from '@/features/scenes/engine/living-stage'
import type { Accent, Character, Click, DecorContext, Scenario, ScenarioContext, Stage } from '@/features/scenes/engine/scenario'
import { MAX_ACCENTS, STILL_TIME } from '@/features/scenes/engine/scenario'

// 006 T104 (research R3, R7, R8, R9): the living stage owns one festival stage's scene graph. The
// still part (background, backdrop, frozen accents) is painted once; the live part (cast and moving
// accents) is posed every frame. A people change rebuilds only the cast (opt `keepdecor`), the last
// leaver gets a farewell, clicks are kept by person id, and decor buffers go after the paint
// (opt `freedecor`). Checked on the scene graph in jsdom, no renderer.

const SIZE = { width: 400, height: 130, freeHeight: 70 }
const ANNA: CastMember = { personId: 'p-anna', colour: '#DC2626', name: 'Anna', look: '#DC2626|none' }
const BEN: CastMember = { personId: 'p-ben', colour: '#2563EB', name: 'Ben', look: '#2563EB|none' }
const CHLOE: CastMember = { personId: 'p-chloe', colour: '#DC2626', name: 'Chloé', look: '#DC2626|none' }

interface Log {
  backdrops: DecorContext[]
  accents: DecorContext[]
  builds: ScenarioContext[]
  updates: { time: number; clicks: Click[] }[]
  accentTimes: number[]
  leavers: Character[]
  /** Every character made by every build, leavers included. */
  made: Character[]
}

// The real createCharacter, watched: the stage tells it whether its ambiance makes items glow (007 T144).
vi.mock('@/features/scenes/engine/characters', async (original) => {
  const real = await original<typeof import('@/features/scenes/engine/characters')>()
  return { ...real, createCharacter: vi.fn(real.createCharacter) }
})

interface FakeOptions {
  water?: boolean
  kind?: 'dancefloor' | 'circus' | 'river'
  accents?: number
  wrongCount?: boolean
  /** Worn by every character the scene makes (007). */
  outfit?: ResolvedOutfit
  /** Runs in the scene's update, after its own pose, with this build's characters (leavers last). */
  onUpdate?: (built: readonly Character[], time: number) => void
}

function fakeScenario(options: FakeOptions = {}) {
  const log: Log = { backdrops: [], accents: [], builds: [], updates: [], accentTimes: [], leavers: [], made: [] }
  const scenario: Scenario = {
    key: 'dance-circle',
    background: { kind: options.kind ?? 'dancefloor', water: options.water, sky: SCENE_SKIES['dance-circle'] },
    backdrop(ctx) {
      log.backdrops.push(ctx)
      // Two plain toon parts: merged into one draw by the stage.
      ctx.root.add(ctx.mesh(ctx.G.box, ctx.toon(SAND), -1, 0, -1.5), ctx.mesh(ctx.G.box, ctx.toon(TERRACOTTA), 1, 0, -1.5))
    },
    accents(ctx) {
      log.accents.push(ctx)
      return Array.from({ length: options.accents ?? 1 }, (): Accent => {
        const object = ctx.mesh(ctx.G.box, ctx.flat(SAND))
        object.name = 'accent'
        return {
          object,
          update(time) {
            log.accentTimes.push(time)
            object.position.y = time
          },
        }
      })
    },
    ambianceSpots: (b) => ({ ground: { x0: b.left, x1: b.right, back: -0.8, front: 0.6 }, pile: { x: 0, z: 0 } }),
    build(ctx): Stage {
      log.builds.push(ctx)
      const outfit = options.outfit ? { outfit: options.outfit } : {}
      const characters = ctx.cast.map((person, i) => ctx.makeCharacter(person, outfit).place(i, 0))
      const leavers = ctx.leavers.map((person) => ctx.makeCharacter(person, { ...outfit, leaver: true }))
      log.leavers = leavers
      log.made.push(...characters, ...leavers)
      return {
        characters: options.wrongCount ? characters.slice(1) : characters,
        update(time, clicks) {
          log.updates.push({ time, clicks: [...clicks] })
          options.onUpdate?.([...characters, ...leavers], time)
        },
      }
    },
  }
  return { scenario, log }
}

function stage(cast: readonly CastMember[] = [ANNA, BEN], extra: FakeOptions = {}, castHere = true, multiDraw?: boolean) {
  const { scenario, log } = fakeScenario(extra)
  const living = createLivingStage({ scenario, seed: 'fest-1', ambiance: 'during', castHere, cast, multiDraw })
  living.layout(SIZE)
  return { living, log }
}

function names(root: THREE.Object3D): string[] {
  return root.children.map((child) => child.name)
}

function characterRoots(root: THREE.Object3D): THREE.Object3D[] {
  const found: THREE.Object3D[] = []
  root.traverse((node) => {
    if (node.name === 'character') found.push(node)
  })
  return found
}

/** `node` is under `root` and it and every ancestor up to `root` are visible. */
function drawn(node: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) {
    if (!n.visible) return false
    if (n === root) return true
  }
  return false
}

function onDispose(target: THREE.EventDispatcher<{ dispose: object }>): () => boolean {
  let done = false
  target.addEventListener('dispose', () => {
    done = true
  })
  return () => done
}

afterEach(() => {
  vi.useRealTimers()
})

describe('layout', () => {
  test('still part: background, merged backdrop, accents frozen while nobody comes', () => {
    const { living, log } = stage([])
    expect(names(living.still)).toEqual(['background', 'backdrop', 'accents'])
    const background = living.still.children[0]
    // Sky quad, ground, then the dancefloor's dust.
    expect(background.children.map((c) => c.type)).toEqual(['Mesh', 'Mesh', 'Points'])
    const backdrop = living.still.children[1]
    expect(backdrop.children.filter((c) => c.name === 'merged-toon')).toHaveLength(1)
    expect(log.builds).toHaveLength(0)
    expect(living.characters).toEqual([])
    expect(living.animated(0)).toBe(false)
    expect(living.stillDirty).toBe(true)
  })

  test('live part: the cast, one character per person, in cast order, ids kept', () => {
    const { living, log } = stage([ANNA, BEN, CHLOE])
    expect(names(living.live)).toEqual(['cast', 'cast-draw', 'accents'])
    expect(living.characters.map((c) => c.id)).toEqual(['p-anna', 'p-ben', 'p-chloe'])
    expect(living.characters.map((c) => c.index)).toEqual([0, 1, 2])
    // Same shirt colour, two people: two characters (R4).
    expect(characterRoots(living.live)).toHaveLength(3)
    expect(log.builds).toHaveLength(1)
    const ctx = log.builds[0]
    expect(ctx.cast.map((p) => p.personId)).toEqual(['p-anna', 'p-ben', 'p-chloe'])
    expect(ctx.leavers).toEqual([])
    expect(ctx.change).toBeNull()
    expect(ctx.castHere).toBe(true)
    expect(ctx.ambiance).toBe('during')
    expect(ctx.seed).toBe('fest-1')
    expect(ctx.bounds.widthPx).toBe(400)
    expect(ctx.bounds.widthClass).toBe('medium')
    expect(living.animated(0)).toBe(true)
  })

  test('a decor-only segment builds no cast', () => {
    const { living, log } = stage([ANNA], {}, false)
    expect(log.builds).toHaveLength(0)
    expect(log.backdrops[0].castHere).toBe(false)
    expect(living.characters).toEqual([])
    expect(living.animated(0)).toBe(false)
  })

  test('water and dust follow the background', () => {
    const river = stage([], { kind: 'river', water: true }).living.still.children[0]
    expect(river.children.map((c) => c.type)).toEqual(['Mesh', 'Mesh', 'Mesh'])
    expect(river.children[2].name).toBe('water')
    const circus = stage([], { kind: 'circus' }).living.still.children[0]
    expect(circus.children).toHaveLength(2)
  })

  test('decor streams are seeded by scene and festival, the same on every build', () => {
    const a = stage().log.backdrops[0]
    const b = stage().log.backdrops[0]
    expect(a.rng('trees')()).toBe(b.rng('trees')())
    expect(a.rng('trees')()).not.toBe(a.rng('flowers')())
    const { scenario, log } = fakeScenario()
    createLivingStage({ scenario, seed: 'fest-2', ambiance: 'during', castHere: true, cast: [] }).layout(SIZE)
    expect(log.backdrops[0].rng('trees')()).not.toBe(a.rng('trees')())
  })

  // FR-014: same people, time and clicks give the same picture, so a resize mid walk-in keeps the walk.
  test('the same size again is a no-op; a new size rebuilds everything and keeps the change', () => {
    const { living, log } = stage([ANNA])
    living.setCast([ANNA, BEN], 3)
    living.layout({ ...SIZE })
    expect(log.backdrops).toHaveLength(1)
    living.layout({ ...SIZE, width: 900 })
    expect(log.backdrops).toHaveLength(2)
    expect(log.builds.at(-1)?.change).toMatchObject({ joined: ['p-ben'], at: 3 })
    expect(log.builds.at(-1)?.bounds.widthClass).toBe('wide')
    expect(living.stillDirty).toBe(true)
  })

  test('a row-height change during a farewell keeps the leaver until the farewell ends', () => {
    const { living, log } = stage([ANNA, BEN])
    living.setCast([ANNA], 10)
    living.layout({ ...SIZE, height: 160, freeHeight: 90 })
    expect(log.builds.at(-1)?.leavers.map((p) => p.personId)).toEqual(['p-ben'])
    expect(living.status(10 + FAREWELL_S - 0.5)).toMatchObject({ leavers: 1, walking: 'out' })
    living.pose(10 + FAREWELL_S + 0.01)
    expect(log.leavers[0].root.visible).toBe(false)
  })

  test('more than MAX_ACCENTS accents or a wrong character count throws', () => {
    expect(() => stage([], { accents: MAX_ACCENTS + 1 })).toThrow(/accents/)
    expect(() => stage([ANNA, BEN], { wrongCount: true })).toThrow(/characters/)
  })

  // T123: before and after the festival the shared act (engine/ambiances.ts) replaces the scene's build.
  test('the ambiance rebuilds the decor and the cast with the new value', () => {
    const { living, log } = stage([ANNA])
    living.setAmbiance('after')
    expect(log.backdrops.at(-1)?.ambiance).toBe('after')
    expect(log.builds).toHaveLength(1)
    expect(living.characters.map((c) => c.id)).toEqual(['p-anna'])
    expect(living.stillDirty).toBe(true)
    living.setAmbiance('during')
    expect(log.builds.at(-1)?.ambiance).toBe('during')
  })
})

describe('cast changes (keepdecor)', () => {
  test('a newcomer rebuilds only the cast: decor objects and still picture untouched', () => {
    const { living, log } = stage([ANNA])
    living.paintStill(() => undefined)
    const backdrop = living.still.children[1]
    const background = living.still.children[0]
    living.setCast([ANNA, BEN], 4)
    expect(log.backdrops).toHaveLength(1)
    expect(log.accents).toHaveLength(1)
    expect(living.still.children[1]).toBe(backdrop)
    expect(living.still.children[0]).toBe(background)
    expect(living.stillDirty).toBe(false)
    const ctx = log.builds.at(-1)
    expect(ctx?.change?.joined).toEqual(['p-ben'])
    expect(ctx?.change?.at).toBe(4)
    expect(living.characters.map((c) => c.id)).toEqual(['p-anna', 'p-ben'])
    expect(characterRoots(living.live)).toHaveLength(2)
  })

  test('the first person makes the accents live: the still picture is repainted without them', () => {
    const { living } = stage([])
    living.paintStill(() => undefined)
    expect(names(living.still)).toContain('accents')
    living.setCast([ANNA], 2)
    expect(names(living.still)).not.toContain('accents')
    expect(names(living.live)).toContain('accents')
    expect(living.stillDirty).toBe(true)
  })

  test('same people, same colours: nothing rebuilt; a new shirt colour rebuilds the cast', () => {
    const { living, log } = stage([ANNA, BEN])
    living.setCast([{ ...ANNA }, { ...BEN }], 3)
    expect(log.builds).toHaveLength(1)
    living.setCast([{ ...ANNA, colour: '#16A34A' }, BEN], 3)
    expect(log.builds).toHaveLength(2)
    expect(log.builds[1].change).toBeNull()
  })

  // Given a drawn cast, then a saved outfit for Anna: same people, same colours, a new look (007 T145)
  // When the stage gets the new cast
  // Then the cast is rebuilt without a walk-in, and Anna's character wears the new item (FR-008)
  test('a new look alone rebuilds the cast, without a walk-in', () => {
    const { living, log } = stage([ANNA, BEN])
    living.setCast([{ ...ANNA, look: '#DC2626|elf-hat' }, BEN], 3)
    expect(log.builds).toHaveLength(2)
    expect(log.builds[1].change).toBeNull()
    expect(living.characters.map((c) => c.wear?.key ?? 'none')).toEqual(['elf-hat', 'none'])
  })

  // Given a drawn stage, then any cast change (a newcomer, a new look, an instant swap)
  // When the cast is rebuilt
  // Then its cast version moves, so a frozen picture holding the old cast is painted again (007 T156)
  test('every cast build moves the cast version; the same cast does not', () => {
    const { living } = stage([ANNA, BEN])
    const first = living.castVersion
    living.setCast([{ ...ANNA }, { ...BEN }], 3)
    expect(living.castVersion).toBe(first)
    living.setCast([{ ...ANNA, look: '#DC2626|elf-hat' }, BEN], 3, true)
    expect(living.castVersion).toBeGreaterThan(first)
    const second = living.castVersion
    living.setCast([ANNA], 4, true)
    expect(living.castVersion).toBeGreaterThan(second)
  })

  test('a leaver is built from the previous cast, kept out of the characters, dropped after the farewell', () => {
    const { living, log } = stage([ANNA, BEN, CHLOE])
    living.setCast([ANNA, CHLOE], 10)
    const ctx = log.builds.at(-1)
    expect(ctx?.leavers.map((p) => p.personId)).toEqual(['p-ben'])
    expect(ctx?.change?.left).toEqual(['p-ben'])
    const [leaver] = log.leavers
    expect(leaver.id).toBe('p-ben')
    // Its place in the old layout.
    expect(leaver.index).toBe(1)
    expect(leaver.root.userData.leaver).toBe(true)
    expect(living.characters.map((c) => c.id)).toEqual(['p-anna', 'p-chloe'])
    expect(living.characters.map((c) => c.index)).toEqual([0, 1])
    living.pose(10 + FAREWELL_S - 0.5)
    expect(leaver.root.visible).toBe(true)
    living.pose(10 + FAREWELL_S + 0.01)
    expect(leaver.root.visible).toBe(false)
    expect(living.animated(20)).toBe(true)
  })

  test('the last leaver keeps the stage alive for its farewell, then the stage is still again', () => {
    const { living, log } = stage([ANNA])
    living.paintStill(() => undefined)
    living.setCast([], 5)
    const ctx = log.builds.at(-1)
    expect(ctx?.cast).toEqual([])
    expect(ctx?.leavers.map((p) => p.personId)).toEqual(['p-anna'])
    expect(living.characters).toEqual([])
    expect(living.animated(5 + FAREWELL_S - 0.1)).toBe(true)
    living.pose(5 + FAREWELL_S - 0.1)
    expect(characterRoots(living.live)).toHaveLength(1)
    expect(living.animated(5 + FAREWELL_S)).toBe(false)
    living.pose(5 + FAREWELL_S)
    expect(characterRoots(living.live)).toHaveLength(0)
    // The accents freeze back into the still picture.
    expect(names(living.still)).toContain('accents')
    expect(living.stillDirty).toBe(true)
  })

  test('instant (reduced motion): no change, no leaver, no farewell', () => {
    const { living, log } = stage([ANNA, BEN])
    living.setCast([BEN], 5, true)
    expect(log.builds.at(-1)?.change).toBeNull()
    expect(log.builds.at(-1)?.leavers).toEqual([])
    living.setCast([], 6, true)
    expect(log.builds).toHaveLength(2)
    expect(living.animated(6)).toBe(false)
  })

  test('a change during a running one chains it, never cuts it', () => {
    const { living, log } = stage([ANNA])
    living.setCast([ANNA, BEN], 1)
    living.setCast([ANNA, BEN, CHLOE], 1.5)
    const change = log.builds.at(-1)?.change
    expect(change?.joined).toEqual(['p-chloe'])
    expect(change?.chained?.joined).toEqual(['p-ben'])
  })

  // T110 (FR-008): the first leaver must not vanish when a second one leaves during its farewell.
  test('a leave during a running farewell keeps the first leaver walking off on its own clock', () => {
    const { living, log } = stage([ANNA, BEN, CHLOE])
    living.setCast([ANNA, CHLOE], 10)
    living.setCast([ANNA], 11)
    const main = log.builds.find((ctx) => ctx.change?.at === 11)
    // The earlier farewell is built again as it was: the cast after it, its own change, Ben leaving.
    const earlier = log.builds.findLast((ctx) => ctx.change?.at === 10)
    expect(main?.leavers.map((p) => p.personId)).toEqual(['p-chloe'])
    expect(earlier?.cast.map((p) => p.personId)).toEqual(['p-anna', 'p-chloe'])
    expect(earlier?.leavers.map((p) => p.personId)).toEqual(['p-ben'])
    expect(earlier?.change?.chained).toBeNull()
    expect(earlier?.root).not.toBe(main?.root)
    expect(living.characters.map((c) => c.id)).toEqual(['p-anna'])
    expect(living.status(11.5)).toEqual({ leavers: 2, walking: 'out', reaction: null })

    living.pose(11.5)
    // Anna, Chloé leaving, Ben leaving; the earlier build's own cast copies are hidden.
    const visibleIds = () => log.made.filter((c) => drawn(c.root, living.live)).map((c) => c.id).sort()
    expect(visibleIds()).toEqual(['p-anna', 'p-ben', 'p-chloe'])
    living.pose(10 + FAREWELL_S + 0.01)
    expect(visibleIds()).toEqual(['p-anna', 'p-chloe'])
    expect(living.status(10 + FAREWELL_S + 0.01)).toEqual({ leavers: 1, walking: 'out', reaction: null })
    living.pose(11 + FAREWELL_S + 0.01)
    expect(visibleIds()).toEqual(['p-anna'])
  })

  // T110 review: the earlier farewell's own cast copies only place its leavers; they are never drawn
  // nor counted in the cast batch (only Anna, Chloé leaving and Ben leaving are).
  test('the cast copies of a chained farewell build stay out of the cast graph and its batch', () => {
    const { living } = stage([ANNA, BEN, CHLOE], {}, true, true)
    living.setCast([ANNA, CHLOE], 10)
    living.setCast([ANNA], 11)
    living.pose(11.5)
    const castRoot = living.live.getObjectByName('cast')!
    expect(characterRoots(castRoot)).toHaveLength(3)
    let parts = 0
    castRoot.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.layers.isEnabled(1) && !(o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.transparent) parts++
    })
    let batch: THREE.BatchedMesh | undefined
    living.live.traverse((o) => {
      if ((o as THREE.BatchedMesh).isBatchedMesh) batch = o as THREE.BatchedMesh
    })
    expect(batch?.instanceCount).toBe(parts)
  })

  // Spec edge case (spec.md, "a person deleted from the People screen while attending"): the stage
  // only sees a smaller cast; the leaver keeps the name and colour it had, even after a second change.
  test('a person gone from the document walks off with the look they had', () => {
    const { living, log } = stage([ANNA, BEN, CHLOE])
    living.setCast([ANNA, CHLOE], 10)
    expect(log.builds.at(-1)?.leavers).toEqual([BEN])
    living.setCast([ANNA], 11)
    expect(log.builds.findLast((ctx) => ctx.change?.at === 10)?.leavers).toEqual([BEN])
    expect(log.builds.findLast((ctx) => ctx.change?.at === 11)?.leavers).toEqual([CHLOE])
    expect(living.status(11.5)).toEqual({ leavers: 2, walking: 'out', reaction: null })
    living.pose(11 + FAREWELL_S + 0.01)
    expect(living.status(11 + FAREWELL_S + 0.01)).toEqual({ leavers: 0, walking: null, reaction: null })
    expect(log.made.filter((c) => drawn(c.root, living.live)).map((c) => c.id)).toEqual(['p-anna'])
    // The ended farewell build is gone from the graph, not only hidden (nothing posed for it any more).
    expect(living.live.getObjectByName('farewell')).toBeUndefined()
  })

  test('a resize during chained farewells rebuilds both; an ended farewell is not built again', () => {
    const { living, log } = stage([ANNA, BEN, CHLOE])
    living.setCast([ANNA, CHLOE], 10)
    living.setCast([ANNA], 11)
    living.pose(11.5)
    log.builds.length = 0
    living.layout({ ...SIZE, width: 900 })
    expect(log.builds.map((ctx) => ctx.change?.at)).toEqual([11, 10])
    living.pose(12.5)
    log.builds.length = 0
    living.layout({ ...SIZE, width: 600 })
    expect(log.builds.map((ctx) => ctx.change?.at)).toEqual([11])
  })
})

describe('pose and clicks', () => {
  test('each pose rests the characters, updates the scene at that time and moves the live accents', () => {
    const { living, log } = stage([ANNA])
    const [anna] = living.characters
    anna.root.position.y = 3
    living.pose(7.25)
    expect(anna.root.position.y).toBe(0)
    expect(log.updates.at(-1)?.time).toBe(7.25)
    expect(log.accentTimes.at(-1)).toBe(7.25)
  })

  test('clicks are kept by person id across a cast change, dropped for leavers, kept 9 s at most', () => {
    const { living, log } = stage([ANNA, BEN])
    expect(living.click('p-anna', 1)).toBe(true)
    expect(living.click('p-ben', 2)).toBe(true)
    expect(living.click('p-nobody', 2)).toBe(false)
    living.setCast([ANNA, CHLOE], 3)
    living.pose(3)
    expect(log.updates.at(-1)?.clicks).toEqual([{ id: 'p-anna', time: 1 }])
    // Not yet happened at that time: not passed.
    living.click('p-chloe', 5)
    living.pose(4)
    expect(log.updates.at(-1)?.clicks).toEqual([{ id: 'p-anna', time: 1 }])
    living.pose(5)
    expect(log.updates.at(-1)?.clicks).toEqual([
      { id: 'p-anna', time: 1 },
      { id: 'p-chloe', time: 5 },
    ])
    living.pose(1 + CLICK_KEEP_S + 0.01)
    expect(log.updates.at(-1)?.clicks).toEqual([{ id: 'p-chloe', time: 5 }])
  })

  test('a leaver cannot be clicked', () => {
    const { living } = stage([ANNA, BEN])
    living.setCast([ANNA], 3)
    expect(living.click('p-ben', 3.5)).toBe(false)
  })
})

describe('still picture (freedecor) and compile (asyncbuild)', () => {
  test('paintStill poses the frozen accents at the still time, paints, then frees the merged decor', () => {
    const { living, log } = stage([])
    const merged = living.still.children[1].children.find((c) => c.name === 'merged-toon') as THREE.Mesh
    const freed = onDispose(merged.geometry)
    const painted: THREE.Object3D[] = []
    living.paintStill((root, camera) => {
      expect(camera).toBe(living.camera)
      expect(freed()).toBe(false)
      painted.push(root)
    })
    expect(painted).toEqual([living.still])
    expect(log.accentTimes).toEqual([STILL_TIME])
    expect(freed()).toBe(true)
    expect(living.stillDirty).toBe(false)
  })

  test('compile asks for the still, live and blit programs and gives up waiting after the cap', async () => {
    vi.useFakeTimers()
    const { living } = stage([ANNA])
    const seen: { object: THREE.Object3D; target: THREE.WebGLRenderTarget | null }[] = []
    let target: THREE.WebGLRenderTarget | null = null
    const compiler: StageCompiler = {
      getRenderTarget: () => target,
      setRenderTarget(next) {
        target = next as THREE.WebGLRenderTarget | null
      },
      compileAsync(object) {
        seen.push({ object, target })
        return new Promise<THREE.Object3D>(() => undefined)
      },
    }
    let done = false
    void living.compile(compiler, new THREE.Scene()).then(() => {
      done = true
    })
    // Still parts compile for a render target (linear output), the rest for the canvas.
    expect(seen.some((s) => s.target !== null)).toBe(true)
    expect(seen.some((s) => s.target === null)).toBe(true)
    expect(target).toBeNull()
    await vi.advanceTimersByTimeAsync(COMPILE_CAP_MS - 1)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
  })

  test('dispose frees the background, the cast instances and the merged decor', () => {
    const { living } = stage([ANNA])
    const sky = living.still.children[0].children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>
    const merged = living.still.children[1].children.find((c) => c.name === 'merged-toon') as THREE.Mesh
    const instances = living.live.getObjectByName('character-instances')?.children[0] as THREE.InstancedMesh
    const freed = [onDispose(sky.material), onDispose(merged.geometry), onDispose(instances)]
    living.dispose()
    expect(freed.map((f) => f())).toEqual([true, true, true])
    expect(living.still.children).toHaveLength(0)
    expect(living.live.children).toHaveLength(0)
  })
})

describe('cast drawing (T106, research R7)', () => {
  function batched(living: ReturnType<typeof createLivingStage>): THREE.BatchedMesh | undefined {
    let found: THREE.BatchedMesh | undefined
    living.live.traverse((o) => {
      if ((o as THREE.BatchedMesh).isBatchedMesh) found = o as THREE.BatchedMesh
    })
    return found
  }

  test('without multi-draw (the default): the 003 instancing of the opaque character parts', () => {
    const { living } = stage([ANNA, BEN])
    expect(names(living.live.getObjectByName('cast-draw')!)).toEqual(['character-instances'])
    expect(batched(living)).toBeUndefined()
  })

  test('with multi-draw: one batch for the cast, the transparent parts instanced', () => {
    const { living } = stage([ANNA, BEN], {}, true, true)
    living.pose(1)
    expect(names(living.live.getObjectByName('cast-draw')!)).toEqual(['cast-batch', 'character-fx-instances'])
    const batch = batched(living)!
    let parts = 0
    living.live.getObjectByName('cast')!.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.layers.isEnabled(1) && !(o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.transparent) parts++
    })
    expect(batch.instanceCount).toBe(parts)
    expect(parts).toBeGreaterThan(2 * 8)
  })

  test('with multi-draw: a cast change rebuilds only the cast batch; a leaver leaves the batch after the farewell', () => {
    const { living, log } = stage([ANNA, BEN], {}, true, true)
    living.pose(1)
    const first = batched(living)!
    const freed = onDispose(first)
    living.setCast([ANNA], 2)
    living.pose(2.5)
    expect(freed()).toBe(true)
    expect(log.backdrops).toHaveLength(1)
    const second = batched(living)!
    expect(second).not.toBe(first)
    const visible = () => {
      let n = 0
      for (let id = 0; id < second.instanceCount; id++) if (second.getVisibleAt(id)) n++
      return n
    }
    const during = visible()
    living.pose(2 + FAREWELL_S + 0.1)
    // Ben's opaque parts are no longer drawn: only the parts still shown (Anna's) are.
    let shownParts = 0
    living.live.getObjectByName('cast')!.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh && o.layers.isEnabled(1) && !(o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.transparent) shownParts++
    })
    expect(visible()).toBeLessThan(during)
    expect(visible()).toBe(shownParts)
  })
})

// 006 T108 (contracts/ui.md, R20): the stage markers mirror what the stage plays now.
describe('status for the markers', () => {
  test('a settled cast: no leaver, no walk, no reaction; a decor-only stage the same', () => {
    expect(stage().living.status(5)).toEqual({ leavers: 0, walking: null, reaction: null })
    expect(stage([ANNA], {}, false).living.status(5)).toEqual({ leavers: 0, walking: null, reaction: null })
  })

  test('a newcomer walks in, a leaver walks out and is counted, both only during the farewell', () => {
    const { living } = stage([ANNA])
    living.setCast([ANNA, BEN], 10)
    expect(living.status(10.5)).toEqual({ leavers: 0, walking: 'in', reaction: null })
    expect(living.status(10 + FAREWELL_S).walking).toBeNull()
    living.setCast([BEN], 20)
    expect(living.status(20.5)).toEqual({ leavers: 1, walking: 'out', reaction: null })
    expect(living.status(20 + FAREWELL_S)).toEqual({ leavers: 0, walking: null, reaction: null })
  })

  test('join and leave at once read as a walk out; reduced motion never walks', () => {
    const { living } = stage([ANNA])
    living.setCast([BEN], 3)
    expect(living.status(3.1)).toEqual({ leavers: 1, walking: 'out', reaction: null })
    living.setCast([BEN, CHLOE], 30, true)
    expect(living.status(30.1)).toEqual({ leavers: 0, walking: null, reaction: null })
  })

  test('the latest click is the reaction until it is CLICK_KEEP_S old; it never comes before the click', () => {
    const { living } = stage([ANNA, BEN])
    living.click(ANNA.personId, 4)
    living.click(BEN.personId, 6)
    expect(living.status(3.9).reaction).toBeNull()
    expect(living.status(5).reaction).toBe(ANNA.personId)
    expect(living.status(7).reaction).toBe(BEN.personId)
    expect(living.status(6 + CLICK_KEEP_S + 0.1).reaction).toBeNull()
  })
})

// 007 T144 (research R9, R12-R16): the stage dresses every drawn character after the scene's update.
describe('outfits (dress pass)', () => {
  const TOTEM: ResolvedOutfit = { shirt: '#16A34A', item: 'totem', skin: null, hair: null }
  const RING: ResolvedOutfit = { shirt: '#16A34A', item: 'flamingo-ring', skin: null, hair: null }

  function roles(c: Character): string[] {
    return (c.wear?.copies ?? []).filter(({ node }) => drawn(node, c.root)).map(({ role }) => role)
  }

  // Given a scene that marks both hands busy on odd seconds only
  // When the stage poses an odd, then an even second
  // Then the totem is in its socket, then back in the left hand: dress ran after the update
  test('the item follows the busy hands the scene just set', () => {
    const { living } = stage([ANNA, BEN], { outfit: TOTEM, onUpdate: (built, time) => built.forEach((c) => Math.floor(time) % 2 === 1 && c.busyHands()) })
    living.pose(1)
    expect(living.characters.map(roles)).toEqual([['socket'], ['socket']])
    living.pose(2)
    expect(living.characters.map(roles)).toEqual([['L'], ['L']])
  })

  // Given a leaver walking off during its farewell
  // When the scene marks its hands busy
  // Then the leaver is dressed too
  test('leavers are dressed', () => {
    const { living, log } = stage([ANNA, BEN], { outfit: TOTEM, onUpdate: (built) => built.forEach((c) => c.busyHands()) })
    living.setCast([ANNA], 2)
    living.pose(2.5)
    expect(log.leavers).toHaveLength(1)
    expect(roles(log.leavers[0])).toEqual(['socket'])
  })

  // Given ring wearers lying down
  // When the stage poses them
  // Then the ring's world matrix is level: dress ran before the instances were synced
  test('dressed matrices are current when the stage syncs its draw', () => {
    const { living } = stage([ANNA], { outfit: RING, onUpdate: (built) => built.forEach((c) => c.lieDown()) }, true, true)
    living.pose(1)
    const ring = living.characters[0].wear!.copies[0].node
    expect(new THREE.Vector3(0, 1, 0).transformDirection(ring.matrixWorld).y).toBeGreaterThan(0.99)
  })

  // Given a stage with water and a swimmer chest-deep in it
  // When the stage poses it
  // Then its ring floats on the surface
  test('a stage with water floats the ring', () => {
    const { living } = stage([ANNA], { water: true, outfit: RING, onUpdate: (built) => built.forEach((c) => (c.root.position.y = -0.5)) })
    living.pose(1)
    expect(living.characters[0].wear!.copies[0].node.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(WATER_Y, 3)
  })

  // Given a stage drawn as a frozen picture (reduced motion, governor still: the renderer's pose(t, true))
  // When it is posed at two times
  // Then the items stand in their neutral pose (FR-010, picker edge case), while live frames move them (T167)
  test('a frozen picture dresses the items in their neutral pose', () => {
    const { scenario } = fakeScenario({ outfit: { shirt: '#16A34A', item: 'elf-hat', skin: null, hair: null } })
    const living = createLivingStage({ scenario, seed: 'fest-1', ambiance: 'during', castHere: true, cast: [ANNA] })
    living.layout(SIZE)
    const tip = () => living.characters[0].root.getObjectByName('outfit-elf-hat-tip')!.rotation.z
    living.pose(1)
    const live = tip()
    living.pose(1.7)
    expect(tip()).not.toBe(live)
    living.pose(1, true)
    expect(tip()).toBeCloseTo(0, 9)
    living.pose(1.7, true)
    expect(tip()).toBeCloseTo(0, 9)
  })

  // Given a stage "during", then the same stage "after"
  // When its characters are made
  // Then only "after" asks for glowing items (LED ears, bracelets: FR-010)
  test('the "after" ambiance makes the items glow', () => {
    const made = vi.mocked(characters.createCharacter)
    made.mockClear()
    const { living } = stage([ANNA])
    expect(made.mock.calls.map((call) => call[3])).toEqual([false])
    made.mockClear()
    living.setAmbiance('after')
    expect(made.mock.calls.length).toBeGreaterThan(0)
    expect(made.mock.calls.every((call) => call[3] === true)).toBe(true)
  })
})
