import { act, renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import type { FestivalFormValues } from '@/domain/schema'
import type { AppData, Festival } from '@/domain/types'
import { createAppStore, DATA_KEY, deleteFestival, loadState, updateFestival, useAppData } from '@/storage/store'
import { FakeStorage } from './fake-storage'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const created = '2027-05-01T10:00:00.000Z'
const stamp = '2027-06-01T08:00:00.000Z'
const now = () => new Date(stamp)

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
  createdAt: created,
  updatedAt: created,
})

const data: AppData = {
  version: 2,
  festivals: [festival('f1'), festival('f2')],
  people: [
    { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD },
    { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD },
  ],
  attendance: [
    { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
    { festivalId: 'f2', personId: 'p1', updatedAt: OLD },
    { festivalId: 'f2', personId: 'p2', updatedAt: OLD },
  ],
}

const edited: FestivalFormValues = {
  name: 'Hellfest',
  startDate: '2027-06-18',
  endDate: '2027-06-23',
  startTime: '14:00',
  endTime: null,
  camping: true,
  musicStyle: 'Metal',
  volunteering: false,
  eventUrl: 'https://hellfest.fr',
  ticketUrl: null,
  notes: 'Covoiturage',
}

describe('updateFestival (pure)', () => {
  test('replaces the fields, keeps id, createdAt and attendance, sets updatedAt', () => {
    const next = updateFestival(data, 'f2', edited, stamp)
    expect(next.festivals[1]).toEqual({ ...edited, id: 'f2', createdAt: created, updatedAt: stamp })
    expect(next.festivals[0]).toBe(data.festivals[0])
    expect(next.attendance).toEqual(data.attendance)
    expect(data.festivals[1].name).toBe('f2') // input untouched
  })

  test('an unknown id changes nothing', () => {
    expect(updateFestival(data, 'ghost', edited, stamp)).toEqual(data)
  })
})

describe('deleteFestival (pure)', () => {
  test('removes the festival and all its attendance', () => {
    const next = deleteFestival(data, 'f2')
    expect(next.festivals.map((f) => f.id)).toEqual(['f1'])
    expect(next.attendance).toEqual([{ festivalId: 'f1', personId: 'p1', updatedAt: OLD }])
    expect(next.people).toEqual(data.people)
    expect(data.festivals).toHaveLength(2) // input untouched
  })
})

describe('store.updateFestival / store.deleteFestival', () => {
  test('updateFestival saves with the current time', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.updateFestival('f1', edited)).toBe(true)
    const saved = loadState(storage, now).data
    expect(saved.festivals[0]).toEqual({ ...edited, id: 'f1', createdAt: created, updatedAt: stamp })
    expect(saved.attendance).toEqual(data.attendance)
  })

  test('deleteFestival saves without the festival or its attendance', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.deleteFestival('f1')).toBe(true)
    const saved = loadState(storage, now).data
    expect(saved.festivals.map((f) => f.id)).toEqual(['f2'])
    expect(saved.attendance.every((a) => a.festivalId === 'f2')).toBe(true)
  })

  test('both return false for an unknown festival, a failed write or a read-only store', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.updateFestival('ghost', edited)).toBe(false)
    expect(store.deleteFestival('ghost')).toBe(false)

    storage.failWrites = true
    expect(store.updateFestival('f1', edited)).toBe(false)
    expect(store.deleteFestival('f1')).toBe(false)
    expect(store.getState().data).toEqual(data)

    const newer = createAppStore(new FakeStorage({ [DATA_KEY]: JSON.stringify({ ...data, version: 3 }) }), now)
    expect(newer.updateFestival('f1', edited)).toBe(false)
    expect(newer.deleteFestival('f1')).toBe(false)
  })

  // Given f2 with Théo and Léa coming
  // When it is edited with only Léa ticked
  // Then fields and participants are saved together, other festivals untouched
  test('updateFestival with participants saves both in one change', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.updateFestival('f2', edited, ['p2'])).toBe(true)
    const saved = loadState(storage, now).data
    expect(saved.festivals[1]).toMatchObject({ ...edited, id: 'f2' })
    expect(saved.attendance).toEqual([
      { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
      { festivalId: 'f2', personId: 'p2', updatedAt: OLD },
    ])
  })

  // Given the browser storage refuses writes
  // When f2 is edited with new fields and participants
  // Then neither the fields nor the participants change
  test('a failed edit leaves both the fields and the participants unchanged', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    storage.failWrites = true
    expect(store.updateFestival('f2', edited, ['p2'])).toBe(false)
    expect(store.getState().data).toEqual(data)
    expect(loadState(storage, now).data).toEqual(data)
  })

  // Given another tab deleted f2 after this tab loaded
  // When this tab saves an edit of f2 with participants
  // Then it reports failure and saves no attendance for the missing festival
  test('editing a festival another tab deleted saves nothing for it', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    storage.items.set(DATA_KEY, JSON.stringify({ ...data, festivals: [data.festivals[0]], attendance: [data.attendance[0]] }))
    expect(store.updateFestival('f2', edited, ['p2'])).toBe(false)
    const saved = loadState(storage, now).data
    expect(saved.festivals.map((f) => f.id)).toEqual(['f1'])
    expect(saved.attendance).toEqual([{ festivalId: 'f1', personId: 'p1', updatedAt: OLD }])
  })

  test('useAppData exposes both', () => {
    const store = createAppStore(new FakeStorage({ [DATA_KEY]: JSON.stringify(data) }), now)
    const { result } = renderHook(() => useAppData(store))
    act(() => {
      result.current.updateFestival('f1', edited)
    })
    expect(result.current.data.festivals[0].name).toBe('Hellfest')
    act(() => {
      result.current.deleteFestival('f1')
    })
    expect(result.current.data.festivals.map((f) => f.id)).toEqual(['f2'])
  })
})
