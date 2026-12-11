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
import { swim } from '@/features/scenes/scenarios/swim'
import { actOf } from '@/features/scenes/scenarios/swim/acts'
import { CHEST, DECK, deckAt, layout } from '@/features/scenes/scenarios/swim/layout'
import { CLICK_LIMIT } from '@/features/scenes/scenarios/swim/reactions'

// 006 T116: La baignade ported from the spike (spike/scenarios/swim.ts and swim/). The spike's dev
// check (swim/check.ts) runs here on the scene graph, without a renderer: one character per person,
// feet on stage and heads under the bars, the same pose for the same inputs, the acts' timing,
// clicks (bounded reaction recursion), walk-in, goodbye, chained changes, and a 60 Hz sampler.

const HEIGHT = { height: 150, freeHeight: 95 }
const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  card: { width: 343, height: 220, freeHeight: 160 },
}
/** Head radius over the head centre, hat included (spike check: 0.33). */
const HEAD_TOP = 0.33
/** Longest act loop (two people: 24 s) and a bit. */
const LOOP = 25

function castOf(n: number): CastMember[] {
  return Array.from({ length: n }, (_, i) => ({ personId: `p${i}`, colour: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

interface Direct {
  bounds: Bounds
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

/** Every leaver of a change and of the changes it chains (the living stage passes the latest ones). */
function leftOf(change: PeopleChange | null): string[] {
  return change ? [...change.left, ...leftOf(change.chained)] : []
}

function direct(cast: readonly CastMember[], size: StageSize, change: PeopleChange | null = null, previous: readonly CastMember[] = []): Direct {
  const background = createBackground(new THREE.Group(), 'river', STAGE_SKIES.river, 0.5)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const gone = leftOf(change)
  const leaving = previous.filter((m) => gone.includes(m.personId))
  const ctx: ScenarioContext = {
    key: 'swim',
    seed: 'fest-1',
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`swim:fest-1:${label}`)),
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
      const c = createCharacter(person, index, options)
      made.push(c)
      if (leaver) leavers.push(c)
      root.add(c.root)
      return c
    },
  }
  const stage = swim.build(ctx)
  return {
    bounds,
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

const ids = (cast: readonly CastMember[]) => cast.map((m) => m.personId)

/** Cast of n where the person at `k` of n + 1 leaves at `at`. */
function leaving(n: number, k: number, at: number) {
  const previous = castOf(n + 1)
  const cast = previous.filter((_, i) => i !== k)
  return { previous, cast, change: peopleChange(ids(previous), ids(cast), at) }
}

/** Cast of n where the last person joins at `at`. */
function joining(n: number, at: number) {
  const cast = castOf(n)
  const previous = cast.slice(0, n - 1)
  return { previous, cast, change: peopleChange(ids(previous), ids(cast), at) }
}

function spots(characters: readonly Character[]) {
  return characters.map((c) => ({ x: c.root.position.x, y: c.root.position.y, z: c.root.position.z, yaw: c.root.rotation.y, visible: c.root.visible }))
}

const head = new THREE.Vector3()

/** Seen on the stage: visible and not past a side edge (half a character over it is out of view). */
function inView(c: Character, b: Bounds): boolean {
  return c.root.visible && Math.abs(c.root.position.x) < b.width / 2 + 0.1
}

/** Problems of the current pose: feet off stage or out of the lake's rows, a head top in the bars band. */
function problems(d: Direct, time: number, tag: string, feet = true): string[] {
  const found: string[] = []
  const b = d.bounds
  d.characters.forEach((c, i) => {
    if (!c.root.visible) return
    const { x, z } = c.root.position
    if (feet && (x < b.left - 0.05 || x > b.right + 0.05)) found.push(`${tag} t=${time.toFixed(2)} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
    if (feet && (z < b.back - 0.1 || z > 1.5)) found.push(`${tag} t=${time.toFixed(2)} #${i} z ${z.toFixed(2)}`)
    c.headWorld(head)
    if (head.y + HEAD_TOP > b.ceiling(head.z) + 0.02) found.push(`${tag} t=${time.toFixed(2)} #${i} head top ${(head.y + HEAD_TOP).toFixed(2)} over ${b.ceiling(head.z).toFixed(2)}`)
  })
  return found
}

describe('cast', () => {
  // Given 1, 2, 5, 8, 12 and 15 people (colours repeat past 12) on narrow, medium and wide stages
  // When the scene is built
  // Then there is exactly one character per person, in cast order, wearing that person's colour
  test.each([1, 2, 5, 8, 12, 15])('%i people: one character each, own id and colour', (n) => {
    for (const size of [SIZES.narrow, SIZES.medium, SIZES.wide]) {
      const cast = castOf(n)
      const d = direct(cast, size)
      expect(d.characters.map((c) => c.id)).toEqual(ids(cast))
      expect(d.characters.map((c) => c.colour)).toEqual(cast.map((m) => m.colour))
    }
  })

  // Given a living stage of La baignade with three people, then four, then two
  // When the cast changes
  // Then the stage keeps one character per person
  test('on a living stage: cast count follows the people', () => {
    const living = createLivingStage({ scenario: swim, seed: 'fest-1', ambiance: 'during', castHere: true, cast: castOf(3) })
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

describe('layouts', () => {
  // Given the stage widths of the app
  // When the lake is laid out
  // Then narrow stages and the phone card take the one-day lake, the others the week lake; the
  // smallest stage squeezes the one-day lake so the jetty, landing spot and waterfall stay on stage
  test('one-day lake on narrow stages, every landmark on stage', () => {
    for (const [name, size] of Object.entries(SIZES)) {
      const b = direct([], size).bounds
      const L = layout(b)
      expect(L.one, name).toBe(name === 'tiny' || name === 'narrow' || name === 'card')
      for (const x of [L.root.x, L.tip.x, L.land.x, L.fall.x, L.ladderWater.x, L.ring.x - L.ring.rx, L.ring.x + L.ring.rx]) {
        expect(x, name).toBeGreaterThanOrEqual(b.left - 0.05)
        expect(x, name).toBeLessThanOrEqual(b.right + 0.05)
      }
      expect(L.duck.x1, name).toBeGreaterThan(L.duck.x0)
    }
    // The prototype's one-day and three-day stages are not squeezed.
    expect(layout(direct([], SIZES.narrow).bounds).squeeze).toBe(1)
    expect(layout(direct([], SIZES.tiny).bounds).squeeze).toBeLessThan(0.5)
  })

  test('act per group size', () => {
    expect([0, 1, 2, 3, 5, 6, 12, 15].map(actOf)).toEqual(['solo', 'solo', 'pair', 'queue', 'queue', 'synchro', 'synchro', 'synchro'])
  })
})

describe('inside the stage, under the bars', () => {
  // Given 1 to 15 people on every stage size
  // When posed every quarter second over a whole loop
  // Then every visible foot is on stage and every head stays under the festival bars
  test.each([1, 2, 3, 4, 5, 6, 8, 12, 15])('%i people', (n) => {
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
  // Given the same cast, size, times and clicks, built twice
  // When posed
  // Then every character is at the same place with the same pose
  test('same inputs, same poses', () => {
    const clicks = [{ id: 'p0', time: 3.1 }]
    for (const n of [1, 2, 4, 8]) {
      const a = direct(castOf(n), SIZES.medium)
      const b = direct(castOf(n), SIZES.medium)
      for (const t of [0.5, 3.6, 7.3, 14.05, 21.65]) {
        a.pose(t, clicks)
        b.pose(t, clicks)
        expect(spots(a.characters)).toEqual(spots(b.characters))
      }
    }
  })

  test('same seed, same decor', () => {
    const picture = () => {
      const living = createLivingStage({ scenario: swim, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
      living.layout(SIZES.medium)
      const placed: string[] = []
      living.still.traverse((o) => placed.push(`${o.name}:${o.position.x.toFixed(4)}:${o.position.z.toFixed(4)}`))
      living.dispose()
      return placed
    }
    expect(picture()).toEqual(picture())
  })

  // Given every stage size of the app, with eight friends
  // When a living stage of La baignade is laid out
  // Then the backdrop is built, three accents move with the cast, and the cast is complete
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: decor and cast build', (name) => {
    const living = createLivingStage({ scenario: swim, seed: 'fest-2', ambiance: 'during', castHere: true, cast: castOf(8) })
    living.layout(SIZES[name])
    living.pose(3)
    expect(living.still.getObjectByName('backdrop')?.children.length).toBeGreaterThan(0)
    expect(living.live.getObjectByName('accents')?.children).toHaveLength(3)
    expect(living.characters).toHaveLength(8)
    living.dispose()
  })

  test('three accents: the waterfall, the ripples, the duck', () => {
    const living = createLivingStage({ scenario: swim, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
    living.layout(SIZES.medium)
    expect(living.still.getObjectByName('accents')?.children.map((o) => o.name)).toEqual(['accent-waterfall', 'accent-river', 'accent-duck'])
    living.dispose()
  })

  test('the lake background with water', () => {
    expect(swim.background).toEqual({ kind: 'river', water: true })
  })
})

describe('acts', () => {
  // Given one friend alone (a 17 s loop)
  // When posed at the cannonball and under the waterfall
  // Then it flies above the deck, then stands chest-deep at the waterfall's foot
  test('alone: cannonball, then the shower', () => {
    const d = direct(castOf(1), SIZES.medium)
    const L = layout(d.bounds)
    d.pose(6.0)
    expect(d.characters[0].root.position.y).toBeGreaterThan(DECK)
    d.pose(12.6)
    const c = d.characters[0].root.position
    expect(Math.abs(c.x - L.shower.x)).toBeLessThan(0.05)
    expect(c.y).toBeGreaterThan(CHEST)
    expect(c.y).toBeLessThan(0)
  })

  // Given two friends
  // When posed at the push, the splash fight and the shoulder ride
  // Then the pushed one falls, they face each other to fight, and one rides on the other
  test('two: push, splash fight, shoulder ride', () => {
    const d = direct(castOf(2), SIZES.medium)
    const [a, b] = d.characters
    d.pose(2.4)
    expect(b.root.position.y).toBeGreaterThan(CHEST)
    d.pose(7.0)
    expect(a.root.position.x).toBeLessThan(b.root.position.x)
    expect(a.root.rotation.y).toBeGreaterThan(0.3)
    expect(b.root.rotation.y).toBeLessThan(-0.3)
    d.pose(11)
    expect(Math.abs(a.root.position.x - b.root.position.x)).toBeLessThan(0.1)
    expect(b.root.position.y).toBeGreaterThan(a.root.position.y + 0.8)
  })

  // Given four friends in the queue
  // When the judges give their marks
  // Then a judge in the water holds a white card up
  test('queue: judges hold cards up', () => {
    const d = direct(castOf(4), SIZES.medium)
    d.pose(7.5)
    const cards: THREE.Object3D[] = []
    for (const c of d.characters) c.root.traverse((o) => o instanceof THREE.Mesh && o.geometry === G.box && cards.push(o))
    expect(cards).toHaveLength(4)
    expect(cards.filter((o) => o.visible).length).toBeGreaterThan(0)
  })

  // Given six, eight and twelve friends doing the dolphin wave
  // When posed through it
  // Then at most about half of them are under the water at once, and someone dives
  test.each([6, 8, 12])('%i: the dolphin wave never hides more than half', (n) => {
    const d = direct(castOf(n), SIZES.medium)
    let most = 0
    for (let t = 0; t < 16; t += 1 / 30) {
      d.pose(t)
      most = Math.max(most, d.characters.filter((c) => !c.root.visible).length)
    }
    expect(most).toBeGreaterThan(0)
    expect(most).toBeLessThanOrEqual(Math.ceil(n / 2))
  })

  // Given eight friends in the fan
  // When posed in the middle of it
  // Then one is lifted on a friend's shoulders
  test('eight: fan with a lift', () => {
    const d = direct(castOf(8), SIZES.medium)
    d.pose(8.5)
    const ys = d.characters.map((c) => c.root.position.y).sort((x, y) => y - x)
    expect(ys[0]).toBeGreaterThan(0.3)
    expect(ys[1]).toBeLessThan(0)
  })
})

describe('clicks', () => {
  /** First time in [from, to) at which cast member `i` stands on dry land (deck or bank), from a plain run. */
  function onLand(n: number, i: number, from: number, to: number): number {
    const d = direct(castOf(n), SIZES.medium)
    for (let t = from; t < to; t += 0.1) {
      d.pose(t)
      const c = d.characters[i]
      if (c.root.position.y > -0.05 && c.root.position.y < DECK + 0.1 && c.legL.visible && c.shadow.visible) return t
    }
    throw new Error('never on land')
  }

  // Given four friends and a click on one on dry land
  // When posed after the click
  // Then it windmills, falls into the water, and the scene differs from the plain one
  test('on land with friends: pushed in', () => {
    const t = onLand(4, 2, 4, 12)
    const plain = direct(castOf(4), SIZES.medium)
    const clicked = direct(castOf(4), SIZES.medium)
    const clicks = [{ id: 'p2', time: t }]
    clicked.pose(t + 0.3, clicks)
    plain.pose(t + 0.3)
    expect(spots(clicked.characters)).not.toEqual(spots(plain.characters))
    clicked.pose(t + 1.6, clicks)
    expect(clicked.characters[2].root.position.y).toBeLessThan(-0.3)
  })

  // Given one friend walking on the jetty and a click
  // When posed after it
  // Then it slips, feet up, and falls in by itself
  test('alone on land: slips in', () => {
    const d = direct(castOf(1), SIZES.medium)
    const clicks = [{ id: 'p0', time: 1.5 }]
    d.pose(1.9, clicks)
    expect(d.characters[0].legL.rotation.x).toBeLessThan(-0.5)
    d.pose(3.2, clicks)
    expect(d.characters[0].root.position.y).toBeLessThan(-0.3)
  })

  // Given one friend floating and a click
  // When posed after it
  // Then it dives head first, stays shallow, and comes up further on
  test('in the water: dives', () => {
    const plain = direct(castOf(1), SIZES.medium)
    const d = direct(castOf(1), SIZES.medium)
    const clicks = [{ id: 'p0', time: 8.5 }]
    d.pose(9.1, clicks)
    expect(d.characters[0].root.rotation.x).toBeGreaterThan(1)
    expect(d.characters[0].root.position.y).toBeGreaterThan(CHEST - 0.01)
    d.pose(9.9, clicks)
    plain.pose(9.9)
    expect(Math.abs(d.characters[0].root.position.x - plain.characters[0].root.position.x)).toBeGreaterThan(0.3)
  })

  // Given one friend in the air (the cannonball) and a click
  // When posed just after
  // Then it belly flops flat on the water
  test('in the air: belly flop', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(5.8, [{ id: 'p0', time: 5.75 }])
    expect(d.characters[0].root.rotation.x).toBeGreaterThan(1)
  })

  // Given two friends in the shoulder ride
  // When the rider or the carrier is clicked
  // Then the rider tips off backwards either way
  test.each(['p1', 'p0'])('shoulder ride: click on %s, the rider falls off', (id) => {
    const d = direct(castOf(2), SIZES.medium)
    d.pose(11.3, [{ id, time: 11 }])
    expect(d.characters[1].root.rotation.x).toBeLessThan(-0.3)
  })

  // Given four friends and a click at 6
  // When posed long after
  // Then the act is as without the click
  test('the act resumes', () => {
    const plain = direct(castOf(4), SIZES.medium)
    const clicked = direct(castOf(4), SIZES.medium)
    const clicks = [{ id: 'p3', time: 6 }]
    plain.pose(16)
    clicked.pose(16, clicks)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  test('unknown ids are ignored', () => {
    const plain = direct(castOf(4), SIZES.medium)
    const d = direct(castOf(4), SIZES.medium)
    d.pose(5, [{ id: 'nobody', time: 4 }])
    plain.pose(5)
    expect(spots(d.characters)).toEqual(spots(plain.characters))
  })

  // Given hundreds of clicks on everybody within a few seconds (reactions on reactions)
  // When posed
  // Then only the latest CLICK_LIMIT count: the reaction recursion stays bounded, nothing throws
  test('bounded reaction recursion', () => {
    for (const n of [1, 2, 5, 12]) {
      const many: TimedClick[] = Array.from({ length: 300 }, (_, k) => ({ id: `p${(k * 7) % n}`, time: 4 + k * 0.01 }))
      const a = direct(castOf(n), SIZES.medium)
      const b = direct(castOf(n), SIZES.medium)
      for (const t of [7.05, 8.4, 10]) {
        a.pose(t, many)
        b.pose(t, many.slice(-CLICK_LIMIT))
        const s = spots(a.characters)
        expect(s).toEqual(spots(b.characters))
        for (const p of s) expect(Number.isFinite(p.x + p.y + p.z + p.yaw)).toBe(true)
      }
    }
  })
})

describe('arriving and leaving', () => {
  // Given two friends and a third arriving at 5
  // When posed at the change and once everything settled
  // Then the newcomer starts off stage and ends at its place in the act
  test('walk-in: from off stage to its place', () => {
    const { cast, change, previous } = joining(3, 5)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(5)
    expect(Math.abs(d.characters[2].root.position.x)).toBeGreaterThan(d.bounds.width / 2)
    d.pose(11.5)
    const settled = direct(cast, SIZES.medium)
    settled.pose(11.5)
    expect(spots(d.characters)).toEqual(spots(settled.characters))
  })

  // Given four friends and the second leaving at 4, on every width
  // When posed through the farewell
  // Then it waves at its place, leaves, is out of view before FAREWELL_S, and the others close the gap
  test.each(['narrow', 'medium', 'wide'] as const)('goodbye in the middle (%s)', (name) => {
    const { cast, change, previous } = leaving(3, 1, 4)
    const d = direct(cast, SIZES[name], change, previous)
    expect(d.leavers).toHaveLength(1)
    expect(d.characters).toHaveLength(3)
    d.pose(4.3)
    const leaver = d.leavers[0]
    expect(inView(leaver, d.bounds)).toBe(true)
    d.pose(4 + FAREWELL_S - 0.05)
    expect(inView(leaver, d.bounds)).toBe(false)
    d.pose(9)
    const settled = direct(cast, SIZES[name])
    settled.pose(9)
    expect(spots(d.characters)).toEqual(spots(settled.characters))
  })

  // Given the last friend leaving at 2.5 (on the jetty) or at 6 (in the water)
  // When the scene is built for the farewell
  // Then it has no character, one leaver who waves and is out of view before FAREWELL_S
  test.each([2.5, 6])('the last one leaving at %f', (at) => {
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const { cast, change, previous } = leaving(0, 0, at)
      const d = direct(cast, SIZES[name], change, previous)
      expect(d.characters).toHaveLength(0)
      d.pose(at + 0.3)
      expect(inView(d.leavers[0], d.bounds)).toBe(true)
      d.pose(at + FAREWELL_S - 0.05)
      expect(inView(d.leavers[0], d.bounds)).toBe(false)
    }
  })

  // Given four friends, a click on the second at 6 and the fourth arriving at 6.2
  // When posed during the reaction
  // Then the reaction goes on across the join
  test('a click survives a join', () => {
    const { cast, change, previous } = joining(4, 6.2)
    const clicked = direct(cast, SIZES.medium, change, previous)
    const plain = direct(cast, SIZES.medium, change, previous)
    clicked.pose(7.2, [{ id: 'p1', time: 6 }])
    plain.pose(7.2)
    expect(spots(clicked.characters)[1]).not.toEqual(spots(plain.characters)[1])
  })

  // Given a click on the friend who then leaves
  // When posed
  // Then the click is dropped: the others are posed as without it
  test('a click on the one who leaves is dropped', () => {
    const { cast, change, previous } = leaving(3, 1, 6.2)
    const clicked = direct(cast, SIZES.medium, change, previous)
    const plain = direct(cast, SIZES.medium, change, previous)
    clicked.pose(7, [{ id: 'p1', time: 6 }])
    plain.pose(7)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given a join at 3 and a second join at 3.5 (the first walk-in still running: a chained change)
  // When posed 60 times a second through both
  // Then the first newcomer goes on walking (no jump back to a settled place), and all settle
  test('a chained change is walked, not cut', () => {
    const cast = castOf(3)
    const first = peopleChange(['p0'], ['p0', 'p1'], 3)
    const second = peopleChange(['p0', 'p1'], ['p0', 'p1', 'p2'], 3.5, first)
    expect(second?.chained).not.toBeNull()
    const d = direct(cast, SIZES.medium, second, cast.slice(0, 2))
    const walkingIn = direct(cast.slice(0, 2), SIZES.medium, first, cast.slice(0, 1))
    // At the second change, the first newcomer is where its own walk-in has it (not at its settled place).
    d.pose(3.5)
    walkingIn.pose(3.5)
    const [, p1] = spots(d.characters)
    const [, alone] = spots(walkingIn.characters)
    expect([p1.x, p1.z]).toEqual([alone.x, alone.z])
    expect(Math.abs(p1.x)).toBeGreaterThan(d.bounds.right - 0.5)
    expect(jumps(d, 3, 11, 'chained join')).toEqual([])
    d.pose(12)
    const settled = direct(cast, SIZES.medium)
    settled.pose(12)
    expect(spots(d.characters)).toEqual(spots(settled.characters))
  })

  // Given a leave at 3 and a join at 3.5 (the goodbye still running)
  // When posed through both
  // Then the first leaver goes on with its goodbye and is out of view in time
  test('a chained leave keeps its goodbye', () => {
    const previous = castOf(3)
    const first = peopleChange(['p0', 'p1', 'p2'], ['p0', 'p2'], 3)
    const cast = [previous[0], previous[2], ...castOf(4).slice(3)]
    const second = peopleChange(['p0', 'p2'], ids(cast), 3.5, first)
    const d = direct(cast, SIZES.medium, second, [...previous, ...cast])
    expect(d.leavers).toHaveLength(1)
    d.pose(3.6)
    expect(inView(d.leavers[0], d.bounds)).toBe(true)
    expect(jumps(d, 3.5, 6, 'chained leave', [], true)).toEqual([])
    d.pose(3 + FAREWELL_S - 0.05)
    expect(inView(d.leavers[0], d.bounds)).toBe(false)
  })
})

/** Step of every visible character (leavers too when asked) between frames 1/60 s apart, over [from, to]. */
function jumps(d: Direct, from: number, to: number, tag: string, clicks: readonly TimedClick[] = [], withLeavers = false): string[] {
  const found: string[] = []
  const who = withLeavers ? [...d.characters, ...d.leavers] : d.characters
  let last: ReturnType<typeof spots> | null = null
  for (let k = 0; from + k / 60 <= to; k++) {
    const t = from + k / 60
    d.pose(t, clicks)
    const now = spots(who)
    if (last) {
      now.forEach((p, i) => {
        const q = last?.[i]
        const step = q ? Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) : 0
        if (q && p.visible && q.visible && step > 0.2) found.push(`${tag} #${i} t=${t.toFixed(3)} by ${step.toFixed(2)}`)
      })
    }
    last = now
  }
  return found.slice(0, 6)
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

  // Given joins, goodbyes (leavers sampled too, except on the wide stage: a far edge in 2 s is a
  // sprint) and clicks
  // When posed 60 times a second around them
  // Then nobody jumps, and the cast is on stage and under the bars once settled
  test('changes and clicks', () => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const size = SIZES[name]
      for (const [n, at] of [
        [3, 4],
        [2, 4],
        [6, 4],
        [5, 7.3],
        [1, 11.6],
      ]) {
        const join = joining(n, at)
        found.push(...jumps(direct(join.cast, size, join.change, join.previous), at - 0.5, at + 6, `${name} join n=${n} at=${at}`))
        const leave = leaving(n, Math.min(1, n), at)
        const d = direct(leave.cast, size, leave.change, leave.previous)
        found.push(...jumps(d, at - 0.5, at + 4, `${name} leave n=${n} at=${at}`, [], name !== 'wide'))
        d.pose(at + 6)
        found.push(...problems(d, at + 6, `${name} after leave n=${n}`))
      }
    }
    for (const [n, clicks] of [
      [1, [{ id: 'p0', time: 2.5 }, { id: 'p0', time: 2.9 }, { id: 'p0', time: 8.4 }]],
      [2, [{ id: 'p1', time: 1.0 }, { id: 'p0', time: 11.0 }, { id: 'p1', time: 11.2 }]],
      [4, [{ id: 'p3', time: 6.0 }, { id: 'p1', time: 3.7 }, { id: 'p2', time: 6.5 }]],
      [8, [{ id: 'p3', time: 2.0 }, { id: 'p3', time: 2.3 }, { id: 'p4', time: 8.0 }]],
    ] as const) {
      const sorted = [...clicks].sort((a, b) => a.time - b.time)
      for (const name of ['medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, 20, `${name} click n=${n}`, sorted))
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})

// The deck helper is the layout's single source for spots along the jetty.
test('deckAt walks the jetty from the bank end to the tip', () => {
  const L = layout(direct([], SIZES.medium).bounds)
  expect(deckAt(L, 0)).toEqual(L.root)
  expect(deckAt(L, 1)).toEqual(L.tip)
})
