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
import { spinJam } from '@/features/scenes/scenarios/spin-jam'
import { actOf } from '@/features/scenes/scenarios/spin-jam/acts'
import { landmarks } from '@/features/scenes/scenarios/spin-jam/layout'

// 006 T112: Le spin jam ported from the spike (spike/scenarios/spin-jam.ts and its folder). The
// spike's page checks run here on the scene graph, without a renderer: one character per person
// (accessory by person id), inside the stage and under the bars, the same pose for the same inputs,
// the acts' key moments, the five click reactions, walk-in, goodbye, a chained change, and a 60 Hz
// sampler for teleports.

const HEIGHT = { height: 150, freeHeight: 95 }
const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  // Phone card: "medium" by width class, but too few world units for the full meadow.
  card: { width: 343, height: 220, freeHeight: 160 },
}
/** Head radius over the head centre, accessory included. */
const HEAD_TOP = 0.33
/** Longest act loop sampled (the 15-people pyramid and hoop chain: about 31 s). */
const LOOP = 32

function castOf(n: number, colourShift = 0): CastMember[] {
  return Array.from({ length: n }, (_, i) => ({ personId: `p${i}`, colour: PERSON_COLORS[(i + colourShift) % PERSON_COLORS.length], name: `P${i}` }))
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
  const background = createBackground(new THREE.Group(), 'circus', STAGE_SKIES.circus, 0.5)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const leaving = change ? previous.filter((m) => change.left.includes(m.personId)) : []
  const ctx: ScenarioContext = {
    key: 'spin-jam',
    seed: 'fest-1',
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`spin-jam:fest-1:${label}`)),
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
  const stage = spinJam.build(ctx)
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

function change(previous: readonly CastMember[], cast: readonly CastMember[], at: number, running: PeopleChange | null = null): PeopleChange {
  const c = peopleChange(
    previous.map((m) => m.personId),
    cast.map((m) => m.personId),
    at,
    running,
  )
  if (!c) throw new Error('no change')
  return c
}

/** Cast of n + 1 where the person at `k` leaves at `at`. */
function leaving(n: number, k: number, at: number) {
  const previous = castOf(n + 1)
  const cast = previous.filter((_, i) => i !== k)
  return { previous, cast, change: change(previous, cast, at) }
}

/** Cast of n where the last person joins at `at`. */
function joining(n: number, at: number) {
  const cast = castOf(n)
  const previous = cast.slice(0, n - 1)
  return { previous, cast, change: change(previous, cast, at) }
}

function spots(characters: readonly Character[]) {
  return characters.map((c) => ({ x: c.root.position.x, y: c.root.position.y, z: c.root.position.z, yaw: c.root.rotation.y, visible: c.root.visible }))
}

/** What a head wears: geometry and colour of every head part (the accessory is among them). */
function looks(c: Character): string[] {
  return c.head.children.map((m) => (m instanceof THREE.Mesh && m.material instanceof THREE.MeshToonMaterial ? `${m.geometry.uuid}:${m.material.color.getHexString()}` : m.type))
}

function instanced(root: THREE.Object3D, name: string): THREE.InstancedMesh {
  const found = root.getObjectByName(name)
  if (!(found instanceof THREE.InstancedMesh)) throw new Error(`no ${name}`)
  return found
}

const head = new THREE.Vector3()

