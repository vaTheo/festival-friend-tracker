import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import type { TimedClick } from '@/domain/motion'
import { FAREWELL_S, peopleChange } from '@/domain/scene-people'
import { createCharacter } from '@/features/scenes/engine/characters'
import { createLivingStage } from '@/features/scenes/engine/living-stage'
import type { Character } from '@/features/scenes/engine/scenario'
import { parade } from '@/features/scenes/scenarios/parade'
import { DUO, DUO_REACT } from '@/features/scenes/scenarios/parade/band'
import { actOf } from '@/features/scenes/scenarios/parade/common'
import { dragonLoop } from '@/features/scenes/scenarios/parade/dragon'
import { castOf, direct, ids, joining, jumps, leaving, LOOP, problems, shown, SIZES, spots, type Direct } from './parade-harness'

// 006 T117: La parade ported from the spike (spike/scenarios/parade.ts and parade/*). The spike's
// page checks run here on the scene graph, without a renderer: one character per person, inside the
// stage and under the bars, the same pose for the same inputs, the acts of SCENE.md (one-person
// band, baton duo, dragon with its snack, tail bite), clicks, walk-in and goodbye, the dragon's
// spacing beyond 12, and a 60 Hz sampler for teleports. The harness lives in parade-harness.ts.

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

  // Given a living stage of La parade with three people, then a fourth, then two
  // When the cast changes
  // Then the stage keeps one character per person
  test('on a living stage: cast count follows the people', () => {
    const living = createLivingStage({ scenario: parade, seed: 'fest-1', ambiance: 'during', castHere: true, cast: castOf(3) })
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

describe('acts by group size', () => {
  // Given 1 to 13 people
  // When the act is chosen
  // Then one-person band, baton duo, the dragon loop (3-5) and the tail chase (6+)
  test('act per size', () => {
    expect([1, 2, 3, 5, 6, 12, 13].map(actOf)).toEqual(['solo', 'duo', 'dragon', 'dragon', 'chase', 'chase', 'chase'])
  })

  // Given the dragon of 3 to 20 people
  // When it is built
  // Then it has exactly one pole per person, a head and a tail
  test.each([3, 5, 8, 13, 20])('%i people: one pole each, one head, one tail', (n) => {
    const d = direct(castOf(n), SIZES.medium)
    d.pose(6)
    const fabric = d.root.getObjectByName('dragon-fabric-poles')
    expect(fabric).toBeInstanceOf(THREE.InstancedMesh)
    const poles = fabric as THREE.InstancedMesh
    const m = new THREE.Matrix4()
    const s = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      poles.getMatrixAt(i, m)
      s.setFromMatrixScale(m)
      expect(s.y).toBeGreaterThan(0.2)
    }
    expect(shown(d.root, 'dragon-head')).toHaveLength(1)
    expect(shown(d.root, 'dragon-tail')).toHaveLength(1)
  })
})

describe('inside the stage, under the bars', () => {
  // Given 1, 2, 4, 5, 8, 12 and 15 people on every stage size
  // When posed every quarter second over a whole loop
  // Then every foot is on stage, every head, mark, baton and dragon head stays under the festival bars
  test.each([1, 2, 4, 5, 8, 12, 15])('%i people', (n) => {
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

describe('dragon spacing beyond 12', () => {
  /** Distance between neighbouring carriers' feet. */
  function gaps(d: Direct): number[] {
    return d.characters.slice(1).map((c, i) => Math.hypot(c.root.position.x - d.characters[i].root.position.x, c.root.position.z - d.characters[i].root.position.z))
  }

  // Given 12, 13, 15, 20 and 30 carriers on medium, wide and phone-card stages (the chase loop)
  // When the dragon walks
  // Then the loop grows with the count while the stage has room (1.25 apart, as up to 12), then
  // closes up evenly; nobody leaves the stage and the head is always just behind the tail
  test.each([12, 13, 15, 20, 30])('%i carriers on the loop', (n) => {
    for (const [name, least] of [
      ['medium', 0.9],
      ['wide', 1.25],
      ['card', 0.3],
    ] as const) {
      const d = direct(castOf(n), SIZES[name])
      const loop = dragonLoop(d.bounds, n)
      expect(loop.spacing).toBeGreaterThanOrEqual(least)
      expect(loop.perim / loop.spacing).toBeCloseTo(n + (n % 2 === 0 ? 1 : 1.5))
      // The head reaches its tail (bite factor) on every stage: a crowded phone card squeezes instead of stretching.
      expect(Number.isFinite(loop.bite) && loop.bite > 0.9).toBe(true)
      for (const t of [2, 6, 10.5, 11.5]) {
        d.pose(t)
        expect(problems(d, t, `${name} n=${n}`)).toEqual([])
        // During the stretch to the bite the spacing grows: never shrinks below the walking one.
        expect(Math.min(...gaps(d))).toBeGreaterThan(least * 0.9)
      }
    }
  })

  // Given 13, 20 and 30 carriers on one-day stages (the zigzag in place)
  // When posed
  // Then the head is on the right, the tail on the left, carriers in order, all on stage
  test.each([13, 20, 30])('%i carriers on a one-day zigzag', (n) => {
    for (const name of ['tiny', 'narrow'] as const) {
      const d = direct(castOf(n), SIZES[name])
      for (const t of [2, 9.5]) {
        d.pose(t)
        expect(problems(d, t, `${name} n=${n}`)).toEqual([])
        const xs = d.characters.map((c) => c.root.position.x)
        expect(xs[0]).toBeGreaterThan(xs[n - 1])
        // Same-row neighbours (two apart) keep their order: the zigzag never folds over itself.
        for (let i = 2; i < n; i++) expect(xs[i]).toBeLessThan(xs[i - 2])
      }
    }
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
      for (const t of [0.5, 7.3, 12.6, 21.65]) {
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
      const living = createLivingStage({ scenario: parade, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
      living.layout(SIZES.medium)
      const placed: string[] = []
      living.still.traverse((o) => placed.push(`${o.name}:${o.position.x.toFixed(4)}:${o.position.z.toFixed(4)}`))
      living.dispose()
      return placed
    }
    expect(picture()).toEqual(picture())
  })

  // Given every stage size of the app, with eight friends
  // When a living stage of La parade is laid out
  // Then the backdrop is built, three accents move with the cast, and the cast is complete
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: decor and cast build', (name) => {
    const living = createLivingStage({ scenario: parade, seed: 'fest-2', ambiance: 'during', castHere: true, cast: castOf(8) })
    living.layout(SIZES[name])
    living.pose(3)
    expect(living.still.getObjectByName('backdrop')?.children.length).toBeGreaterThan(0)
    expect(living.live.getObjectByName('accents')?.children).toHaveLength(3)
    expect(living.characters).toHaveLength(8)
    living.dispose()
  })

  // Given the scene's moving parts
  // When the accents are read
  // Then there are three: the bunting, one lantern and the goose
  test('three accents', () => {
    const living = createLivingStage({ scenario: parade, seed: 'fest-1', ambiance: 'during', castHere: false, cast: [] })
    living.layout(SIZES.medium)
    const accents = living.still.getObjectByName('accents')
    expect(accents?.children.map((o) => o.name)).toEqual(['accent-bunting', 'accent-lantern', 'accent-goose'])
    living.dispose()
  })
})

/** Name, transform and visibility of every object under `root`: equal graphs draw the same picture. */
function graph(root: THREE.Object3D): string[] {
  const out: string[] = []
  root.traverse((o) => out.push([o.name, o.visible, ...o.position.toArray(), ...o.rotation.toArray().slice(0, 3), ...o.scale.toArray()].join(':')))
  return out
}

describe('nobody', () => {
  // Given La parade with nobody, on every stage size
  // When posed at 1 and at 9
  // Then no character, the same scene graph both times, and the goose, the lantern and the bunting
  // frozen in the still picture (SCENE.md: the empty alley, fully still)
  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: a fully still picture', (name) => {
    const d = direct(castOf(0), SIZES[name])
    expect(d.characters).toHaveLength(0)
    d.pose(1)
    const early = graph(d.root)
    d.pose(9)
    expect(graph(d.root)).toEqual(early)
    const living = createLivingStage({ scenario: parade, seed: 'fest-1', ambiance: 'during', castHere: true, cast: castOf(0) })
    living.layout(SIZES[name])
    living.pose(1)
    const accents = living.still.getObjectByName('accents')
    expect(accents?.children).toHaveLength(3)
    const still = [...graph(living.still), ...graph(living.live)]
    living.pose(9)
    expect([...graph(living.still), ...graph(living.live)]).toEqual(still)
    expect(living.live.getObjectByName('accents')).toBeUndefined()
    living.dispose()
  })
})

describe('acts', () => {
  // Given one friend alone
  // When the cymbals crash (t = 3.5)
  // Then it jumps with a "!" over its head
  test('alone: the crash jump', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(3.5)
    expect(d.characters[0].root.position.y).toBeGreaterThan(0.1)
    expect(shown(d.root, 'mark-!')).toHaveLength(1)
    d.pose(1)
    expect(shown(d.root, 'mark-!')).toHaveLength(0)
  })

  // Given two friends
  // When the gag plays: the throw (4.2), the bonk (5), the glare and whistle (5.5)
  // Then the baton flies high, lands on the drummer ("!"), the drummer asks "?" and a note floats up
  test('two: the baton lands on the drummer', () => {
    const d = direct(castOf(2), SIZES.medium)
    const [drummer] = d.characters
    d.pose(4.2)
    const baton = d.root.getObjectByName('baton')
    expect(baton?.position.y).toBeGreaterThan(1.2)
    d.pose(5)
    expect(shown(d.root, 'mark-!')).toHaveLength(1)
    expect(Math.abs((baton?.position.x ?? 99) - drummer.root.position.x)).toBeLessThan(0.7)
    d.pose(5.5)
    expect(shown(d.root, 'mark-?')).toHaveLength(1)
    expect(shown(d.root, 'mark-note')).toHaveLength(1)
  })

  // Given four friends
  // When the dragon walks (t = 6) and stops at a stall (t = 12.6)
  // Then the dragon's head is high over the carriers, then dives with a fruit under a heart
  test('three to five: the dragon and its snack', () => {
    const d = direct(castOf(4), SIZES.medium)
    d.pose(6)
    const dragonHead = d.root.getObjectByName('dragon-head')
    expect(dragonHead?.position.y).toBeGreaterThan(1.3)
    expect(shown(d.root, 'dragon-fruit')).toHaveLength(0)
    d.pose(12.6)
    expect(shown(d.root, 'dragon-fruit')).toHaveLength(1)
    expect(shown(d.root, 'mark-heart')).toHaveLength(1)
  })

  // Given eight friends
  // When the head bites the tail (t = 10.75, the top of the jump)
  // Then the tail carrier jumps with a "!"
  test('six and more: the tail bite', () => {
    const d = direct(castOf(8), SIZES.medium)
    d.pose(10.75)
    expect(d.characters[7].root.position.y).toBeGreaterThan(0.15)
    expect(shown(d.root, 'mark-!')).toHaveLength(1)
  })
})

describe('clicks', () => {
  // Given one friend and a click at 2
  // When posed at 3 and 12 s after
  // Then the drum rolls away on the ground and the friend runs after it; later all is as without the click
  test('alone: the drum rolls away', () => {
    const plain = direct(castOf(1), SIZES.medium)
    const clicked = direct(castOf(1), SIZES.medium)
    const clicks = [{ id: 'p0', time: 2 }]
    clicked.pose(3, clicks)
    const drum = shown(clicked.root, 'rolling-drum')
    expect(drum).toHaveLength(1)
    expect(drum[0].position.y).toBeLessThan(0.4)
    plain.pose(14)
    clicked.pose(14, clicks)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given two friends and a click on the thrower at 4.2, or on the drummer at 4
  // When posed during the reaction
  // Then the thrower bows under a heart; the drummer's cymbals swell
  test('two: the bow and the huge crash', () => {
    const thrower = direct(castOf(2), SIZES.medium)
    thrower.pose(6.2, [{ id: 'p1', time: 4.2 }])
    expect(thrower.characters[1].body.rotation.x).toBeGreaterThan(0.3)
    expect(shown(thrower.root, 'mark-heart')).toHaveLength(1)
    const drummer = direct(castOf(2), SIZES.medium)
    drummer.pose(4.2, [{ id: 'p0', time: 4 }])
    const cymbal = drummer.characters[0].armL.getObjectByProperty('type', 'Mesh')
    const sizes: number[] = []
    drummer.characters[0].root.traverse((o) => {
      if (o !== cymbal && o.parent && o.scale.x > 2.5) sizes.push(o.scale.x)
    })
    expect(sizes.length).toBeGreaterThanOrEqual(2)
  })

  // Given four carriers and a click on carrier 2 at 3
  // When posed at 3.6 and once caught up
  // Then it trips with a "!", the back half falls behind, then the dragon is whole again
  test('three and more: a trip breaks the dragon', () => {
    const plain = direct(castOf(4), SIZES.medium)
    const clicked = direct(castOf(4), SIZES.medium)
    const clicks = [{ id: 'p2', time: 3 }]
    plain.pose(3.6)
    clicked.pose(3.6, clicks)
    expect(shown(clicked.root, 'mark-!')).toHaveLength(1)
    expect(clicked.characters[2].body.rotation.x).toBeGreaterThan(0.2)
    expect(spots(clicked.characters)[0]).toEqual(spots(plain.characters)[0])
    expect(spots(clicked.characters)[3]).not.toEqual(spots(plain.characters)[3])
    plain.pose(9)
    clicked.pose(9, clicks)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given clicks on someone who is not in the cast
  // When posed
  // Then nothing throws and the act plays as without the click
  test('unknown ids are ignored', () => {
    const plain = direct(castOf(4), SIZES.medium)
    const d = direct(castOf(4), SIZES.medium)
    plain.pose(4)
    d.pose(4, [{ id: 'nobody', time: 3 }])
    expect(spots(d.characters)).toEqual(spots(plain.characters))
  })
})

/** First, middle and last person of n (each once). */
const targets = (n: number) => [...new Set([0, Math.floor(n / 2), n - 1])]
/** Seconds a click reaction may last before the act is back as without it. */
const SETTLE = 12

/** Once the reaction is over everyone stands where the act puts them without the click. */
function backAsPlain(d: Direct, plain: Direct, clicks: readonly TimedClick[], tag: string): string[] {
  const after = 3 + SETTLE + 0.5
  plain.pose(after)
  d.pose(after, clicks)
  return JSON.stringify(spots(d.characters)) === JSON.stringify(spots(plain.characters)) ? [] : [`${tag} not back at ${after}`]
}

/**
 * The duo's march pauses for its reaction and its gag starts over after it (spike behaviour, the
 * bow is a full beat): back in the loop means marching upright without marks, then the next throw.
 */
function duoBack(d: Direct, clicks: readonly TimedClick[], tag: string): string[] {
  const found: string[] = []
  const begin = clicks[0].time + DUO_REACT
  d.pose(begin + 1, clicks)
  const marks = ['mark-!', 'mark-?', 'mark-heart', 'mark-note'].flatMap((m) => shown(d.root, m))
  if (marks.length > 0) found.push(`${tag} marks still shown`)
  if (d.characters.some((c) => Math.abs(c.body.rotation.x) > 0.1 || c.root.position.y > 0.05)) found.push(`${tag} not marching upright`)
  d.pose(begin + DUO[0] + DUO[1] + 0.6, clicks)
  if ((d.root.getObjectByName('baton')?.position.y ?? 0) < 1.2) found.push(`${tag} no next throw`)
  return found
}

describe('clicks at every width and group size', () => {

  // Given 1, 2, 4, 8 and 13 people (band, duo, dragon, chase, zigzag or grown loop) on narrow, medium
  // and wide stages, and a click at 3 on the first, the middle or the last person (head or tail carrier)
  // When posed every tenth of a second through the reaction, then once it is over
  // Then feet stay on stage, heads, marks, baton and dragon head stay under the bars, and the act is
  // back where it would be without the click
  test.each([1, 2, 4, 8, 13])('%i people', (n) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const plain = direct(castOf(n), SIZES[name])
      for (const k of targets(n)) {
        const clicks = [{ id: `p${k}`, time: 3 }]
        const d = direct(castOf(n), SIZES[name])
        for (let t = 3; t <= 3 + SETTLE; t += 0.1) {
          d.pose(t, clicks)
          found.push(...problems(d, t, `${name} n=${n} click #${k}`))
        }
        found.push(...(n === 2 ? duoBack(d, clicks, `${name} click #${k}`) : backAsPlain(d, plain, clicks, `${name} n=${n} click #${k}`)))
      }
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})

describe('arriving and leaving', () => {
  // Given three carriers and a fourth arriving at 4
  // When posed at the change and once its walk is over
  // Then the newcomer starts off stage and ends at its place in the dragon
  test('walk-in: from off stage to its place', () => {
    const { cast, change, previous } = joining(4, 4)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(4)
    expect(Math.abs(d.characters[3].root.position.x)).toBeGreaterThan(d.bounds.width / 2)
    d.pose(9)
    const settled = direct(cast, SIZES.medium)
    settled.pose(9)
    expect(spots(d.characters).map((s) => [s.x, s.z])).toEqual(spots(settled.characters).map((s) => [s.x, s.z]))
  })

  // Given five carriers and a sixth arriving at 4
  // When posed while the dragon reshapes
  // Then it is the same dragon: one head, no fallen dragon folding away
  test('five to six: the same dragon reshapes', () => {
    const { cast, change, previous } = joining(6, 4)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(4.7)
    expect(d.root.getObjectsByProperty('name', 'dragon-head')).toHaveLength(1)
  })

  // Given five carriers and the third leaving at 4
  // When posed through the farewell
  // Then it hops and waves at its place, walks off along the front lane, is gone before FAREWELL_S
  test('goodbye from the middle of the dragon', () => {
    const { cast, change, previous } = leaving(4, 2, 4)
    const d = direct(cast, SIZES.medium, change, previous)
    expect(d.leavers).toHaveLength(1)
    const leaver = d.leavers[0]
    d.pose(4.3)
    expect(leaver.root.visible).toBe(true)
    expect(leaver.root.position.x).toBeGreaterThan(d.bounds.left)
    expect(leaver.root.position.x).toBeLessThan(d.bounds.right)
    d.pose(4.9)
    expect(leaver.root.position.z).toBeGreaterThan(Math.max(...d.characters.map((c) => c.root.position.z)))
    d.pose(4 + FAREWELL_S - 0.05)
    expect(leaver.root.visible).toBe(false)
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

  // Given a click on carrier 2 at 3.8 and a fifth carrier arriving at 4
  // When posed at 4.6
  // Then the same carrier is still tripping (its "!" shows)
  test('a trip survives a join', () => {
    const { cast, change, previous } = joining(5, 4)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(4.4, [{ id: 'p2', time: 3.8 }])
    expect(shown(d.root, 'mark-!')).toHaveLength(1)
    expect(d.characters[2].body.rotation.x).toBeGreaterThan(0.2)
  })

  // Given three people becoming four at 4, then five at 4.8 while the first walk-in still runs
  // When posed around the second change
  // Then the fourth goes on walking from where it was (chained change), nobody jumps
  test('a chained change goes on walking', () => {
    const first = peopleChange(ids(castOf(3)), ids(castOf(4)), 4)
    const second = peopleChange(ids(castOf(4)), ids(castOf(5)), 4.8, first)
    expect(second?.chained).not.toBeNull()
    const before = direct(castOf(4), SIZES.medium, first, castOf(3))
    const after = direct(castOf(5), SIZES.medium, second, castOf(4))
    before.pose(4.8)
    after.pose(4.8)
    const was = before.characters[3].root.position
    const is = after.characters[3].root.position
    expect(Math.hypot(was.x - is.x, was.z - is.z)).toBeLessThan(0.05)
  })
})

/** Meshes under a character (its hair, face and what it carries). */
function meshes(c: Character): number {
  let count = 0
  c.root.traverse((o) => {
    if (o instanceof THREE.Mesh) count++
  })
  return count
}

describe('arriving and leaving at every width and group size', () => {
  // Given 1, 2, 3, 6 and 13 people where the last one has just arrived at 4, on narrow, medium and wide stages
  // When posed at the change, then once every walk is over (12 s later)
  // Then the newcomer starts off stage, and everyone ends where the act puts them, on stage and under the bars
  test.each([1, 2, 3, 6, 13])('walk-in: %i people', (n) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const { cast, change, previous } = joining(n, 4)
      const d = direct(cast, SIZES[name], change, previous)
      d.pose(4)
      const x = d.characters[n - 1].root.position.x
      if (Math.abs(x) <= d.bounds.width / 2) found.push(`${name} n=${n} newcomer starts on stage at x ${x.toFixed(2)}`)
      // A newcomer walks in at most ~2.8 units/s: on a seven-day stage it takes up to ~10 s.
      d.pose(16)
      found.push(...problems(d, 16, `${name} n=${n} settled`))
      const settled = direct(cast, SIZES[name])
      settled.pose(16)
      if (JSON.stringify(spots(d.characters).map((p) => [p.x, p.z])) !== JSON.stringify(spots(settled.characters).map((p) => [p.x, p.z]))) found.push(`${name} n=${n} not at its places`)
    }
    expect(found).toEqual([])
  })

  // Given 1, 2, 3, 6 and 13 people where the first, the middle or the last one leaves at 4, on narrow,
  // medium and wide stages
  // When posed through the farewell
  // Then the leaver is on stage while it waves, gone before FAREWELL_S, and the ones who stay end on
  // stage and under the bars; a leaving drummer takes its drum and cymbals, a leaving thrower its baton
  test.each([1, 2, 3, 6, 13])('goodbye: %i people', (n) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      for (const k of targets(n)) {
        const tag = `${name} n=${n} leaver #${k}`
        const { cast, change, previous } = leaving(n - 1, k, 4)
        const d = direct(cast, SIZES[name], change, previous)
        const [leaver] = d.leavers
        d.pose(4.3)
        const x = leaver.root.position.x
        if (!leaver.root.visible || x < d.bounds.left - 0.05 || x > d.bounds.right + 0.05) found.push(`${tag} not waving on stage (x ${x.toFixed(2)})`)
        d.pose(4 + FAREWELL_S - 0.05)
        if (leaver.root.visible) found.push(`${tag} still shown at the end of the farewell`)
        d.pose(4 + FAREWELL_S + 3)
        found.push(...problems(d, 4 + FAREWELL_S + 3, `${tag} after`))
        // Band props ride along: drum and two cymbals for the drummer (4 meshes), the baton for the thrower.
        const carried = n <= 2 ? (k === 0 ? 4 : 1) : 0
        const bare = meshes(createCharacter(previous[k], k, { leaver: true }))
        if (meshes(leaver) < bare + carried) found.push(`${tag} leaves without its props`)
      }
    }
    expect(found).toEqual([])
  })
})

describe('60 Hz sampler', () => {
  // Given 1 to 12 people at narrow, medium and wide widths
  // When posed 60 times a second over a whole loop
  // Then nobody moves more than 0.2 world units between two frames (no teleport)
  test.each([1, 2, 3, 4, 5, 6, 8, 12])('%i people over one loop', (n) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, LOOP, `${name} n=${n}`))
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given 13 and 20 people at narrow (the zigzag in place) and medium (the loop grown past 12) widths
  // When posed 60 times a second over a whole loop
  // Then nobody moves more than 0.2 world units between two frames
  test.each([13, 20])('%i people over one loop', (n) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, LOOP, `${name} n=${n}`))
    expect(found.slice(0, 8)).toEqual([])
  })

  // Given joins, goodbyes (act changes included) and clicks
  // When posed 60 times a second around them
  // Then the cast never jumps, and stays on stage and under the bars once settled
  test('changes and clicks', () => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const size = SIZES[name]
      for (const [n, at] of [
        [2, 4],
        [3, 4],
        [6, 7.3],
        [8, 11.6],
      ]) {
        const join = joining(n, at)
        found.push(...jumps(direct(join.cast, size, join.change, join.previous), at - 0.5, at + 4, `${name} join n=${n} at=${at}`))
        const leave = leaving(n - 1, 1, at)
        const d = direct(leave.cast, size, leave.change, leave.previous)
        found.push(...jumps(d, at - 0.5, at + 4, `${name} leave n=${n - 1} at=${at}`))
        d.pose(at + 4)
        found.push(...problems(d, at + 4, `${name} after leave n=${n - 1}`))
      }
    }
    for (const [n, clicks] of [
      [1, [{ id: 'p0', time: 2.5 }, { id: 'p0', time: 2.9 }, { id: 'p0', time: 8.4 }]],
      [2, [{ id: 'p1', time: 4.2 }, { id: 'p0', time: 5.0 }, { id: 'p1', time: 9.5 }]],
      [4, [{ id: 'p1', time: 3.7 }, { id: 'p3', time: 6.0 }, { id: 'p0', time: 6.5 }]],
      [8, [{ id: 'p3', time: 2.0 }, { id: 'p3', time: 2.3 }, { id: 'p0', time: 12.0 }]],
    ] as const) {
      for (const name of ['medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, 20, `${name} click n=${n}`, clicks))
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})
