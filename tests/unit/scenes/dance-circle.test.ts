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
import { danceCircle } from '@/features/scenes/scenarios/dance-circle'
import { actOf } from '@/features/scenes/scenarios/dance-circle/acts'
import { landmarks } from '@/features/scenes/scenarios/dance-circle/layout'

// 006 T107: Le cercle ported from the spike (spike/scenarios/dance-circle.ts). The spike's page
// checks (tests/scenes.spec.ts, swim/check.ts) run here on the scene graph, without a renderer:
// one character per person, inside the stage and under the bars, the same pose for the same
// inputs, the acts' timing, clicks, walk-in and goodbye, and a 60 Hz sampler for teleports.

const HEIGHT = { height: 150, freeHeight: 95 }
/** A phone one-day cell is about 90 px at the cast minimum; 170 px was the spike's one day. */
const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  // Phone card: a tall stage whose world width is below the booth layout's needs, though "medium".
  card: { width: 343, height: 220, freeHeight: 160 },
}
/** Head radius over the head centre, hat included (spike check: 0.33). */
const HEAD_TOP = 0.33

function castOf(n: number): CastMember[] {
  // More than 12 people: colours repeat (R4), ids never do.
  return Array.from({ length: n }, (_, i) => ({ personId: `p${i}`, colour: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

interface Direct {
  bounds: Bounds
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

/** The scenario built as a living stage would build it, without the backdrop (fast enough for 60 Hz sampling). */
function direct(cast: readonly CastMember[], size: StageSize, change: PeopleChange | null = null, previous: readonly CastMember[] = []): Direct {
  const background = createBackground(new THREE.Group(), 'dancefloor', STAGE_SKIES.dancefloor, 0.5)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const leaving = change ? previous.filter((m) => change.left.includes(m.personId)) : []
  const ctx: ScenarioContext = {
    key: 'dance-circle',
    seed: 'fest-1',
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`dance-circle:fest-1:${label}`)),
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
  const stage = danceCircle.build(ctx)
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

const head = new THREE.Vector3()

/** Problems of the current pose: feet off stage or off the rows, a head top in the bars band. */
function problems(d: Direct, time: number, tag: string, feet = true): string[] {
  const found: string[] = []
  const b = d.bounds
  d.characters.forEach((c, i) => {
    const { x, z } = c.root.position
    if (feet && (x < b.left - 0.05 || x > b.right + 0.05)) found.push(`${tag} t=${time.toFixed(2)} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
    if (feet && (z < b.back - 0.1 || z > b.front + 0.1)) found.push(`${tag} t=${time.toFixed(2)} #${i} z ${z.toFixed(2)}`)
    c.headWorld(head)
    if (head.y + HEAD_TOP > b.ceiling(head.z) + 0.02) found.push(`${tag} t=${time.toFixed(2)} #${i} head top ${(head.y + HEAD_TOP).toFixed(2)} over ${b.ceiling(head.z).toFixed(2)}`)
  })
  return found
}

/** Loop lengths of the acts (s): one full loop is sampled. */
const LOOP = 24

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

  // Given a living stage of Le cercle with three people, then a fourth
  // When the cast changes
  // Then the stage keeps one character per person (the leaver drawn only for its farewell)
  test('on a living stage: cast count follows the people', () => {
    const living = createLivingStage({ scenario: danceCircle, seed: 'fest-1', ambiance: 'during', castHere: true, cast: castOf(3) })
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
  // When the act is chosen
  // Then narrow stages seat big groups (or any group too cramped for a ring) in two rows
  test('act per size and width', () => {
    const L = (size: StageSize) => landmarks(direct([], size).bounds)
    expect([1, 2, 4, 6, 8].map((n) => actOf(L(SIZES.narrow), n))).toEqual(['solo', 'duo', 'ring', 'big', 'rows'])
    expect([1, 2, 4, 6, 8, 15].map((n) => actOf(L(SIZES.medium), n))).toEqual(['solo', 'duo', 'ring', 'big', 'big', 'big'])
    expect(actOf(L(SIZES.wide), 15)).toBe('big')
    // Too small for a hand-holding ring: rows from three people.
    expect([3, 5].map((n) => actOf(L(SIZES.tiny), n))).toEqual(['rows', 'rows'])
    expect(L(SIZES.narrow).narrow).toBe(true)
    expect(L(SIZES.card).narrow).toBe(true)
    expect(L(SIZES.medium).narrow).toBe(false)
    expect(L(SIZES.medium).booth).not.toBeNull()
  })

  // Given eight people on a narrow stage
  // When posed in the group photo
  // Then the front row sits and the back row stands, half a place aside
  test('narrow group photo: two rows', () => {
    const d = direct(castOf(8), SIZES.narrow)
    d.pose(2)
    const zs = [...new Set(d.characters.map((c) => c.root.position.z.toFixed(2)))].sort()
    expect(zs).toHaveLength(2)
    const front = d.characters.filter((c) => c.root.position.z > 0)
    expect(front).toHaveLength(4)
    for (const c of front) expect(c.legL.rotation.x).toBeLessThan(-1)
  })

  // Given twelve people dancing the conga on a medium and on a wide stage
  // When the line is half way through its run
  // Then on the wide stage it travels much further across
  test('wide conga travels across the stage', () => {
    const reach = (size: StageSize) => {
      const d = direct(castOf(12), size)
      let far = 0
      const L = landmarks(d.bounds)
      for (let t = 10; t < 17.6; t += 0.2) {
        d.pose(t)
        for (const c of d.characters) far = Math.max(far, Math.abs(c.root.position.x - L.cx))
      }
      return far
    }
    expect(reach(SIZES.wide)).toBeGreaterThan(reach(SIZES.medium) + 3)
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
      const living = createLivingStage({ scenario: danceCircle, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
      living.layout(SIZES.medium)
      const placed: string[] = []
      living.still.traverse((o) => placed.push(`${o.name}:${o.position.x.toFixed(4)}:${o.position.z.toFixed(4)}`))
      living.dispose()
      return placed
    }
    expect(picture()).toEqual(picture())
  })

  // Given every stage size of the app, with eight friends
  // When a living stage of Le cercle is laid out
  // Then the backdrop is built and merged, three accents move with the cast, and the cast is complete
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: decor and cast build', (name) => {
    const living = createLivingStage({ scenario: danceCircle, seed: 'fest-2', ambiance: 'during', castHere: true, cast: castOf(8) })
    living.layout(SIZES[name])
    living.pose(3)
    expect(living.still.getObjectByName('backdrop')?.children.length).toBeGreaterThan(0)
    expect(living.live.getObjectByName('accents')?.children).toHaveLength(3)
    expect(living.characters).toHaveLength(8)
    living.dispose()
  })

  // Given the scene's moving parts
  // When the accents are read
  // Then there are three: the beams, one flag and the dog
  test('three accents', () => {
    const living = createLivingStage({ scenario: danceCircle, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
    living.layout(SIZES.medium)
    const accents = living.still.getObjectByName('accents')
    expect(accents?.children.map((o) => o.name)).toEqual(['accent-beams', 'accent-flag', 'accent-dog'])
    living.dispose()
  })
})

describe('acts', () => {
  // Given two friends
  // When they mirror each other and orbit
  // Then they face each other, never showing their backs
  test('a pair faces each other', () => {
    const d = direct(castOf(2), SIZES.medium)
    d.pose(2)
    const [a, b] = d.characters
    expect(a.root.position.x).toBeLessThan(b.root.position.x)
    expect(a.root.rotation.y).toBeGreaterThan(0.3)
    expect(b.root.rotation.y).toBeLessThan(-0.3)
    // Orbit: each turns to its partner's side (towards the camera when the partner is behind: never a back view).
    for (let t = 4.4; t < 8; t += 0.2) {
      d.pose(t)
      for (const [me, other] of [
        [a, b],
        [b, a],
      ]) {
        const dx = other.root.position.x - me.root.position.x
        if (Math.abs(dx) > 0.2) expect(Math.sign(me.root.rotation.y)).toBe(Math.sign(dx))
        expect(Math.abs(me.root.rotation.y)).toBeLessThan(Math.PI / 2 + 0.6)
      }
    }
  })

  // Given two friends at the top of the drop jump
  // When their camera-side hands are read
  // Then they meet above their heads (the high five)
  test('the high five meets above the heads', () => {
    const d = direct(castOf(2), SIZES.medium)
    d.pose(14.05)
    const [a, b] = d.characters
    const left = a.handWorld('L', new THREE.Vector3())
    const right = b.handWorld('R', new THREE.Vector3())
    expect(left.distanceTo(right)).toBeLessThan(0.3)
    expect(left.y).toBeGreaterThan(a.headWorld(head).y)
  })

  // Given 1, 2, 4 and 8 friends
  // When the drop comes
  // Then everyone crouches together, then everyone is in the air together
  test.each([
    [1, 15.0, 15.6],
    [2, 13.3, 14.05],
    [4, 17.5, 18.45],
    [8, 20.7, 21.65],
  ])('%i people: crouch at %f, jump at %f, all together', (n, crouch, jump) => {
    const d = direct(castOf(n), SIZES.medium)
    d.pose(crouch)
    for (const c of d.characters) expect(c.root.position.y).toBeLessThan(-0.02)
    d.pose(jump)
    for (const c of d.characters) expect(c.root.position.y).toBeGreaterThan(0.3)
  })
})

describe('clicks', () => {
  // Given four friends in the ring and a click on one at 2.6
  // When posed during the show-off and long after
  // Then the clicked one runs to the front middle while the others clap; 12 s later all is as without the click
  test('a click changes the pose, then the act resumes', () => {
    const plain = direct(castOf(4), SIZES.medium)
    const clicked = direct(castOf(4), SIZES.medium)
    const clicks = [{ id: 'p1', time: 2.6 }]
    plain.pose(4.6)
    clicked.pose(4.6, clicks)
    const front = clicked.characters[1].root.position.z
    expect(front).toBeGreaterThan(0.6)
    expect(front).toBeGreaterThan(Math.max(...clicked.characters.filter((_, i) => i !== 1).map((c) => c.root.position.z)))
    expect(spots(clicked.characters)).not.toEqual(spots(plain.characters))
    plain.pose(14.6)
    clicked.pose(14.6, clicks)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given one friend alone and a click at 3.5
  // When posed at 4.6 and 6.5
  // Then it spins at the front and bows to nobody
  test('alone: solo, then a bow to nobody', () => {
    const plain = direct(castOf(1), SIZES.medium)
    const clicked = direct(castOf(1), SIZES.medium)
    const clicks = [{ id: 'p0', time: 3.5 }]
    clicked.pose(6.5, clicks)
    expect(clicked.characters[0].body.rotation.x).toBeGreaterThan(0.3)
    plain.pose(6.5)
    expect(spots(clicked.characters)).not.toEqual(spots(plain.characters))
  })

  // Given a click on someone who is not in the cast (or a later click on another)
  // When posed
  // Then nothing throws and the latest click wins
  test('unknown ids are ignored; the latest click wins', () => {
    const d = direct(castOf(4), SIZES.medium)
    d.pose(4, [{ id: 'nobody', time: 3 }])
    d.pose(5.6, [
      { id: 'p0', time: 3 },
      { id: 'p2', time: 4 },
    ])
    expect(d.characters[2].root.position.z).toBeGreaterThan(0.6)
  })
})

describe('arriving and leaving', () => {
  // Given four friends and a fifth arriving at 3
  // When posed at the change and once its walk is over
  // Then the newcomer starts off stage and ends at its place in the act
  test('walk-in: from off stage to its place', () => {
    const { cast, change, previous } = joining(5, 3)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(3)
    const newcomer = d.characters[4]
    expect(Math.abs(newcomer.root.position.x)).toBeGreaterThan(d.bounds.width / 2)
    d.pose(7.5)
    const settled = direct(cast, SIZES.medium)
    settled.pose(7.5)
    expect(spots(d.characters).map((s) => [s.x, s.z])).toEqual(spots(settled.characters).map((s) => [s.x, s.z]))
  })

  // Given eight friends and the fourth leaving at 4
  // When posed through the farewell
  // Then it waves at its place, walks off, is gone before FAREWELL_S, and the others close the gap
  test('goodbye in the middle', () => {
    const { cast, change, previous } = leaving(7, 3, 4)
    const d = direct(cast, SIZES.medium, change, previous)
    expect(d.leavers).toHaveLength(1)
    expect(d.characters).toHaveLength(7)
    d.pose(4.3)
    const leaver = d.leavers[0]
    expect(leaver.root.visible).toBe(true)
    const start = leaver.root.position.x
    expect(start).toBeGreaterThan(d.bounds.left)
    expect(start).toBeLessThan(d.bounds.right)
    d.pose(4 + FAREWELL_S - 0.05)
    expect(leaver.root.visible).toBe(false)
    d.pose(7)
    const settled = direct(cast, SIZES.medium)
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

  // Given a click at 2.6 and a fifth friend arriving at 3
  // When posed during the show-off
  // Then the solo goes on while the newcomer walks in
  test('a click survives a join', () => {
    const { cast, change, previous } = joining(5, 3)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(4.6, [{ id: 'p0', time: 2.6 }])
    expect(d.characters[0].root.position.z).toBeGreaterThan(0.6)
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

  // Given joins, goodbyes and clicks (alone, in a ring, in a conga)
  // When posed 60 times a second around them
  // Then the cast never jumps, and stays on stage and under the bars once settled
  test('changes and clicks', () => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const size = SIZES[name]
      for (const [n, at] of [
        [3, 4],
        [5, 7.3],
        [7, 11.6],
      ]) {
        const join = joining(n, at)
        found.push(...jumps(direct(join.cast, size, join.change, join.previous), at - 0.5, at + 4, `${name} join n=${n} at=${at}`))
        const leave = leaving(n, 1, at)
        const d = direct(leave.cast, size, leave.change, leave.previous)
        found.push(...jumps(d, at - 0.5, at + 4, `${name} leave n=${n} at=${at}`))
        d.pose(at + 4)
        found.push(...problems(d, at + 4, `${name} after leave n=${n}`))
      }
    }
    for (const [n, clicks] of [
      [1, [{ id: 'p0', time: 2.5 }, { id: 'p0', time: 2.9 }, { id: 'p0', time: 8.4 }]],
      [4, [{ id: 'p1', time: 3.7 }, { id: 'p3', time: 6.0 }, { id: 'p2', time: 6.5 }]],
      [8, [{ id: 'p3', time: 2.0 }, { id: 'p3', time: 2.3 }, { id: 'p4', time: 12.0 }]],
    ] as const) {
      for (const name of ['medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, 20, `${name} click n=${n}`, clicks))
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})