/** Problems of the current pose: feet off stage or off the rows, a head top in the bars band. */
function problems(d: Direct, time: number, tag: string): string[] {
  const found: string[] = []
  const b = d.bounds
  d.characters.forEach((c, i) => {
    const { x, z } = c.root.position
    if (x < b.left - 0.05 || x > b.right + 0.05) found.push(`${tag} t=${time.toFixed(2)} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
    if (z < b.back - 0.1 || z > b.front + 0.1) found.push(`${tag} t=${time.toFixed(2)} #${i} z ${z.toFixed(2)}`)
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
      expect(d.characters.map((c) => c.id)).toEqual(cast.map((m) => m.personId))
      expect(d.characters.map((c) => c.colour)).toEqual(cast.map((m) => m.colour))
    }
  })

  // Given a person, then the same person after someone in front left, and with another shirt colour
  // When the scene is built
  // Then it wears the same accessory every time (by person id, not by place or colour), never a top hat
  test('accessory by person id', () => {
    const three = direct(castOf(3), SIZES.medium)
    const two = direct(castOf(3).slice(1), SIZES.medium)
    const recoloured = direct(castOf(3, 5), SIZES.medium)
    expect(looks(two.characters[0])).toEqual(looks(three.characters[1]))
    expect(looks(two.characters[1])).toEqual(looks(three.characters[2]))
    // The shirt colour changes, the head stays: only the accessory's own seeded colour, by id.
    expect(recoloured.characters.map((c) => looks(c).length)).toEqual(three.characters.map((c) => looks(c).length))
    const hats = direct(castOf(40), SIZES.wide).characters.filter((c) => c.head.children.some((m) => m instanceof THREE.Mesh && m.geometry === G.cyl))
    expect(hats).toEqual([])
  })

  // Given a living stage of Le spin jam with three people, then four, then two
  // When the cast changes
  // Then the stage keeps one character per person
  test('on a living stage: cast count follows the people', () => {
    const living = createLivingStage({ scenario: spinJam, seed: 'fest-1', ambiance: 'during', castHere: true, cast: castOf(3) })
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
  // When the landmarks and acts are read
  // Then one day and the phone card get the narrow meadow (no slackline, no caravan), seven days the wide one
  test('layout per width and act per size', () => {
    const L = (size: StageSize) => landmarks(direct([], size).bounds)
    expect(L(SIZES.narrow).narrow).toBe(true)
    expect(L(SIZES.card).narrow).toBe(true)
    expect(L(SIZES.tiny).narrow).toBe(true)
    expect(L(SIZES.narrow).slack).toBeNull()
    expect(L(SIZES.narrow).caravan).toBeNull()
    expect(L(SIZES.medium).narrow).toBe(false)
    expect(L(SIZES.medium).slack).not.toBeNull()
    expect(L(SIZES.medium).wide).toBe(false)
    expect(L(SIZES.wide).wide).toBe(true)
    expect([0, 1, 2, 3, 5, 6, 12, 15].map(actOf)).toEqual(['none', 'solo', 'duo', 'group', 'group', 'big', 'big', 'big'])
  })

  // Given twelve people on a seven-day stage
  // When two loops of the act are compared
  // Then the group travels between stations (middle, left, middle, right)
  test('seven days: the group travels between stations', () => {
    const d = direct(castOf(4), SIZES.wide)
    const mean = (t: number) => {
      d.pose(t)
      return d.characters.reduce((a, c) => a + c.root.position.x, 0) / d.characters.length
    }
    // Loop 0 plays in the middle, loop 1 (after 18.4 s of ring and acro) on the left.
    expect(Math.abs(mean(3))).toBeLessThan(1)
    expect(mean(18.4 + 3)).toBeLessThan(-3)
  })
})

describe('inside the stage, under the bars', () => {
  // Given 1, 2, 5, 8, 12 and 15 people on every stage size
  // When posed every quarter second over a whole loop
  // Then every foot is on stage and every head stays under the festival bars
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
      for (const t of [0.5, 5.8, 9.5, 16.3]) {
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
      const living = createLivingStage({ scenario: spinJam, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
      living.layout(SIZES.medium)
      const placed: string[] = []
      living.still.traverse((o) => placed.push(`${o.name}:${o.position.x.toFixed(4)}:${o.position.z.toFixed(4)}`))
      living.dispose()
      return placed
    }
    expect(picture()).toEqual(picture())
  })

  // Given every stage size of the app, with eight friends
  // When a living stage of Le spin jam is laid out
  // Then the backdrop is built and merged, three accents move with the cast, and the cast is complete
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: decor and cast build', (name) => {
    const living = createLivingStage({ scenario: spinJam, seed: 'fest-2', ambiance: 'during', castHere: true, cast: castOf(8) })
    living.layout(SIZES[name])
    living.pose(3)
    expect(living.still.getObjectByName('backdrop')?.children.length).toBeGreaterThan(0)
    expect(living.live.getObjectByName('accents')?.children).toHaveLength(3)
    expect(living.characters).toHaveLength(8)
    living.dispose()
  })

  // Given the scene's moving parts
  // When the accents are read
  // Then there are three: the waterfall, the bunting and the trotting dog
  test('three accents', () => {
    const living = createLivingStage({ scenario: spinJam, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
    living.layout(SIZES.medium)
    const accents = living.still.getObjectByName('accents')
    expect(accents?.children.map((o) => o.name)).toEqual(['accent-waterfall', 'accent-bunting', 'accent-dog'])
    living.dispose()
  })
})

describe('acts', () => {
  // Given one juggler
  // When posed in its cascade and later with its poi
  // Then three balls are up, and the poi spin with a trail behind them
  test('alone: cascade, then poi with trails', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(2.0)
    expect(instanced(d.root, 'spin-balls').count).toBe(3)
    d.pose(16.3)
    const trails = d.characters[0].root.getObjectsByProperty('name', 'poi-trail').filter((o) => o.visible)
    expect(trails).toHaveLength(2)
  })

  // Given one juggler losing a ball
  // When posed during the chase
  // Then it runs to screen right after the ball, then walks back home
  test('alone: the ball chase', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(2.0)
    const home = d.characters[0].root.position.x
    d.pose(7.6)
    expect(d.characters[0].root.position.x).toBeGreaterThan(home + 1)
    d.pose(12)
    expect(d.characters[0].root.position.x).toBeCloseTo(home, 5)
  })

  // Given two friends passing clubs
  // When posed
  // Then they face each other and clubs fly between them; the last pass goes higher than both heads
  test('two: club passing face to face, the sky-high pass', () => {
    const d = direct(castOf(2), SIZES.medium)
    d.pose(2.25)
    const [a, b] = d.characters
    expect(a.root.position.x).toBeLessThan(b.root.position.x)
    expect(a.root.rotation.y).toBeGreaterThan(0.3)
    expect(b.root.rotation.y).toBeLessThan(-0.3)
    expect(instanced(d.root, 'spin-clubs').count).toBe(2)
    d.pose(6.1)
    const clubs = instanced(d.root, 'spin-clubs')
    let top = -Infinity
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3()
    for (let i = 0; i < clubs.count; i++) top = Math.max(top, p.setFromMatrixPosition(clubs.getMatrixAt(i, m)).y)
    expect(top).toBeGreaterThan(Math.max(a.headWorld(head).y, b.headWorld(new THREE.Vector3()).y))
  })

  // Given four friends in the club ring
  // When the fifth throw bonks the first one
  // Then it sits down dazed while the others laugh
  test('three to five: the bonk, sitting dazed', () => {
    const d = direct(castOf(4), SIZES.medium)
    d.pose(6.2)
    expect(d.characters[0].root.position.y).toBeLessThan(-0.1)
    for (const c of d.characters.slice(1)) expect(c.root.position.y).toBeGreaterThan(-0.05)
  })

  // Given four friends in the acro-yoga phase
  // When the flyer is up
  // Then the base lies on its back and the flyer is lifted above it
  test('three to five: acro bird', () => {
    const d = direct(castOf(4), SIZES.medium)
    d.pose(12.5)
    const lifted = d.characters.filter((c) => c.root.position.y > 0.8)
    const lying = d.characters.filter((c) => Math.abs(c.root.rotation.x) > 1.2 && c.root.position.y < 0.6)
    expect(lifted.length).toBeGreaterThanOrEqual(1)
    expect(lying.length).toBeGreaterThanOrEqual(1)
  })

  // Given eight friends building the pyramid
  // When it stands, then collapses, then everyone bows
  // Then the top one is two levels up, then everybody is down, then back on its feet
  test('six and more: the pyramid stands, collapses and bows', () => {
    const d = direct(castOf(8), SIZES.medium)
    d.pose(5.5)
    expect(d.characters[5].root.position.y).toBeGreaterThan(1)
    d.pose(10.5)
    for (const c of d.characters.slice(0, 5)) expect(c.root.position.y).toBeLessThan(0.5)
    d.pose(11.6)
    for (const c of d.characters) expect(Math.abs(c.root.rotation.x)).toBeLessThan(0.05)
  })

  // Given twelve friends at the hoop chain on a seven-day stage
  // When the hoop goes down the line
  // Then the big hoop is shown
  test('six and more: the hoop chain', () => {
    const d = direct(castOf(12), SIZES.wide)
    d.pose(17.2)
    expect(d.root.getObjectByName('chain-hoop')?.visible).toBe(true)
  })
})

