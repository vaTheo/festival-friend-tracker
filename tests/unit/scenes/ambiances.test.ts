import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import type { Ambiance } from '@/domain/ambiance'
import { STAGE_SKIES } from '@/domain/golden-hour'
import type { TimedClick } from '@/domain/motion'
import { PERSON_COLORS } from '@/domain/palette'
import { castMember, FAREWELL_S, peopleChange, type CastMember, type PeopleChange } from '@/domain/scene-people'
import type { SceneKey } from '@/domain/scene-pick'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { ambianceStage, BEFORE_LOOP, pileSlots, SETTLED, tentSpots, TOPPLE_S, YAWN_S } from '@/features/scenes/engine/ambiances'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter, G, mesh, stretch, toon } from '@/features/scenes/engine/characters'
import { createLivingStage } from '@/features/scenes/engine/living-stage'
import { flat } from '@/features/scenes/engine/props'
import { STILL_TIME, type Bounds, type Character, type Scenario, type ScenarioContext } from '@/features/scenes/engine/scenario'
import { camp } from '@/features/scenes/scenarios/camp'
import { danceCircle } from '@/features/scenes/scenarios/dance-circle'
import { games } from '@/features/scenes/scenarios/games'
import { livingFestival } from '@/features/scenes/scenarios/living-festival'
import { parade } from '@/features/scenes/scenarios/parade'
import { spinJam } from '@/features/scenes/scenarios/spin-jam'
import { swim } from '@/features/scenes/scenarios/swim'
import { overBars } from './outfit-checks'
import { hiddenParts } from './sleep-visibility'

// 006 T123: the shared "before" (arrive with backpacks, pitch small tents, wave) and "after" (sleep
// pile with floating z) acts, placed in each of the seven scenes through its spot list. Checked on
// the scene graph without a renderer, like the per-scene tests: one character per person, inside the
// stage and under the bars, the same pose for the same inputs, clicks, cast changes and a 60 Hz sampler.

const SCENES: Record<SceneKey, Scenario> = { 'dance-circle': danceCircle, camp, games, 'living-festival': livingFestival, parade, 'spin-jam': spinJam, swim }
const KEYS = Object.keys(SCENES) as SceneKey[]

const HEIGHT = { height: 150, freeHeight: 95 }
/** The app's cast stages: a phone one-day cell (90 px, the cast minimum), one, two (phone, desktop), three and seven days, the phone card. */
const SIZES: Record<'tiny' | 'narrow' | 'twoPhone' | 'twoDesk' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  twoPhone: { width: 180, ...HEIGHT },
  twoDesk: { width: 340, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  card: { width: 343, height: 220, freeHeight: 160 },
}

