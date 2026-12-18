import { act, renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import type { AppData, Festival } from '@/domain/types'
import type { FestivalFormValues } from '@/domain/schema'
import { addFestival, emptyData } from '@/domain/edits'
import { useAppData } from '@/features/shell/use-app-data'
import { BACKUP_PREFIX, DATA_KEY, ME_KEY, storageMessages, type StorageLike } from '@/storage/keys'
import { loadState } from '@/storage/read'
import { createAppStore } from '@/storage/store'
import { FakeStorage } from './fake-storage'

/** Stamp of every person and row already stored (`fft:data` version 2, kept in 3). */
const OLD = '2027-05-01T10:00:00.000Z'

const festival: Festival = {
  id: 'f1',
  name: 'Hellfest',
  startDate: '2027-06-18',
  endDate: '2027-06-21',
  startTime: '14:00',
  endTime: null,
  camping: true,
  musicStyle: 'Metal',
  volunteering: false,
  eventUrl: 'https://hellfest.fr',
  ticketUrl: null,
  notes: '',
  createdAt: '2026-11-27T10:00:00.000Z',
  updatedAt: '2026-11-27T10:00:00.000Z',
}

const sample: AppData = {
  version: 4,
  festivals: [festival],
  people: [{ id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD }],
  attendance: [{ festivalId: 'f1', personId: 'p1', updatedAt: OLD }],
}

const NOW = '2027-06-01T08:00:00.000Z'
const now = () => new Date(NOW)

describe('loadState', () => {
  test('missing key gives the empty document, no error', () => {
    const state = loadState(new FakeStorage(), now)
    expect(state.data).toEqual({ version: 4, festivals: [], people: [], attendance: [] })
    expect(state.data).toEqual(emptyData())
    expect(state.me).toBeNull()
    expect(state.error).toBeNull()
    expect(state.readOnly).toBe(false)
  })

  test('round trip: what is saved is loaded back', () => {
    const storage = new FakeStorage()
    const store = createAppStore(storage, now)
    store.update(() => sample)
    store.setMe('p1')
    const state = loadState(storage, now)
    expect(state.data).toEqual(sample)
    expect(state.me).toBe('p1')
    expect(JSON.parse(storage.getItem(DATA_KEY)!)).toEqual(sample)
  })

  test('invalid JSON: raw value kept under a backup key, empty data, error flag', () => {
    const storage = new FakeStorage({ [DATA_KEY]: '{not json' })
    const state = loadState(storage, now)
    expect(state.data).toEqual(emptyData())
    expect(state.error).toBe(storageMessages.unreadable)
    expect(storageMessages.unreadable).toBe('Données illisibles, le calendrier repart de zéro')
    expect(storage.getItem(`${BACKUP_PREFIX}2027-06-01T08:00:00.000Z`)).toBe('{not json')
  })

  test('a document that fails validation is backed up the same way', () => {
    const raw = JSON.stringify({ ...sample, festivals: [{ ...festival, endDate: '2027-01-01' }] })
    const storage = new FakeStorage({ [DATA_KEY]: raw })
    const state = loadState(storage, now)
    expect(state.data).toEqual(emptyData())
    expect(state.error).toBe(storageMessages.unreadable)
    expect(storage.getItem(`${BACKUP_PREFIX}2027-06-01T08:00:00.000Z`)).toBe(raw)
  })

  test('unknown fields are dropped', () => {
    const raw = JSON.stringify({ ...sample, extra: 1, festivals: [{ ...festival, extra: 2 }] })
    expect(loadState(new FakeStorage({ [DATA_KEY]: raw }), now).data).toEqual(sample)
  })

  // Feature 006 (R14): a chosen scene is stored and read back; an unknown one reads as Automatique.
  test('round trip keeps a chosen scene', () => {
    const storage = new FakeStorage()
    const withScene: AppData = { ...sample, festivals: [{ ...festival, scene: 'parade' }] }
    createAppStore(storage, now).update(() => withScene)
    expect(JSON.parse(storage.getItem(DATA_KEY)!).festivals[0].scene).toBe('parade')
    expect(loadState(storage, now).data).toEqual(withScene)
  })

  test('an unknown scene key reads as absent, without backup or read-only', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify({ ...sample, festivals: [{ ...festival, scene: 'volcano' }] }) })
    const state = loadState(storage, now)
    expect(state.data).toEqual(sample)
    expect(state.data.festivals[0]).not.toHaveProperty('scene')
    expect(state.error).toBeNull()
    expect(state.readOnly).toBe(false)
    expect([...storage.items.keys()].some((k) => k.startsWith(BACKUP_PREFIX))).toBe(false)
  })

  test('orphan and duplicate attendance rows are dropped', () => {
    const raw = JSON.stringify({
      ...sample,
      attendance: [
        { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
        { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
        { festivalId: 'gone', personId: 'p1', updatedAt: OLD },
        { festivalId: 'f1', personId: 'gone', updatedAt: OLD },
      ],
    })
    const state = loadState(new FakeStorage({ [DATA_KEY]: raw }), now)
    expect(state.data.attendance).toEqual([{ festivalId: 'f1', personId: 'p1', updatedAt: OLD }])
    expect(state.error).toBeNull()
  })

  test('a higher version opens read-only with a message and never overwrites', () => {
    const raw = JSON.stringify({ ...sample, version: 5 })
    const storage = new FakeStorage({ [DATA_KEY]: raw })
    const store = createAppStore(storage, now)
    expect(store.getState().readOnly).toBe(true)
    expect(store.getState().error).toBe(storageMessages.newerVersion)
    store.update((d) => ({ ...d, festivals: [] }))
    expect(storage.getItem(DATA_KEY)).toBe(raw)
    expect(store.getState().data.festivals).toHaveLength(1)
  })

  test('fft:me is cleared when the person is missing', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample), [ME_KEY]: 'ghost' })
    const state = loadState(storage, now)
    expect(state.me).toBeNull()
    expect(storage.getItem(ME_KEY)).toBeNull()
  })

  test('unreadable storage opens empty with the storage message', () => {
    const blocked: StorageLike = {
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError')
      },
      setItem: () => {
        throw new DOMException('blocked', 'SecurityError')
      },
      removeItem: () => {},
      key: () => null,
      length: 0,
    }
    const state = loadState(blocked, now)
    expect(state.data).toEqual(emptyData())
    expect(state.error).toBe(storageMessages.unavailable)
    expect(state.readOnly).toBe(true)
  })

  test('a failed read is read-only, so data that exists is never overwritten', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample) })
    const realGet = storage.getItem.bind(storage)
    let failReads = true
    storage.getItem = (key: string) => {
      if (failReads) throw new DOMException('blocked', 'SecurityError')
      return realGet(key)
    }
    const store = createAppStore(storage, now)
    failReads = false
    store.update(() => emptyData())
    expect(JSON.parse(storage.getItem(DATA_KEY)!)).toEqual(sample)
  })
})