describe('clicks', () => {
  // Given two friends passing clubs and a click on the first at 2.3
  // When posed during the throw and long after
  // Then the pose differs while the club flies, and the act is back once the reaction ends
  test('a throw to the nearest friend, then the act resumes', () => {
    const plain = direct(castOf(2), SIZES.medium)
    const clicked = direct(castOf(2), SIZES.medium)
    const clicks = [{ id: 'p0', time: 2.3 }]
    plain.pose(2.9)
    clicked.pose(2.9, clicks)
    expect(spots(clicked.characters)).not.toEqual(spots(plain.characters))
    plain.pose(8)
    clicked.pose(8, clicks)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given a lone juggler clicked at 3.0
  // When posed after the fumble started
  // Then three props lie on the ground near it, and it hides its face where it stood
  test('alone: fumbles everything where it stood', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(3.0)
    const x = d.characters[0].root.position.x
    d.pose(4.0, [{ id: 'p0', time: 3.0 }])
    expect(d.characters[0].root.position.x).toBeCloseTo(x, 5)
    const balls = instanced(d.root, 'spin-balls')
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3()
    let low = 0
    for (let i = 0; i < balls.count; i++) if (p.setFromMatrixPosition(balls.getMatrixAt(i, m)).y < 0.2) low++
    expect(low).toBe(3)
  })

  // Given eight friends and a click on a spotter (empty hands) at 3.0
  // When posed through the cartwheel
  // Then it turns upside down, and is dizzy on its feet afterwards
  test('empty hands: a cartwheel and a dizzy spell', () => {
    const d = direct(castOf(8), SIZES.medium)
    const clicks = [{ id: 'p7', time: 3.0 }]
    let most = 0
    for (let t = 3.3; t < 4.0; t += 0.05) {
      d.pose(t, clicks)
      most = Math.max(most, Math.abs(Math.sin(d.characters[7].root.rotation.z / 2)))
    }
    expect(most).toBeGreaterThan(0.95)
    d.pose(5.3, clicks)
    expect(Math.abs(d.characters[7].root.rotation.z)).toBeLessThan(0.01)
  })

  // Given eight friends on the built pyramid and a click on a base member at 5.0
  // When posed a little later
  // Then the pyramid has come down earlier than without the click
  test('a structure click brings it down early', () => {
    const plain = direct(castOf(8), SIZES.medium)
    const clicked = direct(castOf(8), SIZES.medium)
    plain.pose(6.6)
    clicked.pose(6.6, [{ id: 'p1', time: 5.0 }])
    expect(clicked.characters[5].root.position.y).toBeLessThan(plain.characters[5].root.position.y - 0.2)
  })

  // Given eight friends and a click on the top of the pyramid during its last wobble
  // When posed
  // Then it wriggles where it is, still up high (never standing on the ground at once)
  test('up high: wriggles in place', () => {
    const plain = direct(castOf(8), SIZES.medium)
    const clicked = direct(castOf(8), SIZES.medium)
    plain.pose(7.6)
    clicked.pose(7.6, [{ id: 'p5', time: 7.55 }])
    expect(clicked.characters[5].root.position.y).toBeCloseTo(plain.characters[5].root.position.y, 5)
    expect(clicked.characters[5].armL.rotation.z).not.toBeCloseTo(plain.characters[5].armL.rotation.z, 3)
  })

  // Given eight friends, a click on a spotter at 3.0 and one on a base member at 5.0
  // When posed just after the second click
  // Then the first one is still in its cartwheel (a click on someone else never snaps it out)
  test('a click on another friend does not cut a running reaction', () => {
    const one = direct(castOf(8), SIZES.medium)
    const two = direct(castOf(8), SIZES.medium)
    one.pose(5.05, [{ id: 'p7', time: 3.0 }])
    two.pose(5.05, [
      { id: 'p7', time: 3.0 },
      { id: 'p1', time: 5.0 },
    ])
    expect(two.characters[7].root.position.x).toBeCloseTo(one.characters[7].root.position.x, 5)
    expect(two.characters[7].root.rotation.z).toBeCloseTo(one.characters[7].root.rotation.z, 5)
  })

  // Given a click on someone who is not in the cast, and later two clicks
  // When posed
  // Then nothing throws and the latest click wins
  test('unknown ids are ignored; the latest click wins', () => {
    const plain = direct(castOf(8), SIZES.medium)
    const d = direct(castOf(8), SIZES.medium)
    d.pose(4, [{ id: 'nobody', time: 3 }])
    plain.pose(4)
    expect(spots(d.characters)).toEqual(spots(plain.characters))
    d.pose(4.4, [
      { id: 'p6', time: 3.0 },
      { id: 'p7', time: 4.0 },
    ])
    plain.pose(4.4)
    expect(d.characters[7].root.position.x).not.toBeCloseTo(plain.characters[7].root.position.x, 2)
  })
})

describe('arriving and leaving', () => {
  // Given three friends and a fourth arriving at 4
  // When posed at the change and once its walk is over
  // Then the newcomer starts off stage and everyone ends where a settled group of four starts
  test('walk-in: from off stage to its place', () => {
    const { cast, change: c, previous } = joining(4, 4)
    const d = direct(cast, SIZES.medium, c, previous)
    d.pose(4)
    expect(Math.abs(d.characters[3].root.position.x)).toBeGreaterThan(d.bounds.width / 2)
    d.pose(9)
    for (const ch of d.characters) {
      expect(ch.root.position.x).toBeGreaterThan(d.bounds.left)
      expect(ch.root.position.x).toBeLessThan(d.bounds.right)
    }
  })

  // Given four friends and the second leaving at 4
  // When posed through the farewell
  // Then it waves at its place, walks off, is gone before FAREWELL_S, and the others regroup
  test('goodbye in the middle', () => {
    const { cast, change: c, previous } = leaving(3, 1, 4)
    const d = direct(cast, SIZES.medium, c, previous)
    expect(d.leavers).toHaveLength(1)
    expect(d.characters).toHaveLength(3)
    d.pose(4.3)
    const leaver = d.leavers[0]
    expect(leaver.root.visible).toBe(true)
    expect(leaver.root.position.x).toBeGreaterThan(d.bounds.left)
    expect(leaver.root.position.x).toBeLessThan(d.bounds.right)
    d.pose(4 + FAREWELL_S - 0.05)
    expect(leaver.root.visible).toBe(false)
    d.pose(9)
    expect(problems(d, 9, 'after leave')).toEqual([])
  })

  // Given the last friend leaving at 4
  // When the scene is built for the farewell
  // Then it has no character, one leaver who waves and is gone before FAREWELL_S
  test('the last one leaving', () => {
    const { cast, change: c, previous } = leaving(0, 0, 4)
    const d = direct(cast, SIZES.medium, c, previous)
    expect(d.characters).toHaveLength(0)
    d.pose(4.3)
    expect(d.leavers[0].root.visible).toBe(true)
    d.pose(4 + FAREWELL_S - 0.05)
    expect(d.leavers[0].root.visible).toBe(false)
  })

  // Given eight friends on the pyramid and the top one leaving at 5.5
  // When posed just after the change
  // Then it comes down from the pyramid, never popping to the ground
  test('a leaver up on the pyramid comes down', () => {
    const { cast, change: c, previous } = leaving(7, 5, 5.5)
    const d = direct(cast, SIZES.medium, c, previous)
    d.pose(5.5)
    expect(d.leavers[0].root.position.y).toBeGreaterThan(1)
    d.pose(5.5 + 0.2)
    expect(d.leavers[0].root.position.y).toBeGreaterThan(0.2)
  })

  // Given a fourth friend arriving at 4 and the second leaving at 4.5, while the walk-in still runs
  // When posed at the second change
  // Then everyone is where the first change had them: nobody teleports (the chained change is animated)
  test('a chained change starts from the running walk', () => {
    const three = castOf(3)
    const four = castOf(4)
    const join = change(three, four, 4)
    const first = direct(four, SIZES.medium, join, three)
    first.pose(4.5)
    const without = four.filter((m) => m.personId !== 'p1')
    const second = direct(without, SIZES.medium, change(four, without, 4.5, join), four)
    second.pose(4.5)
    for (const c of second.characters) {
      const before = first.characters.find((o) => o.id === c.id)
      expect(before).toBeDefined()
      expect(Math.hypot(c.root.position.x - (before?.root.position.x ?? 0), c.root.position.z - (before?.root.position.z ?? 0))).toBeLessThan(0.2)
    }
  })

  // Given a click at 4.0 and a fourth friend arriving at 4.4
  // When posed during the reaction
  // Then the reaction goes on across the change
  test('a click survives a join', () => {
    const { cast, change: c, previous } = joining(4, 4.4)
    const d = direct(cast, SIZES.medium, c, previous)
    const plain = direct(cast, SIZES.medium, c, previous)
    d.pose(4.8, [{ id: 'p0', time: 4.0 }])
    plain.pose(4.8)
    expect(spots(d.characters)[0]).not.toEqual(spots(plain.characters)[0])
  })
})

describe('60 Hz sampler', () => {
  /** Horizontal step of every visible cast member between frames 1/60 s apart, over [from, to]. */
  function jumps(d: Direct, from: number, to: number, tag: string, clicks: readonly TimedClick[] = []): string[] {
    const found: string[] = []
    let last: ReturnType<typeof spots> | null = null
    for (let k = 0; from + k / 60 <= to; k++) {
      const t = from + k / 60
      d.pose(t, clicks)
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
    for (const name of ['narrow', 'medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, LOOP, `${name} n=${n}`))
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given joins, goodbyes and clicks (alone, in a pair, in a ring, on the pyramid)
  // When posed 60 times a second around them
  // Then the cast never jumps, and stays on stage and under the bars once settled
  test('changes and clicks', () => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const size = SIZES[name]
      for (const [n, at] of [
        [3, 4],
        [5, 7.3],
        [7, 5.5],
      ]) {
        const join = joining(n, at)
        found.push(...jumps(direct(join.cast, size, join.change, join.previous), at - 0.5, at + 5, `${name} join n=${n} at=${at}`))
        const leave = leaving(n, 1, at)
        const d = direct(leave.cast, size, leave.change, leave.previous)
        found.push(...jumps(d, at - 0.5, at + 5, `${name} leave n=${n} at=${at}`))
      }
    }
    for (const [n, clicks] of [
      [1, [{ id: 'p0', time: 3.0 }, { id: 'p0', time: 6.6 }, { id: 'p0', time: 13.6 }]],
      [2, [{ id: 'p0', time: 2.3 }, { id: 'p1', time: 10.0 }]],
      [4, [{ id: 'p1', time: 3.7 }, { id: 'p3', time: 11.0 }]],
      [8, [{ id: 'p7', time: 3.0 }, { id: 'p1', time: 5.0 }, { id: 'p5', time: 7.55 }]],
    ] as const) {
      for (const name of ['medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, 20, `${name} click n=${n}`, clicks))
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})
