import { describe, expect, test } from 'vitest'
import type { TimedClick } from '@/domain/motion'
import { FAREWELL_S } from '@/domain/scene-people'
import { castOf, SIZE_NAMES, SIZES } from './scene-harness'
import { chained, direct, joining, jumps, leaving, problems, spots } from './spin-jam-harness'

// 006 T112: Le spin jam when people change: walk-in, goodbye from anywhere (the last one too, and
// from the top of the pyramid), a chained change, a click across a change, and a 60 Hz sampler that
// checks every frame around a change for jumps, and for feet on stage and heads under the bars once
// the newcomer is in.

/** Seconds after a join by which the newcomer has walked in (wave, then the walk across a wide stage). */
const SETTLED_S = 4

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
    const c = chained(4)
    const first = direct(c.four, SIZES.medium, c.join, c.four.slice(0, 3))
    first.pose(4.5)
    const second = direct(c.cast, SIZES.medium, c.change, c.four)
    second.pose(4.5)
    for (const ch of second.characters) {
      const before = first.characters.find((o) => o.id === ch.id)
      expect(before).toBeDefined()
      expect(Math.hypot(ch.root.position.x - (before?.root.position.x ?? 0), ch.root.position.z - (before?.root.position.z ?? 0))).toBeLessThan(0.2)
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
  // Given joins, goodbyes and a chained change (in a ring, on the pyramid, beyond twelve) on every
  // stage size, and clicks (alone, in a pair, in a ring, on the pyramid)
  // When posed 60 times a second around them
  // Then the cast never jumps, and stays on stage and under the bars (a newcomer once it walked in)
  test.each(SIZE_NAMES)('%s: changes and clicks', (name) => {
    const found: string[] = []
    const size = SIZES[name]
    for (const [n, at] of [
      [3, 4],
      [5, 7.3],
      [7, 5.5],
      [13, 6],
    ]) {
      const join = joining(n, at)
      found.push(...jumps(direct(join.cast, size, join.change, join.previous), at - 0.5, at + 5, `join n=${n} at=${at}`, [], at + SETTLED_S))
      const leave = leaving(n, 1, at)
      found.push(...jumps(direct(leave.cast, size, leave.change, leave.previous), at - 0.5, at + 5, `leave n=${n} at=${at}`, [], at - 0.5))
    }
    const c = chained(4)
    found.push(...jumps(direct(c.cast, size, c.change, c.four), 4.5, 9.5, 'chained', [], 4.5 + SETTLED_S))
    for (const [n, clicks] of [
      [1, [{ id: 'p0', time: 3.0 }, { id: 'p0', time: 6.6 }, { id: 'p0', time: 13.6 }]],
      [2, [{ id: 'p0', time: 2.3 }, { id: 'p1', time: 10.0 }]],
      [4, [{ id: 'p1', time: 3.7 }, { id: 'p3', time: 11.0 }]],
      [8, [{ id: 'p7', time: 3.0 }, { id: 'p1', time: 5.0 }, { id: 'p5', time: 7.55 }]],
    ] as const satisfies readonly (readonly [number, readonly TimedClick[]])[]) {
      found.push(...jumps(direct(castOf(n), size), 0, 20, `click n=${n}`, clicks, 0))
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})
