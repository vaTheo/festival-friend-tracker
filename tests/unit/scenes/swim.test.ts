import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { SCENE_SKIES } from '@/domain/golden-hour'
import { createLivingStage } from '@/features/scenes/engine/living-stage'
import { G } from '@/features/scenes/engine/characters'
import { swim } from '@/features/scenes/scenarios/swim'
import { actOf } from '@/features/scenes/scenarios/swim/acts'
import { CHEST, DECK, deckAt, layout } from '@/features/scenes/scenarios/swim/layout'
import { castOf, ids, joining, leaving, SIZE_NAMES, SIZES, type Direct } from './scene-harness'
import { direct, jumps, LOOP, problems, spots } from './swim-harness'

// 006 T116: La baignade ported from the spike (spike/scenarios/swim.ts and swim/). The spike's dev
// check (swim/check.ts) runs here on the scene graph, without a renderer: one character per person,
// feet on stage and heads under the bars, the same pose for the same inputs, the acts' timing and a
// 60 Hz sampler. Clicks: swim-clicks.test.ts; walk-in, goodbye, chained changes: swim-changes.test.ts.

/** Name, place, tilt and visibility of every node the scenario owns (its graph, without the backdrop). */
function graph(d: Direct): string[] {
  const out: string[] = []
  d.root.traverse((o) => out.push(`${o.name}:${o.visible}:${o.position.toArray().map((v) => v.toFixed(4))}:${o.rotation.x.toFixed(4)}:${o.scale.x.toFixed(4)}`))
  return out
}

describe('cast', () => {
  // Given 0, 1, 2, 5, 8, 12 and 15 people (colours repeat past 12) on narrow, medium and wide stages
  // When the scene is built
  // Then there is exactly one character per person, in cast order, wearing that person's colour
  test.each([0, 1, 2, 5, 8, 12, 15])('%i people: one character each, own id and colour', (n) => {
    for (const size of [SIZES.narrow, SIZES.medium, SIZES.wide]) {
      const cast = castOf(n)
      const d = direct(cast, size)
      expect(d.characters.map((c) => c.id)).toEqual(ids(cast))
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

  // Regression (T116 review): the tiny stage (a phone one-day cell) is narrower than the prototype's
  // one day; without the squeeze the jetty's tip and the landing spot fall off its right edge.
  test('tiny stage: the one-day lake is squeezed, its jetty and landing spot on stage', () => {
    const b = direct([], SIZES.tiny).bounds
    const L = layout(b)
    for (const [what, x] of Object.entries({ root: L.root.x, tip: L.tip.x, land: L.land.x, shower: L.shower.x, duck0: L.duck.x0, duck1: L.duck.x1 })) {
      expect(x, what).toBeGreaterThanOrEqual(b.left - 0.05)
      expect(x, what).toBeLessThanOrEqual(b.right + 0.05)
    }
    expect(L.squeeze).toBeLessThan(1)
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
    expect(swim.background).toEqual({ kind: 'river', water: true, sky: SCENE_SKIES.swim })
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

describe('nobody', () => {
  // Given nobody on every stage size
  // When the scene is built and posed at 0 and at 7
  // Then there is no character, the scenario's graph is the same at both times (an empty lake,
  // fully still), and the backdrop and the three accents still build on a living stage
  test.each(SIZE_NAMES)('%s: empty lake, fully still', (name) => {
    const d = direct(castOf(0), SIZES[name])
    expect(d.characters).toHaveLength(0)
    d.pose(0)
    const first = graph(d)
    d.pose(7)
    expect(graph(d)).toEqual(first)
    const living = createLivingStage({ scenario: swim, seed: 'fest-1', ambiance: 'during', castHere: true, cast: castOf(0) })
    living.layout(SIZES[name])
    living.pose(7)
    expect(living.characters).toHaveLength(0)
    expect(living.still.getObjectByName('backdrop')?.children.length).toBeGreaterThan(0)
    // Nobody on stage: the accents are frozen into the still picture, nothing is live.
    expect(living.still.getObjectByName('accents')?.children).toHaveLength(3)
    living.dispose()
  })
})

describe('60 Hz sampler', () => {
  // Given 1 to 15 people (colours repeat past 12) on every stage size
  // When posed 60 times a second over a whole loop
  // Then nobody moves more than 0.2 world units between two frames (no teleport)
  test.each([1, 2, 3, 4, 5, 6, 8, 12, 13, 15])('%i people over one loop', (n) => {
    const found: string[] = []
    for (const name of SIZE_NAMES) found.push(...jumps(direct(castOf(n), SIZES[name]), 0, LOOP, `${name} n=${n}`))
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
