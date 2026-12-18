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
import { camSide, STILL_TIME, type Bounds, type Character, type ScenarioContext, type Side } from '@/features/scenes/engine/scenario'
import { livingFestival } from '@/features/scenes/scenarios/living-festival'
import { PASSES_END } from '@/features/scenes/scenarios/living-festival/acts-small'
import { makeDirector, type Director } from '@/features/scenes/scenarios/living-festival/director'
import { TWO_HAND_ACTS } from '@/features/scenes/scenarios/living-festival/hands'
import { landmarks } from '@/features/scenes/scenarios/living-festival/layout'
import sceneMd from '@/features/scenes/scenarios/living-festival/SCENE.md?raw'
import { overBars } from './outfit-checks'

// 007 T152 (plan.md "Hand rule per scene", research R12, R16, R17, R28): Le festival vivant wears the
// outfits. In the drum circle, the juggling, the club passing, the acro lift, a click twirl, the hug
// and the high five a hand item is set aside, and it comes back after. The didgeridoo plays in the
// drum circle, a chai is sipped at the stall, and a chai wearer's own cup replaces the stall cups.

/** The plan's list for this scene, kept apart from the code's (the SCENE.md check reads a third copy). */
const BUSY = ['drum circle', 'juggling', 'club passing', 'acro lift', 'twirl', 'hug', 'high five']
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
/** Longer than one cycle of three acts and their walks; alone, the first arrival ends by SETTLED. */
const LOOP = 36
const SETTLED = 9
const SEED = 'fest-1'

