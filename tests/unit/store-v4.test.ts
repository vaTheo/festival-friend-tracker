// Feature 007 (data-model.md "Versioning", contracts/storage.md, research R2-R5): `fft:data` version 4
// adds the optional `Person.outfit`. Versions 2 and 3 read as is, nothing is rewritten on load, and
// writers keep the outfit (and whatever a newer app put in it).
import { describe, expect, test } from 'vitest'
import { NO_OUTFIT } from '@/domain/outfit'
import type { AppData, Festival } from '@/domain/types'
import { createAppStore, DATA_KEY, ME_KEY, setOutfit, storageMessages, updatePerson } from '@/storage/store'
import { defaultSyncState } from '@/sync/schema'
import type { SyncState } from '@/sync/types'
import { FakeStorage } from './fake-storage'

const SYNC_KEY = 'fft:sync'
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

const theo = { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD }
const lea = { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD }

/** A version 3 document as written by feature 006: no outfit anywhere. */
const v3: AppData = {
  version: 3,
  festivals: [festival('f1'), { ...festival('f2'), scene: 'camp' }],
  people: [theo, lea],
  attendance: [{ festivalId: 'f1', personId: 'p1', updatedAt: OLD }],
}

const dressed: AppData = {
  ...v3,
  version: 4,
  people: [{ ...theo, outfit: { shirt: 'bare', item: 'elf-hat' } }, lea],
}

const joined: SyncState = { ...defaultSyncState(), joined: true, token: 'b'.repeat(64), cursor: '2027-06-01T07:00:00.000000Z' }

const storeWith = (doc: unknown, options: { sync?: SyncState } = {}) => {
  const storage = new FakeStorage({
    [DATA_KEY]: JSON.stringify(doc),
    [ME_KEY]: 'p1',
    ...(options.sync ? { [SYNC_KEY]: JSON.stringify(options.sync) } : {}),
  })
  return { storage, store: createAppStore(storage, now, { sync: options.sync !== undefined }) }
}
const stored = (storage: FakeStorage): AppData => JSON.parse(storage.getItem(DATA_KEY)!)
const queued = (storage: FakeStorage): SyncState['queue'] => JSON.parse(storage.getItem(SYNC_KEY)!).queue
const hasBackup = (storage: FakeStorage) => [...storage.items.keys()].some((k) => k.startsWith('fft:data:backup-'))

describe('fft:data version 4', () => {
  test('an empty store is version 4', () => {
    expect(createAppStore(new FakeStorage(), now).getState().data).toEqual({
      version: 4,
      festivals: [],
      people: [],
      attendance: [],
    })
  })

  // Given a version 2 or 3 document (no outfit anywhere)
  // When the store opens
  // Then it reads as version 4, every person plain, storage untouched, no backup (SC-007)
  test.each([[2], [3]])('a version %i document loads as version 4, not rewritten on load', (version) => {
    const { storage, store } = storeWith({ ...v3, version })
    const raw = storage.getItem(DATA_KEY)
    const { data, error, readOnly } = store.getState()
    expect(error).toBeNull()
    expect(readOnly).toBe(false)
    expect(data).toEqual({ ...v3, version: 4 })
    expect(data.people.every((p) => !('outfit' in p))).toBe(true)
    expect(storage.getItem(DATA_KEY)).toBe(raw)
    expect(hasBackup(storage)).toBe(false)
  })

  test('a version 3 document is saved as version 4 by the next action, without outfit keys', () => {
    const { storage, store } = storeWith(v3)
    expect(store.toggleAttendance('f2')).toBe(true)
    const saved = stored(storage)
    expect(saved.version).toBe(4)
    expect(saved.people).toEqual(v3.people)
    expect(saved.festivals).toEqual(v3.festivals)
  })

  // Given a version 5 document (newer than this app)
  // When the store opens and an outfit is saved
  // Then it is read-only with the newer-version message, outfits still shown, storage never written
  test('a version 5 document is read-only and still shows outfits', () => {
    const doc = { ...dressed, version: 5 }
    const { storage, store } = storeWith(doc)
    expect(store.getState().readOnly).toBe(true)
    expect(store.getState().error).toBe(storageMessages.newerVersion)
    expect(store.getState().data.people[0].outfit).toEqual({ shirt: 'bare', item: 'elf-hat' })
    expect(store.setOutfit('p1', { shirt: 'own', item: 'chai' })).toBe(false)
    expect(storage.getItem(DATA_KEY)).toBe(JSON.stringify(doc))
  })

  test('a version 4 document with outfits loads as stored', () => {
    const { store } = storeWith(dressed)
    expect(store.getState().data).toEqual(dressed)
  })
})

