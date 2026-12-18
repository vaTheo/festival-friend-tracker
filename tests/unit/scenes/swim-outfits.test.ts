import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import type { TimedClick } from '@/domain/motion'
import type { ItemKey, ResolvedOutfit } from '@/domain/outfit'
import { WATER_Y } from '@/features/scenes/engine/background'
import type { Bounds, Character } from '@/features/scenes/engine/scenario'
import { TWO_HAND_ACTS } from '@/features/scenes/scenarios/swim/body'
import { group } from '@/features/scenes/scenarios/swim/change'
import { layout } from '@/features/scenes/scenarios/swim/layout'
import type { Act, Pose } from '@/features/scenes/scenarios/swim/pose'
import { poseAt, reactionsAt } from '@/features/scenes/scenarios/swim/reactions'
import sceneMd from '@/features/scenes/scenarios/swim/SCENE.md?raw'
import { castOf, SIZE_NAMES, SIZES, type Direct } from './scene-harness'
import { direct, LOOP, problems } from './swim-harness'

// 007 T154 (plan.md "Hand rule per scene", research R12, R14, R28): La baignade wears the outfits. In
// the water, in the air and in the listed acts both hands are busy, so a hand item is set aside on
// the body; it comes back on dry land. The flamingo ring floats on the lake. The tallest items stay
// on the stage and under the festival bars.

/** The plan's list for this scene, kept apart from the code's (the SCENE.md check reads a third copy). */
const BUSY: readonly Act[] = ['climb', 'push', 'carry', 'ride', 'fan', 'throw', 'flinch', 'windmill', 'fall', 'slip', 'fallback', 'flop', 'dive', 'shower']
const HAND_ITEMS: readonly ItemKey[] = ['totem', 'poi', 'chai', 'didgeridoo']
/** Tallest and widest items (R28), worn in turn along the cast. */
const TALL: readonly ItemKey[] = ['elf-hat', 'alien-antennae', 'mushroom-hat', 'totem', 'didgeridoo', 'wings', 'flamingo-ring', 'star-beanie']
const SHIRT = '#16A34A'

const wearing = (item: ItemKey) => (): ResolvedOutfit => ({ shirt: SHIRT, item, skin: null, hair: null })
const inTurn = (personId: string): ResolvedOutfit => ({ shirt: SHIRT, item: TALL[Number(personId.slice(1)) % TALL.length], skin: null, hair: null })

/** The scene's poses at `time`, computed as its update computes them. */
function posesAt(d: Direct, time: number, clicks: readonly TimedClick[] = []): Pose[] {
  const people = d.characters.map((c) => c.id)
  const g = group(layout(d.bounds), d.bounds, people, null)
  const list = reactionsAt(
    g,
    clicks.filter((c) => c.time <= time).map((c) => ({ index: people.indexOf(c.id), time: c.time })),
    time,
  )
  return people.map((_, i) => poseAt(g, i, time, list, list.length))
}

/** Hand items shown in a hand while the pose uses both hands. */
function heldWhileBusy(d: Direct, time: number, tag: string, clicks: readonly TimedClick[] = []): string[] {
  const poses = posesAt(d, time, clicks)
  return d.characters.flatMap((c, i) => {
    const p = poses[i]
    const shown = inHands(c)
    return (p.wet || p.air || BUSY.includes(p.act)) && shown.length > 0 ? [`${tag} t=${time} #${i} ${p.act} wet=${p.wet} air=${p.air} holds ${shown}`] : []
  })
}

function drawn(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (!n.visible) return false
  return true
}

/** Copies of the hand item drawn in a hand (held or played), not set aside. */
function inHands(c: Character): string[] {
  return (c.wear?.copies ?? []).filter((k) => k.role !== 'socket' && drawn(k.node)).map((k) => k.role)
}

const piece = new THREE.Box3()
const own = new THREE.Box3()

/** A worn piece may pass the head this much (a hat on a head lying sideways). */
const BEYOND_BODY = 0.3

/**
 * Drawn item pieces past a side edge of the stage, with the feet check's slack. The floating ring of
 * six and more lies heads past the edges of the narrow stages (SCENE.md "Known weak points"): there an
 * item may pass the edge as far as the body does, plus a hat's height.
 */
function offSides(c: Character, b: Bounds, tag: string): string[] {
  own.makeEmpty()
  c.root.traverseVisible((n) => {
    if (n instanceof THREE.Mesh && n.userData.outfit === undefined && n !== c.shadow) own.expandByObject(n)
  })
  const edge = b.width / 2 + 0.1
  const left = Math.min(-edge, own.min.x - BEYOND_BODY)
  const right = Math.max(edge, own.max.x + BEYOND_BODY)
  const found: string[] = []
  for (const k of c.wear?.copies ?? []) {
    if (!drawn(k.node)) continue
    piece.setFromObject(k.node)
    if (piece.min.x < left || piece.max.x > right) found.push(`${tag} ${c.id} ${k.node.name} x [${piece.min.x.toFixed(2)}, ${piece.max.x.toFixed(2)}]`)
  }
  return found
}

