import { act, renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import type { AppData, Festival } from '@/domain/types'
import { createAppStore, DATA_KEY, setAttendees, storageMessages, useAppData } from '@/storage/store'
import { FakeStorage } from './fake-storage'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const festival = (id: string): Festival => ({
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
  createdAt: '2027-05-01T10:00:00.000Z',
  updatedAt: '2027-05-01T10:00:00.000Z',
})

const data: AppData = {
  version: 2,
  festivals: [festival('f1'), festival('f2')],
  people: [
    { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD },
    { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD },
    { id: 'p3', name: 'Sam', color: '#EA580C', updatedAt: OLD },
  ],
  attendance: [
    { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
    { festivalId: 'f2', personId: 'p1', updatedAt: OLD },
    { festivalId: 'f2', personId: 'p3', updatedAt: OLD },
  ],
}

const NOW = '2027-06-01T08:00:00.000Z'
const now = () => new Date(NOW)
const comingTo = (d: AppData, festivalId: string) =>
  d.attendance.filter((a) => a.festivalId === festivalId).map((a) => a.personId)
const stored = (storage: FakeStorage): AppData => JSON.parse(storage.getItem(DATA_KEY)!)

describe('setAttendees (pure)', () => {
  test('the festival attendance becomes exactly the given people', () => {
    const next = setAttendees(data, 'f1', ['p2', 'p3'], NOW)
    expect(comingTo(next, 'f1')).toEqual(['p2', 'p3'])
    expect(comingTo(data, 'f1')).toEqual(['p1']) // input untouched
  })

  test('duplicate ids give one row each', () => {
    expect(comingTo(setAttendees(data, 'f1', ['p2', 'p2', 'p1', 'p2'], NOW), 'f1')).toEqual(['p2', 'p1'])
  })

  test('unknown person ids are ignored', () => {
    expect(comingTo(setAttendees(data, 'f1', ['ghost', 'p2'], NOW), 'f1')).toEqual(['p2'])
  })

  test('an empty list removes everyone', () => {
    expect(comingTo(setAttendees(data, 'f1', [], NOW), 'f1')).toEqual([])
  })

  test('other festivals keep their attendance', () => {
    const next = setAttendees(data, 'f1', ['p2'], NOW)
    expect(next.attendance.filter((a) => a.festivalId === 'f2')).toEqual(
      data.attendance.filter((a) => a.festivalId === 'f2'),
    )
  })

  test('an unknown festival changes nothing', () => {
    expect(setAttendees(data, 'nope', ['p1'], NOW)).toBe(data)
  })
})

describe('store.setAttendees', () => {
  test('saves exactly the ticked people', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.setAttendees('f1', ['p2', 'p3'])).toBe(true)
    expect(comingTo(stored(storage), 'f1')).toEqual(['p2', 'p3'])
    expect(comingTo(store.getState().data, 'f1')).toEqual(['p2', 'p3'])
  })

  test('unknown festival: refused, nothing saved', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.setAttendees('nope', ['p1'])).toBe(false)
    expect(storage.getItem(DATA_KEY)).toBe(JSON.stringify(data))
  })

  test('read-only: refused with the reason on screen, nothing saved', () => {
    const raw = JSON.stringify({ ...data, version: 3 })
    const storage = new FakeStorage({ [DATA_KEY]: raw })
    const store = createAppStore(storage, now)
    store.dismissError()
    expect(store.setAttendees('f1', ['p2'])).toBe(false)
    expect(storage.getItem(DATA_KEY)).toBe(raw)
    expect(store.getState().error).toBe(storageMessages.newerVersion)
  })

  test('a failed write keeps the previous attendance', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    storage.failWrites = true
    expect(store.setAttendees('f1', ['p2'])).toBe(false)
    expect(store.getState().data.attendance).toEqual(data.attendance)
    expect(store.getState().error).toBe(storageMessages.unavailable)
  })

  test('builds on what another tab saved since', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    // Another tab adds Zoé and marks Léa on f2.
    const other: AppData = {
      ...data,
      people: [...data.people, { id: 'p4', name: 'Zoé', color: '#9333EA', updatedAt: OLD }],
      attendance: [...data.attendance, { festivalId: 'f2', personId: 'p2', updatedAt: OLD }],
    }
    storage.setItem(DATA_KEY, JSON.stringify(other))
    expect(store.setAttendees('f1', ['p4'])).toBe(true)
    expect(comingTo(stored(storage), 'f1')).toEqual(['p4'])
    expect(comingTo(stored(storage), 'f2')).toEqual(['p1', 'p3', 'p2'])
  })

  test('the festival was deleted in another tab: false', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    storage.setItem(DATA_KEY, JSON.stringify({ ...data, festivals: [festival('f2')], attendance: [] }))
    expect(store.setAttendees('f1', ['p2'])).toBe(false)
    expect(store.getState().data.festivals.map((f) => f.id)).toEqual(['f2'])
  })

  test('useAppData exposes setAttendees', () => {
    const store = createAppStore(new FakeStorage({ [DATA_KEY]: JSON.stringify(data) }), now)
    const { result } = renderHook(() => useAppData(store))
    act(() => {
      result.current.setAttendees('f1', ['p2'])
    })
    expect(comingTo(result.current.data, 'f1')).toEqual(['p2'])
  })
})