function castOf(n: number): CastMember[] {
  return Array.from({ length: n }, (_, i) => castMember({ id: `p${i}`, color: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

interface Direct {
  bounds: Bounds
  camera: THREE.Camera
  root: THREE.Group
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

/** The ambiance act of `key` built as a living stage builds it (no backdrop: fast enough for 60 Hz sampling). */
function direct(key: SceneKey, ambiance: Ambiance, cast: readonly CastMember[], size: StageSize, change: PeopleChange | null = null, previous: readonly CastMember[] = []): Direct {
  const scenario = SCENES[key]
  const kind = scenario.background.kind
  const background = createBackground(new THREE.Group(), kind, STAGE_SKIES[kind], 0.5)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  background.camera.updateMatrixWorld()
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const ctx: ScenarioContext = {
    key,
    seed: 'fest-1',
    bounds,
    ambiance,
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`${key}:fest-1:${label}`)),
    toon,
    flat,
    G,
    mesh,
    stretch,
    stillTime: STILL_TIME,
    cast,
    leavers: change ? previous.filter((m) => change.left.includes(m.personId)) : [],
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
  const stage = ambianceStage(ctx, scenario.ambianceSpots(bounds))
  return {
    bounds,
    camera: background.camera,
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

function joining(n: number, at: number) {
  const cast = castOf(n)
  const previous = cast.slice(0, n - 1)
  return { cast, previous, change: peopleChange(previous.map((m) => m.personId), cast.map((m) => m.personId), at) }
}

function leaving(n: number, k: number, at: number) {
  const previous = castOf(n + 1)
  const cast = previous.filter((_, i) => i !== k)
  return { cast, previous, change: peopleChange(previous.map((m) => m.personId), cast.map((m) => m.personId), at) }
}

function spots(characters: readonly Character[]) {
  return characters.map((c) => ({
    x: c.root.position.x,
    y: c.root.position.y,
    z: c.root.position.z,
    yaw: c.root.rotation.y,
    pitch: c.root.rotation.x,
    visible: c.root.visible,
  }))
}

/** Every tent and dropped backpack: name, place, size and visibility. */
function props(root: THREE.Object3D): string[] {
  const found: string[] = []
  root.traverse((o) => {
    if (o.name === 'ambiance-tent' || o.name === 'ambiance-pack') found.push(`${o.name}:${o.visible}:${o.position.x.toFixed(4)}:${o.position.z.toFixed(4)}:${o.scale.y.toFixed(4)}`)
  })
  return found
}

const head = new THREE.Vector3()

/** Problems of the current pose: feet off the stage or the rows, a head off the stage or in the bars band. */
function problems(d: Direct, time: number, tag: string, feet: boolean): string[] {
  const found: string[] = []
  const b = d.bounds
  const at = `${tag} t=${time.toFixed(2)}`
  d.characters.forEach((c, i) => {
    if (!c.root.visible) return
    const { x, z } = c.root.position
    if (feet && (x < b.left - 0.05 || x > b.right + 0.05)) found.push(`${at} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
    if (feet && (z < b.back - 0.1 || z > b.front + 0.1)) found.push(`${at} #${i} z ${z.toFixed(2)}`)
    c.headWorld(head)
    if (feet && Math.abs(head.x) > b.width / 2 - 0.1) found.push(`${at} #${i} head x ${head.x.toFixed(2)} off the stage`)
    found.push(...overBars(c, b, `${at} #${i}`))
  })
  if (feet) {
    d.root.traverse((o) => {
      if (o.name !== 'ambiance-tent' || !o.visible) return
      if (Math.abs(o.position.x) > b.width / 2 - 0.3 || o.position.z < b.back - 0.1 || o.position.z > b.front + 0.1) found.push(`${at} tent at ${o.position.x.toFixed(2)}, ${o.position.z.toFixed(2)}`)
    })
  }
  return found
}

describe('layout of the acts', () => {
  // Given a ground strip and 1 to 15 people
  // When the sleep pile is laid out
  // Then there is one slot per person; lying ones come in head-to-toe pairs (heads opposite), from three people someone sits
  test('pile slots: one per person, head-to-toe pairs, sitters from three', () => {
    const ground = { x0: -3, x1: 3, back: -0.8, front: 0.6 }
    for (const n of [1, 2, 3, 4, 6, 10, 12, 15]) {
      const slots = pileSlots(ground, { x: 0, z: -0.1 }, n, 1.4, 2.3)
      expect(slots).toHaveLength(n)
      const lying = slots.filter((s) => !s.sit)
      for (let k = 0; k + 1 < lying.length; k += 2) expect(lying[k + 1].dir).toBe(-lying[k].dir)
      expect(slots.some((s) => s.sit)).toBe(n >= 3)
      for (const s of slots) expect(s.lift).toBeGreaterThanOrEqual(0)
    }
  })

  // Given narrow to wide ground strips and 3 to 12 people
  // When the sleep pile is laid out
  // Then a sitter on top of the pile sits on a lying sleeper of the layer under it, never over a gap (013)
  test('pile slots: a sitter on top sits on someone', () => {
    let seen = 0
    for (const width of [3, 4, 5, 6, 8]) {
      for (let n = 3; n <= 12; n++) {
        const slots = pileSlots({ x0: -width / 2, x1: width / 2, back: -0.8, front: 0.6 }, { x: 0, z: -0.1 }, n, 1.4, 2.3, width / 2 + 1)
        for (const s of slots.filter((t) => t.sit && t.lift > 0)) {
          seen++
          const under = slots.filter((t) => !t.sit && t.lift < s.lift - 0.1 && t.lift > s.lift - 0.9 && Math.abs(t.x - s.x) < 0.7)
          expect(under.length, `width ${width} n=${n} sitter at ${s.x.toFixed(2)}`).toBeGreaterThan(0)
        }
      }
    }
    expect(seen).toBeGreaterThan(0)
  })

  // Given a ground strip and 1 to 10 tents
  // When the tents are laid out
  // Then each stands on the ground, two people per tent, never two at one spot
  test('tent spots on the ground', () => {
    const ground = { x0: -2, x1: 2, back: -0.8, front: 0.6 }
    for (const n of [1, 2, 3, 5, 8, 10]) {
      const tents = tentSpots(ground, n)
      expect(tents).toHaveLength(n)
      for (const t of tents) {
        expect(t.x).toBeGreaterThanOrEqual(ground.x0 - 1e-9)
        expect(t.x).toBeLessThanOrEqual(ground.x1 + 1e-9)
        expect(t.z).toBeGreaterThanOrEqual(ground.back - 1e-9)
        expect(t.z).toBeLessThanOrEqual(ground.front + 1e-9)
      }
      expect(new Set(tents.map((t) => `${t.x.toFixed(3)}:${t.z.toFixed(3)}`)).size).toBe(n)
    }
  })

  // Given every scene at every stage size
  // When its spot list is read
  // Then the ground lies inside the feet range and the rows, and the pile is on it
  test.each(KEYS)('%s: spot list inside the stage', (key) => {
    for (const size of Object.values(SIZES)) {
      const d = direct(key, 'after', castOf(1), size)
      const { ground, pile } = SCENES[key].ambianceSpots(d.bounds)
      expect(ground.x0).toBeLessThan(ground.x1)
      expect(ground.x0).toBeGreaterThanOrEqual(d.bounds.left - 1e-9)
      expect(ground.x1).toBeLessThanOrEqual(d.bounds.right + 1e-9)
      expect(ground.back).toBeGreaterThanOrEqual(d.bounds.back - 0.1)
      expect(ground.front).toBeLessThanOrEqual(d.bounds.front + 0.1)
      expect(pile.x).toBeGreaterThanOrEqual(ground.x0)
      expect(pile.x).toBeLessThanOrEqual(ground.x1)
    }
  })
})

describe.each(['before', 'after'] as const)('%s', (ambiance) => {
  // Given 1, 2, 5, 8 and 15 people in every scene
  // When the ambiance act is built
  // Then there is exactly one character per person, in cast order
  test.each(KEYS)('%s: one character per person', (key) => {
    for (const n of [1, 2, 5, 8, 15]) {
      const cast = castOf(n)
      const d = direct(key, ambiance, cast, SIZES.medium)
      expect(d.characters.map((c) => c.id)).toEqual(cast.map((m) => m.personId))
    }
  })

  // Given 1, 2, 5, 8, 12 and 15 people in every scene at every stage size
  // When posed every half second over a whole loop
  // Then once settled every foot, head and tent is on stage, and no head ever reaches the festival bars
  test.each(KEYS)('%s: inside the stage, under the bars', (key) => {
    const found: string[] = []
    const end = ambiance === 'before' ? BEFORE_LOOP : 12
    for (const [name, size] of Object.entries(SIZES)) {
      for (const n of [1, 2, 5, 8, 12, 15]) {
        const d = direct(key, ambiance, castOf(n), size)
        for (let t = 0; t < end; t += 0.5) {
          d.pose(t)
          const settled = ambiance === 'after' || (t >= SETTLED.from && t <= SETTLED.to)
          found.push(...problems(d, t, `${name} n=${n}`, settled))
        }
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given the same cast, size and times, built twice
  // When posed
  // Then every character, tent and backpack is at the same place with the same pose
  test.each(KEYS)('%s: same inputs, same picture', (key) => {
    for (const n of [1, 4, 9]) {
      const a = direct(key, ambiance, castOf(n), SIZES.medium)
      const b = direct(key, ambiance, castOf(n), SIZES.medium)
      for (const t of [0.7, 3.3, 9.1, 17.4, 26.2]) {
        a.pose(t)
        b.pose(t)
        expect(spots(a.characters)).toEqual(spots(b.characters))
        expect(props(a.root)).toEqual(props(b.root))
      }
    }
  })
})

describe('before: arrive, pitch, wave', () => {
  // Given four friends before the festival
  // When the loop starts, then once settled
  // Then they start off stage with backpacks on, and later stand by pitched tents with the packs on the ground
  test('walk in with backpacks, pitch tents', () => {
    const d = direct('dance-circle', 'before', castOf(4), SIZES.medium)
    d.pose(0)
    for (const c of d.characters) expect(!c.root.visible || Math.abs(c.root.position.x) > d.bounds.width / 2).toBe(true)
    d.pose(2)
    expect(d.characters.some((c) => c.root.visible && c.body.getObjectByName('prop-backpack')?.visible)).toBe(true)
    d.pose(SETTLED.from + 1)
    const tents: THREE.Object3D[] = []
    const packs: THREE.Object3D[] = []
    d.root.traverse((o) => {
      if (o.name === 'ambiance-tent') tents.push(o)
      if (o.name === 'ambiance-pack') packs.push(o)
    })
    expect(tents).toHaveLength(2)
    for (const t of tents) expect(t.visible && t.scale.y).toBeGreaterThan(0.8 * t.scale.x)
    expect(packs.filter((p) => p.visible)).toHaveLength(4)
    for (const c of d.characters) expect(c.body.getObjectByName('prop-backpack')?.visible).toBe(false)
  })

  // Given two friends before the festival, posed a whole loop apart
  // When compared
  // Then the act loops: the same picture every BEFORE_LOOP seconds
  test('the act loops', () => {
    const a = direct('camp', 'before', castOf(2), SIZES.medium)
    const b = direct('camp', 'before', castOf(2), SIZES.medium)
    a.pose(11.3)
    b.pose(11.3 + 3 * BEFORE_LOOP)
    expect(spots(a.characters).map((s) => [s.x.toFixed(4), s.z.toFixed(4)])).toEqual(spots(b.characters).map((s) => [s.x.toFixed(4), s.z.toFixed(4)]))
  })

  // Given four settled friends and a click on the second
  // When posed during the reaction and after it
  // Then the backpack's weight topples it backwards with its pack on, then all is as without the click
  test('click: the backpack topples its wearer, who gets back up', () => {
    const plain = direct('games', 'before', castOf(4), SIZES.medium)
    const clicked = direct('games', 'before', castOf(4), SIZES.medium)
    const at = SETTLED.from + 2
    const clicks = [{ id: 'p1', time: at }]
    clicked.pose(at + 0.9, clicks)
    plain.pose(at + 0.9)
    const c = clicked.characters[1]
    expect(c.root.rotation.x).toBeLessThan(-0.8)
    expect(c.body.getObjectByName('prop-backpack')?.visible).toBe(true)
    expect(spots(clicked.characters)[0]).toEqual(spots(plain.characters)[0])
    clicked.pose(at + TOPPLE_S + 0.1, clicks)
    plain.pose(at + TOPPLE_S + 0.1)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given a friend walking in and a click on it
  // When posed just after
  // Then it staggers under the pack but keeps walking (no jump), and unknown ids change nothing
  test('click while walking: a stagger, the walk goes on', () => {
    const plain = direct('swim', 'before', castOf(3), SIZES.medium)
    const clicked = direct('swim', 'before', castOf(3), SIZES.medium)
    let t = 0
    do plain.pose((t += 0.05))
    while (!plain.characters[0].root.visible)
    const at = t + 0.2
    const clicks = [{ id: 'p0', time: at }, { id: 'nobody', time: at }]
    plain.pose(at + 0.3)
    clicked.pose(at + 0.3, clicks)
    const [p, q] = [spots(plain.characters)[0], spots(clicked.characters)[0]]
    expect([q.x, q.z]).toEqual([p.x, p.z])
    expect(clicked.characters[0].body.rotation.x).not.toBe(plain.characters[0].body.rotation.x)
    expect(spots(clicked.characters).slice(1)).toEqual(spots(plain.characters).slice(1))
  })
})

describe('after: the sleep pile', () => {
  // Given five friends after the festival
  // When posed
  // Then four lie down (face to the sky), one dozes sitting (013), and at least one "z" floats over the pile, under the bars
  test('everyone asleep, z floating', () => {
    const d = direct('parade', 'after', castOf(5), SIZES.medium)
    for (const t of [1, 4.2, 7.7]) {
      d.pose(t)
      const lying = d.characters.filter((c) => Math.abs(c.root.rotation.x + Math.PI / 2) < 0.05)
      expect(lying).toHaveLength(4)
      for (const c of d.characters) if (!lying.includes(c)) expect(Math.abs(c.root.rotation.x)).toBeLessThan(0.05)
      const zs: THREE.Object3D[] = []
      d.root.traverse((o) => {
        if (o.name === 'mark-z' && o.visible) zs.push(o)
      })
      expect(zs.length).toBeGreaterThan(0)
      for (const z of zs) expect(z.position.y + z.scale.y).toBeLessThan(d.bounds.ceiling(z.position.z))
    }
  })

  // Regression (013, backlog 9): five friends asleep in every scene
  // When posed at a few moments of the breathing and the dream kicks
  // Then nobody's head or shirt is hidden by another character
  test.each(KEYS)('%s: five sleepers, every head and shirt visible', (key) => {
    const d = direct(key, 'after', castOf(5), SIZES.medium)
    const found: string[] = []
    for (const t of [1, 4.2, 7.7]) {
      d.pose(t)
      found.push(...hiddenParts(d.characters, d.camera, `t=${t}`))
    }
    expect(found.slice(0, 8)).toEqual([])
  })

  // Robustness (013): 1 to 12 sleepers from two days wide (phone and desktop) to seven days and the card;
  // 1 to 6 on a one-day stage (a two-day festival split over two weeks: owner, "12 ne rentre pas sur un jour")
  // When posed
  // Then every head and shirt stays visible
  const sizeNames = Object.keys(SIZES) as (keyof typeof SIZES)[]
  test.each(KEYS.flatMap((key) => sizeNames.map((name) => [key, name] as const)))('%s %s: 1 to 12 sleepers, every head and shirt visible', (key, name) => {
    const found: string[] = []
    const most = name === 'tiny' || name === 'narrow' ? 6 : 12
    for (let n = 1; n <= most; n++) {
      const d = direct(key, 'after', castOf(n), SIZES[name])
      for (const t of [1, 7.7]) {
        d.pose(t)
        found.push(...hiddenParts(d.characters, d.camera, `n=${n} t=${t}`))
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given six sleepers, then one joins or one leaves, on the phone cell and three days wide
  // When the change has settled
  // Then every head and shirt of the new pile is visible
  test.each(KEYS)('%s: after a join or a goodbye, every head and shirt visible', (key) => {
    const found: string[] = []
    for (const name of ['tiny', 'medium'] as const) {
      for (const [tag, c] of [
        ['join', joining(6, 3)],
        ['leave', leaving(6, 0, 3)],
      ] as const) {
        const d = direct(key, 'after', c.cast, SIZES[name], c.change, c.previous)
        d.pose(3 + 4)
        found.push(...hiddenParts(d.characters, d.camera, `${name} ${tag}`))
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given eight friends asleep three days wide (013: "on voit qu'ils se font des câlins")
  // When posed
  // Then at least half of the lying ones reach an arm towards their head-to-toe partner, and every
  // sitter dozes leaning on the pile: head dropped, body bent towards it
  test('cuddles: arms towards the partner, sitters lean on the pile', () => {
    const d = direct('parade', 'after', castOf(8), SIZES.medium)
    d.pose(4.2)
    const hand = new THREE.Vector3()
    const lying = d.characters.filter((c) => Math.abs(c.root.rotation.x + Math.PI / 2) < 0.05)
    const sitters = d.characters.filter((c) => Math.abs(c.root.rotation.x) < 0.05)
    expect(sitters.length).toBeGreaterThan(0)
    // Front sleepers (head left) have their partner behind (smaller z), back ones in front; a hand at
    // rest lies about 0.28 from the body, a reach goes past 0.5.
    const hugging = lying.filter((c) => {
      const towards = c.root.rotation.y > 0 ? -1 : 1
      return (['L', 'R'] as const).some((side) => (c.handWorld(side, hand).z - c.root.position.z) * towards > 0.5)
    })
    expect(hugging.length).toBeGreaterThanOrEqual(Math.ceil(lying.length / 2))
    for (const c of sitters) {
      expect(c.head.rotation.x).toBeGreaterThan(0.4)
      expect(c.body.rotation.x).toBeGreaterThan(0.2)
    }
  })

  // Given eight sleepers, built twice
  // When posed at the same time
  // Then they do not all lie the same way (arms, legs, head differ between at least three of them), and
  // the same inputs give the same poses
  test('sleepers do not all lie the same way', () => {
    const tuple = (c: Character) => [c.armL.rotation.z, c.armR.rotation.z, c.armL.rotation.x, c.armR.rotation.x, c.legR.rotation.x, c.head.rotation.z].map((v) => v.toFixed(2)).join(',')
    const a = direct('camp', 'after', castOf(8), SIZES.medium)
    const b = direct('camp', 'after', castOf(8), SIZES.medium)
    a.pose(4.2)
    b.pose(4.2)
    expect(new Set(a.characters.map(tuple)).size).toBeGreaterThanOrEqual(3)
    expect(a.characters.map(tuple)).toEqual(b.characters.map(tuple))
  })

  // Regression (013 review C1): on the real stages a sitter on top of the pile sat over pairs whose top
  // layer was empty, floating half a character in the air
  // When 3 to 12 friends sleep in every scene at every size
  // Then under each sitter on top lies a sleeper of the top layer (seat on its body), within 0.6 body sideways
  test.each(KEYS)('%s: a sitter on top always sits on a sleeper', (key) => {
    const found: string[] = []
    for (const [name, size] of Object.entries(SIZES)) {
      for (let n = 3; n <= 12; n++) {
        const d = direct(key, 'after', castOf(n), size)
        d.pose(1)
        const S = d.bounds.characterScale
        const body = d.bounds.characterHeight
        const lying = d.characters
          .filter((c) => Math.abs(c.root.rotation.x + Math.PI / 2) < 0.05)
          .map((c) => ({ lift: c.root.position.y - 0.13 * S, mid: c.root.position.x - (Math.sign(c.root.rotation.y) * body) / 2 }))
        for (const c of d.characters) {
          if (Math.abs(c.root.rotation.x) > 0.05) continue
          const lift = c.root.position.y + 0.15 * S
          if (lift < 0.1) continue
          const under = lying.filter((l) => lift - l.lift > 0.2 && lift - l.lift < 0.45 && Math.abs(l.mid - c.root.position.x) < 0.6 * body)
          if (under.length === 0) found.push(`${name} n=${n} ${c.id} sits at lift ${lift.toFixed(2)} x ${c.root.position.x.toFixed(2)} on nobody`)
        }
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })

  // Regression (013 review I1): when nothing fits, layers past the room were clamped to one lift, so two
  // friends shared one spot (one vanished, the meshes flickered)
  // When 1 to 20 friends sleep on the one-day stages of every scene
  // Then no two of them stand at the same place
  test.each(KEYS)('%s: one-day stages, never two sleepers at one spot', (key) => {
    const found: string[] = []
    for (const name of ['tiny', 'narrow'] as const) {
      for (let n = 1; n <= 20; n++) {
        const d = direct(key, 'after', castOf(n), SIZES[name])
        d.pose(1)
        const at = d.characters.map((c) => `${c.root.position.x.toFixed(2)}:${c.root.position.y.toFixed(2)}:${c.root.position.z.toFixed(2)}`)
        if (new Set(at).size < at.length) found.push(`${name} n=${n}: ${at.length - new Set(at).size} shared spots`)
      }
    }
    expect(found).toEqual([])
  })

  // Given five sleepers and a click on the third
  // When posed during the reaction and after it
  // Then it sits up and yawns (arms up), then flops back: all is as without the click
  test('click: sits up, yawns, flops back', () => {
    const plain = direct('spin-jam', 'after', castOf(5), SIZES.medium)
    const clicked = direct('spin-jam', 'after', castOf(5), SIZES.medium)
    const clicks = [{ id: 'p2', time: 5 }]
    clicked.pose(5.9, clicks)
    plain.pose(5.9)
    const c = clicked.characters[2]
    expect(c.root.rotation.x).toBeGreaterThan(-0.4)
    // Both arms stretched high (asleep, at most one arm is over the head).
    const high = (k: Character) => [k.armL, k.armR].filter((a) => Math.abs(a.rotation.z) > 2).length
    expect(high(c)).toBe(2)
    expect(high(plain.characters[2])).toBeLessThan(2)
    expect(spots(clicked.characters)[0]).toEqual(spots(plain.characters)[0])
    clicked.pose(5 + YAWN_S + 0.1, clicks)
    plain.pose(5 + YAWN_S + 0.1)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })
})

describe('living stage', () => {
  // Given a living stage of Le cercle with three people
  // When its ambiance goes from during to before to after
  // Then the scene's own act gives way to the tents, then to the sleep pile (lying and sitting), with the same cast
  test('the ambiance picks the act', () => {
    const tents = (root: THREE.Object3D) => {
      let n = 0
      root.traverse((o) => {
        if (o.name === 'ambiance-tent') n++
      })
      return n
    }
    const living = createLivingStage({ scenario: danceCircle, seed: 'fest-1', ambiance: 'during', castHere: true, cast: castOf(3) })
    living.layout(SIZES.medium)
    living.pose(SETTLED.from + 1)
    expect(tents(living.live)).toBe(0)
    living.setAmbiance('before')
    living.pose(SETTLED.from + 1)
    expect(tents(living.live)).toBe(2)
    expect(living.characters.map((c) => c.id)).toEqual(['p0', 'p1', 'p2'])
    living.setAmbiance('after')
    living.pose(SETTLED.from + 1)
    expect(tents(living.live)).toBe(0)
    // Three friends: two lie in a head-to-toe pair, one dozes sitting by them (013).
    expect(living.characters.map((c) => (Math.abs(c.root.rotation.x + Math.PI / 2) < 0.05 ? 'lie' : Math.abs(c.root.rotation.x) < 0.05 ? 'sit' : 'other'))).toEqual(['lie', 'lie', 'sit'])
    expect(living.click('p1', SETTLED.from + 2)).toBe(true)
    living.dispose()
  })
})

describe('changes and the 60 Hz sampler', () => {
  /** Steps over 0.2 world units between frames 1/60 s apart, of characters visible in both. */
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
          if (q && p.visible && q.visible && Math.hypot(p.x - q.x, p.z - q.z, p.y - q.y) > 0.2) found.push(`${tag} #${i} t=${t.toFixed(3)} by ${Math.hypot(p.x - q.x, p.z - q.z).toFixed(2)}`)
        })
      }
      last = now
    }
    return found
  }

  // Given 1, 3 and 8 people, before and after, on narrow, medium and wide stages
  // When posed 60 times a second over a whole loop, with clicks
  // Then nobody visible moves more than 0.2 world units between two frames
  test.each([1, 3, 8])('%i people over one loop', (n) => {
    const found: string[] = []
    const clicks = [{ id: 'p0', time: 1.2 }, { id: 'p0', time: 14 }, { id: `p${n - 1}`, time: 25.5 }]
    for (const name of ['tiny', 'medium', 'wide'] as const) {
      found.push(...jumps(direct('living-festival', 'before', castOf(n), SIZES[name]), 0, BEFORE_LOOP + 1, `${name} before n=${n}`, clicks))
      found.push(...jumps(direct('swim', 'after', castOf(n), SIZES[name]), 0, 16, `${name} after n=${n}`, clicks))
    }
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given a friend joining and one leaving, before and after, in every scene
  // When posed 60 times a second around the change
  // Then nobody jumps, the newcomer walks in from off stage and the leaver is gone before FAREWELL_S
  test.each(KEYS)('%s: joins and goodbyes', (key) => {
    const found: string[] = []
    for (const ambiance of ['before', 'after'] as const) {
      for (const name of ['tiny', 'medium'] as const) {
        for (const [n, at] of [
          [2, 3],
          [5, 15],
        ]) {
          const join = joining(n, at)
          const j = direct(key, ambiance, join.cast, SIZES[name], join.change, join.previous)
          found.push(...jumps(j, at - 0.5, at + 4, `${ambiance} ${name} join n=${n} at=${at}`))
          j.pose(at)
          const newcomer = j.characters[n - 1]
          if (newcomer.root.visible && Math.abs(newcomer.root.position.x) < j.bounds.width / 2) found.push(`${ambiance} ${name} n=${n}: newcomer on stage at the change`)
          const leave = leaving(n, 0, at)
          const l = direct(key, ambiance, leave.cast, SIZES[name], leave.change, leave.previous)
          found.push(...jumps(l, at - 0.5, at + 4, `${ambiance} ${name} leave n=${n} at=${at}`))
          expect(l.leavers).toHaveLength(1)
          l.pose(at + FAREWELL_S - 0.05)
          if (l.leavers[0].root.visible) found.push(`${ambiance} ${name} n=${n}: leaver still shown`)
        }
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})
