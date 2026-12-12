import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import type { TimedClick } from '@/domain/motion'
import type { ItemKey } from '@/domain/outfit'
import { SIDE_MARGIN } from '@/features/scenes/engine/bounds'
import type { ItemCopy } from '@/features/scenes/engine/outfits'
import type { Bounds, Character, Side } from '@/features/scenes/engine/scenario'
import { BUSY_HAND_ACTS } from '@/features/scenes/scenarios/games/acts'
import sceneMd from '@/features/scenes/scenarios/games/SCENE.md?raw'
import { layout } from '@/features/scenes/scenarios/games/layout'
import { castOf, direct, LOOP, shown, SIZES, type Direct, type Wearing } from './games-harness'
import { overBars } from './outfit-checks'

// 007 T151 (FR-009, FR-011, FR-020, research R12, R28): La récré wears the outfits. A hand item is set
// aside while that hand holds the frisbee, a limbo pole end or the ribbon, and while the soleil caller
// covers its eyes; tall items stay under the bars. The busy hands are read from the drawn props, not
// from what the scene declared, so an act the scene forgets to declare fails here.

const HAND_ITEMS: readonly ItemKey[] = ['totem', 'poi', 'chai', 'didgeridoo']
/** The tallest or widest items (R28), worn one per person in turn. */
const TALL: readonly ItemKey[] = ['elf-hat', 'alien-antennae', 'mushroom-hat', 'totem', 'didgeridoo', 'wings', 'flamingo-ring']
/** A prop this close to a hand (world units) is in that hand. */
const NEAR = 0.06
/** Long hand items, tilted by the engine under the ceiling (R15). */
const LONG: readonly ItemKey[] = ['totem', 'didgeridoo']

const all =
  (item: ItemKey): Wearing =>
  () =>
    item
const inTurn: Wearing = (i) => TALL[i % TALL.length]

const v = new THREE.Vector3()
const w = new THREE.Vector3()
const box = new THREE.Box3()
const body = new THREE.Box3()

/** Visible all the way up: hidden copies and copies under a hidden character are not drawn. */
function drawn(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (!n.visible) return false
  return true
}

/** Points where a scene prop is held this frame: the frisbee, both limbo pole grips, the ribbon's root. */
function propGrips(d: Direct): THREE.Vector3[] {
  const points: THREE.Vector3[] = []
  for (const disc of shown(d, 'prop-frisbee')) points.push(disc.position.clone())
  for (const pole of shown(d, 'games-pole')) {
    // The pole runs 0.12 past each holder's hand (props.ts): its grips are that far in from its ends.
    const half = pole.scale.y / 2 - 0.12
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(pole.quaternion)
    points.push(pole.position.clone().addScaledVector(axis, half), pole.position.clone().addScaledVector(axis, -half))
  }
  for (const ribbon of shown(d, 'games-ribbon')) {
    if (!(ribbon instanceof THREE.Mesh)) continue
    const pos = ribbon.geometry.getAttribute('position')
    points.push(new THREE.Vector3().fromBufferAttribute(pos, 0).add(w.fromBufferAttribute(pos, 1)).multiplyScalar(0.5))
  }
  return points
}

/** A hand over the face: in front of the head, at eye height (the soleil caller counting). */
function atFace(c: Character, side: Side): boolean {
  const p = c.head.worldToLocal(c.handWorld(side, v))
  return Math.abs(p.x) < 0.15 && p.y > -0.18 && p.y < 0.15 && p.z > 0.05
}

/**
 * Hands holding something this frame, read from the drawn scene: a hand over the face, or the hand
 * nearest a prop grip (a friend walking past a holder can bring its own hand as close).
 */
function busyHands(d: Direct): Map<Character, Record<Side, boolean>> {
  const busy = new Map(d.characters.map((c) => [c, { L: atFace(c, 'L'), R: atFace(c, 'R') }]))
  for (const p of propGrips(d)) {
    let best: { c: Character; side: Side; at: number } | null = null
    for (const c of d.characters) {
      if (!c.root.visible) continue
      for (const side of ['L', 'R'] as const) {
        const at = p.distanceTo(c.handWorld(side, v))
        if (at < NEAR && (!best || at < best.at)) best = { c, side, at }
      }
    }
    if (best) busy.get(best.c)![best.side] = true
  }
  return busy
}

