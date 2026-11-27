import { act, renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { PERSON_COLORS } from '@/domain/palette'
import type { AppData, Festival } from '@/domain/types'
import {
  addPerson,
  createAppStore,
  DATA_KEY,
  deletePerson,
  loadState,
  ME_KEY,
  updatePerson,
  useAppData,
} from '@/storage/store'
import { FakeStorage } from './fake-storage'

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

const now = () => new Date('2027-06-01T08:00:00.000Z')

describe('palette', () => {
  test('12 distinct #RRGGBB colours', () => {
    expect(PERSON_COLORS).toHaveLength(12)
    expect(new Set(PERSON_COLORS.map((c) => c.toUpperCase())).size).toBe(12)
    for (const c of PERSON_COLORS) expect(c).toMatch(/^#[0-9A-F]{6}$/)
  })
})

describe('addPerson (pure)', () => {
  test('appends the person with a trimmed name', () => {
    const next = addPerson(data, { name: '  Sam ', color: '#DC2626' }, 'p3')
    expect(next.people.at(-1)).toEqual({ id: 'p3', name: 'Sam', color: '#DC2626' })
    expect(data.people).toHaveLength(2)
  })

  test('refuses a duplicate name, ignoring case and spaces', () => {
    expect(() => addPerson(data, { name: ' théo ', color: '#DC2626' }, 'p3')).toThrow('Ce nom existe déjà')
  })

  test('refuses a colour outside the palette', () => {
    expect(() => addPerson(data, { name: 'Sam', color: '#123456' }, 'p3')).toThrow()
  })
})

describe('updatePerson (pure)', () => {
  test('renames and recolours in place', () => {
    const next = updatePerson(data, 'p1', { name: 'Théodore', color: '#DC2626' })
    expect(next.people[0]).toEqual({ id: 'p1', name: 'Théodore', color: '#DC2626' })
    expect(next.attendance).toEqual(data.attendance)
  })

  test('a person may keep their own name', () => {
    expect(updatePerson(data, 'p1', { name: 'THÉO', color: '#2563EB' }).people[0].name).toBe('THÉO')
  })

  test("refuses another person's name", () => {
    expect(() => updatePerson(data, 'p1', { name: 'léa', color: '#2563EB' })).toThrow('Ce nom existe déjà')
  })
})

describe('deletePerson (pure)', () => {
  test('removes the person and all their attendance', () => {
    const next = deletePerson(data, 'p1')
    expect(next.people.map((p) => p.id)).toEqual(['p2'])
    expect(next.attendance).toEqual([{ festivalId: 'f2', personId: 'p2' }])
    expect(next.festivals).toEqual(data.festivals)
  })
})

describe('store people actions', () => {
  test('addPerson generates an id, saves, and the result loads back', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    const id = store.addPerson({ name: 'Sam', color: PERSON_COLORS[0] })
    expect(id).toEqual(expect.any(String))
    expect(id).not.toBe('')
    expect(loadState(storage, now).data.people.at(-1)).toEqual({ id, name: 'Sam', color: PERSON_COLORS[0] })
  })

  test('addPerson returns null for a duplicate name and saves nothing', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.addPerson({ name: 'LÉA', color: PERSON_COLORS[0] })).toBeNull()
    expect(storage.getItem(DATA_KEY)).toBe(JSON.stringify(data))
  })

  test('updatePerson saves; refuses duplicates', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data) })
    const store = createAppStore(storage, now)
    expect(store.updatePerson('p2', { name: 'Léonie', color: '#DC2626' })).toBe(true)
    expect(store.getState().data.people[1]).toEqual({ id: 'p2', name: 'Léonie', color: '#DC2626' })
    expect(store.updatePerson('p2', { name: 'Théo', color: '#DC2626' })).toBe(false)
  })

  test('deletePerson cascades attendance and clears fft:me when it was that person', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data), [ME_KEY]: 'p1' })
    const store = createAppStore(storage, now)
    expect(store.deletePerson('p1')).toBe(true)
    expect(store.getState().me).toBeNull()
    expect(storage.getItem(ME_KEY)).toBeNull()
    expect(store.getState().data.attendance).toEqual([{ festivalId: 'f2', personId: 'p2' }])
  })

  test('deletePerson keeps fft:me when it was someone else', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data), [ME_KEY]: 'p2' })
    const store = createAppStore(storage, now)
    store.deletePerson('p1')
    expect(store.getState().me).toBe('p2')
    expect(storage.getItem(ME_KEY)).toBe('p2')
  })

  test('useAppData exposes the people actions', () => {
    const store = createAppStore(new FakeStorage({ [DATA_KEY]: JSON.stringify(data) }), now)
    const { result } = renderHook(() => useAppData(store))
    act(() => {
      result.current.addPerson({ name: 'Sam', color: PERSON_COLORS[3] })
    })
    expect(result.current.data.people.map((p) => p.name)).toEqual(['Théo', 'Léa', 'Sam'])
    act(() => {
      result.current.updatePerson('p2', { name: 'Lou', color: PERSON_COLORS[3] })
      result.current.deletePerson('p1')
    })
    expect(result.current.data.people.map((p) => p.name)).toEqual(['Lou', 'Sam'])
  })
})
