import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import type { ItemKey } from '@/domain/outfit'
import type { Character } from '@/features/scenes/engine/scenario'
import { HAND_ACTS } from '@/features/scenes/scenarios/parade'
import { direct, LOOP, outfitProblems, problems } from './parade-harness'
import { castOf, joining, leaving, SIZES, type Direct } from './scene-harness'

// 007 T153 (plan "Hand rule per scene", research R12, R13, R28): La parade wears the outfits. The
// cymbals sit in grips (the engine sees them); the scene declares the baton thrower's right hand and
// each carrier's pole hand; the belly drum takes the waist. Sweeps with the tallest items and one pass
// per hand item check the bars, the stage sides and that no hand item shows in a busy hand.

const SCENE = Object.values(import.meta.glob<string>('/src/features/scenes/scenarios/parade/SCENE.md', { query: '?raw', import: 'default', eager: true }))[0]

/** The tallest or widest items (R28), and the four hand items. */
const TALL: readonly ItemKey[] = ['elf-hat', 'alien-antennae', 'mushroom-hat', 'totem', 'didgeridoo', 'wings', 'flamingo-ring', 'star-beanie']
const HAND: readonly ItemKey[] = ['totem', 'poi', 'chai', 'didgeridoo']
const SIZE_NAMES = Object.keys(SIZES) as (keyof typeof SIZES)[]

const dressed = (n: number, item: ItemKey, size = SIZES.medium) => direct(castOf(n), size, null, [], item)

/** Roles of the item copies drawn this frame. */
function shownCopies(c: Character): string[] {
  return (c.wear?.copies ?? []).filter(({ node }) => drawnUp(node)).map(({ role }) => role)
}

function drawnUp(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (!n.visible) return false
  return true
}

function sweep(d: Direct, from: number, to: number, step: number, tag: string, clicks: { id: string; time: number }[] = []): string[] {
  const found: string[] = []
  for (let t = from; t < to; t += step) {
    d.pose(t, clicks)
    found.push(...problems(d, t, tag, false), ...outfitProblems(d, t, tag))
  }
  return found
}

describe('busy-hand acts', () => {
  // Given the scene's exported list of acts that take a hand and the "Outfit items" paragraph of SCENE.md
  // When both are read
  // Then they list the same acts in the same order (FR-020: the description cannot drift from the code)
  test('the exported list matches SCENE.md', () => {
    const line = SCENE.split('\n').find((l) => l.startsWith('Busy hands:'))
    expect(line).toBeDefined()
    expect([...(line ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1])).toEqual([...HAND_ACTS])
  })
})

describe('hand rules', () => {
  // Given two people, both with poi (a two-hand item)
  // When the duo marches, throws, misses and bows over a whole gag loop
  // Then the thrower's poi stay clipped at its hip (its right hand is the baton hand, even with the
  // baton in the air) and the drummer's too (a cymbal in each hand)
  test('duo: poi set aside for the drummer and the baton thrower', () => {
    const d = dressed(2, 'poi')
    for (let t = 0; t < 9; t += 0.25) {
      d.pose(t)
      expect(shownCopies(d.characters[0]), `drummer t=${t}`).toEqual(['socket'])
      expect(shownCopies(d.characters[1]), `thrower t=${t}`).toEqual(['socket'])
    }
  })

  // Given two people, the thrower with a totem (a one-hand item)
  // When the duo runs its gag
  // Then the totem is in the thrower's left hand, never with the baton
  test('duo: a totem goes to the thrower\'s free left hand', () => {
    const d = dressed(2, 'totem')
    for (let t = 0; t < 9; t += 0.5) {
      d.pose(t)
      expect(shownCopies(d.characters[1]), `t=${t}`).toEqual(['L'])
    }
  })

  // Given four dragon carriers with a totem each
  // When the dragon walks (t = 6, no bite, no trip)
  // Then each totem is in its carrier's free hand: right for the even poles (pole in the left hand), left for the odd
  test('dragon: the totem goes to the hand without the pole', () => {
    const d = dressed(4, 'totem')
    d.pose(6)
    expect(d.characters.map(shownCopies)).toEqual([['R'], ['L'], ['R'], ['L']])
  })

  // Given four dragon carriers with poi
  // When the dragon walks a whole lap (snack included)
  // Then every pair of poi stays at the hip: one hand is always on the pole
  test('dragon: poi set aside on every carrier', () => {
    const d = dressed(4, 'poi')
    for (let t = 0; t < 14; t += 0.5) {
      d.pose(t)
      d.characters.forEach((c, i) => expect(shownCopies(c), `#${i} t=${t}`).toEqual(['socket']))
    }
  })

  // Given the one-person band wearing the flamingo ring
  // When it marches with its belly drum, then the drum falls off and rolls away after a click
  // Then the drum takes the waist (the ring hides), and the ring shows again while the drum rolls
  test('alone: the belly drum takes the place of the flamingo ring', () => {
    const d = dressed(1, 'flamingo-ring')
    const [c] = d.characters
    d.pose(1)
    expect(shownCopies(c)).toEqual([])
    const clicks = [{ id: 'p0', time: 2 }]
    d.pose(3, clicks)
    expect(shownCopies(c)).toEqual(['worn'])
  })
})

describe('outfit sweep: the tallest items', () => {
  // Given 1, 2, 5, 8, 12 and 15 people all wearing one of the tallest or widest items, on every stage size
  // When posed every quarter second over a whole loop
  // Then everything drawn (items included) stays under the bars, every item inside the stage sides,
  // and no hand item shows in a busy hand
  test.each(TALL.flatMap((item) => SIZE_NAMES.map((name) => [item, name] as const)))('%s, %s', (item, name) => {
    const found: string[] = []
    for (const n of [1, 2, 5, 8, 12, 15]) found.push(...sweep(direct(castOf(n), SIZES[name], null, [], item), 0, LOOP, 0.25, `${name} n=${n}`))
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('outfit sweep: hand items through clicks, joins and leaves', () => {
  // Given everyone with one hand item, on narrow, medium and wide stages
  // When clicks land on each act (drum chase, bow and crash, a trip), the thrower or the drummer
  // leaves the duo, a third person joins the duo and a carrier leaves the dragon
  // Then no hand item shows in a busy hand, nothing rises into the bars, items stay inside the stage
  test.each(HAND.flatMap((item) => (['narrow', 'medium', 'wide'] as const).map((name) => [item, name] as const)))('%s, %s', (item, name) => {
    const found: string[] = []
    const size = SIZES[name]
    for (const [n, k] of [[1, 0], [2, 0], [2, 1], [4, 2]] as const) {
      found.push(...sweep(direct(castOf(n), size, null, [], item), 2.9, 9, 0.1, `${name} n=${n} click #${k}`, [{ id: `p${k}`, time: 3 }]))
    }
    for (const [n, k] of [[1, 1], [1, 0], [3, 1]] as const) {
      const l = leaving(n, k, 4)
      found.push(...sweep(direct(l.cast, size, l.change, l.previous, item), 3.9, 7, 0.1, `${name} ${n + 1}->${n} leaver #${k}`))
    }
    const j = joining(3, 4)
    found.push(...sweep(direct(j.cast, size, j.change, j.previous, item), 3.9, 7, 0.1, `${name} 2->3`))
    expect(found.slice(0, 8)).toEqual([])
  })
})
