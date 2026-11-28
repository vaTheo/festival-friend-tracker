import { describe, expect, test } from 'vitest'
import { BAR_PAIRS, barColors } from '@/domain/bar-colors'
import { pickText } from '@/domain/contrast'
import {
  BERRY,
  BLUSH,
  CORAL,
  CSS_TOKENS,
  INK,
  MAGENTA,
  MANGO,
  SUN,
  TANGERINE,
  TERRACOTTA,
  TERRACOTTA_DEEP,
  WHITE,
} from '@/domain/golden-hour'
import { PERSON_COLORS } from '@/domain/palette'
import { fnv1a } from '@/domain/seed'
import { festivals } from '../e2e/fixtures'

// data-model.md "BarColors": the table is the contract (SC-002 readability, SC-006 stability).
const TABLE: Array<[string, string, string]> = [
  [SUN, TANGERINE, INK],
  [SUN, CORAL, INK],
  [SUN, BLUSH, INK],
  [TANGERINE, BLUSH, INK],
  [TANGERINE, MANGO, INK],
  [CORAL, BLUSH, INK],
  [CORAL, MANGO, INK],
  [BLUSH, MANGO, INK],
  [MAGENTA, BERRY, WHITE],
  [BERRY, TERRACOTTA_DEEP, WHITE],
]

const fixtureIds = Object.values(festivals).map((f) => f.id)

describe('BAR_PAIRS', () => {
  // Given the 10 pairs of the data-model table
  // When BAR_PAIRS is read
  // Then it holds exactly those pairs, in that order
  test('matches the data-model table', () => {
    expect(BAR_PAIRS).toEqual(TABLE.map(([from, to]) => [from, to]))
  })

  // Given every bar pair
  // When the readable text colour is picked over both stops
  // Then one exists and it is the table's text colour
  test('every pair has readable text equal to the table', () => {
    BAR_PAIRS.forEach((pair, i) => {
      expect(pickText([...pair])).not.toBeNull()
      expect(pickText([...pair])).toBe(TABLE[i][2])
    })
  })

  // Given every stop of every pair
  // When it is compared with the CSS tokens and the person palette
  // Then it is a token value, never terracotta, never a person colour
  test('stops are tokens, never terracotta nor a person colour', () => {
    const tokens = new Set(Object.values(CSS_TOKENS))
    const persons = new Set<string>(PERSON_COLORS.map((c) => c.toUpperCase()))
    for (const stop of BAR_PAIRS.flat()) {
      expect(tokens.has(stop)).toBe(true)
      expect(stop).not.toBe(TERRACOTTA)
      expect(persons.has(stop.toUpperCase())).toBe(false)
    }
  })
})

describe('barColors', () => {
  // Given a festival id
  // When barColors is called twice
  // Then both results are identical
  test('same id gives the same colours', () => {
    for (const id of [...fixtureIds, '', 'Électro ✨']) {
      expect(barColors(id)).toEqual(barColors(id))
    }
  })

  // Given any festival id
  // When its colours are computed
  // Then they are the pair at fnv1a(id) % 10 with that pair's text colour
  test('pair index is fnv1a(id) % 10', () => {
    for (const id of [...fixtureIds, '', 'a', 'f-0001', 'Électro ✨']) {
      const [from, to, text] = TABLE[fnv1a(id) % 10]
      expect(barColors(id)).toEqual({ from, to, text })
    }
  })

  // Given the e2e fixture festivals
  // When their bar colours are computed
  // Then they spread over at least 4 different pairs
  test('fixture ids spread over at least 4 pairs', () => {
    const pairs = new Set(fixtureIds.map((id) => `${barColors(id).from}-${barColors(id).to}`))
    expect(pairs.size).toBeGreaterThanOrEqual(4)
  })
})
