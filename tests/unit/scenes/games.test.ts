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
import { games } from '@/features/scenes/scenarios/games'
import { gameOf, layout } from '@/features/scenes/scenarios/games/layout'

// 006 T114: La récré ported from the spike (spike/scenarios/games.ts). The spike's page checks run
// here on the scene graph, without a renderer: one character per person, inside the stage and under
// the bars, the same pose for the same inputs, the games' timing (frisbee hand to hand, the tag, the
// soleil caller, the mushrooms), clicks, walk-in and goodbye (chained changes too), a 60 Hz sampler.

const HEIGHT = { height: 150, freeHeight: 95 }
/** A phone one-day cell is about 90 px at the cast minimum; 170 px was the spike's one day. */
const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  card: { width: 343, height: 220, freeHeight: 160 },
}
/** Head radius over the head centre, hat included (spike check: 0.33). */
const HEAD_TOP = 0.33
/** Longest loop of the games (soleil + walk + limbo + walk on a wide stage, 12 people) is under 80 s. */
const LOOP = 80

function castOf(n: number): CastMember[] {
  return Array.from({ length: n }, (_, i) => ({ personId: `p${i}`, colour: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

interface Direct {
  bounds: Bounds
  root: THREE.Group
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

/** The scenario built as a living stage would build it, without the backdrop (fast enough for 60 Hz sampling). */
function direct(cast: readonly CastMember[], size: StageSize, change: PeopleChange | null = null, previous: readonly CastMember[] = []): Direct {
  const background = createBackground(new THREE.Group(), 'river', STAGE_SKIES.river, 0.5)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const leaving = change ? previous.filter((m) => change.left.includes(m.personId)) : []
  const ctx: ScenarioContext = {
    key: 'games',
    seed: 'fest-1',
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`games:fest-1:${label}`)),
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
  const stage = games.build(ctx)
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

const ids = (cast: readonly CastMember[]) => cast.map((m) => m.personId)

/** Cast of n + 1 where the person at `k` leaves at `at`. */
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

/** Problems of the current pose: feet off stage or off the rows, a head top in the bars band (`skip`: a newcomer walking in). */
function problems(d: Direct, time: number, tag: string, skip?: string): string[] {
  const found: string[] = []
  const b = d.bounds
  d.characters.forEach((c, i) => {
    if (c.id === skip) return
    const { x, z } = c.root.position
    if (x < b.left - 0.05 || x > b.right + 0.05) found.push(`${tag} t=${time.toFixed(2)} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
    if (z < b.back - 0.15 || z > b.front + 0.1) found.push(`${tag} t=${time.toFixed(2)} #${i} z ${z.toFixed(2)}`)
    c.headWorld(head)
    if (head.y + HEAD_TOP > b.ceiling(head.z) + 0.02) found.push(`${tag} t=${time.toFixed(2)} #${i} head top ${(head.y + HEAD_TOP).toFixed(2)} over ${b.ceiling(head.z).toFixed(2)}`)
  })
  return found
}

/** Visible objects of the scene's own (not a character's) named `name`. */
function shown(d: Direct, name: string): THREE.Object3D[] {
  return d.root.children.filter((o) => o.name === name && o.visible)
}

/** Instances of a swarm drawn at a non-zero size (hidden ones are scaled to 0). */
function floating(swarm: THREE.InstancedMesh): number {
  const m = new THREE.Matrix4()
  let count = 0
  for (let k = 0; k < swarm.count; k++) {
    swarm.getMatrixAt(k, m)
    if (new THREE.Vector3().setFromMatrixScale(m).x > 0) count++
  }
  return count
}

describe('cast', () => {
  // Given 1, 2, 4, 8, 12 and 15 people (colours repeat past 12) on narrow, medium and wide stages
  // When the scene is built
  // Then there is exactly one character per person, in cast order, wearing that person's colour
  test.each([1, 2, 4, 8, 12, 15])('%i people: one character each, own id and colour', (n) => {
    for (const size of [SIZES.narrow, SIZES.medium, SIZES.wide]) {
      const cast = castOf(n)
      const d = direct(cast, size)
      expect(d.characters.map((c) => c.id)).toEqual(ids(cast))
      expect(d.characters.map((c) => c.colour)).toEqual(cast.map((m) => m.colour))
    }
  })

  // Given a living stage of La récré with three people, then four, then two
  // When the cast changes
  // Then the stage keeps one character per person
  test('on a living stage: cast count follows the people', () => {
    const living = createLivingStage({ scenario: games, seed: 'fest-1', ambiance: 'during', castHere: true, cast: castOf(3) })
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

  // Given the same person on two stages
  // When its character is built
  // Then it wears the same look (seeded by its id), never a top hat
  test('looks by person id, no top hat', () => {
    const a = direct(castOf(12), SIZES.medium)
    const b = direct(castOf(12).reverse(), SIZES.medium)
    const looks = (c: Character) => c.head.children.map((o) => (o instanceof THREE.Mesh && o.material instanceof THREE.MeshToonMaterial ? `${o.geometry.uuid}:${o.material.color.getHexString()}:${o.scale.y.toFixed(3)}` : o.type))
    for (const c of a.characters) expect(looks(c)).toEqual(looks(b.characters.find((o) => o.id === c.id) as Character))
    // A top hat's crown is a tall cylinder on the head.
    const tallCylinder = (o: THREE.Object3D) => o instanceof THREE.Mesh && o.geometry === G.cyl && o.scale.y > 0.2
    for (const c of a.characters) expect(c.head.children.some(tallCylinder)).toBe(false)
  })
})

describe('width classes and games', () => {
  // Given the stage sizes of the app
  // When the game is chosen
  // Then one plays bubbles, two frisbee, three to five tag, six and more soleil + limbo (limbo only without room)
  test('game per size and width', () => {
    const L = (size: StageSize) => layout(direct([], size).bounds)
    for (const size of Object.values(SIZES)) expect([1, 2, 3, 5].map((n) => gameOf(L(size), n))).toEqual(['bubbles', 'frisbee', 'tag', 'tag'])
    expect(gameOf(L(SIZES.medium), 6)).toBe('soleil')
    expect(gameOf(L(SIZES.wide), 12)).toBe('soleil')
    expect(gameOf(L(SIZES.narrow), 6)).toBe('limbo')
    expect(gameOf(L(SIZES.tiny), 8)).toBe('limbo')
    expect(gameOf(L(SIZES.card), 8)).toBe('limbo')
    // Only a wide stage plays the two games at its two ends.
    expect(L(SIZES.wide).shift).toBeGreaterThan(0)
    expect(L(SIZES.medium).shift).toBe(0)
  })

  // Given a narrow (one-day phone) stage
  // When the game is chosen for nobody, three to five, thirteen and more
  // Then nobody plays nothing, three to five play tag, thirteen and more play limbo
  test('narrow: 0, 3-5 and 13+ people', () => {
    const L = layout(direct([], SIZES.narrow).bounds)
    expect([0, 3, 4, 5, 13, 15].map((n) => gameOf(L, n))).toEqual(['none', 'tag', 'tag', 'tag', 'limbo', 'limbo'])
  })

  // Given fifteen friends on a wide stage
  // When the loop plays
  // Then soleil is played at the left end (the caller there) and limbo at the right end (the pole there)
  test('wide, 15 people: soleil at the left end, limbo at the right end', () => {
    const d = direct(castOf(15), SIZES.wide)
    const L = layout(d.bounds)
    expect(gameOf(L, 15)).toBe('soleil')
    d.pose(1)
    const caller = d.characters.find((c) => Math.abs(c.root.position.x - L.callTree.x) < 0.05 && c.root.position.z < -0.8)
    expect(caller?.root.position.x).toBeLessThan(L.mid)
    let pole: THREE.Object3D | undefined
    for (let t = 1; t < LOOP && !pole; t += 0.5) {
      d.pose(t)
      pole = shown(d, 'games-pole')[0]
    }
    expect(pole?.getWorldPosition(new THREE.Vector3()).x).toBeGreaterThan(L.mid)
  })

  // Given fifteen friends on a narrow stage
  // When posed
  // Then they play limbo: the pole is held from the start
  test('narrow, 15 people: limbo', () => {
    const d = direct(castOf(15), SIZES.narrow)
    expect(gameOf(layout(d.bounds), 15)).toBe('limbo')
    d.pose(3)
    expect(shown(d, 'games-pole')).toHaveLength(1)
  })

  // Given nobody here on every stage size
  // When posed
  // Then there is no character and no game prop, only the decor
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: nobody, no props', (name) => {
    const d = direct([], SIZES[name])
    d.pose(2)
    expect(d.characters).toHaveLength(0)
    expect(d.root.children.filter((o) => o.visible && !(o instanceof THREE.InstancedMesh && floating(o) === 0)).map((o) => o.name)).toEqual([])
  })

  // Given every stage size
  // When the play area is laid out
  // Then it fits inside the stage and has at least two mushrooms on its back edge
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: play area inside the stage', (name) => {
    const d = direct([], SIZES[name])
    const L = layout(d.bounds)
    expect(L.px0).toBeGreaterThanOrEqual(d.bounds.left - 1e-6)
    expect(L.px1).toBeLessThanOrEqual(d.bounds.right + 1e-6)
    expect(L.shrooms.length).toBeGreaterThanOrEqual(2)
    for (const x of L.shrooms) expect(x).toBeGreaterThan(L.px0)
  })
})

describe('inside the stage, under the bars', () => {
  // Given 1, 2, 4, 6, 8, 12 and 15 people on every stage size
  // When posed every third of a second over the longest loop
  // Then every foot is on stage and every head stays under the festival bars
  test.each([1, 2, 4, 6, 8, 12, 15])('%i people', (n) => {
    const found: string[] = []
    for (const [name, size] of Object.entries(SIZES)) {
      const d = direct(castOf(n), size)
      for (let t = 0; t < LOOP; t += 0.35) {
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
      for (const t of [0.5, 7.3, 14.05, 31.5]) {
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
      const living = createLivingStage({ scenario: games, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
      living.layout(SIZES.medium)
      const placed: string[] = []
      living.still.traverse((o) => placed.push(`${o.name}:${o.position.x.toFixed(4)}:${o.position.z.toFixed(4)}`))
      living.dispose()
      return placed
    }
    expect(picture()).toEqual(picture())
  })

  // Given every stage size of the app, with eight friends
  // When a living stage of La récré is laid out
  // Then the backdrop is built and merged, three accents move with the cast, and the cast is complete
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: decor and cast build', (name) => {
    const living = createLivingStage({ scenario: games, seed: 'fest-2', ambiance: 'during', castHere: true, cast: castOf(8) })
    living.layout(SIZES[name])
    living.pose(3)
    expect(living.still.getObjectByName('backdrop')?.children.length).toBeGreaterThan(0)
    expect(living.live.getObjectByName('accents')?.children).toHaveLength(3)
    expect(living.characters).toHaveLength(8)
    living.dispose()
  })

  // Given the scene's moving parts
  // When the accents are read
  // Then there are three: the lake ripples, the kite and the duck
  test('three accents', () => {
    const living = createLivingStage({ scenario: games, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
    living.layout(SIZES.medium)
    const accents = living.still.getObjectByName('accents')
    expect(accents?.children.map((o) => o.name)).toEqual(['accent-river', 'accent-kite', 'accent-duck'])
    living.dispose()
  })
})

describe('games', () => {
  // Given one friend alone
  // When it blows bubbles, then spins its ribbon
  // Then bubbles float at 2 s, the ribbon shows at 7 s and the wand is hidden meanwhile
  test('alone: bubbles, then the ribbon', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(2)
    expect(floating(shown(d, 'swarm')[0] as THREE.InstancedMesh)).toBeGreaterThan(0)
    expect(shown(d, 'games-ribbon')).toHaveLength(0)
    d.pose(7)
    expect(shown(d, 'games-ribbon')).toHaveLength(1)
  })

  // Given two friends playing frisbee
  // When the first plain throw flies
  // Then they face each other and the frisbee leaves one hand and lands in the other (FR-011)
  test('two: the frisbee goes from hand to hand', () => {
    const d = direct(castOf(2), SIZES.medium)
    d.pose(0.2)
    const [a, b] = d.characters
    expect(a.root.position.x).toBeLessThan(b.root.position.x)
    expect(a.root.rotation.y).toBeGreaterThan(0.3)
    expect(b.root.rotation.y).toBeLessThan(-0.3)
    const disc = () => shown(d, 'prop-frisbee')[0].position.clone()
    const hand = new THREE.Vector3()
    d.pose(0.2)
    expect(disc().distanceTo(a.handWorld(a.root.rotation.y > 0 ? 'L' : 'R', hand))).toBeLessThan(0.05)
    d.pose(0.8)
    expect(disc().y).toBeGreaterThan(a.handWorld('L', hand).y)
    d.pose(1.3)
    expect(disc().distanceTo(b.handWorld(b.root.rotation.y > 0 ? 'L' : 'R', hand))).toBeLessThan(0.05)
  })

  // Given two friends at rock-paper-scissors
  // When the signs pop over the heads
  // Then two different signs show, then the loser lies flat
  test('two: rock-paper-scissors', () => {
    const d = direct(castOf(2), SIZES.medium)
    d.pose(13.9)
    expect(shown(d, 'games-sign')).toHaveLength(2)
    d.pose(14.9)
    const flat = d.characters.filter((c) => c.root.rotation.x < -1)
    expect(flat).toHaveLength(1)
  })

  // Given four friends playing tag
  // When a leg of the chase ends
  // Then "it" has reached its target (the tag) and someone stands on a mushroom meanwhile
  test('three to five: the tag lands and friends perch on the mushrooms', () => {
    const d = direct(castOf(4), SIZES.medium)
    let perched = 0
    let closest = Infinity
    for (let t = 0; t < 4 * 2.7; t += 0.1) {
      d.pose(t)
      perched = Math.max(perched, d.characters.filter((c) => c.root.position.y > 0.2).length)
      const near = (t % 2.7) > 2.4 && (t % 2.7) < 2.6
      if (near) {
        const xs = d.characters.map((c) => c.root.position)
        for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) closest = Math.min(closest, Math.hypot(xs[i].x - xs[j].x, xs[i].z - xs[j].z))
      }
    }
    expect(perched).toBeGreaterThan(0)
    expect(closest).toBeLessThan(0.75)
  })

  // Given eight friends on a medium stage
  // When the caller counts, then turns round
  // Then it shows its back while counting and faces the sneakers once turned, with a "?" when nobody moved
  test('six and more: the soleil caller', () => {
    const d = direct(castOf(8), SIZES.medium)
    const L = layout(d.bounds)
    d.pose(1)
    const caller = d.characters.find((c) => Math.abs(c.root.position.x - L.callTree.x) < 0.05 && c.root.position.z < -0.8) as Character
    expect(caller).toBeDefined()
    expect(Math.abs(caller.root.rotation.y)).toBeGreaterThan(2.5)
    d.pose(2.6)
    expect(Math.abs(caller.root.rotation.y)).toBeLessThan(1.2)
    expect(shown(d, 'mark-?')).toHaveLength(1)
  })

  // Given eight friends at limbo
  // When the pole is held
  // Then the white pole shows between two holders' hands
  test('six and more: the limbo pole is held', () => {
    const d = direct(castOf(8), SIZES.narrow)
    d.pose(3)
    expect(shown(d, 'games-pole')).toHaveLength(1)
  })
})

describe('clicks', () => {
  // Given four friends and a click on one at 2, on every row width (the phone minimum too)
  // When posed during the chase and long after
  // Then "it" chases with a "!", the nearest is tagged (a heart), and 6 s later all is as without the click
  test.each(['tiny', 'narrow', 'medium', 'wide'] as const)('%s: a click makes "it", then the game resumes', (name) => {
    const plain = direct(castOf(4), SIZES[name])
    const clicked = direct(castOf(4), SIZES[name])
    const clicks = [{ id: 'p1', time: 2 }]
    plain.pose(3)
    clicked.pose(3, clicks)
    expect(spots(clicked.characters)).not.toEqual(spots(plain.characters))
    expect(shown(clicked, 'mark-!').length).toBeGreaterThan(0)
    clicked.pose(5.5, clicks)
    expect(shown(clicked, 'mark-heart')).toHaveLength(1)
    plain.pose(8)
    clicked.pose(8, clicks)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given one friend alone and a click at 4
  // When posed at 7.6
  // Then it lies on its back, legs kicking (the flop)
  test('alone: tail chase, then a flop', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(7.6, [{ id: 'p0', time: 4 }])
    expect(d.characters[0].root.rotation.x).toBeLessThan(-1)
  })

  // Given a click on someone who is not in the cast, then clicks on two friends
  // When posed
  // Then nothing throws and the latest click wins ("!" over the latest one)
  test('unknown ids are ignored; the latest click wins', () => {
    const d = direct(castOf(4), SIZES.medium)
    d.pose(4, [{ id: 'nobody', time: 3 }])
    const latest = direct(castOf(4), SIZES.medium)
    const only = direct(castOf(4), SIZES.medium)
    latest.pose(4.6, [
      { id: 'p0', time: 3 },
      { id: 'p2', time: 4 },
    ])
    only.pose(4.6, [{ id: 'p0', time: 3 }])
    expect(spots(latest.characters)).not.toEqual(spots(only.characters))
  })
})

describe('arriving and leaving', () => {
  // Given four friends and a fifth arriving at 3, on narrow, medium and wide stages
  // When posed at the change and once the walk is over
  // Then the newcomer starts off stage and ends at its place in the game
  test.each(['narrow', 'medium', 'wide'] as const)('%s: walk-in from off stage to its place', (name) => {
    const { cast, change, previous } = joining(5, 3)
    const d = direct(cast, SIZES[name], change, previous)
    d.pose(3)
    expect(Math.abs(d.characters[4].root.position.x)).toBeGreaterThan(d.bounds.width / 2)
    d.pose(5.5)
    const settled = direct(cast, SIZES[name])
    settled.pose(5.5)
    expect(spots(d.characters).map((s) => [s.x, s.z])).toEqual(spots(settled.characters).map((s) => [s.x, s.z]))
  })

  // Given the first friend arriving at 4 on an empty meadow
  // When posed while it walks in, then once it arrived
  // Then no bubble floats before it arrives
  test('the first one comes: no bubbles before it arrives', () => {
    const { cast, change, previous } = joining(1, 4)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(5)
    expect(Math.abs(d.characters[0].root.position.x)).toBeGreaterThan(0.5)
    expect(floating(shown(d, 'swarm')[0] as THREE.InstancedMesh)).toBe(0)
    expect(shown(d, 'mark-!').concat(shown(d, 'mark-?'))).toHaveLength(0)
  })

  // Given eight friends and the fourth leaving at 4, on narrow, medium and wide stages
  // When posed through the farewell
  // Then it waves at its place, walks off, is gone before FAREWELL_S, and the others close the gap
  test.each(['narrow', 'medium', 'wide'] as const)('%s: goodbye in the middle', (name) => {
    const { cast, change, previous } = leaving(7, 3, 4)
    const d = direct(cast, SIZES[name], change, previous)
    expect(d.leavers).toHaveLength(1)
    expect(d.characters).toHaveLength(7)
    d.pose(4.3)
    const leaver = d.leavers[0]
    expect(leaver.root.visible).toBe(true)
    expect(leaver.root.position.x).toBeGreaterThan(d.bounds.left)
    expect(leaver.root.position.x).toBeLessThan(d.bounds.right)
    d.pose(4 + FAREWELL_S - 0.05)
    expect(leaver.root.visible).toBe(false)
    d.pose(7)
    const settled = direct(cast, SIZES[name])
    settled.pose(7)
    expect(spots(d.characters).map((s) => [s.x, s.z])).toEqual(spots(settled.characters).map((s) => [s.x, s.z]))
  })

  // Given the last friend leaving at 4
  // When the scene is built for the farewell
  // Then it has no character, one leaver who waves and is gone before FAREWELL_S
  test('the last one leaving', () => {
    const { cast, change, previous } = leaving(0, 0, 4)
    const d = direct(cast, SIZES.medium, change, previous)
    expect(d.characters).toHaveLength(0)
    d.pose(4.3)
    expect(d.leavers[0].root.visible).toBe(true)
    d.pose(4 + FAREWELL_S - 0.05)
    expect(d.leavers[0].root.visible).toBe(false)
  })

  // Given a click on a friend at 3.5 and a third friend arriving at 4
  // When posed during the chase
  // Then the reaction goes on: the heart shows over the tagged one
  test('a click survives a join', () => {
    const { cast, change, previous } = joining(3, 4)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(7.0, [{ id: 'p0', time: 3.5 }])
    expect(shown(d, 'mark-heart')).toHaveLength(1)
  })
})

describe('60 Hz sampler', () => {
  /**
   * Horizontal step of every visible cast member between frames 1/60 s apart, over [from, to], and
   * every frame's bounds problems (feet on stage, heads under the bars) except for `walking` (a newcomer).
   */
  function jumps(d: Direct, from: number, to: number, tag: string, clicks: readonly TimedClick[] = [], walking?: string): string[] {
    const found: string[] = []
    let last: ReturnType<typeof spots> | null = null
    for (let k = 0; from + k / 60 <= to; k++) {
      const t = from + k / 60
      d.pose(t, clicks)
      found.push(...problems(d, t, tag, walking))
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

  // Given 1 to 12 people at narrow, medium and wide widths
  // When posed 60 times a second over a whole loop
  // Then nobody moves more than 0.2 world units between two frames (no teleport)
  test.each([1, 2, 3, 4, 5, 6, 8, 12])('%i people over one loop', (n) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, n >= 6 ? LOOP : 24, `${name} n=${n}`))
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given joins, goodbyes and clicks (alone, two, in tag, in the big game)
  // When posed 60 times a second around them
  // Then the cast never jumps and stays on stage and under the bars on every frame (a newcomer once arrived)
  test('changes and clicks', () => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const size = SIZES[name]
      for (const [n, at] of [
        [1, 4],
        [2, 4.3],
        [3, 4],
        [6, 7.3],
        [8, 23],
      ]) {
        const join = joining(n, at)
        const joined = direct(join.cast, size, join.change, join.previous)
        found.push(...jumps(joined, at - 0.5, at + 4, `${name} join n=${n} at=${at}`, [], `p${n - 1}`))
        joined.pose(at + 4)
        found.push(...problems(joined, at + 4, `${name} after join n=${n}`))
        const leave = leaving(n, Math.min(1, n), at)
        const d = direct(leave.cast, size, leave.change, leave.previous)
        found.push(...jumps(d, at - 0.5, at + 4, `${name} leave n=${n} at=${at}`))
        d.pose(at + 4)
        found.push(...problems(d, at + 4, `${name} after leave n=${n}`))
      }
    }
    for (const [n, clicks] of [
      [1, [{ id: 'p0', time: 2.5 }, { id: 'p0', time: 2.9 }, { id: 'p0', time: 8.4 }]],
      [2, [{ id: 'p1', time: 3.7 }, { id: 'p0', time: 14.0 }]],
      [4, [{ id: 'p1', time: 3.7 }, { id: 'p3', time: 6.0 }, { id: 'p2', time: 6.5 }]],
      [8, [{ id: 'p3', time: 2.0 }, { id: 'p3', time: 2.3 }, { id: 'p4', time: 23.0 }]],
    ] as const) {
      for (const name of ['tiny', 'narrow', 'medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, 30, `${name} click n=${n}`, clicks))
    }
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given a join at 4 and, during its walk-in, a second join (or a leave) at 5 (a chained change)
  // When the stage is rebuilt at each change, as a living stage does, and posed 60 times a second
  // Then the first newcomer goes on walking in from where it was: nobody jumps across the rebuild
  test('a chained change is walked too', () => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const size = SIZES[name]
      for (const [n, second] of [
        [2, 'join'],
        [4, 'join'],
        [4, 'leave'],
        [6, 'join'],
      ] as const) {
        const first = peopleChange(ids(castOf(n - 1)), ids(castOf(n)), 4)
        const next = second === 'join' ? castOf(n + 1) : castOf(n).filter((_, i) => i !== 0)
        const builds = [direct(castOf(n - 1), size), direct(castOf(n), size, first, castOf(n - 1)), direct(next, size, peopleChange(ids(castOf(n)), ids(next), 5, first), castOf(n))]
        let last = new Map<string, THREE.Vector3>()
        for (let k = 0; 3.8 + k / 60 <= 9; k++) {
          const t = 3.8 + k / 60
          const d = builds[t < 4 ? 0 : t < 5 ? 1 : 2]
          d.pose(t)
          const now = new Map(d.characters.map((c) => [c.id, c.root.position.clone()]))
          for (const [id, p] of now) {
            const q = last.get(id)
            if (q && Math.hypot(p.x - q.x, p.z - q.z) > 0.2) found.push(`${name} ${second} after a join n=${n} ${id} t=${t.toFixed(3)} by ${Math.hypot(p.x - q.x, p.z - q.z).toFixed(2)}`)
          }
          last = now
        }
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})