/** Box of what is drawn for `c` apart from its outfit item (the scene's own pose). */
function bodyBox(c: Character, out: THREE.Box3): THREE.Box3 {
  out.makeEmpty()
  const item = new Set<THREE.Object3D>((c.wear?.copies ?? []).map((k) => k.node))
  c.root.traverseVisible((n) => {
    for (let a: THREE.Object3D | null = n; a; a = a.parent) if (item.has(a)) return
    if (n instanceof THREE.Mesh) out.expandByObject(n)
  })
  return out
}

const isHeld = (k: ItemCopy) => k.role === 'L' || k.role === 'R'

/**
 * 007 R28: no visible hand item in a busy hand, a two-hand item set aside as soon as one hand is busy,
 * and no item past the stage's side edges while its wearer's own pose stays inside them. A long item
 * held in a hand is left out of the side check: the engine tilts it outwards under the ceiling (R15).
 */
function outfitProblems(d: Direct, time: number, tag: string): string[] {
  const found: string[] = []
  const b = d.bounds
  const busyOf = busyHands(d)
  d.characters.forEach((c, i) => {
    const worn = c.wear
    if (!worn || !c.root.visible) return
    const at = `${tag} t=${time.toFixed(2)} #${i} ${worn.key}`
    const busy = busyOf.get(c)!
    const held = worn.copies.filter((k) => isHeld(k) && drawn(k.node))
    for (const k of held) if (busy[k.role as Side]) found.push(`${at} held in busy hand ${k.role}`)
    if (worn.hands === 2 && held.length > 0 && (busy.L || busy.R)) found.push(`${at} two-hand item held with a busy hand`)
    const { x } = c.root.position
    if (x < b.left || x > b.right) return
    for (const k of worn.copies) {
      if (!drawn(k.node) || (isHeld(k) && LONG.includes(worn.key))) continue
      box.setFromObject(k.node)
      if (box.min.x >= b.left - SIDE_MARGIN && box.max.x <= b.right + SIDE_MARGIN) continue
      bodyBox(c, body)
      if (body.min.x >= b.left - SIDE_MARGIN && body.max.x <= b.right + SIDE_MARGIN) found.push(`${at} off stage [${box.min.x.toFixed(2)}, ${box.max.x.toFixed(2)}]`)
    }
  })
  return found
}

/**
 * The bars band (SC-005): the shared head-depth check for the character, and a held long item at its
 * own depth, where the engine fits it (R15): held towards the camera, it stands where the band is higher.
 */
function barProblems(c: Character, b: Bounds, tag: string): string[] {
  const long = c.wear && LONG.includes(c.wear.key) ? c.wear.copies.filter((k) => isHeld(k) && k.node.visible) : []
  for (const k of long) k.node.visible = false
  const found = overBars(c, b, tag)
  for (const k of long) {
    k.node.visible = true
    if (!drawn(k.node)) continue
    const top = box.setFromObject(k.node, true).max.y
    const ceiling = b.ceiling(k.node.getWorldPosition(w).z)
    if (top > ceiling + 0.02) found.push(`${tag} held ${c.wear?.key} top ${top.toFixed(2)} over ${ceiling.toFixed(2)}`)
  }
  return found
}

function sweep(d: Direct, from: number, to: number, step: number, tag: string, clicks: readonly TimedClick[] = []): string[] {
  const found: string[] = []
  for (let t = from; t < to; t += step) {
    d.pose(t, clicks)
    found.push(...outfitProblems(d, t, tag))
    d.characters.forEach((c, i) => found.push(...barProblems(c, d.bounds, `${tag} t=${t.toFixed(2)} #${i}`)))
  }
  return found
}

const SIZE_NAMES = Object.keys(SIZES) as (keyof typeof SIZES)[]
/** Clicks alone, at two, in the tag chase and in the big game (the frisbee and the pole drop and come back). */
const CLICKS: readonly (readonly [number, readonly TimedClick[]])[] = [
  [1, [{ id: 'p0', time: 4 }]],
  [2, [{ id: 'p1', time: 3.7 }, { id: 'p0', time: 14.0 }]],
  [4, [{ id: 'p1', time: 2 }]],
  [8, [{ id: 'p3', time: 6 }, { id: 'p4', time: 23 }]],
]

/** Loop to cover for n people: the big games are long, the small ones loop in under 24 s. */
const loopOf = (n: number) => (n >= 6 ? LOOP : 24)

