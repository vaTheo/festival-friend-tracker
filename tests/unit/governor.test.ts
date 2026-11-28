// Frame-time governor of the scenes (003 R11, FR-026): pure, fed with draw times and frame gaps in ms.
import { describe, expect, test } from 'vitest'
import { sceneSpec } from '@/domain/scene-spec'
import { createGovernor, detailOf, type DetailLevel } from '@/features/scenes/governor'

// Over the 12 ms budget and under the 48 ms severe line: the average passes 12 ms on the 5th frame,
// so a level steps down on the 34th such frame (STEP), one level at a time.
const HEAVY = 30
const STEP = 34
// Far beyond the severe line (4 × budget): a streak of these goes straight to still mode.
const SEVERE = 1000
const CHEAP = 2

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
  // Then the level steps to 1, and 30 more (once the restarted average is over again) step it to 2
  test('steps down after 30 frames over budget', () => {
    const governor = createGovernor()
    const levels = feed(governor, HEAVY, 2 * STEP)
    expect(levels.indexOf(1)).toBe(STEP - 1)
    expect(levels.indexOf(2)).toBe(2 * STEP - 1)
    expect(governor.level).toBe(2)
  })

  // Given 20 frames over budget (16 counted once the average passed 12 ms), then cheap frames that
  // bring the average back under it
  // When a new streak follows
  // Then it restarted from zero: the level steps on its STEP-th frame, not earlier
  test('needs 30 consecutive frames over budget', () => {
    const governor = createGovernor()
    feed(governor, HEAVY, 20)
    feed(governor, 0, 200)
    expect(feed(governor, HEAVY, STEP - 1)).toEqual(Array(STEP - 1).fill(0))
    expect(governor.record(HEAVY)).toBe(1)
  })

  // Given a level-0 streak that left the average far above budget
  // When the stepped-down level draws cheaply
  // Then it is judged on its own frames: no second step from the old average
  test('a step down restarts the average', () => {
    const governor = createGovernor()
    feed(governor, HEAVY, STEP)
    expect(new Set(feed(governor, CHEAP, 100))).toEqual(new Set([1]))
  })

  // Given one shader-compile spike among cheap frames
  // When many cheap frames follow
  // Then the level stays 0 (a spike is not a slow device)
  test('ignores a single spike', () => {
    const governor = createGovernor()
    governor.record(SEVERE)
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
    feed(governor, HEAVY, STEP)
    expect(new Set(feed(governor, 0, 1000))).toEqual(new Set([1]))
    feed(governor, HEAVY, STEP)
    expect(new Set(feed(governor, 0, 1000))).toEqual(new Set([2]))
    expect(feed(governor, SEVERE, 100).at(-1)).toBe(2)
  })

  // Given two governors (desktop overlay and card stage each own one)
  // When only one sees heavy frames
  // Then the other keeps level 0
  test('instances are independent', () => {
    const slow = createGovernor()
    const fast = createGovernor()
    feed(slow, HEAVY, STEP)
    expect(slow.level).toBe(1)
    expect(fast.level).toBe(0)
  })

  // T061: software GL rasterises outside the timed draw, so a cheap draw can still come 70 ms apart.
  // Given cheap draws (2 ms) arriving every 70 ms
  // When they are recorded with the gap since the previous animated frame
  // Then lateness counts as cost. Level 0 (32 ms period): 38 ms late, the average passes 12 ms on the
  // 4th frame, then each frame adds its 2 periods, so level 1 on the 18th. Level 1 (48 ms): 22 ms
  // late, past 12 ms on its 8th frame, then 1 period each, so level 2 on its 37th (55th in all).
  test('frames arriving late step down even when the draw is cheap', () => {
    const governor = createGovernor()
    const levels = Array.from({ length: 60 }, () => governor.record(CHEAP, 70))
    expect(levels.indexOf(1)).toBe(17)
    expect(levels.indexOf(2)).toBe(54)
  })

  // Given draws far beyond the budget (the average passes 48 ms, 4 × budget)
  // When the 30th frame over budget is recorded
  // Then the governor goes straight to still mode: capping characters cannot rescue such a device,
  // and the level-1 rebuild of every scene would itself be one more long frame (T061)
  test('a severe streak goes straight to still mode', () => {
    const governor = createGovernor()
    const levels = feed(governor, SEVERE, 30)
    expect(levels.slice(0, 29)).toEqual(Array(29).fill(0))
    expect(levels[29]).toBe(2)
  })

  // Given frames on time at 60 Hz (a 32 ms period lands on every second vsync, 33.3 ms)
  // When many are recorded with their gaps
  // Then the level stays 0
  test('frames on time keep level 0', () => {
    const governor = createGovernor()
    expect(new Set(Array.from({ length: 1000 }, () => governor.record(CHEAP, 33.3)))).toEqual(new Set([0]))
  })

  // Given smooth frames with one 300 ms stall among them (a dialog render, a long task)
  // When smooth frames follow
  // Then the stall is not a slow device: level 0 stays
  test('one long stall does not step down', () => {
    const governor = createGovernor()
    feed(governor, CHEAP, 50)
    governor.record(CHEAP, 300)
    expect(new Set(Array.from({ length: 200 }, () => governor.record(CHEAP, 33.3)))).toEqual(new Set([0]))
  })

  // Given frames 600 ms apart (scroll work blocking the main thread)
  // When a few are recorded
  // Then each counts for the periods it covered, and the average is severe: still mode within 2
  // frames, not after 60 (36 s)
  test('very slow frames go still within about a second', () => {
    const governor = createGovernor()
    governor.record(CHEAP, 600)
    expect(governor.record(CHEAP, 600)).toBe(2)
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

// T081: the crowds grew (up to 28 dancers); the level-1 cap must still shrink every kind's stage.
describe('detailOf with the bigger crowds', () => {
  // Given a full week and the card stage of each kind
  // When the specs are built at level 0 and at level 1
  // Then level 1 draws at most its cap, far fewer than level 0
  test('level 1 caps every kind of stage', () => {
    const cap = detailOf(1).maxCharacters ?? Infinity
    for (const [camping, musicStyle] of [[false, 'Psytrance'], [true, 'Rock'], [false, 'Rock']] as const) {
      for (const segment of [0, -1]) {
        const base = { festivalId: 'f-crowd', camping, musicStyle, attendeeColors: [], segment, days: 7 }
        const full = sceneSpec({ ...base, maxCharacters: detailOf(0).maxCharacters }).characters.length
        const capped = sceneSpec({ ...base, maxCharacters: detailOf(1).maxCharacters }).characters.length
        expect(capped).toBeLessThanOrEqual(cap)
        expect(full).toBeGreaterThan(capped)
      }
    }
  })
})
