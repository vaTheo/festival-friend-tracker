import { act, renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { COLOR_NAMES, PERSON_COLORS } from '@/domain/palette'
import { freeColor, personFormDefaults } from '@/domain/people'
import type { AppData, Festival, Person } from '@/domain/types'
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
  attendance: [
    { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
    { festivalId: 'f2', personId: 'p1', updatedAt: OLD },
    { festivalId: 'f2', personId: 'p2', updatedAt: OLD },
  ],
}

const NOW = '2027-06-01T08:00:00.000Z'
const now = () => new Date(NOW)

describe('palette', () => {
  // 009 FR-014: the 12 of 007 first (their order is the swatch and "Haut" row order), then the 8 of D90,
  // then Chartreuse (added after 009).
  test('21 distinct #RRGGBB colours', () => {
    expect(PERSON_COLORS).toHaveLength(21)
    expect(new Set(PERSON_COLORS.map((c) => c.toUpperCase())).size).toBe(21)
    for (const c of PERSON_COLORS) expect(c).toMatch(/^#[0-9A-F]{6}$/)
  })

  test('the 21 French names, in order, one per colour', () => {
    expect(PERSON_COLORS.map((c) => COLOR_NAMES[c])).toEqual([
      'Rouge',
      'Orange',
      'Moutarde',
      'Vert pomme',
      'Vert',
      'Turquoise',
      'Cyan',
      'Bleu',
      'Violet',
      'Rose',
      'Marron',
      'Ardoise',
      'Jaune',
      'Corail',
      'Fuchsia',
      'Indigo',
      'Bleu ciel',
      'Menthe',
      'Lime',
      'Noir',
      'Chartreuse',
    ])
    expect(Object.keys(COLOR_NAMES)).toHaveLength(21)
  })

  // The 12 colours of 007 are stored on people today: a nudge moves a new colour, never one of these.
  test('the 12 colours of 007 are unchanged', () => {
    expect(PERSON_COLORS.slice(0, 12)).toEqual([
      '#DC2626',
      '#EA580C',
      '#CA8A04',
      '#65A30D',
      '#16A34A',
      '#0D9488',
      '#0891B2',
      '#2563EB',
      '#7C3AED',
      '#DB2777',
      '#92400E',
      '#475569',
    ])
  })
})

describe('addPerson (pure)', () => {
  test('appends the person with a trimmed name', () => {
    const next = addPerson(data, { name: '  Sam ', color: '#DC2626' }, { id: 'p3', now: NOW })
    expect(next.people.at(-1)).toEqual({ id: 'p3', name: 'Sam', color: '#DC2626', updatedAt: NOW })
    expect(data.people).toHaveLength(2)
  })

  test('refuses a duplicate name, ignoring case and spaces', () => {
    expect(() => addPerson(data, { name: ' théo ', color: '#DC2626' }, { id: 'p3', now: NOW })).toThrow('Ce nom existe déjà')
  })

  test('refuses a colour outside the palette', () => {
    expect(() => addPerson(data, { name: 'Sam', color: '#123456' }, { id: 'p3', now: NOW })).toThrow()
  })
})

describe('updatePerson (pure)', () => {
  test('renames and recolours in place', () => {
    const next = updatePerson(data, 'p1', { name: 'Théodore', color: '#DC2626' }, NOW)
    expect(next.people[0]).toEqual({ id: 'p1', name: 'Théodore', color: '#DC2626', updatedAt: NOW })
    expect(next.attendance).toEqual(data.attendance)
  })

  test('a person may keep their own name', () => {
    expect(updatePerson(data, 'p1', { name: 'THÉO', color: '#2563EB' }, NOW).people[0].name).toBe('THÉO')
  })

  test("refuses another person's name", () => {
    expect(() => updatePerson(data, 'p1', { name: 'léa', color: '#2563EB' }, NOW)).toThrow('Ce nom existe déjà')
  })
})

describe('deletePerson (pure)', () => {
  test('removes the person and all their attendance', () => {
    const next = deletePerson(data, 'p1')
    expect(next.people.map((p) => p.id)).toEqual(['p2'])
    expect(next.attendance).toEqual([{ festivalId: 'f2', personId: 'p2', updatedAt: OLD }])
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
    expect(loadState(storage, now).data.people.at(-1)).toEqual({ id, name: 'Sam', color: PERSON_COLORS[0], updatedAt: NOW })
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
    expect(store.getState().data.people[1]).toEqual({ id: 'p2', name: 'Léonie', color: '#DC2626', updatedAt: NOW })
    expect(store.updatePerson('p2', { name: 'Théo', color: '#DC2626' })).toBe(false)
  })

  test('deletePerson cascades attendance and clears fft:me when it was that person', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(data), [ME_KEY]: 'p1' })
    const store = createAppStore(storage, now)
    expect(store.deletePerson('p1')).toBe(true)
    expect(store.getState().me).toBeNull()
    expect(storage.getItem(ME_KEY)).toBeNull()
    expect(store.getState().data.attendance).toEqual([{ festivalId: 'f2', personId: 'p2', updatedAt: OLD }])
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

describe('freeColor (009 FR-005)', () => {
  const using = (...colors: string[]) => colors.map((color) => ({ color }))

  test('the first colour nobody uses, in palette order', () => {
    expect(freeColor([])).toBe(PERSON_COLORS[0])
    expect(freeColor(using('#DC2626', '#ea580c'))).toBe(PERSON_COLORS[2])
  })

  test('reaches the 21st colour, then wraps to the first when all 21 are used', () => {
    expect(freeColor(using(...PERSON_COLORS.slice(0, 20)))).toBe(PERSON_COLORS[20])
    expect(freeColor(using(...PERSON_COLORS))).toBe(PERSON_COLORS[0])
  })
})

describe('personFormDefaults (009 FR-005)', () => {
  const lea: Person = { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD }

  test('editing: name and colour of the person, whatever the outfit', () => {
    expect(personFormDefaults([], lea)).toEqual({ name: 'Léa', color: '#16A34A' })
    const bare: Person = { ...lea, color: '#f32451', outfit: { shirt: 'bare', item: 'none' } }
    expect(personFormDefaults([], bare)).toEqual({
      name: 'Léa',
      color: '#F32451',
    })
  })

  test('a colour outside the palette selects no swatch', () => {
    expect(personFormDefaults([], { ...lea, color: '#123456' }).color).toBe('')
  })

  test('adding: empty name and the first free colour', () => {
    expect(personFormDefaults([lea])).toEqual({ name: '', color: PERSON_COLORS[0] })
  })
})
