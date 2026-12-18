import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { SCENE_SKIES } from '@/domain/golden-hour'
import type { TimedClick } from '@/domain/motion'
import type { ItemKey, ResolvedOutfit } from '@/domain/outfit'
import { PERSON_COLORS } from '@/domain/palette'
import { castMember, type CastMember } from '@/domain/scene-people'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter } from '@/features/scenes/engine/characters'
import { G, mesh, stretch, toon } from '@/features/scenes/engine/materials'
import { dress } from '@/features/scenes/engine/dress'
import { flat } from '@/features/scenes/engine/prop-materials'
import { STILL_TIME, type Bounds, type Character, type ScenarioContext, type Side } from '@/features/scenes/engine/scenario'
import { camp } from '@/features/scenes/scenarios/camp'
import { landmarks } from '@/features/scenes/scenarios/camp/layout'
import { TWO_HAND_ACTS } from '@/features/scenes/scenarios/camp/pose'
import sceneMd from '@/features/scenes/scenarios/camp/SCENE.md?raw'
import { castPlan, clicksFor, stateAt } from '@/features/scenes/scenarios/camp/reactions'
import type { St } from '@/features/scenes/scenarios/camp/state'
import { overBars } from './outfit-checks'

// 007 T150 (plan.md "Hand rule per scene", research R12, R16, R17, R28): Le camp wears the outfits.
// Drum slams, hugs, the self hug, the laughing claps and the cat petting use both hands, so a hand
// item is set aside (the totem planted beside a seated friend); the didgeridoo is played in the drum
// circle, the chai sipped in the chat and while relaxing at the fire, and a friend's own chai cup
// replaces the camp's cup. The tallest items stay on the stage and under the festival bars.

/** The plan's list for this scene, kept apart from the code's (the SCENE.md check reads a third copy). */
const BUSY: readonly St['poses'][number]['k'][] = ['drum', 'drumWatch', 'drumIdle', 'drumAll', 'hug', 'hugged', 'topple', 'selfHug', 'laughClap', 'laughSit', 'pet', 'flung']
const HAND_ITEMS: readonly ItemKey[] = ['totem', 'poi', 'chai', 'didgeridoo']
/** Tallest and widest items (R28), worn in turn along the cast. */
const TALL: readonly ItemKey[] = ['elf-hat', 'alien-antennae', 'mushroom-hat', 'totem', 'didgeridoo', 'wings', 'flamingo-ring', 'star-beanie']
const SHIRT = '#16A34A'

const HEIGHT = { height: 150, freeHeight: 95 }
const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  card: { width: 343, height: 220, freeHeight: 160 },
}
/** Longest act loop (s). */
const LOOP = 24

const wearing = (item: ItemKey) => (): ResolvedOutfit => ({ shirt: SHIRT, item, skin: null, hair: null })
const inTurn = (personId: string): ResolvedOutfit => ({ shirt: SHIRT, item: TALL[Number(personId.slice(1)) % TALL.length], skin: null, hair: null })

