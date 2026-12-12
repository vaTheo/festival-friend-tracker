import { describe, expect, test } from 'vitest'
import { MAX_ROW, MAX_ROW_PHONE, MIN_ROW, MIN_ROW_PHONE, computeRowHeight, visibleWeeks } from '@/domain/rows'

describe('computeRowHeight', () => {
  test('limits are those of research.md R1 and R16', () => {
    expect([MIN_ROW, MIN_ROW_PHONE, MAX_ROW, MAX_ROW_PHONE]).toEqual([72, 64, 160, 240])
  })

  test('splits the available height into 4 weeks (3 on phone) between the limits', () => {
    // 1280×800 leaves about 600 px for the weeks.
    expect(computeRowHeight(600, false)).toBe(150)
    expect(computeRowHeight(600, true)).toBe(200)
  })

  test('never goes below the minimum: a small window shows fewer weeks', () => {
    expect(computeRowHeight(280, false)).toBe(72)
    expect(computeRowHeight(0, false)).toBe(72)
  })

  test('the phone minimum is lower', () => {
    expect(computeRowHeight(180, true)).toBe(64)
    expect(computeRowHeight(204, true)).toBe(68)
  })

  test('never goes above the maximum: a tall window shows more weeks', () => {
    expect(computeRowHeight(1300, false)).toBe(160)
    expect(computeRowHeight(1300, true)).toBe(240)
    expect(computeRowHeight(900, true)).toBe(240)
  })
})

describe('visibleWeeks', () => {
  test('is 4 on desktop and 3 on phone between the limits', () => {
    expect(visibleWeeks(600, computeRowHeight(600, false))).toBe(4)
    expect(visibleWeeks(600, computeRowHeight(600, true))).toBe(3)
  })

  test('follows the clamp at either limit', () => {
    expect(visibleWeeks(1300, computeRowHeight(1300, false))).toBe(8.125)
    expect(visibleWeeks(288, computeRowHeight(288, false))).toBe(4)
    expect(visibleWeeks(960, computeRowHeight(960, true))).toBe(4)
  })
})
