// Feature 004 (FR-011, FR-012, research R9): the waiting queue keeps one change per item, newest
// snapshot wins, and a push result only clears what was actually sent.
import { describe, expect, test } from 'vitest'
import type { Change, PulledAttendance, PulledFestival, PushItemResult } from '@/sync/types'
import { batches, enqueue, settle } from '@/sync/queue'

const T1 = '2027-06-01T08:00:00.000Z'
const T2 = '2027-06-01T08:05:00.000Z'

const personChange = (id: string, name: string, updatedAt = T1): Change => ({
  kind: 'person',
  key: `person:${id}`,
  id,
  updatedAt,
  deleted: false,
  data: { name, color: '#2563EB' },
})

const pairChange = (festivalId: string, personId: string, coming: boolean, updatedAt = T1): Change => ({
  kind: 'attendance',
  key: `attendance:${festivalId}:${personId}`,
  festivalId,
  personId,
  updatedAt,
  coming,
})

describe('enqueue', () => {
  // Given a queue holding a change for an item
  // When a newer change for the same item and a new item are queued
  // Then the item's entry is replaced in place and the new one appended
  test('same key replaced in place, new keys appended', () => {
    const queue = [personChange('p1', 'Théo'), pairChange('f1', 'p1', true)]
    const next = enqueue(queue, [personChange('p2', 'Léa'), personChange('p1', 'Théodore', T2)])
    expect(next).toEqual([personChange('p1', 'Théodore', T2), pairChange('f1', 'p1', true), personChange('p2', 'Léa')])
    expect(queue).toEqual([personChange('p1', 'Théo'), pairChange('f1', 'p1', true)])
  })

  // Given a pair queued as coming
  // When it is removed again before any push
  // Then the single entry now says coming: false
  test('toggle back keeps one entry per pair', () => {
    const next = enqueue([pairChange('f1', 'p1', true)], [pairChange('f1', 'p1', false, T2)])
    expect(next).toEqual([pairChange('f1', 'p1', false, T2)])
  })
})

describe('settle', () => {
  // Given two queued changes that were both sent and accepted
  // When the push result comes back
  // Then the queue is empty
  test('accepted entries are removed', () => {
    const sent = [personChange('p1', 'Théo'), pairChange('f1', 'p1', true)]
    const results: PushItemResult[] = sent.map((c) => ({ key: c.key, accepted: true }))
    expect(settle(sent, sent, results)).toEqual({ queue: [], current: { festivals: [], people: [], attendance: [] } })
  })

  // Given a change sent, then edited again locally while the push was in flight
  // When the push result accepts the sent version
  // Then the newer local edit stays queued
  test('a newer local edit made during the push stays', () => {
    const sent = [personChange('p1', 'Théo')]
    const queue = [personChange('p1', 'Théodore', T2), pairChange('f1', 'p1', true)]
    const { queue: left } = settle(queue, sent, [{ key: 'person:p1', accepted: true }])
    expect(left).toEqual(queue)
  })

  // Given changes refused by the server with its current rows
  // When the push result comes back
  // Then the refused entries leave the queue and their current rows are returned, grouped by kind
  test('refused entries removed, current rows returned', () => {
    const festivalChange: Change = { kind: 'festival', key: 'festival:f1', id: 'f1', updatedAt: T1, deleted: true }
    const sent = [festivalChange, personChange('p1', 'Théo'), pairChange('f1', 'p1', true)]
    const festivalRow: PulledFestival = { id: 'f1', updatedAt: T2, deleted: true, data: null }
    const pairRow: PulledAttendance = { festivalId: 'f1', personId: 'p1', updatedAt: T2, coming: false, deleted: true }
    const personRow = { id: 'p1', updatedAt: T2, deleted: false, data: { name: 'Théo B', color: '#16A34A' } }
    const results: PushItemResult[] = [
      { key: 'festival:f1', accepted: false, current: festivalRow },
      { key: 'person:p1', accepted: false, current: personRow },
      { key: 'attendance:f1:p1', accepted: false, current: pairRow },
    ]
    expect(settle(sent, sent, results)).toEqual({
      queue: [],
      current: { festivals: [festivalRow], people: [personRow], attendance: [pairRow] },
    })
  })

  // Given a refused change with no stored row (malformed) and an entry never sent
  // When the push result comes back
  // Then the refused entry leaves, nothing is returned for it, and the unsent entry stays
  test('refusal without current, unsent entries kept', () => {
    const sent = [personChange('p1', 'Théo')]
    const queue = [personChange('p1', 'Théo'), personChange('p2', 'Léa')]
    expect(settle(queue, sent, [{ key: 'person:p1', accepted: false }])).toEqual({
      queue: [personChange('p2', 'Léa')],
      current: { festivals: [], people: [], attendance: [] },
    })
  })
})

describe('batches', () => {
  // Given 250 queued changes
  // When split by 100
  // Then three batches in queue order: 100, 100, 50
  test('splits in order', () => {
    const queue = Array.from({ length: 250 }, (_, i) => personChange(`p${i}`, `P${i}`))
    const parts = batches(queue, 100)
    expect(parts.map((b) => b.length)).toEqual([100, 100, 50])
    expect(parts.flat()).toEqual(queue)
    expect(batches([], 100)).toEqual([])
  })
})
