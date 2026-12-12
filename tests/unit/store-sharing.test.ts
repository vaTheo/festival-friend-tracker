// T092: every save re-reads and re-parses the stored document (another tab may have written), which
// gave every festival, person and row a new identity. React consumers (FullCalendar's `events`, the
// scene stages) then redid all their work on a "Je viens". Unchanged parts now keep their objects.
import { describe, expect, test } from 'vitest'
import { sameRecord } from '@/domain/document'
import type { AppData, Festival } from '@/domain/types'
import { createAppStore, DATA_KEY, shareUnchanged } from '@/storage/store'
import { FakeStorage } from './fake-storage'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const festival = (id: string, name = id): Festival => ({
  id,
  name,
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
  createdAt: '2027-05-01T10:00:00.000Z',
  updatedAt: '2027-05-01T10:00:00.000Z',
})

const data: AppData = {
  version: 2,
  festivals: [festival('f1'), festival('f2'), festival('f3')],
  people: [
    { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD },
    { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD },
  ],
  attendance: [
    { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
    { festivalId: 'f2', personId: 'p2', updatedAt: OLD },
  ],
}

const now = () => new Date('2027-06-01T08:00:00.000Z')
const storeWith = (doc: AppData) => {
  const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(doc), 'fft:me': 'p1' })
  return { storage, store: createAppStore(storage, now) }
}

describe('shareUnchanged', () => {
  // Given a document parsed again from the same JSON (equal values, new objects)
  // When it is shared with the previous one
  // Then the previous document itself comes back
  test('an equal document is the previous one', () => {
    const again: AppData = JSON.parse(JSON.stringify(data))
    expect(shareUnchanged(data, again)).toBe(data)
  })

  // Given a document where one festival was renamed and one row added
  // When it is shared with the previous one
  // Then the people array and the untouched festivals keep their objects; changed parts are new
  test('only the changed parts get new objects', () => {
    const next: AppData = JSON.parse(JSON.stringify(data))
    next.festivals[1].name = 'Hellfest'
    next.attendance.push({ festivalId: 'f3', personId: 'p1', updatedAt: OLD })
    const shared = shareUnchanged(data, next)
    expect(shared.people).toBe(data.people)
    expect(shared.festivals).not.toBe(data.festivals)
    expect(shared.festivals[0]).toBe(data.festivals[0])
    expect(shared.festivals[1]).toEqual(festival('f2', 'Hellfest'))
    expect(shared.festivals[2]).toBe(data.festivals[2])
    expect(shared.attendance).toEqual([...data.attendance, { festivalId: 'f3', personId: 'p1', updatedAt: OLD }])
    expect(shared.attendance[0]).toBe(data.attendance[0])
  })

  // Given a document whose festivals were reordered, or one removed (robustness: order and count)
  // When it is shared with the previous one
  // Then the array is new, in the new order, and the surviving objects are kept
  test('a reorder or a removal gives a new array of the kept objects', () => {
    const next: AppData = JSON.parse(JSON.stringify(data))
    next.festivals = [next.festivals[2], next.festivals[0]]
    const shared = shareUnchanged(data, next)
    expect(shared.festivals).toEqual([data.festivals[2], data.festivals[0]])
    expect(shared.festivals[0]).toBe(data.festivals[2])
    expect(shared.festivals[1]).toBe(data.festivals[0])
  })
})

describe('store updates keep unchanged identities', () => {
  // Given a loaded store
  // When Théo clicks "Je viens" (attendance only)
  // Then festivals and people keep their identity: the calendar does not re-render every week
  test('a toggle renews the attendance array only', () => {
    const { store } = storeWith(data)
    const before = store.getState().data
    expect(store.toggleAttendance('f3')).toBe(true)
    const after = store.getState().data
    expect(after.attendance).not.toBe(before.attendance)
    expect(after.festivals).toBe(before.festivals)
    expect(after.people).toBe(before.people)
  })

  // Given another tab renamed f2 since the last read
  // When this tab toggles its attendance to f1
  // Then the other tab's rename is kept (new f2 object) and f1, f3 and people keep theirs
  test('a save on top of another tab’s change shares what neither changed', () => {
    const { storage, store } = storeWith(data)
    const before = store.getState().data
    const other: AppData = JSON.parse(JSON.stringify(data))
    other.festivals[1].name = 'Hellfest'
    storage.setItem(DATA_KEY, JSON.stringify(other))
    expect(store.toggleAttendance('f1')).toBe(true)
    const after = store.getState().data
    expect(after.festivals[1].name).toBe('Hellfest')
    expect(after.festivals[0]).toBe(before.festivals[0])
    expect(after.festivals[2]).toBe(before.festivals[2])
    expect(after.people).toBe(before.people)
  })
})

// Feature 007 (research R4): `Person.outfit` is the first nested field. `sameRecord` compares one
// nested level, so a re-parsed person with an outfit keeps its identity and an unchanged pull writes nothing.
describe('sameRecord with one nested level', () => {
  const theo = { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD, outfit: { shirt: 'bare', item: 'chai' } }

  test('equal nested outfits match, whatever their key order', () => {
    expect(sameRecord(theo, { ...theo, outfit: { item: 'chai', shirt: 'bare' } })).toBe(true)
  })

  test('a different or extra nested value does not match', () => {
    expect(sameRecord(theo, { ...theo, outfit: { shirt: 'bare', item: 'poi' } })).toBe(false)
    expect(sameRecord(theo, { ...theo, outfit: { shirt: 'bare', item: 'chai', feet: 'boots' } })).toBe(false)
    expect(sameRecord(theo, { ...theo, outfit: { shirt: 'bare' } })).toBe(false)
  })

  // Arrays and deeper levels stay compared by identity: records only nest one plain object.
  test('arrays and a second nested level never match', () => {
    expect(sameRecord({ a: ['x'] }, { a: ['x'] })).toBe(false)
    expect(sameRecord({ a: { b: { c: 1 } } }, { a: { b: { c: 1 } } })).toBe(false)
    expect(sameRecord({ a: null }, { a: {} })).toBe(false)
  })

  // Given a document with people in outfits, parsed again from the same JSON
  // When it is shared with the previous one
  // Then the previous document itself comes back
  test('a re-parsed document with outfits is the previous one', () => {
    const dressed: AppData = { ...data, version: 4, people: [theo, data.people[1]] }
    expect(shareUnchanged(dressed, JSON.parse(JSON.stringify(dressed)))).toBe(dressed)
  })
})
