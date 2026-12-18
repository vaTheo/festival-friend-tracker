import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import type { TimedClick } from '@/domain/motion'
import type { ItemKey } from '@/domain/outfit'
import { PERSON_COLORS } from '@/domain/palette'
import { castMember, type CastMember } from '@/domain/scene-people'
import { dress } from '@/features/scenes/engine/dress'
import type { CopyRole } from '@/features/scenes/engine/outfits'
import type { Character, Side } from '@/features/scenes/engine/scenario'
import { TWO_HAND_ACTS } from '@/features/scenes/scenarios/spin-jam'
import sceneMd from '@/features/scenes/scenarios/spin-jam/SCENE.md?raw'
import { SIZES, type Direct } from './scene-harness'
import { direct, instanced, LOOP, problems } from './spin-jam-harness'

// 007 T149 (plan "Hand rule per scene", research R12, R13, R17, R28): Le spin jam wears the outfits.
// Hands holding balls and clubs, structure members, hand-holding chains and the busy-hand clicks set
// a hand item aside; poi and hoop solos are item moments; the person's own poi replaces the scene
// poi (trails kept); the waist hoop hides the flamingo ring. Sweeps: every hand item worn by
// everyone over a whole loop, and the tallest items under the bars.

type Size = keyof typeof SIZES