describe('createAppStore', () => {
  test('write failure: error message and the change is rolled back', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample) })
    const store = createAppStore(storage, now)
    storage.failWrites = true
    store.update((d) => ({ ...d, festivals: [] }))
    expect(store.getState().data).toEqual(sample)
    expect(store.getState().error).toBe(storageMessages.unavailable)
    expect(storageMessages.unavailable).toBe(
      "Impossible d'enregistrer : le stockage du navigateur est indisponible",
    )
    expect(JSON.parse(storage.getItem(DATA_KEY)!)).toEqual(sample)
  })

  test('a later successful write clears the write error', () => {
    const storage = new FakeStorage()
    const store = createAppStore(storage, now)
    storage.failWrites = true
    store.update(() => sample)
    storage.failWrites = false
    store.update(() => sample)
    expect(store.getState().error).toBeNull()
    expect(store.getState().data).toEqual(sample)
  })

  test('setMe stores the identity; a failed write keeps the previous one', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample) })
    const store = createAppStore(storage, now)
    store.setMe('p1')
    expect(storage.getItem(ME_KEY)).toBe('p1')
    storage.failWrites = true
    store.setMe(null)
    expect(store.getState().me).toBe('p1')
    expect(store.getState().error).toBe(storageMessages.unavailable)
  })

  test('identity is cleared when an update removes that person', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample), [ME_KEY]: 'p1' })
    const store = createAppStore(storage, now)
    store.update((d) => ({ ...d, people: [], attendance: [] }))
    expect(store.getState().me).toBeNull()
    expect(storage.getItem(ME_KEY)).toBeNull()
  })

  test('notifies subscribers and dismisses errors', () => {
    const store = createAppStore(new FakeStorage({ [DATA_KEY]: '???' }), now)
    let calls = 0
    store.subscribe(() => calls++)
    store.dismissError()
    expect(store.getState().error).toBeNull()
    expect(calls).toBe(1)
  })
})

