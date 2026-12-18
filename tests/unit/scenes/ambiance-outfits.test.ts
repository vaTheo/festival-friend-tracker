import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import type { Ambiance } from '@/domain/ambiance'
import type { TimedClick } from '@/domain/motion'
import type { ItemKey, ResolvedOutfit } from '@/domain/outfit'
import { PERSON_COLORS } from '@/domain/palette'
import { castMember, type CastMember } from '@/domain/scene-people'
import type { SceneKey } from '@/domain/scene-pick'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { BEFORE_LOOP, ONE_HAND_ACTS, SETTLED, TOPPLE_S } from '@/features/scenes/engine/ambiance-acts'
import { ambianceStage } from '@/features/scenes/engine/ambiances'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter } from '@/features/scenes/engine/characters'
import { G, mesh, stretch, toon } from '@/features/scenes/engine/materials'
import { dress } from '@/features/scenes/engine/dress'
import { flat } from '@/features/scenes/engine/prop-materials'
import { STILL_TIME, type Bounds, type Character, type Scenario, type ScenarioContext, type Side } from '@/features/scenes/engine/scenario'
import { camp } from '@/features/scenes/scenarios/camp'
import { danceCircle } from '@/features/scenes/scenarios/dance-circle'
import { games } from '@/features/scenes/scenarios/games'
import { livingFestival } from '@/features/scenes/scenarios/living-festival'
import { parade } from '@/features/scenes/scenarios/parade'
import { spinJam } from '@/features/scenes/scenarios/spin-jam'
import { swim } from '@/features/scenes/scenarios/swim'
import sceneBook from '../../../specs/006-living-scenes/scenes.md?raw'
import { overBars } from './outfit-checks'
import { hiddenParts, MAX_COVERED_ITEMS } from './sleep-visibility'

// 007 T155 (plan.md "Hand rule per scene", research R12, R13, R16): the shared "before" and "after"
// acts wear the outfits. Hammering the tent pegs uses one hand, so a one-hand item moves to the other
// and a two-hand item is set aside; the topple and the sleep pile set long items aside by the
// engine's posture rule (a cup stays in the hand); the chat by the tents is a quiet moment (chai sip).

const SCENES: Record<SceneKey, Scenario> = { 'dance-circle': danceCircle, camp, games, 'living-festival': livingFestival, parade, 'spin-jam': spinJam, swim }
const KEYS = Object.keys(SCENES) as SceneKey[]
const SHIRT = '#16A34A'
/** Tallest and widest items (R28), worn in turn along the cast. */
const TALL: readonly ItemKey[] = ['elf-hat', 'alien-antennae', 'mushroom-hat', 'totem', 'didgeridoo', 'wings', 'flamingo-ring', 'star-beanie']

const HEIGHT = { height: 150, freeHeight: 95 }
const SIZES: Record<'tiny' | 'narrow' | 'twoPhone' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  twoPhone: { width: 180, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  card: { width: 343, height: 220, freeHeight: 160 },
}

const wearing = (item: ItemKey) => (): ResolvedOutfit => ({ shirt: SHIRT, item, skin: null, hair: null })
const inTurn = (personId: string): ResolvedOutfit => ({ shirt: SHIRT, item: TALL[Number(personId.slice(1)) % TALL.length], skin: null, hair: null })

