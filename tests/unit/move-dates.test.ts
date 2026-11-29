import { act, renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import type { AppData, Festival } from '@/domain/types'
import { createAppStore, DATA_KEY, moveFestivalDates, storageMessages, useAppData } from '@/storage/store'
import { FakeStorage } from './fake-storage'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const created = '2027-05-01T10:00:00.000Z'
const stamp = '2027-06-01T08:00:00.000Z'
const now = () => new Date(stamp)

const festival = (id: string, fields: Partial<Festival> = {}): Festival => ({
  id,
  name: id,
  startDate: '2027-06-18',
  endDate: '2027-06-21',
  startTime: '14:00',
  endTime: '02:00',
  camping: true,
  musicStyle: 'Metal',
  volunteering: false,
  eventUrl: null,
  ticketUrl: null,
  notes: 'Covoiturage',
  createdAt: created,
  updatedAt: created,
  ...fields,
})

const data: AppData = {
  version: 2,
  festivals: [festival('f1'), festival('f2', { startDate: '2027-07-10', endDate: '2027-07-10', startTime: null, endTime: null })],
  people: [{ id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD }],
  attendance: [
    { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
    { festivalId: 'f2', personId: 'p1', updatedAt: OLD },
  ],
}

const stored = (storage: FakeStorage): AppData => JSON.parse(storage.getItem(DATA_KEY)!)

describe('moveFestivalDates (pure)', () => {
  test('changes the dates, keeps everything else, stamps updatedAt', () => {
    const next = moveFestivalDates(data, 'f1', '2027-06-25', '2027-06-29', stamp)
    expect(next.festivals[0]).toEqual({
      ...data.festivals[0],
      startDate: '2027-06-25',
      endDate: '2027-06-29',
      updatedAt: stamp,
    })
    expect(next.attendance).toEqual(data.attendance)
    expect(next.festivals[1]).toBe(data.festivals[1])
    expect(data.festivals[0].startDate).toBe('2027-06-18') // input untouched
  })

  test('one day is allowed', () => {
    const next = moveFestivalDates(data, 'f2', '2027-07-12', '2027-07-12', stamp)
    expect(next.festivals[1]).toMatchObject({ startDate: '2027-07-12', endDate: '2027-07-12' })
  })

  test('refuses an end date before the start date', () => {
    expect(() => moveFestivalDates(data, 'f1', '2027-06-25', '2027-06-24', stamp)).toThrow()
  })

  test('refuses a one-day result whose end time is not after its start time', () => {
    // f1 runs 14:00 → 02:00, fine over several days, impossible on one day.
    expect(() => moveFestivalDates(data, 'f1', '2027-06-25', '2027-06-25', stamp)).toThrow()
  })

  test('refuses an invalid date', () => {
    expect(() => moveFestivalDates(data, 'f1', '2027-02-30', '2027-03-02', stamp)).toThrow()
  })

  test('an unknown festival changes nothing', () => {
    expect(moveFestivalDates(data, 'nope', '2027-06-25', '2027-06-29', stamp)).toBe(data)
  })
})

describe('store.moveFestivalDates', () => {
  test('saves the new dates', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.moveFestivalDates('f1', '2027-06-25', '2027-06-29')).toBe(true)
    expect(stored(storage).festivals[0]).toMatchObject({
      startDate: '2027-06-25',
      endDate: '2027-06-29',
      startTime: '14:00',
      createdAt: created,
      updatedAt: stamp,
    })
  })

  test('invalid dates: false, nothing saved, no error banner', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.moveFestivalDates('f1', '2027-06-25', '2027-06-25')).toBe(false)
    expect(storage.getItem(DATA_KEY)).toBe(JSON.stringify(data))
    expect(store.getState().error).toBeNull()
  })

  test('unknown festival: false', () => {
    const store = createAppStore(new FakeStorage({ [DATA_KEY]: JSON.stringify(data) }), now)
    expect(store.moveFestivalDates('nope', '2027-06-25', '2027-06-29')).toBe(false)
  })

  test('read-only: refused, nothing saved', () => {
    const raw = JSON.stringify({ ...data, version: 3 })
    const storage = new FakeStorage({ [DATA_KEY]: raw })
    const store = createAppStore(storage, now)
    expect(store.moveFestivalDates('f1', '2027-06-25', '2027-06-29')).toBe(false)
    expect(storage.getItem(DATA_KEY)).toBe(raw)
    expect(store.getState().error).toBe(storageMessages.newerVersion)
  })

  test('a failed write keeps the previous dates', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    storage.failWrites = true
    expect(store.moveFestivalDates('f1', '2027-06-25', '2027-06-29')).toBe(false)
    expect(store.getState().data.festivals[0].startDate).toBe('2027-06-18')
  })

  test('keeps attendance another tab saved since', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    const other: AppData = {
      ...data,
      people: [...data.people, { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD }],
      attendance: [...data.attendance, { festivalId: 'f1', personId: 'p2', updatedAt: OLD }],
    }
    storage.setItem(DATA_KEY, JSON.stringify(other))
    expect(store.moveFestivalDates('f1', '2027-06-25', '2027-06-29')).toBe(true)
    expect(stored(storage).attendance).toEqual(other.attendance)
  })

  test('useAppData exposes moveFestivalDates', () => {
    const store = createAppStore(new FakeStorage({ [DATA_KEY]: JSON.stringify(data) }), now)
    const { result } = renderHook(() => useAppData(store))
    act(() => {
      result.current.moveFestivalDates('f1', '2027-06-25', '2027-06-29')
    })
    expect(result.current.data.festivals[0].startDate).toBe('2027-06-25')
  })
})
