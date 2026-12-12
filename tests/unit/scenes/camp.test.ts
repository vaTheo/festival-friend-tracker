import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { STAGE_SKIES } from '@/domain/golden-hour'
import type { TimedClick } from '@/domain/motion'
import { PERSON_COLORS } from '@/domain/palette'
import { FAREWELL_S, peopleChange, type CastMember, type PeopleChange } from '@/domain/scene-people'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter, G, mesh, stretch, toon } from '@/features/scenes/engine/characters'
import { createLivingStage } from '@/features/scenes/engine/living-stage'
import { flat } from '@/features/scenes/engine/props'
import { STILL_TIME, type Bounds, type Character, type ScenarioContext } from '@/features/scenes/engine/scenario'
import { camp } from '@/features/scenes/scenarios/camp'
import { landmarks } from '@/features/scenes/scenarios/camp/layout'
import { base, castPlan } from '@/features/scenes/scenarios/camp/reactions'
import { overBars } from './outfit-checks'

// 006 T113: Le camp ported from the spike (spike/scenarios/camp.ts). The spike's page checks run
// here on the scene graph, without a renderer: one character per person, inside the stage and under
// the bars, the same pose for the same inputs, the acts at their best moments (SCENE.md), clicks,
// walk-in and goodbye (chained changes too), and a 60 Hz sampler for teleports.

const HEIGHT = { height: 150, freeHeight: 95 }
/** Phone one-day cell at the cast minimum, the spike's one, three and seven days, and the phone card. */
const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  card: { width: 343, height: 220, freeHeight: 160 },
}
/** The lost friend hides behind the tent at the back on a one-day stage: feet may go that deep. */
const DEEPEST = -2.0

