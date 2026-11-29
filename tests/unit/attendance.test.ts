import { act, renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import type { AppData, Festival } from '@/domain/types'
import { createAppStore, DATA_KEY, ME_KEY, toggleAttendance, useAppData } from '@/storage/store'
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
  ],
  attendance: [{ festivalId: 'f2', personId: 'p1', updatedAt: OLD }],
}

const NOW = '2027-06-01T08:00:00.000Z'
const now = () => new Date(NOW)

describe('toggleAttendance (pure)', () => {
  test('adds the pair when missing, keeping other rows', () => {
    const next = toggleAttendance(data, 'f1', 'p1', NOW)
    expect(next.attendance).toEqual([...data.attendance, { festivalId: 'f1', personId: 'p1', updatedAt: NOW }])
    expect(data.attendance).toHaveLength(1) // input untouched
  })

  test('removes the pair when present (toggle off)', () => {
    const next = toggleAttendance(data, 'f2', 'p1', NOW)
    expect(next.attendance).toEqual([])
  })

  test('on then off gives back the same attendance, never a duplicate pair', () => {
    const on = toggleAttendance(data, 'f1', 'p2', NOW)
    expect(on.attendance.filter((a) => a.festivalId === 'f1' && a.personId === 'p2')).toHaveLength(1)
    expect(toggleAttendance(on, 'f1', 'p2', NOW).attendance).toEqual(data.attendance)
  })

  test('only touches the exact pair', () => {
    const next = toggleAttendance(data, 'f2', 'p2', NOW)
    expect(next.attendance).toEqual([
      { festivalId: 'f2', personId: 'p1', updatedAt: OLD },
      { festivalId: 'f2', personId: 'p2', updatedAt: NOW },
    ])
  })

  test('ignores an unknown festival or person', () => {
    expect(toggleAttendance(data, 'nope', 'p1', NOW)).toBe(data)
    expect(toggleAttendance(data, 'f1', 'ghost', NOW)).toBe(data)
  })
})

describe('store.toggleAttendance', () => {
  test('toggles for the current identity and saves', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data), [ME_KEY]: 'p2' })
    const store = createAppStore(storage, now)
    expect(store.toggleAttendance('f1')).toBe(true)
    expect(JSON.parse(storage.getItem(DATA_KEY)!).attendance).toContainEqual({ festivalId: 'f1', personId: 'p2', updatedAt: NOW })
    expect(store.toggleAttendance('f1')).toBe(true)
    expect(JSON.parse(storage.getItem(DATA_KEY)!).attendance).toEqual(data.attendance)
  })

  test('no identity: refused, nothing saved', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.toggleAttendance('f1')).toBe(false)
    expect(storage.getItem(DATA_KEY)).toBe(JSON.stringify(data))
    expect(store.getState().data).toEqual(data)
  })

  test('a failed write keeps the previous attendance', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data), [ME_KEY]: 'p1' })
    const store = createAppStore(storage, now)
    storage.failWrites = true
    expect(store.toggleAttendance('f1')).toBe(false)
    expect(store.getState().data.attendance).toEqual(data.attendance)
  })

  test('identity and attendance survive a reload', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    store.setMe('p2')
    store.toggleAttendance('f1')
    const reloaded = createAppStore(storage, now).getState()
    expect(reloaded.me).toBe('p2')
    expect(reloaded.data.attendance).toContainEqual({ festivalId: 'f1', personId: 'p2', updatedAt: NOW })
  })

  test('useAppData exposes toggleAttendance', () => {
    const store = createAppStore(new FakeStorage({ [DATA_KEY]: JSON.stringify(data), [ME_KEY]: 'p1' }), now)
    const { result } = renderHook(() => useAppData(store))
    act(() => {
      result.current.toggleAttendance('f1')
    })
    expect(result.current.data.attendance).toContainEqual({ festivalId: 'f1', personId: 'p1', updatedAt: NOW })
  })
})