function castOf(n: number): CastMember[] {
  return Array.from({ length: n }, (_, i) => castMember({ id: `p${i}`, color: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

interface Direct {
  bounds: Bounds
  camera: THREE.Camera
  characters: readonly Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

/** The ambiance act of `key` as a living stage builds it (no backdrop), each frame ending with the outfit pass. */
function direct(key: SceneKey, ambiance: Ambiance, n: number, size: StageSize, outfitOf: (personId: string) => ResolvedOutfit): Direct {
  const scenario = SCENES[key]
  const background = createBackground(new THREE.Group(), scenario.background.kind, scenario.background.sky)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  background.camera.updateMatrixWorld()
  const cast = castOf(n)
  const root = new THREE.Group()
  const made: Character[] = []
  const ctx: ScenarioContext = {
    key,
    seed: 'fest-1',
    bounds,
    ambiance,
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`${key}:fest-1:${label}`)),
    toon,
    flat,
    G,
    mesh,
    stretch,
    stillTime: STILL_TIME,
    cast,
    leavers: [],
    change: null,
    root,
    makeCharacter(person, options = {}) {
      const c = createCharacter(person, cast.indexOf(person), { ...options, outfit: outfitOf(person.personId) })
      made.push(c)
      root.add(c.root)
      return c
    },
  }
  const stage = ambianceStage(ctx, scenario.ambianceSpots(bounds))
  return {
    bounds,
    camera: background.camera,
    characters: stage.characters,
    pose(time, clicks = []) {
      for (const c of made) c.rest()
      stage.update(
        time,
        clicks.filter((c) => c.time <= time),
      )
      root.updateMatrixWorld(true)
      for (const c of made) dress(c, { time, bounds, water: false })
    },
  }
}

function drawn(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (!n.visible) return false
  return true
}

/** Roles of the item copies drawn this frame ('L', 'R', 'socket', 'play', 'worn'). */
function roles(c: Character): string[] {
  return (c.wear?.copies ?? []).filter((k) => drawn(k.node)).map((k) => k.role)
}

const held = (c: Character) => roles(c).filter((r): r is Side => r === 'L' || r === 'R')

/** The side the scene marked busy alone, or null (none or both). */
function oneBusy(c: Character): Side | null {
  return c.dressing.L !== c.dressing.R ? (c.dressing.L ? 'L' : 'R') : null
}

describe('before: hammering the pegs uses one hand', () => {
  // Given two friends before the festival, both wearing a chai cup, then both a totem
  // When posed every 1/20 s over a whole loop
  // Then some frames mark exactly one hand busy (the hammering arm, the one raised) and the item is
  // then in the other hand; no frame marks both hands busy
  test.each(['chai', 'totem'] as const)('a one-hand %s moves to the free hand', (item) => {
    const d = direct('camp', 'before', 2, SIZES.medium, wearing(item))
    let hammering = 0
    const found: string[] = []
    for (let t = 0; t < BEFORE_LOOP; t += 0.05) {
      d.pose(t)
      for (const c of d.characters) {
        if (c.dressing.L && c.dressing.R) found.push(`t=${t.toFixed(2)} ${c.id} both hands busy`)
        const side = oneBusy(c)
        if (!side) continue
        hammering++
        const other: Side = side === 'L' ? 'R' : 'L'
        const raised = Math.abs((side === 'L' ? c.armL : c.armR).rotation.z) > Math.abs((other === 'L' ? c.armL : c.armR).rotation.z)
        if (!raised) found.push(`t=${t.toFixed(2)} ${c.id} busy ${side} is not the raised arm`)
        if (c.root.rotation.x > -0.5 && held(c).join() !== other) found.push(`t=${t.toFixed(2)} ${c.id} ${item} in ${held(c).join() || roles(c).join()}, not ${other}`)
      }
    }
    expect(hammering).toBeGreaterThan(20)
    expect(found.slice(0, 6)).toEqual([])
  })

  // Given four friends before the festival wearing a poi
  // When posed every 1/20 s over a whole loop
  // Then while one hand hammers the poi hangs on the hip, and outside it the poi is in both hands
  test('a two-hand poi is set aside while hammering, back in the hands after', () => {
    const d = direct('games', 'before', 4, SIZES.medium, wearing('poi'))
    let aside = 0
    let back = 0
    const found: string[] = []
    for (let t = 0; t < BEFORE_LOOP; t += 0.05) {
      d.pose(t)
      for (const c of d.characters) {
        if (!c.root.visible) continue
        if (oneBusy(c)) {
          aside++
          if (held(c).length > 0 || !roles(c).includes('socket')) found.push(`t=${t.toFixed(2)} ${c.id} poi ${roles(c).join()}`)
        } else if (held(c).length === 2) back++
      }
    }
    expect(aside).toBeGreaterThan(20)
    expect(back).toBeGreaterThan(20)
    expect(found.slice(0, 6)).toEqual([])
  })
})

describe('before: the chat is a quiet moment', () => {
  // Given four friends wearing a chai cup before the festival
  // When posed while they sit and chat by the pitched tents
  // Then each plays the quiet moment: the cup in the hand, raised to the lips now and then
  test('chai is sipped in the chat', () => {
    const d = direct('dance-circle', 'before', 4, SIZES.medium, wearing('chai'))
    const sipped = new Set<string>()
    for (let t = SETTLED.from + 3; t < SETTLED.to - 1; t += 0.1) {
      d.pose(t)
      for (const c of d.characters) {
        expect(c.dressing.moment, `${c.id} at ${t.toFixed(1)}`).toBe('quiet')
        expect(held(c)).toHaveLength(1)
        if ((held(c)[0] === 'L' ? c.armL : c.armR).rotation.x < -1.5) sipped.add(c.id)
      }
    }
    expect([...sipped].sort()).toEqual(['p0', 'p1', 'p2', 'p3'])
  })

  // Given four chai drinkers in the chat and a click on the second
  // When its backpack has toppled it
  // Then it does not sip while toppled (the others go on), and sips again once back up
  test('a toppled friend does not sip', () => {
    const d = direct('dance-circle', 'before', 4, SIZES.medium, wearing('chai'))
    const at = SETTLED.from + 4
    const clicks = [{ id: 'p1', time: at }]
    d.pose(at + 0.9, clicks)
    expect(d.characters.map((c) => c.dressing.moment)).toEqual(['quiet', null, 'quiet', 'quiet'])
    d.pose(at + TOPPLE_S + 0.5, clicks)
    expect(d.characters[1].dressing.moment).toBe('quiet')
  })

  // Given the same chat with a totem, then with nothing in the hands
  // When posed
  // Then no item moment plays: only the chai has a quiet move
  test.each(['totem', 'elf-hat'] as const)('no quiet moment with %s', (item) => {
    const d = direct('dance-circle', 'before', 4, SIZES.medium, wearing(item))
    d.pose(SETTLED.from + 5)
    for (const c of d.characters) expect(c.dressing.moment).toBeNull()
  })
})

describe('topple and sleep pile: the posture rule', () => {
  // Given a settled friend before the festival wearing a long item, then a cup, and a click on it
  // When the backpack's weight has toppled it onto its back
  // Then the long item is off the hands and hidden on its back; the cup stays in a hand
  test.each([
    ['totem', 0],
    ['didgeridoo', 0],
    ['chai', 1],
  ] as const)('topple with %s', (item, inHand) => {
    const d = direct('games', 'before', 4, SIZES.medium, wearing(item))
    const at = SETTLED.from + 2
    const clicks = [{ id: 'p1', time: at }]
    d.pose(at + 0.9, clicks)
    const c = d.characters[1]
    expect(c.root.rotation.x).toBeLessThan(-0.8)
    expect(held(c)).toHaveLength(inHand)
    expect(roles(c).includes('socket')).toBe(false)
    d.pose(at + TOPPLE_S + 0.5, clicks)
    expect(held(c).length).toBeGreaterThan(0)
  })

  // Given six friends after the festival wearing each item in turn: the first four lie (spoons and one
  // on the legs), the last two doze sitting (013)
  // When posed
  // Then long items are neither held nor slung (face up), the unicorn backpack hides, wings fold flat
  // under the sleeper, a sitter's cup stays in a hand
  test('sleep pile', () => {
    const items: ItemKey[] = ['totem', 'didgeridoo', 'unicorn-backpack', 'wings', 'chai', 'chai']
    const d = direct('parade', 'after', items.length, SIZES.medium, (id) => ({ shirt: SHIRT, item: items[Number(id.slice(1))], skin: null, hair: null }))
    d.pose(4.2)
    const [totem, didge, unicorn, wings, chai] = d.characters
    for (const c of [totem, didge]) expect(roles(c)).toEqual([])
    expect(roles(unicorn)).toEqual([])
    expect(wings.wear!.copies[0].node.scale.x).toBeCloseTo(0.35)
    expect(held(chai)).toHaveLength(1)
  })
})

describe('sleep pile: outfits never hide a face', () => {
  // Given sleepers wearing the tallest items in turn (hats, antennae, wings, totem), in every scene:
  // 5 on the phone's one-day cell, 5 and 8 on a two-day phone stage and three days wide
  // When posed
  // Then no item or body of a neighbour hides a sleeper's face (013)
  test.each(KEYS)('%s', (key) => {
    const found: string[] = []
    for (const [name, counts] of [
      ['tiny', [5]],
      ['twoPhone', [5, 8]],
      ['medium', [5, 8]],
    ] as const) {
      // The lagoon's short bank holds 6 on a two-day phone stage (owner: past that, faces may overlap).
      for (const n of counts.filter((k) => !(key === 'swim' && name === 'twoPhone' && k > 6))) {
        const d = direct(key, 'after', n, SIZES[name], inTurn)
        for (const t of [1, 4.2]) {
          d.pose(t)
          found.push(...hiddenParts(d.characters, d.camera, `${name} n=${n} t=${t}`, MAX_COVERED_ITEMS))
        }
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('the tallest items before and after', () => {
  // Given 1, 5 and 8 friends wearing the tallest items in turn, in every scene at every stage size
  // When posed every half second over a loop, with a topple or a yawn click
  // Then nothing drawn rises into the festival bars
  test.each(KEYS)('%s', (key) => {
    const found: string[] = []
    for (const ambiance of ['before', 'after'] as const) {
      const end = ambiance === 'before' ? BEFORE_LOOP : 12
      for (const [name, size] of Object.entries(SIZES)) {
        for (const n of [1, 5, 8]) {
          const d = direct(key, ambiance, n, size, inTurn)
          const clicks = [{ id: 'p0', time: SETTLED.from + 1 }, { id: `p${n - 1}`, time: 4 }]
          for (let t = 0; t < end; t += 0.5) {
            d.pose(t, clicks)
            for (const c of d.characters) if (c.root.visible) found.push(...overBars(c, d.bounds, `${ambiance} ${name} n=${n} t=${t} ${c.id}`))
          }
        }
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('scene book', () => {
  // Given the "Before and after" outfit lines of the scene book
  // When its act list is read
  // Then it is the list the code declares (FR-020: the shared rule cannot drift)
  test('scenes.md lists the acts the code declares', () => {
    const line = /^ {2}- \*\*One-hand acts\*\*[^:]*: (.+)\.$/m.exec(sceneBook)
    expect(line, 'a "  - **One-hand acts** …: a, b." line').not.toBeNull()
    expect(
      line![1]
        .split(',')
        .map((s) => s.trim().replace(/`/g, ''))
        .sort(),
    ).toEqual([...ONE_HAND_ACTS].sort())
  })
})
