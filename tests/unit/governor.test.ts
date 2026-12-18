// Frame-time governor of the scenes (006 R8, contracts/ui.md `data-scene-detail` 0 | 2): pure, fed
// with draw times, the frame period in force (12 ambient, 30 hovered) and frame gaps in ms; plus the
// graphics-loss retry cap (data-model "State transitions", R6).
import { describe, expect, test } from 'vitest'
import { AMBIENT_FPS, createGovernor, createLossHistory, detailOf, HOVER_FPS, LOSS_WINDOW_MS, type DetailLevel } from '@/features/scenes/engine/governor'

const AMBIENT_MS = 1000 / AMBIENT_FPS
const HOVER_MS = 1000 / HOVER_FPS

function feed(governor: ReturnType<typeof createGovernor>, ms: number, periodMs: number, frames: number, gapMs?: number): DetailLevel[] {
  return Array.from({ length: frames }, () => governor.record(ms, periodMs, gapMs ?? periodMs))
}

describe('createGovernor', () => {
  // Given a fresh governor
  // When ambient frames cost a small share of their 83 ms period
  // Then it stays at level 0
  test('cheap frames keep level 0', () => {
    const governor = createGovernor()
    expect(feed(governor, 10, AMBIENT_MS, 500).every((level) => level === 0)).toBe(true)
  })

  // Given ambient frames costing 60 ms (most of the 83 ms period)
  // When they keep coming
  // Then still mode (level 2) comes after about two seconds of them, never level 1
  test('expensive ambient frames go straight to still mode after about two seconds', () => {
    const governor = createGovernor()
    const levels = feed(governor, 60, AMBIENT_MS, 60)
    expect(levels).not.toContain(1)
    const first = levels.indexOf(2)
    // ~0.7 s for the average to pass the budget, then 2 s of frames over it.
    expect(first * AMBIENT_MS).toBeGreaterThan(2000)
    expect(first * AMBIENT_MS).toBeLessThan(3000)
    expect(governor.level).toBe(2)
  })

  // Given the same 20 ms draw
  // When the period is the ambient 83 ms, then the hovered 33 ms
  // Then it fits the ambient budget but not the hovered one: the budget is a share of the period
  test('the budget follows the frame period in force', () => {
    const ambient = createGovernor()
    expect(feed(ambient, 20, AMBIENT_MS, 200).at(-1)).toBe(0)
    const hovered = createGovernor()
    expect(feed(hovered, 20, HOVER_MS, 200).at(-1)).toBe(2)
  })

  // Given cheap draws whose frames arrive two periods late (software GL rasterises outside the draw)
  // When that goes on
  // Then the lateness counts as cost and the scenes go still
  test('late frames count as cost', () => {
    const governor = createGovernor()
    feed(governor, 1, HOVER_MS, 200, 3 * HOVER_MS)
    expect(governor.level).toBe(2)
  })

  // Given a governor at level 0
  // When one frame comes 900 ms late (a stall), then frames are on time again
  // Then it does not step down
  test('one long stall does not step down', () => {
    const governor = createGovernor()
    feed(governor, 5, AMBIENT_MS, 20)
    governor.record(5, AMBIENT_MS, 900)
    expect(feed(governor, 5, AMBIENT_MS, 100).every((level) => level === 0)).toBe(true)
  })

  // Given frames over budget for one second, then one cheap enough to bring the average under it
  // When the expensive frames come back
  // Then the count starts again: only an unbroken streak steps down
  test('the streak must be unbroken', () => {
    const governor = createGovernor()
    feed(governor, 60, AMBIENT_MS, 20)
    feed(governor, 0, AMBIENT_MS, 15)
    expect(governor.level).toBe(0)
    expect(feed(governor, 60, AMBIENT_MS, 20).at(-1)).toBe(0)
  })

  // Given a governor in still mode
  // When frames become cheap again
  // Then it never steps back up (no oscillation within a session)
  test('never steps back up', () => {
    const governor = createGovernor()
    feed(governor, 80, AMBIENT_MS, 100)
    expect(governor.level).toBe(2)
    expect(feed(governor, 0, AMBIENT_MS, 500).at(-1)).toBe(2)
  })

  // Given two governors
  // When only one is fed slow frames
  // Then the other stays at level 0 (one per canvas)
  test('instances are independent', () => {
    const slow = createGovernor()
    const calm = createGovernor()
    feed(slow, 80, AMBIENT_MS, 100)
    feed(calm, 2, AMBIENT_MS, 100)
    expect([slow.level, calm.level]).toEqual([2, 0])
  })
})

describe('detailOf', () => {
  // Given the two levels left (006: the 3-character level 1 is gone, FR-001)
  // When mapped
  // Then level 0 animates at 12 ambient and 30 hovered, level 2 is still
  test('maps levels to what the engine does', () => {
    expect(detailOf(0)).toEqual({ ambientFps: 12, hoverFps: 30, still: false })
    expect(detailOf(2)).toEqual({ ambientFps: 0, hoverFps: 0, still: true })
  })
})

describe('createLossHistory (retry cap)', () => {
  // Given a page whose graphics context is lost
  // When the losses follow one another within a minute
  // Then the 1st restores as is, the 2nd restores without antialiasing, the 3rd gives up
  test('1st restore, 2nd without antialias, 3rd unsupported', () => {
    const history = createLossHistory()
    expect(history.record(1000)).toBe('restore')
    expect(history.record(20_000)).toBe('no-antialias')
    expect(history.record(30_000)).toBe('unsupported')
    expect(history.record(31_000)).toBe('unsupported')
  })

  // Given one loss
  // When the next comes more than a minute later
  // Then it counts as a first loss again
  test('losses older than the window are forgotten', () => {
    const history = createLossHistory()
    history.record(0)
    expect(history.record(LOSS_WINDOW_MS + 1)).toBe('restore')
    expect(history.record(LOSS_WINDOW_MS + 2)).toBe('no-antialias')
  })
})