function dressedCast(n: number, item: ItemKey | ((i: number) => ItemKey)): CastMember[] {
  return Array.from({ length: n }, (_, i) =>
    castMember({ id: `p${i}`, color: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}`, outfit: { shirt: 'own', item: typeof item === 'string' ? item : item(i) } }),
  )
}

/** One frame as the living stage runs it: rest, the scene's update, world matrices, then `dress`. */
function frame(d: Direct, time: number, clicks: readonly TimedClick[] = []): void {
  d.pose(time, clicks)
  for (const c of [...d.characters, ...d.leavers]) dress(c, { time, bounds: d.bounds, water: false })
}

function staged(n: number, item: ItemKey | ((i: number) => ItemKey), size: Size, time: number, clicks: readonly TimedClick[] = []): Direct {
  const d = direct(dressedCast(n, item), SIZES[size])
  frame(d, time, clicks)
  return d
}

function drawn(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (!n.visible) return false
  return true
}

/** Roles of the item copies drawn this frame. */
function shown(c: Character): CopyRole[] {
  return (c.wear?.copies ?? []).filter(({ node }) => drawn(node)).map(({ role }) => role)
}

function sceneProps(c: Character, name: string): THREE.Object3D[] {
  return c.root.getObjectsByProperty('name', name)
}

const hand = new THREE.Vector3()
const point = new THREE.Vector3()
const m4 = new THREE.Matrix4()
/** Grip end of a club in its own (instance) frame: the centred club's handle end. */
const CLUB_GRIP = new THREE.Vector3(0, -0.17, 0)
/** A ball or a club grip this close to a palm is in that hand (world units). */
const IN_HAND = 0.14

/** Hands of `c` with a ball or a club in them: the scene draws those at `handWorld`, outside the grips. */
function holding(d: Direct, c: Character): Set<Side> {
  const held = new Set<Side>()
  const points: THREE.Vector3[] = []
  const balls = instanced(d.root, 'spin-balls')
  for (let k = 0; k < (balls.visible ? balls.count : 0); k++) points.push(new THREE.Vector3().setFromMatrixPosition(balls.getMatrixAt(k, m4)))
  const clubs = instanced(d.root, 'spin-clubs')
  for (let k = 0; k < (clubs.visible ? clubs.count : 0); k++) points.push(point.copy(CLUB_GRIP).applyMatrix4(clubs.getMatrixAt(k, m4)).clone())
  for (const side of ['L', 'R'] as const) {
    c.handWorld(side, hand)
    if (points.some((p) => p.distanceTo(hand) < IN_HAND || p.distanceTo(hand.clone().setY(hand.y + 0.06)) < IN_HAND)) held.add(side)
  }
  return held
}

/** R28 (4): no hand item drawn in a hand holding a ball or a club; a two-hand item not while either does. */
function handProblems(d: Direct, tag: string): string[] {
  const found: string[] = []
  for (const c of d.characters) {
    const worn = c.wear
    if (!worn || worn.hands === 0 || !c.root.visible) continue
    const held = holding(d, c)
    const on = shown(c)
    const inHand = on.filter((r): r is Side => r === 'L' || r === 'R')
    const clash = worn.hands === 2 ? (inHand.length > 0 && held.size > 0) : inHand.some((side) => held.has(side))
    if (clash) found.push(`${tag} ${c.id} ${worn.key} in ${inHand.join('+')} holding ${[...held].join('+')}`)
  }
  return found
}

describe('busy hands (FR-011)', () => {
  // Given a totem wearer walking to the prop box with its three balls
  // When posed on the walk
  // Then the totem is set aside: both hands hold balls
  test('alone, carrying the balls to the prop box: totem on the back', () => {
    const d = staged(1, 'totem', 'medium', 12.7)
    expect(holding(d, d.characters[0])).toEqual(new Set(['L', 'R']))
    expect(shown(d.characters[0])).toEqual(['socket'])
  })

  // Given a chai wearer chasing the runaway ball, two balls left in its left hand
  // When posed while it runs
  // Then the cup moves to the free right hand
  test('alone, the ball chase: the cup in the free hand', () => {
    const d = staged(1, 'chai', 'medium', 6.9)
    expect(shown(d.characters[0])).toEqual(['R'])
  })

  // Given four chai wearers in the club ring
  // When the bonked one sits, then rubs its head, while the others laugh, hands on the belly
  // Then the laughers' cups are set aside, and the rubbing hand never holds the cup
  test('three to five: laughing sets the cup aside, the head rub frees the other hand', () => {
    const laughing = staged(4, 'chai', 'medium', 6.2)
    for (const c of laughing.characters.slice(1)) expect(shown(c)).toEqual(['socket'])
    const rubbing = staged(4, 'chai', 'medium', 7.3)
    const c = rubbing.characters[0]
    expect(c.dressing.L !== c.dressing.R).toBe(true)
    expect(shown(c)).toEqual([c.dressing.L ? 'R' : 'L'])
  })

  // Given four chai wearers in the acro bird
  // When the flyer is up
  // Then the base and the flyer hold their structure: cups set aside
  test('three to five: acro base and flyer set the cup aside', () => {
    const d = staged(4, 'chai', 'medium', 12.5)
    const lifted = d.characters.find((c) => c.root.position.y > 0.8)
    const lying = d.characters.find((c) => Math.abs(c.root.rotation.x) > 1.2 && c.root.position.y < 0.6)
    expect(lifted && shown(lifted)).toEqual(['socket'])
    expect(lying && shown(lying)).toEqual(['socket'])
  })

  // Given eight chai wearers building the pyramid
  // When it stands
  // Then all six builders hold the structure: cups set aside
  test('six and more: pyramid builders set the cup aside', () => {
    const d = staged(8, 'chai', 'medium', 5.5)
    for (const c of d.characters.slice(0, 6)) expect(shown(c)).toEqual(['socket'])
  })

  // Given twelve chai wearers in the hand-holding hoop chain
  // When the hoop goes down the line
  // Then every link holds hands: cups set aside
  test('six and more: the hoop chain holds hands', () => {
    const d = staged(12, 'chai', 'wide', 17.2)
    expect(d.root.getObjectByName('chain-hoop')?.visible).toBe(true)
    for (const c of d.characters) expect(shown(c)).toEqual(['socket'])
  })

  // Given a lone chai wearer clicked with its balls, then one of eight clicked with empty hands
  // When it hides its face (fumble), then is upside down in its cartwheel
  // Then the cup is set aside both times
  test('clicks: the fumble and the cartwheel set the cup aside', () => {
    const fumble = staged(1, 'chai', 'medium', 7.4, [{ id: 'p0', time: 6.6 }])
    expect(shown(fumble.characters[0])).toEqual(['socket'])
    const wheel = staged(8, 'chai', 'medium', 4.8, [{ id: 'p7', time: 3.0 }])
    expect(Math.abs(wheel.characters[7].root.rotation.z)).toBeGreaterThan(2)
    expect(shown(wheel.characters[7])).toEqual(['socket'])
  })
})

describe('item moments and swaps (FR-010, R17)', () => {
  // Given a lone poi wearer in its poi solo
  // When posed while it spins
  // Then the scene's poi are hidden, its own poi spin in both hands with a trail behind each
  test('alone, poi solo: its own poi replace the scene poi, trails kept', () => {
    const d = staged(1, 'poi', 'medium', 16.3)
    const c = d.characters[0]
    expect(sceneProps(c, 'prop-poi').some(drawn)).toBe(false)
    expect(shown(c).sort()).toEqual(['L', 'R'])
    expect(c.dressing.moment).toBe('solo')
    expect(c.root.getObjectsByProperty('name', 'poi-trail').filter(drawn)).toHaveLength(2)
  })

  // Given a lone juggler without a poi, wearing a totem
  // When posed in its poi solo
  // Then the scene's poi are in its hands and the totem is on its back
  test('alone, poi solo of a totem wearer: scene poi in hand, totem set aside', () => {
    const d = staged(1, 'totem', 'medium', 16.3)
    const c = d.characters[0]
    expect(sceneProps(c, 'prop-poi').filter(drawn)).toHaveLength(2)
    expect(shown(c)).toEqual(['socket'])
  })

  // Given a lone totem wearer, then a flamingo ring wearer, in the hula hoop solo (odd loop)
  // When the hoop spins round the waist
  // Then the totem is swung high (a solo moment); the ring is hidden behind the hoop
  test('alone, hoop solo: the totem joins the solo, the hoop hides the ring', () => {
    const totem = staged(1, 'totem', 'medium', 36)
    expect(totem.characters[0].dressing.moment).toBe('solo')
    expect(shown(totem.characters[0])).toEqual(['L'])
    const ring = staged(1, 'flamingo-ring', 'medium', 36)
    expect(ring.characters[0].body.children.some((o) => o.visible && o.userData.slot === 'waist')).toBe(true)
    expect(shown(ring.characters[0])).toEqual([])
  })

  // Given a lone totem wearer walking back from the prop box wearing the hoop (odd loop)
  // When posed on the walk
  // Then carrying the hoop is no solo: the totem just stays in the hand
  test('alone, carrying the hoop back: no solo moment', () => {
    const d = staged(1, 'totem', 'medium', 34.4)
    const c = d.characters[0]
    expect(c.body.children.some((o) => o.visible && o.userData.slot === 'waist')).toBe(true)
    expect(c.dressing.moment).toBeNull()
    expect(shown(c)).toEqual(['L'])
  })

  // Given two poi wearers in the partner poi
  // When they spin side by side
  // Then each spins its own poi, the scene's are hidden
  test('two: partner poi with their own poi', () => {
    const d = staged(2, 'poi', 'medium', 9.5)
    for (const c of d.characters) {
      expect(c.dressing.moment).toBe('solo')
      expect(sceneProps(c, 'prop-poi').some(drawn)).toBe(false)
      expect(shown(c).sort()).toEqual(['L', 'R'])
    }
  })

  // Given a lone poi wearer walking back from the prop box with the poi (even loop)
  // When posed on the walk
  // Then its own poi hang from its hands, the scene's are hidden, no trail
  test('alone, back from the prop box: its own poi hang from the hands', () => {
    const d = staged(1, 'poi', 'medium', 14.6)
    const c = d.characters[0]
    expect(sceneProps(c, 'prop-poi').some(drawn)).toBe(false)
    expect(shown(c).sort()).toEqual(['L', 'R'])
    expect(c.root.getObjectsByProperty('name', 'poi-trail').some(drawn)).toBe(false)
  })
})

describe('outfit sweeps (R28)', () => {
  // Given 1, 2, 4, 5, 8, 12 and 15 people all wearing one hand item, on every stage size
  // When posed every quarter second over a whole loop and dressed
  // Then no hand item is drawn in a hand holding a ball or a club, and nothing rises into the bars
  test.each(['totem', 'chai', 'poi', 'didgeridoo'] as const)('%s worn by everyone: never in a hand with a prop', (item) => {
    const found: string[] = []
    for (const n of [1, 2, 4, 5, 8, 12, 15]) {
      for (const name of ['tiny', 'medium', 'wide'] as const) {
        const d = direct(dressedCast(n, item), SIZES[name])
        for (let t = 0; t < LOOP; t += 0.25) {
          frame(d, t)
          found.push(...handProblems(d, `${name} n=${n} t=${t.toFixed(2)}`), ...problems(d, t, `${name} n=${n} ${item}`))
        }
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given 1, 2, 5, 8, 12 and 15 people each wearing one of the tallest or widest items in turn
  // When posed every quarter second over a whole loop on every stage size, and dressed
  // Then feet stay on stage and nothing drawn (items included) rises into the bars band
  const TALL: readonly ItemKey[] = ['elf-hat', 'alien-antennae', 'mushroom-hat', 'totem', 'didgeridoo', 'wings', 'flamingo-ring', 'star-beanie']
  test.each([1, 2, 5, 8, 12, 15])('%i people in the tallest items: on stage, under the bars', (n) => {
    const found: string[] = []
    for (const [name, size] of Object.entries(SIZES)) {
      const d = direct(dressedCast(n, (i) => TALL[(i + n) % TALL.length]), size)
      for (let t = 0; t < LOOP; t += 0.25) {
        frame(d, t)
        found.push(...problems(d, t, `${name} n=${n}`))
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('SCENE.md (FR-020)', () => {
  // Given the two-hand act list exported by the scene
  // When compared with the "Outfit items" section of its SCENE.md
  // Then they name the same acts, in the same order
  test('the two-hand act list matches SCENE.md', () => {
    const section = sceneMd.split(/^## /m).find((part) => part.startsWith('Outfit items'))
    expect(section).toBeDefined()
    const listed = [...(section ?? '').matchAll(/^- `([^`]+)`/gm)].map((m) => m[1])
    expect(listed).toEqual([...TWO_HAND_ACTS])
  })
})
