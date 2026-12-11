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
import { livingFestival } from '@/features/scenes/scenarios/living-festival'
import { makeDirector } from '@/features/scenes/scenarios/living-festival/director'
import { landmarks } from '@/features/scenes/scenarios/living-festival/layout'

// 006 T115: Le festival vivant ported from the spike (spike/scenarios/living-festival.ts). The
// spike's page checks run here on the scene graph, without a renderer: one character per person,
// inside the stage and under the bars, the same pose for the same inputs, the director's acts per
// group size, clicks (pair twirl, cartwheel alone, latest wins), walk-in by the side or from behind
// the cliff, goodbyes inside the farewell, chained changes, and a 60 Hz sampler for teleports.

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
/** Longer than one cycle of three acts and their walks (3 × (8.5 + 3.4)). */
const LOOP = 36
const SEED = 'fest-1'

function castOf(n: number): CastMember[] {
  // More than 12 people: colours repeat (R4), ids never do.
  return Array.from({ length: n }, (_, i) => ({ personId: `p${i}`, colour: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

const rngOf = (label: string) => mulberry32(fnv1a(`living-festival:${SEED}:${label}`))

interface Direct {
  bounds: Bounds
  root: THREE.Group
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

function boundsOf(size: StageSize): Bounds {
  const background = createBackground(new THREE.Group(), 'dancefloor', STAGE_SKIES.dancefloor, 0.5)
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
  const stage = livingFestival.build(ctx)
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

/** Scene time when act `name` of a settled group of `n` is `tau` s in (first time from 0). */
function when(n: number, size: StageSize, name: string, tau: number): number {
  const bounds = boundsOf(size)
  const director = makeDirector(
    castOf(n).map((m) => m.personId),
    null,
    landmarks(bounds),
    rngOf,
  )
  for (let t = 0; t < 120; t += 0.01) {
    const phase = director.phase(t)
    if (phase?.name === name && phase.tau >= tau) return t
  }
  throw new Error(`act ${name} never plays for ${n}`)
}

/** Act names played by a settled group of `n` over two minutes. */
function actNames(n: number, size: StageSize): string[] {
  const bounds = boundsOf(size)
  const director = makeDirector(
    castOf(n).map((m) => m.personId),
    null,
    landmarks(bounds),
    rngOf,
  )
  const names = new Set<string>()
  for (let t = 0; t < 120; t += 0.5) {
    const phase = director.phase(t)
    if (phase) names.add(phase.name)
  }
  return [...names].sort()
}

/** Instances of an instanced swarm drawn now (hidden ones are scaled to 0). */
function shownInstances(root: THREE.Object3D, name: string): number {
  const object = root.getObjectByName(name)
  if (!(object instanceof THREE.InstancedMesh)) throw new Error(`no ${name}`)
  const m = new THREE.Matrix4()
  let shown = 0
  for (let i = 0; i < object.count; i++) {
    object.getMatrixAt(i, m)
    if (m.elements[0] !== 0) shown++
  }
  return shown
}

const head = new THREE.Vector3()

/**
 * Problems of the current pose: feet off stage or off the rows, a head top in the bars band. `walkers`
 * (cast indices walking in from off stage) skip the feet check; leavers are held to the bars only.
 */
function problems(d: Direct, time: number, tag: string, walkers: readonly number[] = []): string[] {
  const found: string[] = []
  const b = d.bounds
  const at = `${tag} t=${time.toFixed(2)}`
  d.characters.forEach((c, i) => {
    if (!c.root.visible) return
    const { x, z } = c.root.position
    if (!walkers.includes(i)) {
      if (x < b.left - 0.05 || x > b.right + 0.05) found.push(`${at} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
      if (z < b.back - 0.1 || z > b.front + 0.1) found.push(`${at} #${i} z ${z.toFixed(2)}`)
    }
    found.push(...overBars(c, b, `${at} #${i}`))
  })
  d.leavers.forEach((c, i) => {
    if (c.root.visible) found.push(...overBars(c, b, `${at} leaver #${i}`))
  })
  return found
}

function overBars(c: Character, b: Bounds, tag: string): string[] {
  c.headWorld(head)
  const top = head.y + HEAD_TOP
  return top > b.ceiling(head.z) + 0.02 ? [`${tag} head top ${top.toFixed(2)} over ${b.ceiling(head.z).toFixed(2)}`] : []
}

/**
 * Every frame 1/60 s apart over [from, to]: a visible cast member or leaver that moves more than 0.2
 * world units (a teleport), plus `problems` of that frame (feet on stage, heads under the bars);
 * `walkers` walk in from off stage until `walkEnd`.
 */
function jumps(d: Direct, from: number, to: number, tag: string, clicks: readonly TimedClick[] = [], walkers: readonly number[] = [], walkEnd = Infinity): string[] {
  const found: string[] = []
  let last: ReturnType<typeof spots> | null = null
  for (let k = 0; from + k / 60 <= to; k++) {
    const t = from + k / 60
    d.pose(t, clicks)
    found.push(...problems(d, t, tag, t < walkEnd ? walkers : []))
    const now = spots([...d.characters, ...d.leavers])
    if (last) {
      for (let i = 0; i < now.length; i++) {
        const p = now[i]
        const q = last[i]
        const step = Math.hypot(p.x - q.x, p.z - q.z)
        if (p.visible && q.visible && step > 0.2) found.push(`${tag} #${i} t=${t.toFixed(3)} by ${step.toFixed(2)}`)
      }
    }
    last = now
  }
  return found
}

/** Alone, the first arrival walks in with its backpack from t = 0: the act starts after it. */
const SETTLED = 9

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

  // Given a living stage of Le festival vivant with three people, then four, then two
  // When the cast changes
  // Then the stage keeps one character per person
  test('on a living stage: cast count follows the people', () => {
    const living = createLivingStage({ scenario: livingFestival, seed: SEED, ambiance: 'during', castHere: true, cast: castOf(3) })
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

describe('width classes and the director', () => {
  // Given the stage widths of the app
  // When the landmarks are read
  // Then a narrow stage squeezes the village into two places and a wide one keeps it compact
  test('narrow and compact village', () => {
    const L = (size: StageSize) => landmarks(boundsOf(size))
    expect(L(SIZES.tiny).narrow).toBe(true)
    expect(L(SIZES.narrow).narrow).toBe(true)
    expect(L(SIZES.medium).narrow).toBe(false)
    expect(L(SIZES.wide).h).toBeLessThanOrEqual(4.5)
    for (const size of Object.values(SIZES)) {
      const b = boundsOf(size)
      const l = L(size)
      for (const s of [l.speakers, l.lawn, l.fire, l.chai]) {
        expect(s.x).toBeGreaterThanOrEqual(b.left)
        expect(s.x).toBeLessThanOrEqual(b.right)
      }
    }
  })

  // Given 1, 2, 4 and 8 people
  // When the director runs for two minutes
  // Then each group size plays its own three acts
  test.each([
    [1, ['danse seule', 'jonglage', 'sieste au feu']],
    [2, ['chai et câlin', 'face à face', 'passing de massue']],
    [4, ['cercle de djembés', 'portée acro', 'ronde']],
    [8, ['chenille', 'ola', 'photo de groupe']],
    [15, ['chenille', 'ola', 'photo de groupe']],
  ])('%i people: acts %j', (n, names) => {
    expect(actNames(n, SIZES.medium)).toEqual([...names].sort())
  })
})

describe('inside the stage, under the bars', () => {
  // Given 1, 2, 5, 8, 12 and 15 people on every stage size
  // When posed every quarter second over a whole cycle of acts
  // Then every foot is on stage and every head stays under the festival bars
  test.each([1, 2, 5, 8, 12, 15])('%i people', (n) => {
    const found: string[] = []
    for (const [name, size] of Object.entries(SIZES)) {
      const d = direct(castOf(n), size)
      for (let t = SETTLED; t < SETTLED + LOOP; t += 0.25) {
        d.pose(t)
        found.push(...problems(d, t, `${name} n=${n}`))
      }
    }
    expect(found.slice(0, 40)).toEqual([])
  })
})

describe('determinism and decor', () => {
  // Given the same cast, size and times, built twice
  // When posed
  // Then every character is at the same place with the same pose
  test('same inputs, same poses', () => {
    for (const n of [1, 2, 4, 8]) {
      const a = direct(castOf(n), SIZES.medium)
      const b = direct(castOf(n), SIZES.medium)
      for (const t of [0.5, 7.3, 14.05, 21.65, 33.3]) {
        a.pose(t)
        b.pose(t)
        expect(spots(a.characters)).toEqual(spots(b.characters))
      }
    }
  })

  // Given the backdrop built twice for the same stage seed
  // When their graphs are compared
  // Then they hold the same objects at the same places
  test('same seed, same decor', () => {
    const picture = () => {
      const living = createLivingStage({ scenario: livingFestival, seed: SEED, ambiance: 'during', castHere: false, cast: [] })
      living.layout(SIZES.medium)
      const placed: string[] = []
      living.still.traverse((o) => placed.push(`${o.name}:${o.position.x.toFixed(4)}:${o.position.z.toFixed(4)}`))
      living.dispose()
      return placed
    }
    expect(picture()).toEqual(picture())
  })

  // Given every stage size of the app, with eight friends
  // When a living stage is laid out
  // Then the backdrop is built, three accents move with the cast, and the cast is complete
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: decor and cast build', (name) => {
    const living = createLivingStage({ scenario: livingFestival, seed: 'fest-2', ambiance: 'during', castHere: true, cast: castOf(8) })
    living.layout(SIZES[name])
    living.pose(3)
    expect(living.still.getObjectByName('backdrop')?.children.length).toBeGreaterThan(0)
    expect(living.live.getObjectByName('accents')?.children).toHaveLength(3)
    expect(living.characters).toHaveLength(8)
    living.dispose()
  })

  // Given the scene's moving parts
  // When the accents are read on an empty stage
  // Then there are three, frozen in the still picture: the waterfall, the fire smoke and the dog
  test('three accents', () => {
    const living = createLivingStage({ scenario: livingFestival, seed: SEED, ambiance: 'during', castHere: false, cast: [] })
    living.layout(SIZES.medium)
    const accents = living.still.getObjectByName('accents')
    expect(accents?.children.map((o) => o.name)).toEqual(['accent-waterfall', 'accent-smoke', 'accent-dog'])
    living.dispose()
  })
})

describe('acts', () => {
  // Given one friend arriving alone on a fresh stage
  // When it walks in, then drops its bag
  // Then it wears the backpack on the way, then the backpack lies on the ground beside it
  test('alone: arrives with a backpack, drops it', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(0.5)
    expect(d.root.getObjectByName('backpack-worn')?.visible).toBe(true)
    expect(d.root.getObjectByName('backpack-dropped')?.visible).toBe(false)
    d.pose(SETTLED + 2)
    expect(d.root.getObjectByName('backpack-worn')?.visible).toBe(false)
    expect(d.root.getObjectByName('backpack-dropped')?.visible).toBe(true)
  })

  // Given one friend juggling
  // When posed early in the act
  // Then three balls are in the air or in its hands
  test('alone: three juggling balls', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(when(1, SIZES.medium, 'jonglage', 2))
    expect(shownInstances(d.root, 'juggling-balls')).toBe(3)
  })

  // Given two friends dancing face to face
  // When posed while they stomp
  // Then each is turned towards the other
  test('two: face to face', () => {
    const d = direct(castOf(2), SIZES.medium)
    d.pose(when(2, SIZES.medium, 'face à face', 1))
    const [a, b] = d.characters
    expect(a.root.position.x).toBeLessThan(b.root.position.x)
    expect(a.root.rotation.y).toBeGreaterThan(0.3)
    expect(b.root.rotation.y).toBeLessThan(-0.3)
  })

  // Given two friends passing a club
  // When posed during the passes, and during another act
  // Then the club is shown only in the club act
  test('two: the club flies only in its act', () => {
    const d = direct(castOf(2), SIZES.medium)
    d.pose(when(2, SIZES.medium, 'passing de massue', 1.3))
    expect(d.root.getObjectByName('club')?.visible).toBe(true)
    d.pose(when(2, SIZES.medium, 'chai et câlin', 3))
    expect(d.root.getObjectByName('club')?.visible).toBe(false)
  })

  // Given four friends in the drum circle
  // When posed in the middle of it
  // Then all sit with a drum at their knees
  test('four: drum circle seated with drums', () => {
    const d = direct(castOf(4), SIZES.medium)
    d.pose(when(4, SIZES.medium, 'cercle de djembés', 3))
    for (const c of d.characters) expect(c.legL.rotation.x).toBeLessThan(-1)
    const drums = d.root.getObjectsByProperty('name', 'drum')
    expect(drums.filter((o) => o.visible)).toHaveLength(4)
  })

  // Given eight friends posing for the group photo
  // When the flash goes off
  // Then the white flash is shown, and not before
  test('eight: the photo flash', () => {
    const d = direct(castOf(8), SIZES.medium)
    d.pose(when(8, SIZES.medium, 'photo de groupe', 3))
    expect(d.root.getObjectByName('photo-flash')?.visible).toBe(false)
    d.pose(when(8, SIZES.medium, 'photo de groupe', 4.3))
    expect(d.root.getObjectByName('photo-flash')?.visible).toBe(true)
  })
})

describe('clicks', () => {
  // Given four friends and a click on one
  // When posed during the twirl and after it
  // Then it twirls with a friend, then everything is as without the click
  test('a pair twirl, then the act resumes', () => {
    const at = when(4, SIZES.medium, 'ronde', 1)
    const plain = direct(castOf(4), SIZES.medium)
    const clicked = direct(castOf(4), SIZES.medium)
    const clicks = [{ id: 'p1', time: at }]
    clicked.pose(at + 2.2, clicks)
    plain.pose(at + 2.2)
    expect(spots(clicked.characters)).not.toEqual(spots(plain.characters))
    const me = clicked.characters[1].root.position
    const near = clicked.characters.filter((_, i) => i !== 1).map((c) => Math.hypot(c.root.position.x - me.x, c.root.position.z - me.z))
    expect(Math.min(...near)).toBeLessThan(1.0)
    clicked.pose(at + 4.5, clicks)
    plain.pose(at + 4.5)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given one friend alone and a click
  // When posed in the middle of the reaction
  // Then it is upside down in a cartwheel, and back to its act afterwards
  test('alone: a cartwheel', () => {
    const plain = direct(castOf(1), SIZES.medium)
    const clicked = direct(castOf(1), SIZES.medium)
    const clicks = [{ id: 'p0', time: 20 }]
    clicked.pose(20.9, clicks)
    expect(Math.abs(clicked.characters[0].root.rotation.z)).toBeGreaterThan(1)
    clicked.pose(24.1, clicks)
    plain.pose(24.1)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given a click on someone who is not in the cast, then two clicks in a row
  // When posed
  // Then nothing throws, the unknown click changes nothing, and the latest click's reaction ends cleanly
  test('unknown ids are ignored; the latest click wins', () => {
    const plain = direct(castOf(4), SIZES.medium)
    const d = direct(castOf(4), SIZES.medium)
    d.pose(14, [{ id: 'nobody', time: 13 }])
    plain.pose(14)
    expect(spots(d.characters)).toEqual(spots(plain.characters))
    const clicks = [
      { id: 'p0', time: 13 },
      { id: 'p2', time: 14 },
    ]
    d.pose(15.5, clicks)
    plain.pose(15.5)
    expect(spots(d.characters)[2]).not.toEqual(spots(plain.characters)[2])
    d.pose(18.6, clicks)
    plain.pose(18.6)
    expect(spots(d.characters)).toEqual(spots(plain.characters))
  })

  // Given a click at 3.6 and a fourth friend arriving at 4
  // When posed during the twirl
  // Then the reaction goes on across the join
  test('a click survives a join', () => {
    const { cast, change, previous } = joining(4, 4)
    const plain = direct(cast, SIZES.medium, change, previous)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(5, [{ id: 'p1', time: 3.6 }])
    plain.pose(5)
    expect(spots(d.characters)[1]).not.toEqual(spots(plain.characters)[1])
  })
})

describe('clicks at every size', () => {
  // Given 1, 2, 5 and 15 people on every stage size (90 px phone day to a wide week)
  // When several friends are clicked (one reaction over another, the first and last of the cast)
  // Then nobody teleports, every foot stays on stage and every head under the bars, frame by frame
  test.each([1, 2, 5, 15])('%i people', (n) => {
    const last = `p${n - 1}`
    const clicks: TimedClick[] = [
      { id: 'p0', time: 10.2 },
      { id: last, time: 14.7 },
      { id: last, time: 15.1 },
      { id: `p${Math.floor(n / 2)}`, time: 21.3 },
      { id: 'p0', time: 27.6 },
    ]
    const found: string[] = []
    for (const [name, size] of Object.entries(SIZES)) found.push(...jumps(direct(castOf(n), size), 9.5, 32, `${name} n=${n}`, clicks))
    expect(found.slice(0, 40)).toEqual([])
  }, 60_000)
})

/** Where a character is not: in the middle of the stage (it must come from a side or from behind the cliff). */
function offOrHidden(c: Character, b: Bounds): boolean {
  return Math.abs(c.root.position.x) > b.width / 2 || c.root.position.z < -2
}

describe('arriving and leaving', () => {
  // Given three friends and a fourth arriving at 4, on medium and wide stages
  // When posed at the change and once settled
  // Then the newcomer starts off stage or behind the cliff, and ends on stage
  test.each(['tiny', 'narrow', 'medium', 'wide'] as const)('%s: walk-in from a side or from behind the cliff', (name) => {
    const { cast, change, previous } = joining(4, 4)
    const d = direct(cast, SIZES[name], change, previous)
    d.pose(4)
    expect(offOrHidden(d.characters[3], d.bounds)).toBe(true)
    d.pose(12)
    expect(problems(d, 12, name)).toEqual([])
  })

  // Given eight friends and the fourth leaving at 4
  // When posed through the farewell
  // Then it waves at its place, walks off, is gone before FAREWELL_S, and the others stay on stage
  test.each(['tiny', 'narrow', 'medium', 'wide'] as const)('%s: goodbye in the middle', (name) => {
    const { cast, change, previous } = leaving(7, 3, 4)
    const d = direct(cast, SIZES[name], change, previous)
    expect(d.leavers).toHaveLength(1)
    expect(d.characters).toHaveLength(7)
    d.pose(4.3)
    const leaver = d.leavers[0]
    expect(leaver.root.visible).toBe(true)
    expect(leaver.root.position.x).toBeGreaterThan(d.bounds.left - 0.05)
    expect(leaver.root.position.x).toBeLessThan(d.bounds.right + 0.05)
    d.pose(4 + FAREWELL_S - 0.05)
    expect(leaver.root.visible === false || offOrHidden(leaver, d.bounds)).toBe(true)
    d.pose(12)
    expect(problems(d, 12, name)).toEqual([])
  })

  // Given thirteen friends on a wide stage: a fourteenth joins at 4, or the seventh (mid-crowd) leaves at 4
  // When posed through the change, frame by frame
  // Then the newcomer comes in from off stage, the leaver (cliff route) is gone before FAREWELL_S,
  // and the cast stays on stage and under the bars
  test('wide, thirteen and more: join and goodbye from the middle', () => {
    const join = joining(14, 4)
    const dj = direct(join.cast, SIZES.wide, join.change, join.previous)
    dj.pose(4)
    expect(offOrHidden(dj.characters[13], dj.bounds)).toBe(true)
    const found = jumps(dj, 4, 12, 'wide join n=14', [], [13])
    dj.pose(14)
    found.push(...problems(dj, 14, 'wide join n=14 settled'))
    const leave = leaving(13, 6, 4)
    const dl = direct(leave.cast, SIZES.wide, leave.change, leave.previous)
    found.push(...jumps(dl, 4, 4 + FAREWELL_S + 2, 'wide leave n=13'))
    dl.pose(4 + FAREWELL_S - 0.05)
    const leaver = dl.leavers[0]
    expect(leaver.root.visible === false || offOrHidden(leaver, dl.bounds)).toBe(true)
    expect(found.slice(0, 40)).toEqual([])
  }, 30_000)

  // Given a friend leaving at 4, posed past its goodbye
  // When scene time goes back into the farewell (a rewind, a re-render at an earlier time)
  // Then the leaver is drawn again at its place, not left hidden
  test('a rewind shows the leaver again', () => {
    const { cast, change, previous } = leaving(3, 1, 4)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(4 + FAREWELL_S - 0.05)
    d.pose(4.3)
    expect(d.leavers[0].root.visible).toBe(true)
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
    expect(d.leavers[0].root.visible === false || offOrHidden(d.leavers[0], d.bounds)).toBe(true)
  })

  // Given a fourth friend joining at 4, who leaves again at 5 while still walking in (chained change)
  // When the second change starts
  // Then the leaver starts from where it really was in the first walk-in, not from an act spot
  test('a chained change starts from the running one', () => {
    const first = joining(4, 4)
    const d1 = direct(first.cast, SIZES.medium, first.change, first.previous)
    d1.pose(5)
    const was = d1.characters[3].root.position.clone()
    const back = castOf(3)
    const second = peopleChange(
      first.cast.map((m) => m.personId),
      back.map((m) => m.personId),
      5,
      first.change,
    )
    expect(second?.chained).not.toBeNull()
    const d2 = direct(back, SIZES.medium, second, first.cast)
    d2.pose(5)
    const leaver = d2.leavers[0].root.position
    expect(Math.hypot(leaver.x - was.x, leaver.z - was.z)).toBeLessThan(0.1)
    // The three who stay start from their places in the first change too.
    d1.characters.slice(0, 3).forEach((c, i) => {
      const p = d2.characters[i].root.position
      expect(Math.hypot(p.x - c.root.position.x, p.z - c.root.position.z)).toBeLessThan(0.1)
    })
  })
})

describe('60 Hz sampler', () => {
  // Given 1 to 12 people at narrow, medium and wide widths
  // When posed 60 times a second over a whole cycle
  // Then nobody moves more than 0.2 world units between two frames (no teleport)
  test.each([1, 2, 3, 4, 5, 6, 8, 12])('%i people over one cycle', (n) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, SETTLED + LOOP, `${name} n=${n}`, [], [0], n === 1 ? SETTLED : 0))
    expect(found.slice(0, 40)).toEqual([])
  }, 30_000)

  // Given joins, goodbyes and clicks (alone, a pair, a crowd)
  // When posed 60 times a second around them
  // Then the cast and the leavers never jump, and the cast stays on stage and under the bars once settled
  test('changes and clicks', () => {
    const found: string[] = []
    for (const name of ['tiny', 'narrow', 'medium', 'wide'] as const) {
      const size = SIZES[name]
      for (const [n, at] of [
        [1, 12],
        [2, 6],
        [3, 4],
        [5, 15.3],
        [7, 11.6],
        [13, 7.2],
      ]) {
        const join = joining(n, at)
        found.push(...jumps(direct(join.cast, size, join.change, join.previous), at - 0.5, at + 6, `${name} join n=${n} at=${at}`, [], [n - 1]))
        const leave = leaving(n, Math.min(1, n - 1), at)
        const d = direct(leave.cast, size, leave.change, leave.previous)
        found.push(...jumps(d, at - 0.5, at + 6, `${name} leave n=${n} at=${at}`))
        d.pose(at + 8)
        found.push(...problems(d, at + 8, `${name} after leave n=${n}`))
      }
    }
    for (const [n, clicks] of [
      [1, [{ id: 'p0', time: 12.5 }, { id: 'p0', time: 12.9 }, { id: 'p0', time: 18.4 }]],
      [2, [{ id: 'p1', time: 3.7 }, { id: 'p0', time: 5.0 }]],
      [4, [{ id: 'p1', time: 3.7 }, { id: 'p3', time: 6.0 }, { id: 'p2', time: 6.5 }]],
      [8, [{ id: 'p3', time: 2.0 }, { id: 'p3', time: 2.3 }, { id: 'p4', time: 12.0 }]],
    ] as const) {
      for (const name of ['medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, 22, `${name} click n=${n}`, clicks, [0], n === 1 ? SETTLED : 0))
    }
    expect(found.slice(0, 40)).toEqual([])
  }, 120_000)
})
