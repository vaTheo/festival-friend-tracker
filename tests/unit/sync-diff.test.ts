// Feature 004 (FR-010, research R9): the queue is built from the difference between the document
// before and after a saved local change, one Change per item, per data-model.md "Diff rules".
import { describe, expect, test } from 'vitest'
import type { AppData, Festival, Person } from '@/domain/types'
import { diffChanges } from '@/sync/diff'

const OLD = '2027-05-01T10:00:00.000Z'
const EDIT = '2027-06-01T08:00:00.000Z'
const NOW = '2027-06-01T09:00:00.000Z'

const festival = (id: string, fields: Partial<Festival> = {}): Festival => ({
  id,
  name: id,
  startDate: '2027-06-18',
  endDate: '2027-06-21',
  startTime: null,
  endTime: null,
  camping: false,
  musicStyle: '',
  volunteering: false,
  eventUrl: null,
  ticketUrl: null,
  notes: '',
  createdAt: OLD,
  updatedAt: OLD,
  ...fields,
})

const person = (id: string, fields: Partial<Person> = {}): Person => ({
  id,
  name: id,
  color: '#2563EB',
  updatedAt: OLD,
  ...fields,
})

const base: AppData = {
  version: 2,
  festivals: [festival('f1'), festival('f2')],
  people: [person('p1'), person('p2')],
  attendance: [{ festivalId: 'f1', personId: 'p1', updatedAt: OLD }],
}

describe('diffChanges', () => {
  // Given a document
  // When nothing differs (even rebuilt as new objects)
  // Then the diff is empty
  test('unchanged document gives no change', () => {
    expect(diffChanges(base, base, NOW)).toEqual([])
    expect(diffChanges(base, structuredClone(base), NOW)).toEqual([])
  })

  // Given a document
  // When a festival is added
  // Then one festival change carries its data without id and updatedAt, stamped with its updatedAt
  test('new festival', () => {
    const added = festival('f3', { name: 'Hellfest', updatedAt: EDIT, createdAt: EDIT })
    const next = { ...base, festivals: [...base.festivals, added] }
    const { id: _id, updatedAt: _updatedAt, ...data } = added
    expect(diffChanges(base, next, NOW)).toEqual([
      { kind: 'festival', key: 'festival:f3', id: 'f3', updatedAt: EDIT, deleted: false, data },
    ])
    const [change] = diffChanges(base, next, NOW)
    expect(change.kind === 'festival' && !change.deleted && 'id' in change.data).toBe(false)
    expect(change.kind === 'festival' && !change.deleted && 'updatedAt' in change.data).toBe(false)
  })

  // Given a document
  // When a festival field is edited
  // Then one festival change with the new data and the festival's updatedAt
  test('edited festival', () => {
    const next = { ...base, festivals: [festival('f1', { notes: 'Bouchons', updatedAt: EDIT }), base.festivals[1]] }
    expect(diffChanges(base, next, NOW)).toEqual([
      expect.objectContaining({ key: 'festival:f1', updatedAt: EDIT, deleted: false, data: expect.objectContaining({ notes: 'Bouchons' }) }),
    ])
  })

  // Given a document with a festival someone is coming to
  // When the festival is deleted (its pairs go with it)
  // Then one tombstone stamped now and no attendance change
  test('deleted festival, its pairs go with it', () => {
    const next = { ...base, festivals: [base.festivals[1]], attendance: [] }
    expect(diffChanges(base, next, NOW)).toEqual([
      { kind: 'festival', key: 'festival:f1', id: 'f1', updatedAt: NOW, deleted: true },
    ])
  })

  // Given a document
  // When a person is added, renamed or recoloured
  // Then a person change with { name, color } and the person's updatedAt
  test('new, renamed and recoloured person', () => {
    const next = {
      ...base,
      people: [
        person('p1', { name: 'Théo', updatedAt: EDIT }),
        person('p2', { color: '#16A34A', updatedAt: EDIT }),
        person('p3', { name: 'Sam', updatedAt: EDIT }),
      ],
    }
    expect(diffChanges(base, next, NOW)).toEqual([
      { kind: 'person', key: 'person:p1', id: 'p1', updatedAt: EDIT, deleted: false, data: { name: 'Théo', color: '#2563EB' } },
      { kind: 'person', key: 'person:p2', id: 'p2', updatedAt: EDIT, deleted: false, data: { name: 'p2', color: '#16A34A' } },
      { kind: 'person', key: 'person:p3', id: 'p3', updatedAt: EDIT, deleted: false, data: { name: 'Sam', color: '#2563EB' } },
    ])
  })

  // Given a person coming to a festival
  // When the person is deleted with their pairs
  // Then one person tombstone stamped now, no attendance change
  test('deleted person, their pairs go with them', () => {
    const next = { ...base, people: [base.people[1]], attendance: [] }
    expect(diffChanges(base, next, NOW)).toEqual([{ kind: 'person', key: 'person:p1', id: 'p1', updatedAt: NOW, deleted: true }])
  })

  // Given a document
  // When a pair is added
  // Then an attendance change coming: true stamped with the pair's updatedAt
  test('pair added', () => {
    const next = { ...base, attendance: [...base.attendance, { festivalId: 'f2', personId: 'p2', updatedAt: EDIT }] }
    expect(diffChanges(base, next, NOW)).toEqual([
      { kind: 'attendance', key: 'attendance:f2:p2', festivalId: 'f2', personId: 'p2', updatedAt: EDIT, coming: true },
    ])
  })

  // Given a pair
  // When it is removed while its festival and person stay ("Je ne viens plus")
  // Then an attendance change coming: false stamped now
  test('pair removed with both parents present', () => {
    const next = { ...base, attendance: [] }
    expect(diffChanges(base, next, NOW)).toEqual([
      { kind: 'attendance', key: 'attendance:f1:p1', festivalId: 'f1', personId: 'p1', updatedAt: NOW, coming: false },
    ])
  })

  // Given several kinds of change in one save
  // When diffed
  // Then people come before festivals, festivals before attendance (parents reach the server first)
  test('people, then festivals, then attendance', () => {
    const next: AppData = {
      ...base,
      festivals: [...base.festivals, festival('f3', { updatedAt: EDIT })],
      people: [...base.people, person('p3', { updatedAt: EDIT })],
      attendance: [...base.attendance, { festivalId: 'f3', personId: 'p3', updatedAt: EDIT }],
    }
    expect(diffChanges(base, next, NOW).map((c) => c.key)).toEqual(['person:p3', 'festival:f3', 'attendance:f3:p3'])
  })
})
