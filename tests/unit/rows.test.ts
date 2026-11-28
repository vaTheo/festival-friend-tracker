import { describe, expect, test } from 'vitest'
import { MAX_ROW, MIN_ROW, MIN_ROW_PHONE, computeRowHeight, visibleWeeks } from '@/domain/rows'

describe('computeRowHeight', () => {
  test('limits are those of research.md R1', () => {
    expect([MIN_ROW, MIN_ROW_PHONE, MAX_ROW]).toEqual([72, 64, 160])
  })

  test('splits the available height into 5 weeks between the limits', () => {
    // 1280×800 leaves about 600 px for the weeks.
    expect(computeRowHeight(600, false)).toBe(120)
    expect(computeRowHeight(700, true)).toBe(140)
  })

  test('never goes below the minimum: a small window shows fewer weeks', () => {
    expect(computeRowHeight(300, false)).toBe(72)
    expect(computeRowHeight(0, false)).toBe(72)
  })

  test('the phone minimum is lower', () => {
    expect(computeRowHeight(300, true)).toBe(64)
    expect(computeRowHeight(340, true)).toBe(68)
  })

  test('never goes above the maximum: a tall window shows more weeks', () => {
    expect(computeRowHeight(1300, false)).toBe(160)
    expect(computeRowHeight(1300, true)).toBe(160)
  })
})

describe('visibleWeeks', () => {
  test('is 5 between the limits', () => {
    expect(visibleWeeks(600, computeRowHeight(600, false))).toBe(5)
  })

  test('follows the clamp at either limit', () => {
    expect(visibleWeeks(1300, computeRowHeight(1300, false))).toBe(8.125)
    expect(visibleWeeks(288, computeRowHeight(288, false))).toBe(4)
  })
})
