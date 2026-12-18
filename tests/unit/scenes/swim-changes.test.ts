import { describe, expect, test } from 'vitest'
import { FAREWELL_S, peopleChange } from '@/domain/scene-people'
import { SIDE_MARGIN } from '@/features/scenes/engine/bounds'
import { current, group, leaverPose } from '@/features/scenes/scenarios/swim/change'
import { layout } from '@/features/scenes/scenarios/swim/layout'
import { castOf, ids, joining, leaving, SIZES } from './scene-harness'
import { direct, inView, jumps, spots } from './swim-harness'

// 006 T116: La baignade's people changes (spike scenarios/swim.ts): walk-in from off stage, goodbye
// off the nearest side or under the waterfall, clicks across a change, chained changes walked.

describe('arriving and leaving', () => {
  // Given two friends and a third arriving at 5
  // When posed at the change and once everything settled
  // Then the newcomer starts off stage and ends at its place in the act
  test('walk-in: from off stage to its place', () => {
    const { cast, change, previous } = joining(3, 5)
    const d = direct(cast, SIZES.medium, change, previous)
    d.pose(5)
    expect(Math.abs(d.characters[2].root.position.x)).toBeGreaterThan(d.bounds.width / 2)
    d.pose(11.5)
    const settled = direct(cast, SIZES.medium)
    settled.pose(11.5)
    expect(spots(d.characters)).toEqual(spots(settled.characters))
  })

  // Given four friends and the second leaving at 4, on every width
  // When posed through the farewell
  // Then it waves at its place, leaves, is out of view before FAREWELL_S, and the others close the gap
  test.each(['narrow', 'medium', 'wide'] as const)('goodbye in the middle (%s)', (name) => {
    const { cast, change, previous } = leaving(3, 1, 4)
    const d = direct(cast, SIZES[name], change, previous)
    expect(d.leavers).toHaveLength(1)
    expect(d.characters).toHaveLength(3)
    d.pose(4.3)
    const leaver = d.leavers[0]
    expect(inView(leaver, d.bounds)).toBe(true)
    d.pose(4 + FAREWELL_S - 0.05)
    expect(inView(leaver, d.bounds)).toBe(false)
    d.pose(9)
    const settled = direct(cast, SIZES[name])
    settled.pose(9)
    expect(spots(d.characters)).toEqual(spots(settled.characters))
  })

  // Given the last friend leaving at 2.5 (on the jetty) or at 6 (in the water)
  // When the scene is built for the farewell
  // Then it has no character, one leaver who waves and is out of view before FAREWELL_S
  test.each([2.5, 6])('the last one leaving at %f', (at) => {
    for (const name of ['narrow', 'medium', 'wide'] as const) {
      const { cast, change, previous } = leaving(0, 0, at)
      const d = direct(cast, SIZES[name], change, previous)
      expect(d.characters).toHaveLength(0)
      d.pose(at + 0.3)
      expect(inView(d.leavers[0], d.bounds)).toBe(true)
      d.pose(at + FAREWELL_S - 0.05)
      expect(inView(d.leavers[0], d.bounds)).toBe(false)
    }
  })

  // Given four friends, a click on the second at 6 and the fourth arriving at 6.2
  // When posed during the reaction
  // Then the reaction goes on across the join
  test('a click survives a join', () => {
    const { cast, change, previous } = joining(4, 6.2)
    const clicked = direct(cast, SIZES.medium, change, previous)
    const plain = direct(cast, SIZES.medium, change, previous)
    clicked.pose(7.2, [{ id: 'p1', time: 6 }])
    plain.pose(7.2)
    expect(spots(clicked.characters)[1]).not.toEqual(spots(plain.characters)[1])
  })

  // Given a click on the friend who then leaves
  // When posed
  // Then the click is dropped: the others are posed as without it
  test('a click on the one who leaves is dropped', () => {
    const { cast, change, previous } = leaving(3, 1, 6.2)
    const clicked = direct(cast, SIZES.medium, change, previous)
    const plain = direct(cast, SIZES.medium, change, previous)
    clicked.pose(7, [{ id: 'p1', time: 6 }])
    plain.pose(7)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given a join at 3 and a second join at 3.5 (the first walk-in still running: a chained change)
  // When posed 60 times a second through both
  // Then the first newcomer goes on walking (no jump back to a settled place), and all settle
  test('a chained change is walked, not cut', () => {
    const cast = castOf(3)
    const first = peopleChange(['p0'], ['p0', 'p1'], 3)
    const second = peopleChange(['p0', 'p1'], ['p0', 'p1', 'p2'], 3.5, first)
    expect(second?.chained).not.toBeNull()
    const d = direct(cast, SIZES.medium, second, cast.slice(0, 2))
    const walkingIn = direct(cast.slice(0, 2), SIZES.medium, first, cast.slice(0, 1))
    // At the second change, the first newcomer is where its own walk-in has it (not at its settled place).
    d.pose(3.5)
    walkingIn.pose(3.5)
    const [, p1] = spots(d.characters)
    const [, alone] = spots(walkingIn.characters)
    expect([p1.x, p1.z]).toEqual([alone.x, alone.z])
    expect(Math.abs(p1.x)).toBeGreaterThan(d.bounds.right - 0.5)
    expect(jumps(d, 3, 11, 'chained join')).toEqual([])
    d.pose(12)
    const settled = direct(cast, SIZES.medium)
    settled.pose(12)
    expect(spots(d.characters)).toEqual(spots(settled.characters))
  })

  // Given a leave at 3 and a join at 3.5 (the goodbye still running)
  // When posed through both
  // Then the first leaver goes on with its goodbye and is out of view in time
  test('a chained leave keeps its goodbye', () => {
    const previous = castOf(3)
    const first = peopleChange(['p0', 'p1', 'p2'], ['p0', 'p2'], 3)
    const cast = [previous[0], previous[2], ...castOf(4).slice(3)]
    const second = peopleChange(['p0', 'p2'], ids(cast), 3.5, first)
    const d = direct(cast, SIZES.medium, second, [...previous, ...cast])
    expect(d.leavers).toHaveLength(1)
    d.pose(3.6)
    expect(inView(d.leavers[0], d.bounds)).toBe(true)
    expect(jumps(d, 3.5, 6, 'chained leave', [], true)).toEqual([])
    d.pose(3 + FAREWELL_S - 0.05)
    expect(inView(d.leavers[0], d.bounds)).toBe(false)
  })
})

describe('off-centre bounds', () => {
  // Given bounds whose middle is not at x = 0 (shifted right by 1), each of five leaving, or joining
  // When the goodbye ends, or the walk-in starts
  // Then both are past the visible edge of the shifted bounds (or under the waterfall): the side and the edge are taken
  // from the same middle (T116 review: the edge used to be ±width/2 around 0)
  test.each(['narrow', 'medium'] as const)('%s: leavers and newcomers use the bounds, not x = 0', (name) => {
    const b = direct([], SIZES[name]).bounds
    const shifted = { ...b, left: b.left + 1, right: b.right + 1 }
    const L = layout(shifted)
    const out = (x: number) => x < shifted.left - SIDE_MARGIN || x > shifted.right + SIDE_MARGIN
    const everyone = ids(castOf(5))
    for (const id of everyone) {
      const stay = everyone.filter((p) => p !== id)
      const g = group(L, shifted, stay, peopleChange(everyone, stay, 4))
      const gone = leaverPose(g, id, 4 + FAREWELL_S - 0.05)
      // Gone off a side, or under the waterfall's foam.
      expect(gone.act === 'hidden' || out(gone.x), `${id} leaves at ${gone.x.toFixed(2)}`).toBe(true)
      const joined = group(L, shifted, everyone, peopleChange(stay, everyone, 4))
      const k = everyone.indexOf(id)
      expect(out(current(joined, k, 4).x), `${id} arrives from ${current(joined, k, 4).x.toFixed(2)}`).toBe(true)
    }
  })
})
