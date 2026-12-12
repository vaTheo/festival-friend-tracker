import { describe, expect, test } from 'vitest'
import { MIN_ROW, MIN_ROW_PHONE, computeRowHeight, visibleWeeks } from '@/domain/rows'

describe('computeRowHeight', () => {
  test('only a lower limit: rows never cap, so a tall window keeps 4 weeks (3 on phone)', () => {
    expect([MIN_ROW, MIN_ROW_PHONE]).toEqual([72, 64])
  })

  test('splits the available height into 4 weeks (3 on phone) between the limits', () => {
    // 1280×800 leaves about 600 px for the weeks.
    expect(computeRowHeight(600, false)).toBe(150)
    expect(computeRowHeight(600, true)).toBe(200)
  })

  test('is a whole number of pixels: a fractional row height (163.75) made the scenes vanish in the browser', () => {
    for (const available of [655, 659, 701, 777, 950, 1013]) {
      expect(Number.isInteger(computeRowHeight(available, false))).toBe(true)
      expect(Number.isInteger(computeRowHeight(available, true))).toBe(true)
    }
  })

  test('never goes below the minimum: a small window shows fewer weeks', () => {
    expect(computeRowHeight(280, false)).toBe(72)
    expect(computeRowHeight(0, false)).toBe(72)
  })

  test('the phone minimum is lower', () => {
    expect(computeRowHeight(180, true)).toBe(64)
    expect(computeRowHeight(204, true)).toBe(68)
  })

  test('a tall window shows taller rows, still 4 weeks (3 on phone), for bigger scenes', () => {
    // 1920×1080 leaves about 950 px: 4 rows of about 237 px, not 6 rows capped at 160 px.
    expect(computeRowHeight(950, false)).toBe(237)
    expect(computeRowHeight(1300, false)).toBe(325)
    expect(computeRowHeight(900, true)).toBe(300)
  })
})

describe('visibleWeeks', () => {
  test('is 4 on desktop and 3 on phone between the limits', () => {
    expect(visibleWeeks(600, computeRowHeight(600, false))).toBe(4)
    expect(visibleWeeks(600, computeRowHeight(600, true))).toBe(3)
  })

  test('stays 4 in a tall window and follows the lower limit in a small one', () => {
    expect(visibleWeeks(1300, computeRowHeight(1300, false))).toBe(4)
    expect(visibleWeeks(288, computeRowHeight(288, false))).toBe(4)
    expect(visibleWeeks(960, computeRowHeight(960, true))).toBe(3)
  })
})