describe('hand items in the acts (FR-011)', () => {
  // Given two friends with a chai cup at frisbee
  // When the thrower holds the frisbee in its throwing hand
  // Then the cup is in its other hand, never in the frisbee's hand
  test('frisbee: the cup moves to the free hand', () => {
    const d = direct(castOf(2), SIZES.medium, null, [], all('chai'))
    d.pose(0.2)
    const [thrower] = d.characters
    const disc = shown(d, 'prop-frisbee')[0].position
    const side: Side = disc.distanceTo(thrower.handWorld('L', v)) < NEAR ? 'L' : 'R'
    const cup = thrower.wear?.copies.filter((k) => k.role !== 'socket' && drawn(k.node)).map((k) => k.role)
    expect(cup).toEqual([side === 'L' ? 'R' : 'L'])
  })

  // Given eight friends with a totem at "1, 2, 3, soleil"
  // When the caller counts, its hands over its eyes
  // Then its totem is set aside on its back, and back in a hand once it turned round
  test('soleil caller: hands over the eyes set the totem aside', () => {
    const d = direct(castOf(8), SIZES.medium, null, [], all('totem'))
    const L = layout(d.bounds)
    d.pose(1)
    const caller = d.characters.find((c) => Math.abs(c.root.position.x - L.callTree.x) < 0.05 && c.root.position.z < -0.8) as Character
    const roles = () => caller.wear?.copies.filter((k) => drawn(k.node)).map((k) => k.role)
    expect(roles()).toEqual(['socket'])
    d.pose(2.6)
    expect(roles()).not.toContain('socket')
  })

  // Given one friend alone with poi
  // When it spins the ribbon in its right hand
  // Then the poi (two hands) are clipped at its hip
  test('ribbon: two-hand poi go to the hip', () => {
    const d = direct(castOf(1), SIZES.medium, null, [], all('poi'))
    d.pose(7)
    expect(shown(d, 'games-ribbon')).toHaveLength(1)
    expect(d.characters[0].wear?.copies.filter((k) => drawn(k.node)).map((k) => k.role)).toEqual(['socket'])
  })

  // Given each hand item worn by everyone, 1, 2, 4 and 8 people on every stage size
  // When posed every quarter second over a whole loop
  // Then no hand item is in a hand that holds a prop or covers the eyes, and none leaves the stage
  test.each(HAND_ITEMS.flatMap((item) => SIZE_NAMES.map((name) => [item, name] as const)))('%s worn by everyone, every game, %s', (item, name) => {
    const found: string[] = []
    for (const n of [1, 2, 4, 8]) found.push(...sweep(direct(castOf(n), SIZES[name], null, [], all(item)), 0, loopOf(n), 0.25, `${name} n=${n}`))
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given each hand item worn by everyone and clicks (alone, two, the chase in tag and the big game)
  // When posed every quarter second through the reactions
  // Then the frisbee and the pole falling and coming back never sit in a hand with an item
  test.each(HAND_ITEMS.flatMap((item) => CLICKS.map(([n, clicks]) => [item, n, clicks] as const)))('%s through the clicks, %i people', (item, n, clicks) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) found.push(...sweep(direct(castOf(n), SIZES[name], null, [], all(item)), 0, 30, 0.25, `${name} click n=${n}`, clicks))
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('tall items under the bars (FR-009)', () => {
  // Given 1, 2, 5, 8, 12 and 15 people wearing the tallest and widest items in turn, on every stage size
  // When posed every quarter second over the loop
  // Then nothing drawn for a character rises into the bars band and no item leaves the stage
  test.each([1, 2, 5, 8, 12, 15].flatMap((n) => SIZE_NAMES.map((name) => [n, name] as const)))('%i people, %s', (n, name) => {
    expect(sweep(direct(castOf(n), SIZES[name], null, [], inTurn), 0, loopOf(n), 0.25, `${name} n=${n}`).slice(0, 8)).toEqual([])
  })
})

describe('SCENE.md (FR-020)', () => {
  // Given the scene's SCENE.md
  // When its "Outfit items" paragraph is read
  // Then it names exactly the acts the scenario declares as busy-hand acts
  test('the busy-hand acts match the code', () => {
    const section = sceneMd.split(/^## /m).find((s) => s.startsWith('Outfit items'))
    const listed = [...(section ?? '').matchAll(/^- \*\*(.+?)\*\*/gm)].map((m) => m[1])
    expect(listed).toEqual([...BUSY_HAND_ACTS])
  })
})