function castOf(n: number): CastMember[] {
  // More than 12 people: colours repeat (R4), ids never do.
  return Array.from({ length: n }, (_, i) => ({ personId: `p${i}`, colour: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

interface Direct {
  bounds: Bounds
  root: THREE.Group
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

function boundsOf(size: StageSize): Bounds {
  const background = createBackground(new THREE.Group(), 'river', STAGE_SKIES.river, 0.5)
  return makeBounds(background.camera, background.fit(size).near, size)
}

/** The scenario built as a living stage would build it, without the backdrop (fast enough for 60 Hz sampling). */
function direct(cast: readonly CastMember[], size: StageSize, change: PeopleChange | null = null, previous: readonly CastMember[] = []): Direct {
  const bounds = boundsOf(size)
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const leaving = change ? previous.filter((m) => change.left.includes(m.personId)) : []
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
    leavers: leaving,
    change,
    root,
    makeCharacter(person, options = {}) {
      const leaver = options.leaver === true
      const index = leaver ? (change?.previous.indexOf(person.personId) ?? -1) : cast.findIndex((m) => m.personId === person.personId)
      // Plain characters (FR-012): the seeded 006 top hat rises into the bar band the box check now
      // sees (research R15); T145 removes the seeded accessories and this override with them.
      const c = createCharacter(person, index, { accessory: 'none', ...options })
      made.push(c)
      if (leaver) leavers.push(c)
      root.add(c.root)
      return c
    },
  }
  const stage = camp.build(ctx)
  return {
    bounds,
    root,
    characters: stage.characters,
    leavers,
    pose(time, clicks = []) {
      for (const c of made) c.rest()
      stage.update(
        time,
        clicks.filter((c) => c.time <= time),
      )
      root.updateMatrixWorld(true)
    },
  }
}

/** Cast of n + 1 where the person at `k` leaves at `at`. */
function leaving(n: number, k: number, at: number) {
  const previous = castOf(n + 1)
  const cast = previous.filter((_, i) => i !== k)
  const change = peopleChange(
    previous.map((m) => m.personId),
    cast.map((m) => m.personId),
    at,
  )
  return { previous, cast, change }
}

/** Cast of n where the last person joins at `at`. */
function joining(n: number, at: number) {
  const cast = castOf(n)
  const previous = cast.slice(0, n - 1)
  const change = peopleChange(
    previous.map((m) => m.personId),
    cast.map((m) => m.personId),
    at,
  )
  return { previous, cast, change }
}

function spots(characters: readonly Character[]) {
  return characters.map((c) => ({ x: c.root.position.x, y: c.root.position.y, z: c.root.position.z, yaw: c.root.rotation.y, visible: c.root.visible }))
}

/** Visible comic marks of `kind` ('z', '!', '?', 'heart') in the scene root. */
function marks(d: Direct, kind: string): THREE.Object3D[] {
  return d.root.children.filter((o) => o.name === `mark-${kind}` && o.visible)
}

/** Visible props held by `c` (cup, pot, stick) or worn on its head (the headtorch). */
function shown(c: Character, name: string): boolean {
  let found = false
  c.root.traverseVisible((o) => {
    if (o.name === name) found = true
  })
  return found
}

/** Problems of the current pose: feet off stage or off the rows, a head top in the bars band. `walking(i)`: feet allowed off stage (a newcomer walking in). */
function problems(d: Direct, time: number, tag: string, walking: (i: number) => boolean = () => false): string[] {
  const found: string[] = []
  const b = d.bounds
  d.characters.forEach((c, i) => {
    const { x, z } = c.root.position
    const feet = !walking(i)
    if (feet && (x < b.left - 0.05 || x > b.right + 0.05)) found.push(`${tag} t=${time.toFixed(2)} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
    if (feet && (z < DEEPEST || z > b.front + 0.1)) found.push(`${tag} t=${time.toFixed(2)} #${i} z ${z.toFixed(2)}`)
    found.push(...overBars(c, b, `${tag} t=${time.toFixed(2)} #${i}`))
  })
  for (const m of d.root.children) {
    if (!m.name.startsWith('mark-') || !m.visible) continue
    if (m.position.y + m.scale.y > b.ceiling(m.position.z) + 0.02) found.push(`${tag} t=${time.toFixed(2)} ${m.name} over the bars`)
  }
  return found
}

/** Longest act loop (s): one full loop is sampled. */
const LOOP = 24
const NAMES = Object.keys(SIZES) as (keyof typeof SIZES)[]
/** Longest walk-in (s): a newcomer's move lasts at most 5 s (reactions.ts). */
const WALK_IN_S = 5.2

describe('cast', () => {
  // Given 1, 2, 5, 8, 12 and 15 people (colours repeat past 12) on narrow, medium and wide stages
  // When the scene is built
  // Then there is exactly one character per person, in cast order, wearing that person's colour
  test.each([1, 2, 5, 8, 12, 15])('%i people: one character each, own id and colour', (n) => {
    for (const size of [SIZES.narrow, SIZES.medium, SIZES.wide]) {
      const cast = castOf(n)
      const d = direct(cast, size)
      expect(d.characters.map((c) => c.id)).toEqual(cast.map((m) => m.personId))
      expect(d.characters.map((c) => c.colour)).toEqual(cast.map((m) => m.colour))
      for (const c of d.characters) {
        const torso = c.body.children.find((child) => child instanceof THREE.Mesh)
        expect(torso instanceof THREE.Mesh && torso.material instanceof THREE.MeshToonMaterial && '#' + torso.material.color.getHexString().toUpperCase()).toBe(c.colour)
      }
    }
  })

  // Given a living stage of Le camp with three people, then four, then two
  // When the cast changes
  // Then the stage keeps one character per person
  test('on a living stage: cast count follows the people', () => {
    const living = createLivingStage({ scenario: camp, seed: 'fest-1', ambiance: 'during', castHere: true, cast: castOf(3) })
    living.layout(SIZES.medium)
    living.pose(1)
    expect(living.characters.map((c) => c.id)).toEqual(['p0', 'p1', 'p2'])
    living.setCast(castOf(4), 2)
    living.pose(2.5)
    expect(living.characters).toHaveLength(4)
    living.setCast(castOf(2), 5)
    living.pose(5.5)
    expect(living.characters.map((c) => c.id)).toEqual(['p0', 'p1'])
    living.dispose()
  })
})

describe('width classes and layouts', () => {
  // Given the stage widths of the app
  // When the landmarks are read
  // Then one-day cells, the phone card and short medium stages use the narrow camp; three and
  // seven days the wide one, with the van and the hiding tree; only seven days has the outer camp
  test('layout per width', () => {
    const L = (size: StageSize) => landmarks(direct([], size).bounds)
    for (const name of ['tiny', 'narrow', 'card'] as const) {
      expect(L(SIZES[name]).narrow).toBe(true)
      expect(L(SIZES[name]).hide.tree).toBe(false)
      expect(L(SIZES[name]).van).toBeNull()
    }
    expect(L({ width: 260, ...HEIGHT }).narrow).toBe(true)
    expect(L(SIZES.medium).narrow).toBe(false)
    expect(L(SIZES.medium).hide.tree).toBe(true)
    expect(L(SIZES.medium).outer).toBe(false)
    expect(L(SIZES.wide).outer).toBe(true)
  })

  // Given the stage just under and just over 13 world units wide (the wide camp's minimum)
  // When the landmarks are read
  // Then under it the narrow camp (the lost friend behind the tent), over it the wide one (behind
  // the tree); the outer camp only on a wide-class stage
  test('narrow / wide boundary at 13 world units', () => {
    let px = 260
    while (boundsOf({ width: px, ...HEIGHT }).width < 13 && px < 2000) px++
    for (const [width, narrow] of [
      [px - 1, true],
      [px, false],
    ] as const) {
      const b = boundsOf({ width, ...HEIGHT })
      const L = landmarks(b)
      expect(b.width < 13).toBe(narrow)
      expect(L.narrow).toBe(narrow)
      expect(L.hide.tree).toBe(!narrow)
      expect(L.van === null).toBe(narrow)
      expect(L.outer).toBe(!narrow && b.widthClass === 'wide')
    }
  })

  // Given the smallest cast stage (90 px)
  // When the landmarks are read
  // Then the hammock, the fire and both play tents stand inside the visible width
  test('tiny stage: the camp fits', () => {
    const b = direct([], SIZES.tiny).bounds
    const L = landmarks(b)
    for (const x of [L.hammock.x, L.fire.x, L.wrongTent.x, L.rightTent.x]) {
      expect(x).toBeGreaterThan(-b.width / 2)
      expect(x).toBeLessThan(b.width / 2)
    }
  })
})

describe('inside the stage, under the bars', () => {
  // Given 1, 2, 5, 8, 12 and 15 people on every stage size
  // When posed every quarter second over a whole loop
  // Then every foot is on stage and every head and mark stays under the festival bars
  test.each([1, 2, 5, 8, 12, 15])('%i people', (n) => {
    const found: string[] = []
    for (const [name, size] of Object.entries(SIZES)) {
      const d = direct(castOf(n), size)
      for (let t = 0; t < LOOP; t += 0.25) {
        d.pose(t)
        found.push(...problems(d, t, `${name} n=${n}`))
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('determinism', () => {
  // Given the same cast, size and times, built twice
  // When posed
  // Then every character is at the same place with the same pose
  test('same inputs, same poses', () => {
    for (const n of [1, 2, 4, 8]) {
      const a = direct(castOf(n), SIZES.medium)
      const b = direct(castOf(n), SIZES.medium)
      for (const t of [0.5, 7.3, 14.05, 21.65]) {
        a.pose(t)
        b.pose(t)
        expect(spots(a.characters)).toEqual(spots(b.characters))
      }
    }
  })

  // Given the backdrop and accents built twice for the same stage seed
  // When their graphs are compared
  // Then they hold the same objects at the same places
  test('same seed, same decor', () => {
    const picture = () => {
      const living = createLivingStage({ scenario: camp, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
      living.layout(SIZES.medium)
      const placed: string[] = []
      living.still.traverse((o) => placed.push(`${o.name}:${o.position.x.toFixed(4)}:${o.position.z.toFixed(4)}`))
      living.dispose()
      return placed
    }
    expect(picture()).toEqual(picture())
  })

  // Given every stage size of the app, with eight friends
  // When a living stage of Le camp is laid out
  // Then the backdrop is built and merged, three accents move with the cast, and the cast is complete
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: decor and cast build', (name) => {
    const living = createLivingStage({ scenario: camp, seed: 'fest-2', ambiance: 'during', castHere: true, cast: castOf(8) })
    living.layout(SIZES[name])
    living.pose(3)
    expect(living.still.getObjectByName('backdrop')?.children.length).toBeGreaterThan(0)
    expect(living.live.getObjectByName('accents')?.children).toHaveLength(3)
    expect(living.characters).toHaveLength(8)
    living.dispose()
  })

  // Given the scene's moving parts on an empty camp
  // When the accents are read
  // Then there are three, frozen in the still picture: the river, the fire and the duck
  test('three accents, frozen when nobody comes', () => {
    const living = createLivingStage({ scenario: camp, seed: 'fest-1', ambiance: 'during', castHere: true, cast: [] })
    living.layout(SIZES.medium)
    living.pose(1)
    expect(living.animated(1)).toBe(false)
    const accents = living.still.getObjectByName('accents')
    expect(accents?.children.map((o) => o.name)).toEqual(['accent-river', 'accent-fire', 'accent-duck'])
    living.dispose()
  })
})

describe('acts', () => {
  // Given one friend alone
  // When posed at its best moments (SCENE.md)
  // Then it jumps out of the wrong tent with "!" and a headtorch, then sleeps in the hammock under "z"
  test('alone: headtorch, wrong tent, nap', () => {
    const d = direct(castOf(1), SIZES.medium)
    const [c] = d.characters
    d.pose(3.5)
    expect(marks(d, '!')).toHaveLength(1)
    expect(shown(c, 'camp-torch')).toBe(true)
    d.pose(11.6)
    expect(marks(d, 'heart')).toHaveLength(1)
    d.pose(15)
    expect(c.root.rotation.x).toBeLessThan(-1.2)
    expect(marks(d, 'z').length).toBeGreaterThan(0)
    expect(shown(c, 'camp-torch')).toBe(false)
  })

  // Given two friends
  // When posed at the pour, the burn, on the hammock and at the kick
  // Then a chai stream joins them, the burnt one shows "!", the sitter sits high on the hammock and flies off
  test('two: chai pour, burnt hand, hammock kick', () => {
    const d = direct(castOf(2), SIZES.medium)
    const [a, b] = d.characters
    d.pose(1)
    const seated = b.root.position.y
    d.pose(4.2)
    const stream = d.root.getObjectByName('camp-chai')
    expect(stream?.visible).toBe(true)
    expect(shown(a, 'camp-pot')).toBe(true)
    expect(shown(b, 'prop-cup')).toBe(true)
    d.pose(5.6)
    expect(marks(d, '!')).toHaveLength(1)
    expect(d.root.getObjectByName('camp-chai')?.visible).toBe(false)
    d.pose(13.8)
    expect(a.root.rotation.x).toBeLessThan(-1.2)
    expect(b.root.position.y).toBeGreaterThan(seated + 0.25)
    d.pose(15.0)
    expect(marks(d, '!')).toHaveLength(1)
    d.pose(16.2)
    expect(marks(d, '?')).toHaveLength(1)
    expect(b.root.position.y).toBeLessThan(seated + 0.05)
  })

  // Given four friends round the fire
  // When the beat goes round, the fire is poked and the cups are raised
  // Then one drummer at a time stands high, sparks fly, and every cup shows at the cheers
  test('three to five: drum beat, sparks, cheers', () => {
    const d = direct(castOf(4), SIZES.medium)
    d.pose(2.4)
    const ys = d.characters.map((c) => c.root.position.y)
    const high = ys.filter((y) => y > Math.min(...ys) + 0.1)
    expect(high).toHaveLength(1)
    d.pose(10.6)
    expect(d.root.getObjectByName('swarm')?.visible).toBe(true)
    expect(marks(d, '!')).toHaveLength(1)
    d.pose(16.5)
    for (const c of d.characters) expect(shown(c, 'prop-cup')).toBe(true)
    d.pose(20)
    expect(d.root.getObjectByName('swarm')?.visible).toBe(false)
  })

  // Given a different poker each loop
  // When two loops are compared
  // Then the one walking round the fire is another friend
  test('the poker changes each loop', () => {
    const d = direct(castOf(4), SIZES.medium)
    const poker = (t: number) => {
      d.pose(t)
      return d.characters.findIndex((c) => shown(c, 'camp-stick'))
    }
    const loop = 5.0 + 1.4 + 0.6 + 1.0 + 2.2 + 0.6 + 0.8 + 0.5 + 1.1 + 2.6 + 1.2 + 1.2
    expect(poker(9)).toBeGreaterThanOrEqual(0)
    expect(poker(9 + loop)).not.toBe(poker(9))
  })

  // Given 6 and 15 friends on one, three and seven days
  // When posed at the best moments of the act (SCENE.md "Six and more")
  // Then they chat in rows with cups; "?" when they notice; the lost one hides behind the tree
  // (behind the tent on one day) inside the stage; the finder shows "!"; one heart over the group
  // hug round the lost one; the hug topples both ways, with "!"; nobody leaves the stage
  test.each(
    (['narrow', 'medium', 'wide'] as const).flatMap((name) => [6, 15].map((n) => [name, n] as const)),
  )('six and more (%s, %i): chat, lost, search, found, group hug, topple', (name, n) => {
    const d = direct(castOf(n), SIZES[name])
    const L = landmarks(d.bounds)
    const lost = d.characters[n - 1]
    const others = d.characters.slice(0, n - 1)
    const found: string[] = []
    const moment = (t: number) => {
      d.pose(t)
      found.push(...problems(d, t, `${name} n=${n}`))
    }
    moment(0.5)
    for (const c of others) expect(shown(c, 'prop-cup')).toBe(true)
    const rows = L.narrow ? [0.5, -0.2, -0.85] : [0.35, -0.75]
    const depths = new Set(others.map((c) => rows.findIndex((z) => Math.abs(c.root.position.z - z) < 1e-6)))
    expect([...depths].sort()).toEqual(rows.map((_, k) => k))
    moment(4)
    expect(marks(d, '?')).toHaveLength(1)
    moment(8)
    expect(marks(d, '?')).toHaveLength(1)
    expect(L.hide.tree).toBe(!L.narrow)
    if (L.narrow) expect(L.hide.x).toBe(L.rightTent.x)
    const p = lost.root.position
    expect(p.x).toBeGreaterThanOrEqual(d.bounds.left)
    expect(p.x).toBeLessThanOrEqual(d.bounds.right)
    expect(Math.abs(p.x - L.hide.x)).toBeLessThan(0.7)
    // Behind it: further from the camera than the tree or the tent.
    expect(p.z).toBeLessThan(L.hide.z)
    moment(9)
    const bang = marks(d, '!')
    expect(bang).toHaveLength(1)
    expect(Math.abs(bang[0].position.x - d.characters[2].root.position.x)).toBeLessThan(0.5)
    moment(12.5)
    const heart = marks(d, 'heart')
    expect(heart).toHaveLength(1)
    expect(Math.abs(heart[0].position.x - lost.root.position.x)).toBeLessThan(0.5)
    const xs = d.characters.map((c) => c.root.position.x)
    // Shoulder to shoulder: neighbours in the hug stand 0.44 apart (hugSpot).
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(L.narrow ? d.bounds.width : 0.44 * n + 0.5)
    moment(14.25)
    const tilts = d.characters.map((c) => c.root.rotation.z)
    for (const z of tilts) expect(Math.abs(z)).toBeGreaterThan(0.2)
    expect(tilts.some((z) => z > 0) && tilts.some((z) => z < 0)).toBe(true)
    moment(14.7)
    expect(marks(d, '!')).toHaveLength(1)
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('clicks', () => {
  // Given two friends and a click on the one lying in the hammock at 14, on every stage size
  // When posed just after and a second later
  // Then it jerks up with "!" and falls out, then sits dazed on the ground under "?"
  test.each(NAMES)('%s: in the hammock: falls out, dazed', (name) => {
    const d = direct(castOf(2), SIZES[name])
    const clicks = [{ id: 'p0', time: 14 }]
    d.pose(14.3, clicks)
    expect(marks(d, '!').length).toBeGreaterThan(0)
    d.pose(15.5, clicks)
    const c = d.characters[0]
    expect(c.root.rotation.x).toBeGreaterThan(-0.5)
    expect(c.root.position.y).toBeLessThan(0.1)
    expect(marks(d, '?').length).toBeGreaterThan(0)
    expect(problems(d, 15.5, name)).toEqual([])
  })

  // Given 4, 8 and 15 friends (fire, search) on every stage size and a click on the third at 2
  // When posed at 4, in the hug
  // Then one to three friends have run to it and hug it under one heart; the caller and the huggers
  // keep out of the fire (except on the 90 px stage, narrower than the fire's clear ring: the stage
  // edge wins there); everyone stays on stage and under the bars
  test.each(NAMES.flatMap((name) => [4, 8, 15].map((n) => [name, n] as const)))('%s, %i people: the nearest run in for a hug', (name, n) => {
    const d = direct(castOf(n), SIZES[name])
    const plain = direct(castOf(n), SIZES[name])
    const L = landmarks(d.bounds)
    d.pose(4, [{ id: 'p2', time: 2 }])
    plain.pose(4)
    const me = d.characters[2].root.position
    // On a crowded stage friends stand close anyway: a hugger is one the click moved next to the caller.
    const huggers = d.characters.filter((c, i) => {
      const p = c.root.position
      const q = plain.characters[i].root.position
      return i !== 2 && Math.hypot(p.x - me.x, p.z - me.z) < 0.8 && Math.hypot(p.x - q.x, p.z - q.z) > 0.05
    })
    expect(huggers.length).toBeGreaterThanOrEqual(1)
    expect(huggers.length).toBeLessThanOrEqual(3)
    expect(marks(d, 'heart')).toHaveLength(1)
    if (name !== 'tiny') for (const c of [d.characters[2], ...huggers]) expect(Math.hypot(c.root.position.x - L.fire.x, c.root.position.z - L.fire.z)).toBeGreaterThan(0.75)
    expect(problems(d, 4, `${name} n=${n}`)).toEqual([])
  })

  // Given one friend alone and a click at 3, on every stage size
  // When posed at 4 and 6.8
  // Then it calls with "!", nobody comes: it hugs itself under a heart, on stage
  test.each(NAMES)('%s: alone: calls, nobody comes, self-hug', (name) => {
    const d = direct(castOf(1), SIZES[name])
    d.pose(4, [{ id: 'p0', time: 3 }])
    expect(marks(d, '!')).toHaveLength(1)
    d.pose(6.8, [{ id: 'p0', time: 3 }])
    expect(marks(d, 'heart')).toHaveLength(1)
    expect(problems(d, 6.8, name)).toEqual([])
  })

  // Given a click on someone who is not in the cast, or a later click on another
  // When posed, and long after
  // Then nothing throws, the latest click wins, and the act resumes as without clicks
  test('unknown ids are ignored; the latest click wins; the act resumes', () => {
    const plain = direct(castOf(4), SIZES.medium)
    const d = direct(castOf(4), SIZES.medium)
    d.pose(4, [{ id: 'nobody', time: 3 }])
    plain.pose(4)
    expect(spots(d.characters)).toEqual(spots(plain.characters))
    const clicks = [
      { id: 'p0', time: 3 },
      { id: 'p3', time: 3.5 },
    ]
    d.pose(3.6, clicks)
    plain.pose(3.6)
    expect(spots(d.characters)[3]).not.toEqual(spots(plain.characters)[3])
    d.pose(15, clicks)
    plain.pose(15)
    expect(spots(d.characters)).toEqual(spots(plain.characters))
  })
})

describe('arriving and leaving', () => {
  // Given 3, 8 and 15 friends, the last arriving at 4, on every stage size
  // When posed at the change, once its walk is over, and later
  // Then the newcomer starts off stage, is on stage after its walk, and ends at its place in the act
  test.each(NAMES.flatMap((name) => [3, 8, 15].map((n) => [name, n] as const)))('%s, %i people: walk-in from off stage to its place', (name, n) => {
    const { cast, change, previous } = joining(n, 4)
    const d = direct(cast, SIZES[name], change, previous)
    d.pose(4)
    expect(Math.abs(d.characters[n - 1].root.position.x)).toBeGreaterThan(d.bounds.width / 2)
    d.pose(4 + WALK_IN_S)
    expect(problems(d, 4 + WALK_IN_S, `${name} n=${n}`)).toEqual([])
    d.pose(12)
    const settled = direct(cast, SIZES[name])
    settled.pose(12)
    expect(spots(d.characters).map((s) => [s.x, s.z])).toEqual(spots(settled.characters).map((s) => [s.x, s.z]))
  })

  // Given four friends and the second leaving at 4, on every stage size
  // When posed through the farewell
  // Then it waves at its place, walks off, is gone before FAREWELL_S, and the others settle
  test.each(NAMES)('%s: goodbye in the middle', (name) => {
    const { cast, change, previous } = leaving(3, 1, 4)
    const d = direct(cast, SIZES[name], change, previous)
    expect(d.leavers).toHaveLength(1)
    expect(d.characters).toHaveLength(3)
    d.pose(4.3)
    const leaver = d.leavers[0]
    expect(leaver.root.visible).toBe(true)
    expect(leaver.root.position.x).toBeGreaterThan(d.bounds.left)
    expect(leaver.root.position.x).toBeLessThan(d.bounds.right)
    d.pose(4 + FAREWELL_S - 0.05)
    expect(leaver.root.visible).toBe(false)
    d.pose(12)
    const settled = direct(cast, SIZES[name])
    settled.pose(12)
    expect(spots(d.characters).map((s) => [s.x, s.z])).toEqual(spots(settled.characters).map((s) => [s.x, s.z]))
  })

  // Given the last friend leaving while asleep in the hammock (15 s into its loop), on every stage size
  // When the scene is built for the farewell
  // Then it has no character, one leaver who first gets out of the hammock, waves and is gone before FAREWELL_S
  test.each(NAMES)('%s: the last one leaving, from the hammock', (name) => {
    const { cast, change, previous } = leaving(0, 0, 15)
    const d = direct(cast, SIZES[name], change, previous)
    expect(d.characters).toHaveLength(0)
    d.pose(15.05)
    expect(d.leavers[0].root.rotation.x).toBeLessThan(-0.8)
    d.pose(15.8)
    expect(d.leavers[0].root.visible).toBe(true)
    expect(d.leavers[0].root.rotation.x).toBeCloseTo(0)
    d.pose(15 + FAREWELL_S - 0.05)
    expect(d.leavers[0].root.visible).toBe(false)
  })

  // Given five friends round the fire and the two at the back (left and right) leaving together at 1
  // When the three who stay wave them off, on every stage size
  // Then each waves at the leaver nearest to it still on stage, exactly where that leaver is drawn
  test.each(NAMES)('%s: two leave at once: each friend waves at the nearest one', (name) => {
    const previous = castOf(5)
    const cast = previous.filter((m) => m.personId !== 'p2' && m.personId !== 'p3')
    const change = peopleChange(
      previous.map((m) => m.personId),
      cast.map((m) => m.personId),
      1,
    )
    const d = direct(cast, SIZES[name], change, previous)
    const plan = castPlan(landmarks(d.bounds), cast.map((m) => m.personId), change)
    let second = 0
    for (let t = 1; t < 1 + FAREWELL_S; t += 0.1) {
      d.pose(t)
      const drawn = d.leavers.filter((c) => c.root.visible).map((c) => c.root.position.x)
      cast.forEach((_, i) => {
        const st = base(plan, i, t)
        const greet = st.poses.find((p) => p.k === 'greet')
        if (!greet || greet.k !== 'greet' || drawn.length === 0) return
        const nearest = drawn.reduce((a, b) => (Math.abs(b - st.x) < Math.abs(a - st.x) ? b : a))
        expect(greet.at.x).toBeCloseTo(nearest, 6)
        if (nearest !== drawn[0]) second++
      })
    }
    // Somebody waved at the second leaver (else the test proves nothing).
    expect(second).toBeGreaterThan(0)
  })

  // Given a click on the first of two friends at 3.8 and a third arriving at 4
  // When posed at 4.8
  // Then the click reaction goes on while the newcomer walks in
  test('a click survives a join', () => {
    const { cast, change, previous } = joining(3, 4)
    const plain = direct(cast, SIZES.medium, change, previous)
    const d = direct(cast, SIZES.medium, change, previous)
    plain.pose(4.8)
    d.pose(4.8, [{ id: 'p0', time: 3.8 }])
    expect(spots(d.characters)[0]).not.toEqual(spots(plain.characters)[0])
    expect(Math.abs(d.characters[2].root.position.x - plain.characters[2].root.position.x)).toBeLessThan(1e-9)
  })

  // Given a third friend arriving at 4 and a fourth at 5, while the third still walks in
  // When posed 60 times a second around both
  // Then the third keeps walking from where it was (the chained change is animated, never cut)
  test('a chained join keeps the first walk', () => {
    const four = castOf(4)
    const first = peopleChange(['p0', 'p1'], ['p0', 'p1', 'p2'], 4)
    const second = peopleChange(['p0', 'p1', 'p2'], ['p0', 'p1', 'p2', 'p3'], 5, first)
    expect(second?.chained).not.toBeNull()
    const d = direct(four, SIZES.medium, second, four.slice(0, 3))
    const once = direct(four.slice(0, 3), SIZES.medium, first, four.slice(0, 2))
    const settled = direct(four.slice(0, 3), SIZES.medium)
    once.pose(4.95)
    settled.pose(4.95)
    d.pose(4.95)
    // Still on its way at the second change, and the chained build plays the same walk.
    expect(Math.abs(once.characters[2].root.position.x - settled.characters[2].root.position.x)).toBeGreaterThan(0.3)
    expect(d.characters[2].root.position.x).toBeCloseTo(once.characters[2].root.position.x, 6)
    const found = jumps(d, 4, 9, 'chained', [], (i, t) => i >= 2 && t < 5 + WALK_IN_S)
    expect(found.slice(0, 8)).toEqual([])
  })
})

/**
 * Horizontal step of every visible cast member between frames 1/60 s apart, over [from, to], and the
 * problems() of every frame (a hug near an edge must not leave the stage). `walking(i, t)`: a newcomer
 * still walking in, its feet allowed off stage.
 */
function jumps(d: Direct, from: number, to: number, tag: string, clicks: readonly TimedClick[] = [], walking: (i: number, t: number) => boolean = () => false): string[] {
  const found: string[] = []
  let last: ReturnType<typeof spots> | null = null
  for (let k = 0; from + k / 60 <= to; k++) {
    const t = from + k / 60
    d.pose(t, clicks)
    found.push(...problems(d, t, tag, (i) => walking(i, t)))
    const now = spots(d.characters)
    if (last) {
      now.forEach((p, i) => {
        const q = last?.[i]
        if (q && p.visible && q.visible && Math.hypot(p.x - q.x, p.z - q.z) > 0.2) found.push(`${tag} #${i} t=${t.toFixed(3)} by ${Math.hypot(p.x - q.x, p.z - q.z).toFixed(2)}`)
      })
    }
    last = now
  }
  return found
}

describe('60 Hz sampler', () => {
  // Given 1 to 12 people at narrow, medium and wide widths
  // When posed 60 times a second over a whole loop
  // Then nobody moves more than 0.2 world units between two frames (no teleport)
  test.each([1, 2, 3, 4, 5, 6, 8, 12])('%i people over one loop', (n) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, LOOP, `${name} n=${n}`))
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given joins, goodbyes and clicks (asleep, at the fire, in the search) on every stage size
  // When posed 60 times a second around them
  // Then the cast never jumps, and every foot, head and mark stays on stage and under the bars
  // (a newcomer's feet only once its walk-in is over)
  // (one test per size: each stays short under a loaded machine)
  test.each(NAMES)('%s: changes and clicks', (name) => {
    const found: string[] = []
    const size = SIZES[name]
    for (const [n, at] of [
      [2, 4],
      [3, 7.3],
      [6, 11.6],
      [15, 2],
    ]) {
      const join = joining(n, at)
      found.push(...jumps(direct(join.cast, size, join.change, join.previous), at - 0.5, at + 6, `${name} join n=${n} at=${at}`, [], (i, t) => i === n - 1 && t < at + WALK_IN_S))
      const leave = leaving(n, 1, at)
      found.push(...jumps(direct(leave.cast, size, leave.change, leave.previous), at - 0.5, at + 6, `${name} leave n=${n} at=${at}`))
    }
    for (const [n, clicks] of [
      [1, [{ id: 'p0', time: 2.5 }, { id: 'p0', time: 2.9 }, { id: 'p0', time: 15 }]],
      [2, [{ id: 'p0', time: 14 }, { id: 'p1', time: 14.5 }]],
      [4, [{ id: 'p1', time: 3.7 }, { id: 'p3', time: 6.0 }, { id: 'p2', time: 6.5 }]],
      [8, [{ id: 'p3', time: 2.0 }, { id: 'p3', time: 2.3 }, { id: 'p7', time: 6.0 }]],
      [15, [{ id: 'p0', time: 1.0 }, { id: 'p14', time: 8.0 }, { id: 'p7', time: 12.0 }]],
    ] as const) {
      found.push(...jumps(direct(castOf(n), size), 0, 20, `${name} click n=${n}`, clicks))
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})
