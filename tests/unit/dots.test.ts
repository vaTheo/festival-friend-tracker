import { describe, expect, test } from 'vitest'
import { visibleDotCount } from '@/features/calendar/dots'

describe('visibleDotCount', () => {
  test('all dots when they fit (8 px dots, 2 px gaps)', () => {
    expect(visibleDotCount(100, 0)).toBe(0)
    expect(visibleDotCount(100, 3)).toBe(3)
    expect(visibleDotCount(38, 4)).toBe(4) // 4*8 + 3*2 = 38
  })

  test('keeps room for "+N" when they do not fit', () => {
    // 37 px, 4 people: "+4" needs 12 px, so 2 dots (20 px) + label.
    expect(visibleDotCount(37, 4)).toBe(2)
    // 100 px, 20 people: "+N" up to 3 chars (18 px), 8 dots (80 px).
    expect(visibleDotCount(100, 20)).toBe(8)
  })

  test('never negative on a very narrow bar', () => {
    expect(visibleDotCount(5, 3)).toBe(0)
    expect(visibleDotCount(0, 1)).toBe(0)
  })
})
