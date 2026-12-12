import { describe, expect, test } from 'vitest'
import { FAREWELL_S, castMember, castOf, changeProgress, farewellRunning, peopleChange, peopleDiff, sinceChange } from '@/domain/scene-people'
import type { AppData } from '@/domain/types'

const stamp = '2026-01-01T00:00:00.000Z'
const person = (id: string, color: string) => ({ id, name: id.toUpperCase(), color, updatedAt: stamp })
const row = (festivalId: string, personId: string) => ({ festivalId, personId, updatedAt: stamp })

describe('castOf', () => {
  // Given two people sharing a colour, attending in a non-alphabetical order, plus another festival
  // When the cast of one festival is built
  // Then it keeps attendance order and both same-colour people stay distinct
  test('keeps attendance order and repeated colours', () => {
    const data = {
      version: 2,
      festivals: [],
      people: [person('a', '#EA580C'), person('b', '#EA580C'), person('c', '#2563EB')],
      attendance: [row('f', 'c'), row('g', 'a'), row('f', 'b'), row('f', 'a'), row('f', 'ghost')],
    } as AppData
    expect(castOf(data, 'f').map((m) => [m.personId, m.colour, m.name])).toEqual([
      ['c', '#2563EB', 'C'], ['b', '#EA580C', 'B'], ['a', '#EA580C', 'A'],
    ])
  })

  // Given a person without outfit, one wearing their colour (shirt own) with an elf hat and one topless (007 T145)
  // When the cast is built
  // Then each member carries its look key: the plain one wears its own colour and no item (FR-012)
  test('carries the look key of the resolved outfit', () => {
    const data = {
      version: 4,
      festivals: [],
      people: [
        person('a', '#EA580C'),
        { ...person('b', '#2563EB'), outfit: { shirt: 'own', item: 'elf-hat' } },
        { ...person('c', '#16A34A'), outfit: { shirt: 'bare', item: 'future-item' } },
      ],
      attendance: [row('f', 'a'), row('f', 'b'), row('f', 'c')],
    } as AppData
    expect(castOf(data, 'f').map((m) => m.look)).toEqual(['#EA580C|none', '#2563EB|elf-hat', 'bare|none'])
    // A topless member keeps Person.color (009: it is the colour that returns with the next shirt).
    expect(castOf(data, 'f').map((m) => m.colour)).toEqual(['#EA580C', '#2563EB', '#16A34A'])
    expect(castMember(data.people[1])).toEqual({ personId: 'b', colour: '#2563EB', name: 'B', look: '#2563EB|elf-hat' })
  })
})

describe('peopleChange and peopleDiff', () => {
  // Given two people with the same colour, one of them leaves
  // When the change is diffed
  // Then only that person id left, not both
  test('repeated colours do not merge people', () => {
    const change = peopleChange(['a', 'b'], ['a'], 5)!
    expect(change.left).toEqual(['b'])
    const diff = peopleDiff(['a'], change)
    expect(diff.left).toEqual(['b'])
    expect(diff.leftIndex).toEqual([1])
    expect(diff.previousIndex).toEqual([0])
    expect(diff.newcomers).toEqual([])
  })

  // Given one person leaves while another joins in the same edit
  // When diffed
  // Then both are reported with their old and new places
  test('join and leave at once', () => {
    const change = peopleChange(['a', 'b', 'c'], ['a', 'd', 'c'], 3)!
    expect(change.joined).toEqual(['d'])
    const diff = peopleDiff(['a', 'd', 'c'], change)
    expect(diff.newcomers).toEqual([1])
    expect(diff.previousIndex).toEqual([0, -1, 2])
    expect(diff.left).toEqual(['b'])
    expect(diff.leftIndex).toEqual([1])
    expect(diff.at).toBe(3)
  })

  // Given the last person leaves
  // When diffed against an empty cast
  // Then the leaver is kept for the farewell, then the stage may end
  test('last leave to empty', () => {
    const change = peopleChange(['a'], [], 10)!
    const diff = peopleDiff([], change)
    expect(diff.left).toEqual(['a'])
    expect(farewellRunning(change, 10 + FAREWELL_S - 0.01)).toBe(true)
    expect(farewellRunning(change, 10 + FAREWELL_S)).toBe(false)
    expect(sinceChange(change, 11)).toBe(1)
  })

  // Given the change is null (first build)
  // When diffed
  // Then everyone is settled
  test('no change means settled', () => {
    expect(peopleDiff(['a', 'b'], null)).toEqual({ newcomers: [], previousIndex: [0, 1], left: [], leftIndex: [], at: -Infinity })
    expect(sinceChange(null, 4)).toBe(Infinity)
    expect(farewellRunning(null, 4)).toBe(false)
    expect(peopleChange(['a'], ['a'], 1)).toBeNull()
  })

  // Given a second change arrives while the first farewell still runs
  // When chained
  // Then the first leaver stays in the chain; an expired one is dropped
  test('chained changes never cut a running farewell', () => {
    const first = peopleChange(['a', 'b'], ['a'], 0)!
    const second = peopleChange(['a'], ['a', 'c'], 1, first)!
    expect(second.chained?.left).toEqual(['b'])
    expect(second.chained?.at).toBe(0)
    const expired = peopleChange(['a', 'c'], ['a'], 1 + FAREWELL_S, second)!
    expect(expired.chained).toBeNull()
    const third = peopleChange(['a', 'c'], ['a'], 2.5, second)!
    expect(third.chained?.at).toBe(1)
    expect(third.chained?.chained).toBeNull()
    // an edit that changes nobody keeps the running change alive
    expect(peopleChange(['a'], ['a'], 1, first)).toEqual({ ...first, chained: null })
  })

  // Given 40 people (more than 12) and a leaver in the middle
  // When diffed
  // Then indices follow ids
  test('more than 12 people', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `p${i}`)
    const next = ids.filter((id) => id !== 'p17')
    const diff = peopleDiff(next, peopleChange(ids, next, 2))
    expect(diff.leftIndex).toEqual([17])
    expect(diff.previousIndex[17]).toBe(18)
    expect(diff.newcomers).toEqual([])
  })
})

describe('changeProgress (T103)', () => {
  // Given a walk-in of 1.5 s that started with a change at t = 4
  // When a scene reads its progress
  // Then it runs 0 → 1 over the walk, and is 1 (long settled) without a change
  test('0 to 1 over the move, 1 without change', () => {
    const change = peopleChange(['a'], ['a', 'b'], 4)
    expect(changeProgress(change, 3, 1.5)).toBe(0)
    expect(changeProgress(change, 4.75, 1.5)).toBeCloseTo(0.5)
    expect(changeProgress(change, 9, 1.5)).toBe(1)
    expect(changeProgress(null, 0, 1.5)).toBe(1)
  })
})