describe('useAppData', () => {
  test('exposes state and actions and re-renders on change', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample) })
    const store = createAppStore(storage, now)
    const { result } = renderHook(() => useAppData(store))
    expect(result.current.data.people[0].name).toBe('Théo')
    expect(result.current.me).toBeNull()
    act(() => result.current.setMe('p1'))
    expect(result.current.me).toBe('p1')
  })

  test('defaults to window.localStorage', () => {
    localStorage.setItem(DATA_KEY, JSON.stringify(sample))
    const { result } = renderHook(() => useAppData(createAppStore()))
    expect(result.current.data).toEqual(sample)
  })
})

const formValues: FestivalFormValues = {
  name: 'Jazz à Vienne',
  startDate: '2027-07-10',
  endDate: '2027-07-12',
  startTime: '20:00',
  endTime: null,
  camping: false,
  musicStyle: 'Jazz',
  volunteering: true,
  eventUrl: 'https://jazzavienne.com',
  ticketUrl: null,
  notes: '',
}

describe('addFestival (pure)', () => {
  const stamp = '2027-06-01T08:00:00.000Z'

  test('appends the festival with id and timestamps, keeping existing data', () => {
    const next = addFestival(sample, formValues, { id: 'f2', now: stamp })
    expect(next.festivals).toHaveLength(2)
    expect(next.festivals[0]).toBe(festival)
    expect(next.festivals[1]).toEqual({ ...formValues, id: 'f2', createdAt: stamp, updatedAt: stamp })
    expect(next.attendance).toEqual(sample.attendance)
    expect(sample.festivals).toHaveLength(1) // input untouched
  })

})

describe('store.addFestival', () => {
  // Given an identity is chosen
  // When a festival is added
  // Then nobody is marked implicitly: the form's pre-ticked "Qui vient" saves attendance (002 T014)
  test('saves with a generated id, returns the id, and marks nobody as coming', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample), [ME_KEY]: 'p1' })
    const store = createAppStore(storage, now)
    const id = store.addFestival(formValues)
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    const saved = JSON.parse(storage.getItem(DATA_KEY)!)
    expect(saved.festivals[1]).toMatchObject({
      ...formValues,
      id,
      createdAt: '2027-06-01T08:00:00.000Z',
      updatedAt: '2027-06-01T08:00:00.000Z',
    })
    expect(saved.attendance).toEqual(sample.attendance)
    // The saved document passes validation on the next load.
    expect(loadState(storage, now).data.festivals).toHaveLength(2)
  })

  test('returns null and saves nothing when the write fails or the store is read-only', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample) })
    const store = createAppStore(storage, now)
    storage.failWrites = true
    expect(store.addFestival(formValues)).toBeNull()
    expect(store.getState().data).toEqual(sample)

    const newer = new FakeStorage({ [DATA_KEY]: JSON.stringify({ ...sample, version: 5 }) })
    expect(createAppStore(newer, now).addFestival(formValues)).toBeNull()
  })

  test('useAppData exposes addFestival', () => {
    const store = createAppStore(new FakeStorage(), now)
    const { result } = renderHook(() => useAppData(store))
    act(() => {
      result.current.addFestival(formValues)
    })
    expect(result.current.data.festivals.map((f) => f.name)).toEqual(['Jazz à Vienne'])
    expect(result.current.data.attendance).toEqual([])
  })
})

