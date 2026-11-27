import { act, renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import type { FestivalFormValues } from '@/domain/schema'
import type { AppData, Festival } from '@/domain/types'
import { createAppStore, DATA_KEY, deleteFestival, loadState, updateFestival, useAppData } from '@/storage/store'
import { FakeStorage } from './fake-storage'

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
  version: 1,
  festivals: [festival('f1'), festival('f2')],
  people: [
    { id: 'p1', name: 'Théo', color: '#2563EB' },
    { id: 'p2', name: 'Léa', color: '#16A34A' },
  ],
  attendance: [
    { festivalId: 'f1', personId: 'p1' },
    { festivalId: 'f2', personId: 'p1' },
    { festivalId: 'f2', personId: 'p2' },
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
    expect(next.attendance).toEqual([{ festivalId: 'f1', personId: 'p1' }])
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

    const newer = createAppStore(new FakeStorage({ [DATA_KEY]: JSON.stringify({ ...data, version: 2 }) }), now)
    expect(newer.updateFestival('f1', edited)).toBe(false)
    expect(newer.deleteFestival('f1')).toBe(false)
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