function castOf(n: number): CastMember[] {
  return Array.from({ length: n }, (_, i) => castMember({ id: `p${i}`, color: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

interface Direct {
  bounds: Bounds
  root: THREE.Group
  characters: readonly Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
  /** Each person's state at `time`, as the scene's update computes it. */
  states(time: number, clicks?: readonly TimedClick[]): St[]
}

/** The scene as a living stage builds and poses it (no backdrop), each frame ending with the outfit pass. */
function direct(n: number, size: StageSize, outfitOf: (personId: string) => ResolvedOutfit): Direct {
  const background = createBackground(new THREE.Group(), 'river', SCENE_SKIES.camp)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  const cast = castOf(n)
  const root = new THREE.Group()
  const made: Character[] = []
  const ctx: ScenarioContext = {
    key: 'camp',
    seed: 'fest-1',
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`camp:fest-1:${label}`)),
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
  const stage = camp.build(ctx)
  const plan = castPlan(
    landmarks(bounds),
    cast.map((m) => m.personId),
    null,
  )
  return {
    bounds,
    root,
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
    states(time, clicks = []) {
      const F = clicksFor(
        plan,
        clicks.filter((c) => c.time <= time),
      )
      return cast.map((_, i) => stateAt(F, i, time))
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

/** A camp prop by name drawn on `c` (the scene's cup is `prop-cup`). */
function shows(c: Character, name: string): boolean {
  let found = false
  c.root.traverseVisible((o) => {
    if (o.name === name) found = true
  })
  return found
}

/** A visible scene prop (not an outfit item) in that hand's grip. */
function gripHolds(c: Character, side: Side): boolean {
  const grip = (side === 'L' ? c.armL : c.armR).children.find((o) => o.name === `grip-${side}`)
  return grip?.children.some((o) => drawn(o) && o.userData.outfit === undefined) ?? false
}

/**
 * R28 check (4): no visible hand item in a busy hand; a two-hand item off the hands when either is
 * busy, a one-hand item when both are (a played didgeridoo is the moment, not a held copy).
 */
function handProblems(c: Character, tag: string): string[] {
  const worn = c.wear
  if (!worn || (worn.place !== 'hand' && worn.place !== 'hands') || !c.root.visible) return []
  const busy = { L: c.dressing.L || gripHolds(c, 'L'), R: c.dressing.R || gripHolds(c, 'R') }
  const held = roles(c).filter((r): r is Side => r === 'L' || r === 'R')
  const found: string[] = []
  if (c.dressing.moment === null) {
    if (worn.hands === 2 && held.length > 0 && (busy.L || busy.R)) found.push(`${tag} ${c.id} ${worn.key} in hand, busy ${JSON.stringify(busy)}`)
    for (const side of held) if (worn.hands === 1 && busy[side]) found.push(`${tag} ${c.id} ${worn.key} in busy ${side}`)
  }
  return found
}

const piece = new THREE.Box3()
const own = new THREE.Box3()
const vertex = new THREE.Vector3()

/** A worn piece may pass the body this much (a hat on a head lying sideways). */
const BEYOND_BODY = 0.25

/**
 * Drawn item pieces past a side edge of the visible stage. On the 90 px stage a friend lying in the
 * hammock or peeking from its hiding place passes the edge itself: there an item may pass as far as
 * the body does, plus a hat's height.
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

/** Pixels of the band's edge the pixel suites leave to antialiasing (outfit-checks.ts, 007 R30). */
const EDGE_PX = 2

/**
 * Anything drawn for `c` in the bar band past the edge pixels, measured on screen (CSS px from the
 * stage top), as the pixel suites see it.
 */
function inBars(c: Character, b: Bounds, tag: string): string[] {
  let top = Infinity
  let name = ''
  c.root.traverseVisible((n) => {
    if (!(n instanceof THREE.Mesh)) return
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox()
    piece.copy(n.geometry.boundingBox!).applyMatrix4(n.matrixWorld)
    // Highest and deepest corner of the box: no vertex shows higher (the camera looks down at the ground).
    if (b.project(0, piece.max.y, piece.min.z).y >= b.barsPx - EDGE_PX) return
    const position = n.geometry.getAttribute('position')
    for (let k = 0; k < position.count; k++) {
      vertex.fromBufferAttribute(position, k).applyMatrix4(n.matrixWorld)
      const y = b.project(vertex.x, vertex.y, vertex.z).y
      if (y < top) [top, name] = [y, n.name]
    }
  })
  return top < b.barsPx - EDGE_PX ? [`${tag} ${c.id} ${name} at ${top.toFixed(1)} px, bars ${b.barsPx} px`] : []
}

function sweep(d: Direct, tag: string, clicks: readonly TimedClick[] = []): string[] {
  const found: string[] = []
  for (let t = 0; t < LOOP; t += 0.25) {
    d.pose(t, clicks)
    for (const c of d.characters) {
      const at = `${tag} t=${t}`
      // The shared check measures every piece at the head's depth: a totem held out in front of the
      // head passes it on screen. A frame fails when the pixels confirm it.
      if (overBars(c, d.bounds, at).length > 0) found.push(...inBars(c, d.bounds, at))
      found.push(...handProblems(c, at), ...offSides(c, d.bounds, at))
    }
  }
  return found
}

describe('hand items in two-hand acts', () => {
  // Given everyone wearing one hand item, from one friend to the lost-friend search, on a medium and
  // a narrow stage, with a click hug
  // When posed every quarter second over a whole loop
  // Then in a listed act no hand item is held (set aside, or played in the drum circle), no item is
  // in a busy hand, and outside them the item comes back to a hand
  test.each(HAND_ITEMS)('%s', (item) => {
    const found: string[] = []
    for (const name of ['medium', 'narrow'] as const) {
      for (const n of [1, 2, 4, 8]) {
        const d = direct(n, SIZES[name], wearing(item))
        const clicks = [{ id: 'p0', time: 3 }]
        let back = 0
        for (let t = 0; t < LOOP; t += 0.25) {
          d.pose(t, clicks)
          const states = d.states(t, clicks)
          d.characters.forEach((c, i) => {
            const tag = `${name} n=${n} t=${t} #${i}`
            const held = roles(c).filter((r) => r === 'L' || r === 'R')
            const busyAct = states[i].poses.find((p) => BUSY.includes(p.k))
            // A friend's own chai replaces the camp cup it holds, in the hug too (R17).
            const ownCup = item === 'chai' && states[i].held?.some((h) => h === 'cup' || h === 'cupR')
            if (busyAct && !ownCup && held.length > 0) found.push(`${tag} ${busyAct.k} holds ${held}`)
            found.push(...handProblems(c, tag))
            if (held.length > 0) back++
          })
        }
        expect(back, `${item} ${name} n=${n} back in a hand`).toBeGreaterThan(0)
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given four friends wearing a totem round the fire
  // When the beat goes round (2.4) and they laugh and clap at the poker (11.5)
  // Then every seated totem stands planted beside its friend, not in a hand; at the cheers the
  // camp cup is in the left hand and the totem in the right
  test('the totem is planted in the drum circle, beside the cup at the cheers', () => {
    const d = direct(4, SIZES.medium, wearing('totem'))
    d.pose(2.4)
    for (const c of d.characters) {
      expect(roles(c)).toEqual(['socket'])
      expect(c.dressing.plant).toBe(true)
    }
    d.pose(16.5)
    for (const c of d.characters) {
      expect(shows(c, 'prop-cup')).toBe(true)
      expect(roles(c)).toEqual(['R'])
    }
  })

  // Given eight friends wearing a totem, then one alone clicked at 3
  // When the group hug closes (12.5), and the lone friend hugs itself (6.8) or pets the cat (11.6)
  // Then the totem is set aside on the back
  test('hugs and the cat set the totem aside', () => {
    const d = direct(8, SIZES.medium, wearing('totem'))
    d.pose(12.5)
    for (const c of d.characters) expect(roles(c)).toEqual(['socket'])
    const alone = direct(1, SIZES.medium, wearing('totem'))
    alone.pose(6.8, [{ id: 'p0', time: 3 }])
    expect(roles(alone.characters[0])).toEqual(['socket'])
    alone.pose(11.6)
    expect(roles(alone.characters[0])).toEqual(['socket'])
  })
})

describe('item moments', () => {
  // Given four friends wearing a didgeridoo round the fire
  // When the beat goes round (2.4) and all drum together (5.5)
  // Then each one plays its didgeridoo (the played copy, the "music" moment); at the cheers (16.5)
  // the cup is in a hand and the didgeridoo is slung on the back
  test('the didgeridoo is played in the drum circle', () => {
    const d = direct(4, SIZES.medium, wearing('didgeridoo'))
    for (const t of [2.4, 5.5]) {
      d.pose(t)
      for (const c of d.characters) {
        expect(c.dressing.moment, `t=${t} ${c.id}`).toBe('music')
        expect(roles(c), `t=${t} ${c.id}`).toEqual(['play'])
      }
    }
    d.pose(16.5)
    for (const c of d.characters) expect(roles(c)).toEqual(['socket'])
  })

  // Given eight friends wearing a chai cup chatting (0.5), and four relaxing at the fire (17.8)
  // When posed
  // Then each one sips its own chai (the "quiet" moment) from the left hand; without an outfit the
  // chat has no moment
  test('the chai is sipped in the chat and while relaxing', () => {
    const chat = direct(8, SIZES.medium, wearing('chai'))
    chat.pose(0.5)
    const sippers = chat.characters.slice(0, 7)
    for (const c of sippers) {
      expect(c.dressing.moment, c.id).toBe('quiet')
      expect(roles(c), c.id).toEqual(['L'])
    }
    const fire = direct(4, SIZES.medium, wearing('chai'))
    fire.pose(17.8)
    for (const c of fire.characters) expect(c.dressing.moment, c.id).toBe('quiet')
    const plain = direct(8, SIZES.medium, () => ({ shirt: SHIRT, item: 'none', skin: null, hair: null }))
    plain.pose(0.5)
    for (const c of plain.characters) expect(c.dressing.moment).toBeNull()
  })
})

describe('chai swap', () => {
  // Given four friends wearing a chai cup at the cheers (16.5)
  // When posed
  // Then nobody shows the camp's cup: each raises its own chai in the left hand
  test('at the fire: own cup instead of the camp cup', () => {
    const d = direct(4, SIZES.medium, wearing('chai'))
    d.pose(16.5)
    for (const c of d.characters) {
      expect(shows(c, 'prop-cup'), c.id).toBe(false)
      expect(roles(c), c.id).toEqual(['L'])
    }
  })

  // Given two friends wearing a chai cup
  // When the chai is poured (4.2), the cups clink (7.6) and they hug (9)
  // Then the drinker holds its own chai in the left hand (where the stream lands) and the pourer the
  // pot; at the clink and in the hug the pourer's own chai is in its right hand, the drinker's in
  // its left; the camp cup never shows
  test('two: pour, clink and hug with their own cups', () => {
    const d = direct(2, SIZES.medium, wearing('chai'))
    const [pourer, drinker] = d.characters
    d.pose(4.2)
    expect(d.root.getObjectByName('camp-chai')?.visible).toBe(true)
    expect(shows(pourer, 'camp-pot')).toBe(true)
    expect(roles(drinker)).toEqual(['L'])
    for (const t of [7.6, 9]) {
      d.pose(t)
      expect(roles(pourer), `t=${t}`).toEqual(['R'])
      expect(roles(drinker), `t=${t}`).toEqual(['L'])
      for (const c of d.characters) expect(shows(c, 'prop-cup'), `t=${t} ${c.id}`).toBe(false)
    }
  })
})

describe('tallest items stay on the stage and under the bars', () => {
  // Given 1, 2, 5, 8, 12 and 15 friends wearing the tallest and widest items in turn, on every size
  // When posed every quarter second over a whole loop
  // Then nothing drawn rises into the bar band, no item leaves the stage, no item is in a busy hand
  test.each([1, 2, 5, 8, 12, 15])('%i people', (n) => {
    const found: string[] = []
    for (const [name, size] of Object.entries(SIZES)) found.push(...sweep(direct(n, size, inTurn), `${name} n=${n}`))
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given everyone wearing one hand item, on every size, with a click
  // When posed every quarter second over a whole loop
  // Then the same holds for the four hand items
  test.each(HAND_ITEMS)('everyone with %s', (item) => {
    const found: string[] = []
    for (const [name, size] of Object.entries(SIZES)) for (const n of [1, 2, 4, 8]) found.push(...sweep(direct(n, size, wearing(item)), `${name} n=${n}`, [{ id: 'p0', time: 3 }]))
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