describe('hand items in the water, in the air and in two-hand acts', () => {
  // Given everyone wearing one hand item, alone, two, the queue and the synchro ring, on a medium and
  // a narrow stage
  // When posed every quarter second over a whole loop
  // Then nobody in the water, in the air or in a listed act shows the item in a hand: it is in its
  // socket on the body; and on dry land, outside those acts, it comes back to a hand
  test.each(HAND_ITEMS)('%s', (item) => {
    const found: string[] = []
    for (const name of ['medium', 'narrow'] as const) {
      for (const n of [1, 2, 4, 8]) {
        const d = direct(castOf(n), SIZES[name], null, [], wearing(item))
        let back = 0
        for (let t = 0; t < LOOP; t += 0.25) {
          d.pose(t)
          found.push(...heldWhileBusy(d, t, `${name} n=${n}`))
          back += d.characters.filter((c) => inHands(c).length > 0).length
        }
        // Six and more swim the whole loop; the others walk the jetty or the bank at some point.
        if (n < 6) expect(back, `${item} ${name} n=${n} back in a hand on land`).toBeGreaterThan(0)
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('hand items in the click reactions', () => {
  // Given everyone wearing a hand item, and clicks on land (pushed in, slip), in the water (dive and
  // spit) and in the air (belly flop), the shoulder ride and the fan's lift included
  // When posed 20 times a second around the clicks
  // Then nobody falling, diving or flopping shows the item in a hand
  test.each(HAND_ITEMS)('%s', (item) => {
    const found: string[] = []
    for (const [n, clicks] of [
      [1, [{ id: 'p0', time: 2.5 }, { id: 'p0', time: 8.4 }]],
      [2, [{ id: 'p1', time: 1.0 }, { id: 'p0', time: 11.0 }, { id: 'p1', time: 13.0 }]],
      [4, [{ id: 'p3', time: 6.0 }, { id: 'p1', time: 3.7 }, { id: 'p2', time: 6.5 }]],
      [8, [{ id: 'p3', time: 2.0 }, { id: 'p4', time: 8.4 }]],
    ] as const) {
      const sorted = [...clicks].sort((a, b) => a.time - b.time)
      const d = direct(castOf(n), SIZES.medium, null, [], wearing(item))
      for (let t = 0; t < 16; t += 0.05) {
        d.pose(t, sorted)
        found.push(...heldWhileBusy(d, t, `click n=${n}`, sorted))
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('the flamingo ring floats', () => {
  // Given one friend wearing the flamingo ring
  // When it is chest-deep in the lake, then on the jetty
  // Then the ring lies on the water at the friend's place; on the jetty it is round its waist, above
  test('on the lake surface when swimming, at the waist on the jetty', () => {
    const d = direct(castOf(1), SIZES.medium, null, [], wearing('flamingo-ring'))
    let floated = 0
    let dry = 0
    for (let t = 0; t < LOOP; t += 0.25) {
      d.pose(t)
      const [p] = posesAt(d, t)
      const [c] = d.characters
      const ring = c.wear!.copies[0].node
      const at = ring.getWorldPosition(new THREE.Vector3())
      expect(drawn(ring), `t=${t}`).toBe(true)
      expect(Math.hypot(at.x - c.root.position.x, at.z - c.root.position.z), `t=${t} beside its wearer`).toBeLessThan(0.6)
      if (p.wet && p.lie === 0 && p.y < -0.5) {
        expect(at.y, `t=${t} ${p.act}`).toBeCloseTo(WATER_Y, 5)
        floated++
      } else if (!p.wet && !p.air && p.y > 0.1) {
        expect(at.y, `t=${t} ${p.act}`).toBeGreaterThan(c.root.position.y)
        dry++
      }
    }
    expect(floated).toBeGreaterThan(0)
    expect(dry).toBeGreaterThan(0)
  })
})

describe('tallest items stay on the stage and under the bars', () => {
  // Given casts of 1 to 15 where each friend wears one of the tallest or widest items in turn
  // When posed every quarter second over a whole loop on every stage size
  // Then feet and items stay on the stage and nothing drawn rises into the festival bars
  test.each([1, 2, 5, 8, 12, 15])('%i people', (n) => {
    const found: string[] = []
    for (const name of SIZE_NAMES) {
      const d = direct(castOf(n), SIZES[name], null, [], inTurn)
      for (let t = 0; t < LOOP; t += 0.25) {
        d.pose(t)
        found.push(...problems(d, t, `${name} n=${n}`))
        for (const c of d.characters) if (c.root.visible) found.push(...offSides(c, d.bounds, `${name} n=${n} t=${t}`))
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('SCENE.md', () => {
  // Given the "Outfit items" paragraph of this scene's SCENE.md
  // When its list of two-hand acts is read
  // Then it is the list the code declares, and the plan's (FR-020: the paragraph cannot drift)
  test('two-hand acts match the code', () => {
    const line = /^- \*\*Two-hand acts\*\*[^:]*: (.+)\.$/m.exec(sceneMd)
    expect(line, 'a "- **Two-hand acts** …: a, b." line').not.toBeNull()
    const listed = line![1].split(',').map((s) => s.trim().replace(/`/g, ''))
    expect([...listed].sort()).toEqual([...TWO_HAND_ACTS].sort())
    expect([...TWO_HAND_ACTS].sort()).toEqual([...BUSY].sort())
  })
})
