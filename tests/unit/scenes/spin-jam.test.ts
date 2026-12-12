import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import type { StageSize } from '@/features/scenes/engine/background'
import { G } from '@/features/scenes/engine/characters'
import { createLivingStage } from '@/features/scenes/engine/living-stage'
import type { Character } from '@/features/scenes/engine/scenario'
import { spinJam } from '@/features/scenes/scenarios/spin-jam'
import { actOf } from '@/features/scenes/scenarios/spin-jam/acts'
import { landmarks } from '@/features/scenes/scenarios/spin-jam/layout'
import { castOf, direct, instanced, jumps, LOOP, problems, SIZES, spots } from './spin-jam-harness'

// 006 T112: Le spin jam ported from the spike (spike/scenarios/spin-jam.ts and its folder). The
// spike's page checks run here on the scene graph, without a renderer: one character per person
// (accessory by person id), inside the stage and under the bars, the same pose for the same inputs,
// the acts' key moments, the packing beyond twelve, and a 60 Hz sampler for teleports. Clicks are in
// spin-jam-clicks.test.ts, arrivals and goodbyes in spin-jam-changes.test.ts.

const head = new THREE.Vector3()

/** What a head wears: geometry and colour of every head part (the accessory is among them). */
function looks(c: Character): string[] {
  return c.head.children.map((m) => (m instanceof THREE.Mesh && m.material instanceof THREE.MeshToonMaterial ? `${m.geometry.uuid}:${m.material.color.getHexString()}` : m.type))
}

/** Rows of a line: the distinct depths of its people (rows stand 0.55 apart, at most squeezed). */
function rowsOf(characters: readonly Character[]): number {
  const zs = characters.map((c) => c.root.position.z).sort((a, b) => a - b)
  return zs.filter((z, i) => i === 0 || z - zs[i - 1] > 0.15).length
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

describe('beyond twelve (FR-018)', () => {
  // Given fifteen friends on a one-day and a seven-day stage
  // When the hoop goes down the hand-holding line
  // Then the line keeps at most three rows (its people stand closer instead of a fourth row)
  test.each(['narrow', 'wide'] as const)('%s: the hoop line keeps at most three rows', (name) => {
    const d = direct(castOf(15), SIZES[name])
    const rows: number[] = []
    for (let t = 0; t < LOOP; t += 0.25) {
      d.pose(t)
      if (d.root.getObjectByName('chain-hoop')?.visible) rows.push(rowsOf(d.characters))
    }
    expect(rows.length).toBeGreaterThan(0)
    expect(Math.max(...rows)).toBeLessThanOrEqual(3)
  })
})

describe('60 Hz sampler', () => {
  // Given 1 to 15 people at narrow, medium and wide widths
  // When posed 60 times a second over a whole loop
  // Then nobody moves more than 0.2 world units between two frames (no teleport)
  test.each([1, 2, 3, 4, 5, 6, 8, 12, 13, 15])('%i people over one loop', (n) => {
    const found: string[] = []
    for (const name of ['narrow', 'medium', 'wide'] as const) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, LOOP, `${name} n=${n}`))
    expect(found.slice(0, 8)).toEqual([])
  })
})
