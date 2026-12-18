import type { StageSize } from '@/features/scenes/engine/background'
import { describe, expect, test } from 'vitest'
import type { TimedClick } from '@/domain/motion'
import type { Character } from '@/features/scenes/engine/scenario'
import { CHEST, DECK } from '@/features/scenes/scenarios/swim/layout'
import { CLICK_LIMIT } from '@/features/scenes/scenarios/swim/reactions'
import { castOf, SIZE_NAMES, SIZES } from './scene-harness'
import { direct, LOOP, problems, spots } from './swim-harness'

// 006 T116: La baignade's clicks (spike swim/check.ts): pushed in on land, dive and spit in the
// water, belly flop in the air; the act resumes, and the reaction recursion stays bounded.

type Where = 'land' | 'water' | 'air'

/** Where a visible character stands by its root height: deck or bank, chest-deep, above the deck. */
function whereIs(c: Character): Where | null {
  if (!c.root.visible) return null
  const y = c.root.position.y
  if (y > -0.05 && y < DECK + 0.1 && c.legL.visible && c.shadow.visible) return 'land'
  if (y < -0.3) return 'water'
  if (y > DECK + 0.3) return 'air'
  return null
}

/** First (person, time) of a plain run in [from, to) at which someone is `where`, or null. */
function firstOne(n: number, size: StageSize, where: Where, from = 0, to = LOOP): { i: number; t: number } | null {
  const d = direct(castOf(n), size)
  for (let t = from; t < to; t += 0.1) {
    d.pose(t)
    const i = d.characters.findIndex((c) => whereIs(c) === where)
    if (i >= 0) return { i, t }
  }
  return null
}

/** First time in [from, to) at which cast member `i` stands on dry land (deck or bank), from a plain run. */
function onLand(n: number, i: number, from: number, to: number): number {
  const d = direct(castOf(n), SIZES.medium)
  for (let t = from; t < to; t += 0.1) {
    d.pose(t)
    if (whereIs(d.characters[i]) === 'land') return t
  }
  throw new Error('never on land')
}

describe('clicks', () => {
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

describe('clicks at every size', () => {
  // Given 1, 4, 8, 12 and 15 friends on every stage size, and a click on someone on land, in the
  // water and in the air (whoever the plain run first finds there)
  // When posed through the reaction (four seconds, 30 times a second)
  // Then the reaction differs from the plain run, feet stay on stage and heads under the bars
  test.each(SIZE_NAMES)('%s', (name) => {
    const size = SIZES[name]
    const found: string[] = []
    let clicked = 0
    for (const n of [1, 4, 8, 12, 15]) {
      for (const where of ['land', 'water', 'air'] as const) {
        const first = firstOne(n, size, where)
        if (!first) continue
        clicked++
        const clicks = [{ id: `p${first.i}`, time: first.t }]
        const d = direct(castOf(n), size)
        const plain = direct(castOf(n), size)
        d.pose(first.t + 0.5, clicks)
        plain.pose(first.t + 0.5)
        if (JSON.stringify(spots(d.characters)) === JSON.stringify(spots(plain.characters))) found.push(`${name} n=${n} ${where}: no reaction`)
        for (let t = first.t; t <= first.t + 4; t += 1 / 30) {
          d.pose(t, clicks)
          found.push(...problems(d, t, `${name} n=${n} click ${where}`))
        }
      }
    }
    // Land and water at least for every n; the air when someone jumps.
    expect(clicked).toBeGreaterThanOrEqual(10)
    expect(found.slice(0, 8)).toEqual([])
  })
})