describe('setOutfit', () => {
  // Given a person without outfit
  // When an outfit is saved for them
  // Then it is stored with both keys, the person is stamped now, the others keep their objects
  test('stores the outfit and stamps the person', () => {
    const next = setOutfit(v3, 'p2', { shirt: '#DC2626', item: 'poi' }, NOW)
    expect(next.people[1]).toEqual({ ...lea, outfit: { shirt: '#DC2626', item: 'poi' }, updatedAt: NOW })
    expect(next.people[0]).toBe(v3.people[0])
    expect(next.festivals).toBe(v3.festivals)
  })

  // Choosing the plain look counts as choosing (FR-021): it ends the invitation.
  test('stores the plain look for a person without outfit', () => {
    const next = setOutfit(v3, 'p1', NO_OUTFIT, NOW)
    expect(next.people[0]).toEqual({ ...theo, outfit: { shirt: 'own', item: 'none' }, updatedAt: NOW })
  })

  test('an outfit equal to the stored one, or an unknown person, leaves the document unchanged', () => {
    expect(setOutfit(dressed, 'p1', { item: 'elf-hat', shirt: 'bare' }, NOW)).toBe(dressed)
    expect(setOutfit(dressed, 'nobody', { shirt: 'own', item: 'chai' }, NOW)).toBe(dressed)
  })

  // Given a stored outfit with an unknown item and an extra key from a newer app
  // When only the shirt changes (the picker carries untouched values through)
  // Then the unknown item and the extra key are stored unchanged
  test('carries unknown values through', () => {
    const doc = { ...v3, people: [{ ...theo, outfit: { shirt: 'own', item: 'jetpack', feet: 'boots' } }, lea] }
    const next = setOutfit(doc, 'p1', { shirt: 'bare', item: 'jetpack', feet: 'boots' }, NOW)
    expect(next.people[0].outfit).toEqual({ shirt: 'bare', item: 'jetpack', feet: 'boots' })
  })

  test('the store saves it and returns true; an unknown person returns false and writes nothing', () => {
    const { storage, store } = storeWith(v3)
    expect(store.setOutfit('p1', { shirt: 'own', item: 'wings' })).toBe(true)
    expect(stored(storage).people[0]).toEqual({ ...theo, outfit: { shirt: 'own', item: 'wings' }, updatedAt: NOW })
    const raw = storage.getItem(DATA_KEY)
    expect(store.setOutfit('nobody', { shirt: 'own', item: 'wings' })).toBe(false)
    expect(storage.getItem(DATA_KEY)).toBe(raw)
  })

  // Given a group device (sync on)
  // When an outfit is saved, then saved again unchanged
  // Then one person change carrying the save is queued, and the second save queues nothing
  test('queues one person change, none for an unchanged save', () => {
    const { storage, store } = storeWith(v3, { sync: joined })
    expect(store.setOutfit('p1', { shirt: 'bare', item: 'totem' })).toBe(true)
    expect(queued(storage)).toEqual([expect.objectContaining({ kind: 'person', key: 'person:p1', updatedAt: NOW })])
    const raw = storage.getItem(DATA_KEY)
    expect(store.setOutfit('p1', { shirt: 'bare', item: 'totem' })).toBe(true)
    expect(queued(storage)).toHaveLength(1)
    expect(storage.getItem(DATA_KEY)).toBe(raw)
  })
})

describe('writers keep the outfit', () => {
  // Given a dressed person
  // When they are renamed, then recoloured
  // Then the outfit stays as it was (R5: without it, a rename erased the outfit for the group)
  test('updatePerson keeps the outfit', () => {
    const renamed = updatePerson(dressed, 'p1', { name: 'Théo B', color: '#2563EB' }, NOW)
    expect(renamed.people[0]).toEqual({ ...theo, name: 'Théo B', outfit: { shirt: 'bare', item: 'elf-hat' }, updatedAt: NOW })
    const { storage, store } = storeWith(dressed)
    expect(store.updatePerson('p1', { name: 'Théo', color: '#DC2626' })).toBe(true)
    expect(stored(storage).people[0].outfit).toEqual({ shirt: 'bare', item: 'elf-hat' })
  })

  // Given an unknown item and extra keys written by a newer app on the same version
  // When this app renames the person and saves other things
  // Then the stored outfit is exactly what the newer app wrote (FR-015)
  test('an unknown item and extra keys round-trip through saves', () => {
    const outfit = { shirt: '#123456', item: 'jetpack', feet: 'boots' }
    const doc = { ...dressed, people: [{ ...theo, outfit }, lea] }
    const { storage, store } = storeWith(doc)
    expect(store.toggleAttendance('f2')).toBe(true)
    expect(stored(storage).people[0].outfit).toEqual(outfit)
    expect(store.updatePerson('p1', { name: 'Théo B', color: '#2563EB' })).toBe(true)
    expect(stored(storage).people[0].outfit).toEqual(outfit)
  })

  // Given a dressed person
  // When the store reloads its own save
  // Then the person keeps its object (one nested level shared) and nothing new is queued
  test('a reload keeps the dressed person object', () => {
    const { storage, store } = storeWith(dressed, { sync: joined })
    expect(store.toggleAttendance('f2')).toBe(true)
    const before = store.getState().data.people[0]
    const queue = queued(storage)
    store.reload()
    expect(store.getState().data.people[0]).toBe(before)
    expect(queued(storage)).toEqual(queue)
  })
})