const rngOf = (label: string) => mulberry32(fnv1a(`living-festival:${SEED}:${label}`))
const castOf = (n: number): CastMember[] => Array.from({ length: n }, (_, i) => castMember({ id: `p${i}`, color: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
const wearing = (item: ItemKey) => (): ResolvedOutfit => ({ shirt: SHIRT, item, skin: null, hair: null })
const inTurn = (personId: string): ResolvedOutfit => ({ shirt: SHIRT, item: TALL[Number(personId.slice(1)) % TALL.length], skin: null, hair: null })

interface Direct {
  bounds: Bounds
  root: THREE.Group
  characters: readonly Character[]
  director: Director
  pose(time: number, clicks?: readonly TimedClick[]): void
}

function boundsOf(size: StageSize): Bounds {
  const background = createBackground(new THREE.Group(), 'dancefloor', SCENE_SKIES['living-festival'])
  return makeBounds(background.camera, background.fit(size).near, size)
}

/** The scene built and posed as a living stage does it (rest, update, matrices, then the outfit pass). */
function direct(cast: readonly CastMember[], size: StageSize, outfitOf: (personId: string) => ResolvedOutfit): Direct {
  const bounds = boundsOf(size)
  const root = new THREE.Group()
  const made: Character[] = []
  const ctx: ScenarioContext = {
    key: 'living-festival',
    seed: SEED,
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: rngOf,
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
      const index = cast.findIndex((m) => m.personId === person.personId)
      const c = createCharacter(person, index, { ...options, outfit: outfitOf(person.personId) })
      made.push(c)
      root.add(c.root)
      return c
    },
  }
  const stage = livingFestival.build(ctx)
  const director = makeDirector(
    cast.map((m) => m.personId),
    null,
    landmarks(bounds),
    rngOf,
  )
  return {
    bounds,
    root,
    characters: stage.characters,
    director,
    pose(time, clicks = []) {
      for (const c of made) c.rest()
      stage.update(
        time,
        clicks.filter((k) => k.time <= time),
      )
      root.updateMatrixWorld(true)
      for (const c of made) dress(c, { time, bounds, water: false })
    },
  }
}

/** Scene time when act `name` of a settled group of `n` is `tau` s in. */
function when(d: Direct, name: string, tau: number): number {
  for (let t = 0; t < 120; t += 0.01) {
    const phase = d.director.phase(t)
    if (phase?.name === name && phase.tau >= tau) return t
  }
  throw new Error(`act ${name} never plays`)
}

function drawn(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (!n.visible) return false
  return true
}

/** Roles of the hand item's copies drawn in a hand (held or played), not set aside. */
function inHands(c: Character): string[] {
  return (c.wear?.copies ?? []).filter((k) => k.role !== 'socket' && drawn(k.node)).map((k) => k.role)
}

/** Drawn scene props (not outfit items) in that hand's grip. */
function gripProps(c: Character, side: Side): THREE.Object3D[] {
  const grip = (side === 'L' ? c.armL : c.armR).children.find((k) => k.name === `grip-${side}`)
  return (grip?.children ?? []).filter((k) => k.userData.outfit === undefined && drawn(k))
}

const visibleNamed = (c: Character, name: string) => c.root.getObjectsByProperty('name', name).filter(drawn)

/** R28 (4): no hand item in a busy hand; a two-hand item in its socket as soon as one hand is busy; never two cups. */
function handProblems(c: Character, tag: string): string[] {
  const worn = c.wear
  if (!worn || (worn.place !== 'hand' && worn.place !== 'hands')) return []
  const shown = inHands(c)
  const busy = { L: c.dressing.L || gripProps(c, 'L').length > 0, R: c.dressing.R || gripProps(c, 'R').length > 0 }
  const found: string[] = []
  if (worn.hands === 2 && (busy.L || busy.R) && shown.length > 0) found.push(`${tag} ${worn.key} in hands while a hand is busy`)
  if (worn.hands === 1) for (const side of ['L', 'R'] as const) if (busy[side] && shown.includes(side)) found.push(`${tag} ${worn.key} in busy hand ${side}`)
  if (worn.key === 'chai' && visibleNamed(c, 'prop-cup').length > 0) found.push(`${tag} a stall cup beside the own chai`)
  return found
}

/** What the plan's acts ask of person `i` at `tau` into act `name`: set aside, or one hand free of it. */
function expected(name: string, i: number, tau: number, c: Character): 'socket' | Side | null {
  if (name === 'cercle de djembés' && tau > 1 && tau < 7.7) return 'socket'
  if (name === 'jonglage' && tau > 0.2 && tau < 4.1) return 'socket'
  if (name === 'portée acro' && i < 3 && tau > 2.2 && tau < 5.5) return 'socket'
  if (name === 'chai et câlin' && tau > 5.3 && tau < 7.5) return 'socket'
  if (name === 'passing de massue' && tau < PASSES_END) return camSide(c.root.rotation.y)
  if (name === 'face à face' && i === 0 && tau > 6.5 && tau < 7.3) return camSide(c.root.rotation.y)
  return null
}

describe('hand items in two-hand acts', () => {
  // Given everyone wearing one hand item, alone, two, four and eight, on a medium and a narrow stage
  // When posed every quarter second over a whole cycle of acts
  // Then in the drum circle (but the didgeridoo, which plays), the juggling, the lift, the hug, the
  // club passing and the high five the item is out of the busy hands; it is never in a busy hand,
  // a chai wearer never shows a stall cup too, and the item comes back to a hand after
  test.each(HAND_ITEMS)('%s', (item) => {
    const found: string[] = []
    for (const name of ['medium', 'narrow'] as const) {
      for (const n of [1, 2, 4, 8]) {
        const d = direct(castOf(n), SIZES[name], wearing(item))
        let back = 0
        for (let t = SETTLED; t < SETTLED + LOOP; t += 0.25) {
          d.pose(t)
          const phase = d.director.phase(t)
          d.characters.forEach((c, i) => {
            const tag = `${name} n=${n} t=${t} #${i} ${phase?.name ?? 'walk'}`
            found.push(...handProblems(c, tag))
            const shown = inHands(c)
            if (shown.length > 0) back++
            if (!phase) return
            const want = item === 'didgeridoo' && phase.name === 'cercle de djembés' ? null : expected(phase.name, i, phase.tau, c)
            if (want === 'socket' && shown.length > 0) found.push(`${tag} holds ${shown}`)
            if ((want === 'L' || want === 'R') && (shown.includes(want) || (c.wear?.hands === 2 && shown.length > 0))) found.push(`${tag} holds ${shown} in the busy ${want}`)
          })
        }
        expect(back, `${item} ${name} n=${n} back in a hand`).toBeGreaterThan(0)
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  }, 60_000)

  // Given four friends, one clicked during the ronde
  // When the pair twirls holding hands
  // Then both twirlers have their totem set aside
  test('a click twirl sets the items aside', () => {
    const d = direct(castOf(4), SIZES.medium, wearing('totem'))
    const at = when(d, 'ronde', 1)
    const clicks = [{ id: 'p1', time: at }]
    d.pose(at + 2.0, clicks)
    const aside = d.characters.filter((c) => inHands(c).length === 0)
    expect(inHands(d.characters[1])).toEqual([])
    expect(aside.length).toBeGreaterThanOrEqual(2)
  })
})

describe('item moments and the stall cups', () => {
  // Given four friends wearing a didgeridoo, then four wearing a totem
  // When the drum circle plays
  // Then each plays its didgeridoo (no drum at its knees); a totem stands planted beside a drummer
  test('drum circle: the didgeridoo plays, the totem is planted', () => {
    const didge = direct(castOf(4), SIZES.medium, wearing('didgeridoo'))
    didge.pose(when(didge, 'cercle de djembés', 3))
    for (const c of didge.characters) {
      expect(c.dressing.moment).toBe('music')
      expect(inHands(c)).toEqual(['play'])
      expect(visibleNamed(c, 'drum')).toHaveLength(0)
    }
    const totem = direct(castOf(4), SIZES.medium, wearing('totem'))
    totem.pose(when(totem, 'cercle de djembés', 3))
    for (const c of totem.characters) {
      expect(c.dressing.plant).toBe(true)
      expect(inHands(c)).toEqual([])
      expect(visibleNamed(c, 'drum')).toHaveLength(1)
    }
  })

  // Given two friends wearing a chai, then two wearing a totem, at the stall
  // When they take a cup and sip
  // Then a chai wearer's own cup is in its left hand and no stall cup shows; a totem wearer takes a
  // stall cup in the left hand and keeps the totem in the right
  test('chai at the stall: the own cup replaces the stall cup', () => {
    const chai = direct(castOf(2), SIZES.medium, wearing('chai'))
    for (const tau of [1.6, 3.0]) {
      chai.pose(when(chai, 'chai et câlin', tau))
      for (const c of chai.characters) {
        expect(visibleNamed(c, 'prop-cup'), `tau=${tau}`).toHaveLength(0)
        expect(inHands(c), `tau=${tau}`).toEqual(['L'])
      }
    }
    const totem = direct(castOf(2), SIZES.medium, wearing('totem'))
    totem.pose(when(totem, 'chai et câlin', 3.0))
    for (const c of totem.characters) {
      expect(gripProps(c, 'L').map((k) => k.name)).toEqual(['prop-cup'])
      expect(inHands(c)).toEqual(['R'])
    }
  })

  // Given eight friends wearing a chai, then eight wearing a totem
  // When the late one sips at the stall before the group photo
  // Then the chai wearer sips its own chai (quiet, no stall cup); a totem wearer holds a stall cup
  test('the late one at the stall sips its own chai', () => {
    const chai = direct(castOf(8), SIZES.medium, wearing('chai'))
    chai.pose(when(chai, 'photo de groupe', 1.0))
    expect(chai.characters.filter((c) => c.dressing.moment === 'quiet')).toHaveLength(1)
    expect(chai.characters.flatMap((c) => visibleNamed(c, 'prop-cup'))).toHaveLength(0)
    const totem = direct(castOf(8), SIZES.medium, wearing('totem'))
    totem.pose(when(totem, 'photo de groupe', 1.0))
    expect(totem.characters.flatMap((c) => visibleNamed(c, 'prop-cup'))).toHaveLength(1)
  })
})

const piece = new THREE.Box3()
const head = new THREE.Vector3()
/** Head sphere radius in the world (0.2 chibi units at CHARACTER_SCALE 1.55). */
const HEAD_R = 0.31

/**
 * Drawn item pieces past a side edge of the stage (0.1 of slack). A wearer whose own head already
 * reaches past the edge (a lying or falling pose on the 90 px phone day, as in 006) is not the item's doing.
 */
function offSides(c: Character, b: Bounds, tag: string): string[] {
  const edge = b.width / 2
  if (Math.abs(c.headWorld(head).x) + HEAD_R > edge) return []
  const found: string[] = []
  for (const k of c.wear?.copies ?? []) {
    if (!drawn(k.node)) continue
    piece.setFromObject(k.node, true)
    if (piece.min.x < -edge - 0.1 || piece.max.x > edge + 0.1) found.push(`${tag} ${c.id} ${k.node.name} x [${piece.min.x.toFixed(2)}, ${piece.max.x.toFixed(2)}]`)
  }
  return found
}

describe('tallest items stay on the stage and under the bars', () => {
  // Given casts of 1 to 15 where each friend wears one of the tallest or widest items in turn
  // When posed every quarter second over a whole cycle on every stage size
  // Then items stay on the stage and nothing drawn rises into the festival bars
  test.each([1, 2, 5, 8, 12, 15])('%i people', (n) => {
    const found: string[] = []
    for (const [name, size] of Object.entries(SIZES)) {
      const d = direct(castOf(n), size, inTurn)
      for (let t = SETTLED; t < SETTLED + LOOP; t += 0.25) {
        d.pose(t)
        for (const c of d.characters) {
          found.push(...overBars(c, d.bounds, `${name} n=${n} t=${t} #${c.id}`))
          found.push(...offSides(c, d.bounds, `${name} n=${n} t=${t} ${d.director.phase(t)?.name}`))
        }
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  }, 60_000)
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
