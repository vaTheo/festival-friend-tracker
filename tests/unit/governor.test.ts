// Frame-time governor of the scenes (003 R11, FR-026): pure, fed with draw costs in ms.
import { describe, expect, test } from 'vitest'
import { createGovernor, detailOf, type DetailLevel } from '@/features/scenes/governor'

// Far above the 12 ms budget: the moving average exceeds it from the first frame on.
const HEAVY = 1000
const CHEAP = 2
// First frame already averages 13 ms, and the average decays under 12 ms within a few cheap frames.
const JUST_OVER = 130

function feed(governor: ReturnType<typeof createGovernor>, ms: number, frames: number): DetailLevel[] {
  return Array.from({ length: frames }, () => governor.record(ms))
}

describe('createGovernor', () => {
  // Given a fresh governor
  // When frames stay well under the budget
  // Then the level stays 0
  test('starts at level 0 and stays there on cheap frames', () => {
    const governor = createGovernor()
    expect(governor.level).toBe(0)
    expect(new Set(feed(governor, CHEAP, 500))).toEqual(new Set([0]))
  })

  // Given frames whose moving average is above 12 ms
  // When the 30th such frame is recorded
  // Then the level steps to 1, and 30 more steps it to 2
  test('steps down after 30 frames over budget', () => {
    const governor = createGovernor()
    const levels = feed(governor, HEAVY, 60)
    expect(levels.slice(0, 29)).toEqual(Array(29).fill(0))
    expect(levels[29]).toBe(1)
    expect(levels.slice(30, 59)).toEqual(Array(29).fill(1))
    expect(levels[59]).toBe(2)
    expect(governor.level).toBe(2)
  })

  // Given 5 frames just over budget, then cheap frames that bring the average back under it
  // When 29 more such frames follow (34 over budget in all, but not in a row)
  // Then the streak restarted: still level 0, and the 30th in a row steps down
  test('needs 30 consecutive frames over budget', () => {
    const governor = createGovernor()
    feed(governor, JUST_OVER, 5)
    feed(governor, 0, 200)
    expect(feed(governor, JUST_OVER, 29)).toEqual(Array(29).fill(0))
    expect(governor.record(JUST_OVER)).toBe(1)
  })

  // Given a level-0 streak that left the average far above budget
  // When the stepped-down level draws cheaply
  // Then it is judged on its own frames: no second step from the old average
  test('a step down restarts the average', () => {
    const governor = createGovernor()
    feed(governor, HEAVY, 30)
    expect(new Set(feed(governor, CHEAP, 100))).toEqual(new Set([1]))
  })

  // Given one shader-compile spike among cheap frames
  // When many cheap frames follow
  // Then the level stays 0 (a spike is not a slow device)
  test('ignores a single spike', () => {
    const governor = createGovernor()
    governor.record(200)
    expect(new Set(feed(governor, CHEAP, 100))).toEqual(new Set([0]))
  })

  // Given frames costing exactly the budget, then just above it
  // When many are recorded
  // Then exactly 12 ms never steps down, 13 ms eventually does
  test('the budget is strict: average must exceed 12 ms', () => {
    expect(feed(createGovernor(), 12, 1000).at(-1)).toBe(0)
    expect(feed(createGovernor(), 13, 1000).at(-1)).toBe(2)
  })

  // Given a governor that stepped down to 1, then to 2
  // When frames become cheap again
  // Then it never steps back up (no oscillation within a session)
  test('never steps back up', () => {
    const governor = createGovernor()
    feed(governor, HEAVY, 30)
    expect(new Set(feed(governor, 0, 1000))).toEqual(new Set([1]))
    feed(governor, HEAVY, 30)
    expect(new Set(feed(governor, 0, 1000))).toEqual(new Set([2]))
    expect(feed(governor, HEAVY, 100).at(-1)).toBe(2)
  })

  // Given two governors (desktop overlay and card stage each own one)
  // When only one sees heavy frames
  // Then the other keeps level 0
  test('instances are independent', () => {
    const slow = createGovernor()
    const fast = createGovernor()
    feed(slow, HEAVY, 30)
    expect(slow.level).toBe(1)
    expect(fast.level).toBe(0)
  })
})

describe('detailOf', () => {
  // Given each governor level
  // When its detail is read
  // Then 0 is full detail at 30 fps, 1 caps characters at 3 at 20 fps, 2 is still mode
  test('maps levels to what the engine does', () => {
    expect(detailOf(0)).toEqual({ maxCharacters: undefined, fps: 30, frameMs: 32, still: false })
    expect(detailOf(1)).toEqual({ maxCharacters: 3, fps: 20, frameMs: 48, still: false })
    expect(detailOf(2)).toMatchObject({ maxCharacters: 3, still: true })
  })
})
