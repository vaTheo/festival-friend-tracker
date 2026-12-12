// Feature 004 (FR-031, research R8): `fft:data` version 2 stamps people and attendance rows with
// `updatedAt` so a later merge can keep the latest save per item; version 1 documents still load.
import { describe, expect, test } from 'vitest'
import type { AppData, Festival } from '@/domain/types'
import type { FestivalFormValues } from '@/domain/schema'
import { createAppStore, DATA_KEY, ME_KEY, storageMessages } from '@/storage/store'
import { FakeStorage } from './fake-storage'

const EPOCH = '1970-01-01T00:00:00.000Z'
const OLD = '2027-05-01T10:00:00.000Z'
const NOW = '2027-06-01T08:00:00.000Z'
const now = () => new Date(NOW)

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
  createdAt: OLD,
  updatedAt: OLD,
})

const values: FestivalFormValues = {
  name: 'Nouveau',
  startDate: '2027-07-01',
  endDate: '2027-07-03',
  startTime: null,
  endTime: null,
  camping: false,
  musicStyle: '',
  volunteering: false,
  eventUrl: null,
  ticketUrl: null,
  notes: '',
}

/** A version 1 document as written by the app before feature 004. */
const v1 = {
  version: 1,
  festivals: [festival('f1'), festival('f2')],
  people: [
    { id: 'p1', name: 'Théo', color: '#2563EB' },
    { id: 'p2', name: 'Léa', color: '#16A34A' },
  ],
  attendance: [{ festivalId: 'f1', personId: 'p1' }],
}

const v2: AppData = {
  version: 2,
  festivals: [festival('f1'), festival('f2')],
  people: [
    { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD },
    { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD },
  ],
  attendance: [{ festivalId: 'f1', personId: 'p1', updatedAt: OLD }],
}

const storeWith = (doc: unknown, me: string | null = 'p1') => {
  const storage = new FakeStorage({ [DATA_KEY]: JSON.stringify(doc), ...(me ? { [ME_KEY]: me } : {}) })
  return { storage, store: createAppStore(storage, now) }
}
const stored = (storage: FakeStorage): AppData => JSON.parse(storage.getItem(DATA_KEY)!)