describe('store.addFestival with participants (002 T014 fix)', () => {
  const lea = { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD }
  const withLea: AppData = { ...sample, people: [...sample.people, lea] }

  // Given Théo and Léa in the list
  // When a festival is added with both ticked
  // Then one write saves the festival and its attendance together
  test('saves the festival and its participants in one write', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(withLea) })
    const store = createAppStore(storage, now)
    let writes = 0
    const setItem = storage.setItem.bind(storage)
    storage.setItem = (key, value) => {
      if (key === DATA_KEY) writes++
      setItem(key, value)
    }
    const id = store.addFestival(formValues, ['p1', 'p2', 'ghost'])!
    expect(writes).toBe(1)
    const saved = JSON.parse(storage.getItem(DATA_KEY)!) as AppData
    expect(saved.festivals.map((f) => f.id)).toEqual(['f1', id])
    expect(saved.attendance.filter((a) => a.festivalId === id).map((a) => a.personId)).toEqual(['p1', 'p2'])
  })

  // Given the browser storage refuses writes
  // When the user presses "Enregistrer" twice with participants
  // Then nothing is saved, and once writes work again only one festival exists
  test('a failed write saves nothing, so a retry cannot duplicate the festival', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(withLea) })
    const store = createAppStore(storage, now)
    storage.failWrites = true
    expect(store.addFestival(formValues, ['p1', 'p2'])).toBeNull()
    expect(store.addFestival(formValues, ['p1', 'p2'])).toBeNull()
    expect(store.getState().data).toEqual(withLea)
    expect(JSON.parse(storage.getItem(DATA_KEY)!)).toEqual(withLea)

    storage.failWrites = false
    const id = store.addFestival(formValues, ['p2'])
    expect(id).not.toBeNull()
    const saved = JSON.parse(storage.getItem(DATA_KEY)!) as AppData
    expect(saved.festivals).toHaveLength(2)
    expect(saved.attendance).toEqual([...withLea.attendance, { festivalId: id, personId: 'p2', updatedAt: NOW }])
  })
})

describe('final review fixes', () => {
  const lea = { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD }
  const otherTabWrites = (storage: FakeStorage, data: AppData) => storage.items.set(DATA_KEY, JSON.stringify(data))

  test('read-only: the message stays visible, even after dismissing it or a refused change', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify({ ...sample, version: 5 }) })
    const store = createAppStore(storage, now)
    store.dismissError()
    expect(store.getState().error).toBe(storageMessages.newerVersion)
    expect(store.deletePerson('p1')).toBe(false)
    expect(store.getState().error).toBe(storageMessages.newerVersion)
  })

  test('a write never discards data another tab saved since this tab loaded', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample) })
    const store = createAppStore(storage, now)
    otherTabWrites(storage, { ...sample, people: [...sample.people, lea] })
    expect(store.addFestival(formValues)).not.toBeNull()
    const saved = JSON.parse(storage.getItem(DATA_KEY)!) as AppData
    expect(saved.people.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(saved.festivals).toHaveLength(2)
    expect(store.getState().data).toEqual(saved)
  })

  test('a write refused when another tab left newer-version data behind', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample) })
    const store = createAppStore(storage, now)
    const newer = JSON.stringify({ ...sample, version: 5 })
    storage.items.set(DATA_KEY, newer)
    expect(store.deleteFestival('f1')).toBe(false)
    expect(storage.getItem(DATA_KEY)).toBe(newer)
    expect(store.getState().readOnly).toBe(true)
    expect(store.getState().error).toBe(storageMessages.newerVersion)
  })

  test('a storage event from another tab reloads the state', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample) })
    const store = createAppStore(storage, now)
    let calls = 0
    store.subscribe(() => calls++)
    otherTabWrites(storage, { ...sample, people: [...sample.people, lea] })
    storage.items.set(ME_KEY, 'p2')
    window.dispatchEvent(new StorageEvent('storage', { key: DATA_KEY }))
    expect(store.getState().data.people.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(store.getState().me).toBe('p2')
    expect(calls).toBeGreaterThan(0)
  })

  test('setMe refuses an unknown person and does not write in read-only mode', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(sample) })
    const store = createAppStore(storage, now)
    expect(store.setMe('nobody')).toBe(false)
    expect(storage.getItem(ME_KEY)).toBeNull()
    expect(store.getState().me).toBeNull()

    const newer = new FakeStorage({ [DATA_KEY]: JSON.stringify({ ...sample, version: 5 }) })
    const readOnly = createAppStore(newer, now)
    expect(readOnly.setMe('p1')).toBe(false)
    expect(newer.getItem(ME_KEY)).toBeNull()
    expect(readOnly.getState().me).toBeNull()
  })

  test('markComing is idempotent', () => {
    const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify({ ...sample, people: [...sample.people, lea] }) })
    const store = createAppStore(storage, now)
    expect(store.markComing('f1', 'p1')).toBe(true)
    expect(store.markComing('f1', 'p2')).toBe(true)
    expect(store.markComing('f1', 'p2')).toBe(true)
    expect(store.getState().data.attendance).toEqual([
      { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
      { festivalId: 'f1', personId: 'p2', updatedAt: NOW },
    ])
    expect(store.markComing('missing', 'p2')).toBe(false)
  })
})
