import { describe, expect, test } from 'vitest'
import { fnv1a, mulberry32, pick, range, shuffle } from '@/domain/seed'

// Bars, scenes and clicks derive from these streams (data-model.md "Seed"): any drift in the
// algorithms reshuffles every festival's look, so the outputs are pinned to known vectors.

describe('fnv1a', () => {
  // Given the published 32-bit FNV-1a test vectors
  // When each text is hashed
  // Then the unsigned result matches the reference value
  test('matches the reference vectors', () => {
    expect(fnv1a('')).toBe(2166136261)
    expect(fnv1a('a')).toBe(0xe40c292c)
    expect(fnv1a('foobar')).toBe(0xbf9cf968)
  })

  // Given ids shaped like the scene seeds (festivalId + ':' + segment)
  // When they are hashed
  // Then the result is an unsigned 32-bit integer, stable, and differs between segments
  test('is unsigned, stable and separates segments', () => {
    const texts = ['hadra', 'hadra:0', 'hadra:1', 'hadra:-1', 'hadra:0:gags', 'Électro ✨']
    for (const text of texts) {
      const hash = fnv1a(text)
      expect(Number.isInteger(hash)).toBe(true)
      expect(hash).toBeGreaterThanOrEqual(0)
      expect(hash).toBeLessThan(2 ** 32)
      expect(fnv1a(text)).toBe(hash)
    }
    expect(new Set(texts.map(fnv1a)).size).toBe(texts.length)
  })
})

describe('mulberry32', () => {
  // Given the reference mulberry32 implementation seeded with 1
  // When the first three values are drawn
  // Then they match the reference sequence exactly
  test('matches the reference sequence', () => {
    const rng = mulberry32(1)
    expect([rng(), rng(), rng()]).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522])
  })

  // Given two generators with the same seed and one with another seed
  // When 100 values are drawn from each
  // Then the same seed gives the same sequence and the other seed differs
  test('same seed, same sequence; other seed, other sequence', () => {
    const seed = fnv1a('hadra:0')
    expect(draw(seed)).toEqual(draw(seed))
    expect(draw(seed)).not.toEqual(draw(seed + 1))
  })

  // Given seeds at the edges of the 32-bit range
  // When 10 000 values are drawn
  // Then every value lies in [0, 1)
  test('values stay in [0, 1)', () => {
    for (const seed of [0, 1, 2 ** 31 - 1, 2 ** 32 - 1, fnv1a('')]) {
      const rng = mulberry32(seed)
      for (let i = 0; i < 10_000; i++) {
        const value = rng()
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThan(1)
      }
    }
  })
})

/** The first 100 values of a seeded generator. */
function draw(seed: number) {
  const rng = mulberry32(seed)
  return Array.from({ length: 100 }, () => rng())
}

/** A generator replaying fixed values, to check exactly how each helper consumes the stream. */
function scripted(values: number[]) {
  let index = 0
  const rng = () => values[index++]
  return { rng, consumed: () => index }
}

describe('pick', () => {
  // Given a scripted generator
  // When pick draws from three items
  // Then it maps [0, 1) onto the indexes and consumes exactly one value
  test('maps one draw onto an index', () => {
    const items = ['dancefloor', 'circus', 'river'] as const
    const { rng, consumed } = scripted([0, 0.34, 0.999999])
    expect(pick(rng, items)).toBe('dancefloor')
    expect(pick(rng, items)).toBe('circus')
    expect(pick(rng, items)).toBe('river')
    expect(consumed()).toBe(3)
  })

  // Given a seeded generator and 1 000 draws
  // When pick is called
  // Then every result is one of the items and every item appears
  test('always returns an item and reaches all of them', () => {
    const rng = mulberry32(fnv1a('pick'))
    const items = ['a', 'b', 'c', 'd']
    const seen = new Set(Array.from({ length: 1000 }, () => pick(rng, items)))
    expect([...seen].sort()).toEqual(items)
  })
})

describe('range', () => {
  // Given a scripted generator
  // When range draws between 2.1 and 2.6
  // Then it interpolates linearly and consumes exactly one value
  test('interpolates one draw between min and max', () => {
    const { rng, consumed } = scripted([0, 0.5])
    expect(range(rng, 2.1, 2.6)).toBe(2.1)
    expect(range(rng, -1, 1)).toBe(0)
    expect(consumed()).toBe(2)
  })

  // Given a seeded generator
  // When 1 000 values are drawn in [7, 9)
  // Then each value lies in [min, max)
  test('stays in [min, max)', () => {
    const rng = mulberry32(fnv1a('range'))
    for (let i = 0; i < 1000; i++) {
      const value = range(rng, 7, 9)
      expect(value).toBeGreaterThanOrEqual(7)
      expect(value).toBeLessThan(9)
    }
  })
})

describe('shuffle', () => {
  // Given a frozen list of five colours
  // When it is shuffled
  // Then a new array is returned, the input is untouched, and the result is a permutation
  test('returns a permuted copy without mutating the input', () => {
    const items = Object.freeze(['sun', 'coral', 'magenta', 'lagoon', 'tangerine'])
    const result = shuffle(mulberry32(fnv1a('shuffle')), items)
    expect(result).not.toBe(items)
    expect(items).toEqual(['sun', 'coral', 'magenta', 'lagoon', 'tangerine'])
    expect([...result].sort()).toEqual([...items].sort())
  })

  // Given the same seed twice
  // When the same list is shuffled
  // Then the order is identical, and it consumes length - 1 values (Fisher-Yates)
  test('is deterministic and consumes length - 1 values', () => {
    const items = Array.from({ length: 20 }, (_, i) => i)
    const seed = fnv1a('hadra:-1')
    expect(shuffle(mulberry32(seed), items)).toEqual(shuffle(mulberry32(seed), items))
    const { rng, consumed } = scripted(Array.from({ length: 19 }, () => 0.5))
    shuffle(rng, items)
    expect(consumed()).toBe(19)
  })

  // Given an empty list and a single item
  // When they are shuffled
  // Then copies are returned and no value is drawn
  test('handles empty and single-item lists', () => {
    const { rng, consumed } = scripted([])
    const single = ['only']
    expect(shuffle(rng, [])).toEqual([])
    expect(shuffle(rng, single)).toEqual(['only'])
    expect(shuffle(rng, single)).not.toBe(single)
    expect(consumed()).toBe(0)
  })
})