describe('fft:data version 2', () => {
  // Given no stored document
  // When the store opens
  // Then it holds the empty current document (version 4 since feature 007)
  test('an empty store is version 4', () => {
    const store = createAppStore(new FakeStorage(), now)
    expect(store.getState().data).toEqual({ version: 4, festivals: [], people: [], attendance: [] })
  })

  // Given a valid version 1 document
  // When the store opens
  // Then it reads as the current version with the epoch stamp on every person and row, and storage is untouched
  test('a version 1 document loads as version 4 with epoch stamps, not rewritten on load', () => {
    const { storage, store } = storeWith(v1)
    const raw = storage.getItem(DATA_KEY)
    const { data, error, readOnly } = store.getState()
    expect(error).toBeNull()
    expect(readOnly).toBe(false)
    expect(data.version).toBe(4)
    expect(data.people.map((p) => p.updatedAt)).toEqual([EPOCH, EPOCH])
    expect(data.attendance).toEqual([{ festivalId: 'f1', personId: 'p1', updatedAt: EPOCH }])
    expect(data.festivals).toEqual(v1.festivals)
    expect(storage.getItem(DATA_KEY)).toBe(raw)
    expect([...storage.items.keys()].some((k) => k.startsWith('fft:data:backup-'))).toBe(false)
  })

  // Given a version 1 document
  // When the next action saves ("Je viens" on another festival)
  // Then the stored document is the current version, migrated rows keep the epoch, the new pair gets now
  test('a version 1 document is saved as version 4 by the next action', () => {
    const { storage, store } = storeWith(v1)
    expect(store.toggleAttendance('f2')).toBe(true)
    const saved = stored(storage)
    expect(saved.version).toBe(4)
    expect(saved.people.map((p) => p.updatedAt)).toEqual([EPOCH, EPOCH])
    expect(saved.attendance).toEqual([
      { festivalId: 'f1', personId: 'p1', updatedAt: EPOCH },
      { festivalId: 'f2', personId: 'p1', updatedAt: NOW },
    ])
  })

  // Given a version 1 document with a row whose person is missing (robustness)
  // When the store opens
  // Then the migration keeps the 001 cleaning rule
  test('migration still drops orphan rows', () => {
    const { store } = storeWith({ ...v1, attendance: [...v1.attendance, { festivalId: 'f1', personId: 'gone' }] })
    expect(store.getState().data.attendance).toEqual([{ festivalId: 'f1', personId: 'p1', updatedAt: EPOCH }])
  })

  // Given a version 2 document where a person has no updatedAt
  // When the store opens
  // Then it is unreadable (backed up, empty), like any invalid document
  test('a version 2 document without stamps is unreadable', () => {
    const broken = { ...v2, people: [{ id: 'p1', name: 'Théo', color: '#2563EB' }] }
    const { storage, store } = storeWith(broken)
    expect(store.getState().error).toBe(storageMessages.unreadable)
    expect(store.getState().data.people).toEqual([])
    expect(storage.getItem(`fft:data:backup-${NOW}`)).toBe(JSON.stringify(broken))
  })

  // Given a version 1 document that fails validation (end date before start date)
  // When the store opens and an action saves
  // Then the raw value is kept under fft:data:backup-<ISO>, never overwritten, and the store starts empty
  test('an invalid version 1 document is backed up, not overwritten', () => {
    const broken = { ...v1, festivals: [{ ...festival('f1'), endDate: '2027-01-01' }] }
    const { storage, store } = storeWith(broken)
    const backup = `fft:data:backup-${NOW}`
    expect(store.getState().error).toBe(storageMessages.unreadable)
    expect(store.getState().data.festivals).toEqual([])
    expect(storage.getItem(backup)).toBe(JSON.stringify(broken))
    expect(store.addFestival(values)).not.toBeNull()
    expect(storage.getItem(backup)).toBe(JSON.stringify(broken))
    expect(stored(storage).festivals).toHaveLength(1)
  })

  // Given a version 5 document (newer than this app, feature 007)
  // When the store opens and an action runs
  // Then it is read-only with the newer-version message and storage is never written
  test('a version 5 document is read-only', () => {
    const doc = { ...v2, version: 5 }
    const { storage, store } = storeWith(doc)
    expect(store.getState().readOnly).toBe(true)
    expect(store.getState().error).toBe(storageMessages.newerVersion)
    expect(store.toggleAttendance('f2')).toBe(false)
    expect(storage.getItem(DATA_KEY)).toBe(JSON.stringify(doc))
  })

  // Given a version 2 document
  // When a person is added or renamed
  // Then that person's updatedAt is now and the others keep theirs
  test('addPerson and updatePerson stamp the person', () => {
    const { storage, store } = storeWith(v2)
    const id = store.addPerson({ name: 'Sam', color: '#DC2626' })
    expect(id).not.toBeNull()
    expect(stored(storage).people.find((p) => p.id === id)?.updatedAt).toBe(NOW)
    expect(store.updatePerson('p2', { name: 'Léa B', color: '#16A34A' })).toBe(true)
    const people = stored(storage).people
    expect(people.find((p) => p.id === 'p2')).toEqual({ id: 'p2', name: 'Léa B', color: '#16A34A', updatedAt: NOW })
    expect(people.find((p) => p.id === 'p1')?.updatedAt).toBe(OLD)
  })

  // Given a version 2 document
  // When "Je viens" and markComing create pairs
  // Then each new pair carries now, the existing pair keeps its stamp
  test('toggleAttendance and markComing stamp new pairs', () => {
    const { storage, store } = storeWith(v2)
    expect(store.toggleAttendance('f2')).toBe(true)
    expect(store.markComing('f2', 'p2')).toBe(true)
    expect(stored(storage).attendance).toEqual([
      { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
      { festivalId: 'f2', personId: 'p1', updatedAt: NOW },
      { festivalId: 'f2', personId: 'p2', updatedAt: NOW },
    ])
  })

  // Given a festival where Théo is coming since OLD
  // When "Qui vient" saves Théo and Léa
  // Then Théo's pair keeps OLD and Léa's new pair gets now
  test('setAttendees stamps new pairs and keeps the stamp of a pair that stays', () => {
    const { storage, store } = storeWith(v2)
    expect(store.setAttendees('f1', ['p1', 'p2'])).toBe(true)
    expect(stored(storage).attendance).toEqual([
      { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
      { festivalId: 'f1', personId: 'p2', updatedAt: NOW },
    ])
  })

  // Given a version 2 document
  // When a festival is added with attendees, edited, then moved
  // Then each action stamps Festival.updatedAt with now, and the new pairs too
  test('festival actions still stamp Festival.updatedAt', () => {
    const { storage, store } = storeWith(v2)
    const id = store.addFestival(values, ['p2'])!
    const added = stored(storage)
    expect(added.festivals.find((f) => f.id === id)).toMatchObject({ createdAt: NOW, updatedAt: NOW })
    expect(added.attendance).toContainEqual({ festivalId: id, personId: 'p2', updatedAt: NOW })
    expect(store.updateFestival('f1', { ...values, name: 'f1 bis' })).toBe(true)
    expect(stored(storage).festivals.find((f) => f.id === 'f1')).toMatchObject({ createdAt: OLD, updatedAt: NOW })
    expect(store.moveFestivalDates('f2', '2027-08-01', '2027-08-02')).toBe(true)
    expect(stored(storage).festivals.find((f) => f.id === 'f2')?.updatedAt).toBe(NOW)
  })
})

// Feature 006 (R14, contracts/storage.md): version 3 adds the optional `Festival.scene`; a version 2
// document has no scene anywhere (all Automatique) and is read as is, written as the current version
// (4 since feature 007) on the next save.
describe('fft:data version 3', () => {
  // Given a valid version 2 document
  // When the store opens
  // Then it reads as version 4, every festival unchanged and without scene, and storage is untouched
  test('a version 2 document loads as version 4, not rewritten on load', () => {
    const { storage, store } = storeWith(v2)
    const raw = storage.getItem(DATA_KEY)
    const { data, error, readOnly } = store.getState()
    expect(error).toBeNull()
    expect(readOnly).toBe(false)
    expect(data).toEqual({ ...v2, version: 4 })
    expect(data.festivals.every((f) => !('scene' in f))).toBe(true)
    expect(storage.getItem(DATA_KEY)).toBe(raw)
    expect([...storage.items.keys()].some((k) => k.startsWith('fft:data:backup-'))).toBe(false)
  })

  // Given a version 2 document
  // When the next action saves
  // Then the stored document is version 4 and the untouched festivals are kept as they were
  test('a version 2 document is saved as version 4 by the next action', () => {
    const { storage, store } = storeWith(v2)
    expect(store.toggleAttendance('f2')).toBe(true)
    const saved = stored(storage)
    expect(saved.version).toBe(4)
    expect(saved.festivals).toEqual(v2.festivals)
  })

  // Given a version 3 document with a scene on one festival and an unknown scene on another
  // When the store opens and an action saves
  // Then the known scene is kept, the unknown one reads as absent, nothing is backed up
  test('scene kept, unknown scene read as absent, no backup', () => {
    const doc = { ...v2, version: 3, festivals: [{ ...festival('f1'), scene: 'swim' }, { ...festival('f2'), scene: 'volcano' }] }
    const { storage, store } = storeWith(doc)
    expect(store.getState().error).toBeNull()
    expect(store.getState().readOnly).toBe(false)
    expect(store.getState().data.festivals).toEqual([{ ...festival('f1'), scene: 'swim' }, festival('f2')])
    expect([...storage.items.keys()].some((k) => k.startsWith('fft:data:backup-'))).toBe(false)
    expect(store.toggleAttendance('f2')).toBe(true)
    expect(stored(storage).festivals).toEqual([{ ...festival('f1'), scene: 'swim' }, festival('f2')])
  })

  // Given a festival with a scene
  // When its dates move or an edit carries the scene
  // Then the scene is kept; an edit with `scene: undefined` (Automatique) saves no scene key
  test('festival writers keep a scene and never store an explicit undefined', () => {
    const doc = { ...v2, version: 3, festivals: [{ ...festival('f1'), scene: 'camp' }, festival('f2')] }
    const { storage, store } = storeWith(doc)
    expect(store.moveFestivalDates('f1', '2027-08-01', '2027-08-02')).toBe(true)
    expect(stored(storage).festivals[0].scene).toBe('camp')
    expect(store.updateFestival('f2', { ...values, scene: 'parade' })).toBe(true)
    expect(stored(storage).festivals[1].scene).toBe('parade')
    expect(store.updateFestival('f2', { ...values, scene: undefined })).toBe(true)
    expect(store.getState().data.festivals[1]).not.toHaveProperty('scene')
    const id = store.addFestival({ ...values, scene: undefined })!
    expect(store.getState().data.festivals.find((f) => f.id === id)).not.toHaveProperty('scene')
  })

  // Given a festival saved as Automatique through a writer that passed `scene: undefined`
  // When the store reloads what it wrote
  // Then the festival keeps its object (sameRecord sees the same keys) and nothing is queued again
  test('an Automatique save keeps structural sharing on reload', () => {
    const { store } = storeWith(v2)
    const id = store.addFestival({ ...values, scene: undefined })!
    const before = store.getState().data.festivals.find((f) => f.id === id)
    store.reload()
    expect(store.getState().data.festivals.find((f) => f.id === id)).toBe(before)
  })
})
