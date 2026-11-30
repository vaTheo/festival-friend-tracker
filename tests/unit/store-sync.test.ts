// Feature 004 (FR-010, FR-011, FR-017, research R9): with sync configured, every saved local change
// queues its diff in `fft:sync` inside the store's single write path; without it the key is never
// touched (004 contracts/storage.md "Key fft:sync", "Store API additions").
import { describe, expect, test } from 'vitest'
import type { AppData, Festival } from '@/domain/types'
import { createAppStore, DATA_KEY, ME_KEY, storageMessages } from '@/storage/store'
import { diffChanges } from '@/sync/diff'
import { defaultSyncState } from '@/sync/schema'
import type { Change, SyncState } from '@/sync/types'
import { FakeStorage } from './fake-storage'

const SYNC_KEY = 'fft:sync'
const OLD = '2027-05-01T10:00:00.000Z'
const NOW = '2027-06-01T08:00:00.000Z'
const now = () => new Date(NOW)
const TOKEN = 'b'.repeat(64)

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

const doc: AppData = {
  version: 2,
  festivals: [festival('f1'), festival('f2')],
  people: [
    { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD },
    { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD },
  ],
  attendance: [{ festivalId: 'f1', personId: 'p1', updatedAt: OLD }],
}

const joined: SyncState = { ...defaultSyncState(), joined: true, token: TOKEN, cursor: '2027-06-01T07:00:00.000000Z' }

/** Storage recording every key read and written, in order. */
class SpyStorage extends FakeStorage {
  reads: string[] = []
  writes: string[] = []
  failKey: string | null = null
  getItem(key: string) {
    this.reads.push(key)
    return super.getItem(key)
  }
  setItem(key: string, value: string) {
    if (key === this.failKey) throw new DOMException('quota', 'QuotaExceededError')
    this.writes.push(key)
    super.setItem(key, value)
  }
  removeItem(key: string) {
    this.writes.push(key)
    super.removeItem(key)
  }
}

function setup(options: { sync?: SyncState | string; data?: AppData } = {}) {
  const initial: Record<string, string> = { [DATA_KEY]: JSON.stringify(options.data ?? doc), [ME_KEY]: 'p1' }
  if (typeof options.sync === 'string') initial[SYNC_KEY] = options.sync
  else if (options.sync) initial[SYNC_KEY] = JSON.stringify(options.sync)
  const storage = new SpyStorage(initial)
  const store = createAppStore(storage, now, { sync: true })
  return { storage, store }
}

const storedSync = (storage: FakeStorage): SyncState => JSON.parse(storage.items.get(SYNC_KEY)!)
const storedData = (storage: FakeStorage): AppData => JSON.parse(storage.items.get(DATA_KEY)!)

describe('store without sync', () => {
  // Given a store created without the sync option and a leftover fft:sync from a configured build
  // When it loads and saves changes
  // Then fft:sync is never read nor written and state.sync is null
  test('fft:sync is never read or written', () => {
    const storage = new SpyStorage({ [DATA_KEY]: JSON.stringify(doc), [ME_KEY]: 'p1', [SYNC_KEY]: JSON.stringify(joined) })
    const store = createAppStore(storage, now)
    expect(store.getState().sync).toBeNull()
    expect(store.toggleAttendance('f2')).toBe(true)
    store.reload()
    window.dispatchEvent(new StorageEvent('storage', { key: SYNC_KEY }))
    expect(storage.reads).not.toContain(SYNC_KEY)
    expect(storage.writes).not.toContain(SYNC_KEY)
    expect(storedSync(storage)).toEqual(joined)
  })
})

describe('store with sync', () => {
  // Given no fft:sync key
  // When the store opens
  // Then state.sync holds the defaults and nothing is written
  test('missing key gives defaults', () => {
    const { storage, store } = setup()
    expect(store.getState().sync).toEqual(defaultSyncState())
    expect(storage.writes).toEqual([])
  })

  // Given a joined device
  // When two actions save in a row
  // Then the queue holds exactly the diff of each save, merged by key
  test('every action queues its diff', () => {
    const { storage, store } = setup({ sync: joined })
    const before = storedData(storage)
    expect(store.toggleAttendance('f2')).toBe(true)
    const afterFirst = storedData(storage)
    expect(storedSync(storage).queue).toEqual(diffChanges(before, afterFirst, NOW))
    expect(store.toggleAttendance('f2')).toBe(true)
    expect(storedSync(storage).queue).toEqual([
      { kind: 'attendance', key: 'attendance:f2:p1', festivalId: 'f2', personId: 'p1', updatedAt: NOW, coming: false },
    ])
    expect(store.getState().sync).toEqual(storedSync(storage))
    expect(storedSync(storage).token).toBe(TOKEN)
  })

  // Given another tab saved a new festival (and its own queue) after this tab loaded
  // When this tab says "Je viens"
  // Then only this tab's pair is added to the stored queue; the other tab's entry is kept, not re-queued
  test('a change written by another tab is not re-queued', () => {
    const { storage, store } = setup({ sync: joined })
    const otherChange: Change = { kind: 'festival', key: 'festival:f3', id: 'f3', updatedAt: OLD, deleted: false, data: { ...festival('f3') } }
    storage.items.set(DATA_KEY, JSON.stringify({ ...doc, festivals: [...doc.festivals, festival('f3')] }))
    storage.items.set(SYNC_KEY, JSON.stringify({ ...joined, queue: [otherChange] }))
    expect(store.toggleAttendance('f3')).toBe(true)
    expect(storedSync(storage).queue.map((c) => c.key)).toEqual(['festival:f3', 'attendance:f3:p1'])
  })

  // Given a joined device
  // When an action saves
  // Then fft:sync is written before fft:data
  test('write order: fft:sync then fft:data', () => {
    const { storage, store } = setup({ sync: joined })
    storage.writes = []
    expect(store.toggleAttendance('f2')).toBe(true)
    expect(storage.writes).toEqual([SYNC_KEY, DATA_KEY])
  })

  // Given a joined device with one queued change, and a storage that refuses the fft:data write
  // When an action tries to save
  // Then it fails, fft:sync is written back to its previous value and the 001 message shows
  test('a failing fft:data write restores the previous fft:sync', () => {
    const queued: SyncState = {
      ...joined,
      queue: [{ kind: 'person', key: 'person:p2', id: 'p2', updatedAt: OLD, deleted: false, data: { name: 'Léa', color: '#16A34A' } }],
    }
    const { storage, store } = setup({ sync: queued })
    const raw = storage.items.get(SYNC_KEY)
    storage.failKey = DATA_KEY
    expect(store.toggleAttendance('f2')).toBe(false)
    expect(storage.items.get(SYNC_KEY)).toBe(raw)
    expect(store.getState().error).toBe(storageMessages.unavailable)
    expect(store.getState().sync).toEqual(queued)
    expect(storedData(storage)).toEqual(doc)
  })

  // Given no fft:sync yet (robustness) and a failing fft:data write
  // When an action tries to save
  // Then the key is removed again, as if nothing happened
  test('rollback removes an fft:sync that did not exist', () => {
    const { storage, store } = setup()
    storage.failKey = DATA_KEY
    expect(store.toggleAttendance('f2')).toBe(false)
    expect(storage.items.has(SYNC_KEY)).toBe(false)
  })

  // Given a joined device with one queued change, and a storage that refuses the fft:sync write
  // When an action tries to save
  // Then it fails with the 001 message, fft:data is not half-saved and the stored queue is intact
  test('a failing fft:sync write saves nothing and keeps the queue', () => {
    const queued: SyncState = {
      ...joined,
      queue: [{ kind: 'person', key: 'person:p2', id: 'p2', updatedAt: OLD, deleted: false, data: { name: 'Léa', color: '#16A34A' } }],
    }
    const { storage, store } = setup({ sync: queued })
    const rawSync = storage.items.get(SYNC_KEY)
    const rawData = storage.items.get(DATA_KEY)
    storage.failKey = SYNC_KEY
    expect(store.toggleAttendance('f2')).toBe(false)
    expect(storage.items.get(DATA_KEY)).toBe(rawData)
    expect(storage.items.get(SYNC_KEY)).toBe(rawSync)
    expect(store.getState().sync).toEqual(queued)
    expect(store.getState().data).toEqual(doc)
    expect(store.getState().error).toBe(storageMessages.unavailable)
  })

  // Given another tab queued a change in fft:sync without changing the document (no storage event yet)
  // When this tab saves its own change, then stores a sync outcome
  // Then the other tab's entry is still queued after both writes
  test("another tab's queue entries survive this tab's next actions", () => {
    const { storage, store } = setup({ sync: joined })
    const otherChange: Change = { kind: 'person', key: 'person:p2', id: 'p2', updatedAt: NOW, deleted: false, data: { name: 'Léa', color: '#16A34A' } }
    storage.items.set(SYNC_KEY, JSON.stringify({ ...joined, queue: [otherChange] }))
    expect(store.toggleAttendance('f2')).toBe(true)
    expect(storedSync(storage).queue.map((c) => c.key)).toEqual(['person:p2', 'attendance:f2:p1'])
    expect(store.applySync((data, sync) => ({ data, sync: { ...sync, lastOutcome: 'ok' } }))).toBe(true)
    expect(storedSync(storage).queue.map((c) => c.key)).toEqual(['person:p2', 'attendance:f2:p1'])
    expect(store.getState().sync?.queue).toEqual(storedSync(storage).queue)
  })

  // Given a joined device
  // When a save changes nothing
  // Then fft:sync is not written
  test('an empty diff leaves fft:sync untouched', () => {
    const { storage, store } = setup({ sync: joined })
    storage.writes = []
    expect(store.markComing('f1', 'p1')).toBe(true)
    expect(storage.writes).not.toContain(SYNC_KEY)
  })

  // Given another tab saved a change
  // When this tab reloads or receives the storage event
  // Then nothing is queued
  test('reload and storage events never queue', () => {
    const { storage, store } = setup({ sync: joined })
    storage.items.set(DATA_KEY, JSON.stringify({ ...doc, attendance: [] }))
    store.reload()
    window.dispatchEvent(new StorageEvent('storage', { key: DATA_KEY }))
    expect(storage.writes).not.toContain(SYNC_KEY)
    expect(store.getState().sync?.queue).toEqual([])
    expect(store.getState().data.attendance).toEqual([])
  })

  // Given an fft:sync that is not JSON, or JSON of the wrong shape
  // When the store opens
  // Then the raw value is kept under fft:sync:backup-<ISO> and the defaults are used
  test('unreadable fft:sync is backed up and replaced by defaults', () => {
    for (const raw of ['{oops', JSON.stringify({ ...joined, token: 42 })]) {
      const { storage, store } = setup({ sync: raw })
      expect(store.getState().sync).toEqual(defaultSyncState())
      expect(storage.items.get(`fft:sync:backup-${NOW}`)).toBe(raw)
      expect(storage.items.has(SYNC_KEY)).toBe(false)
    }
  })

  // Given a stored fft:sync with an unknown field
  // When the store opens
  // Then the field is dropped
  test('unknown fields dropped', () => {
    const { store } = setup({ sync: JSON.stringify({ ...joined, extra: 1 }) })
    expect(store.getState().sync).toEqual(joined)
  })

  // Given another tab wrote fft:sync (status, queue)
  // When the storage event arrives
  // Then state.sync is reloaded
  test('a storage event on fft:sync reloads state.sync', () => {
    const { storage, store } = setup({ sync: joined })
    storage.items.set(SYNC_KEY, JSON.stringify({ ...joined, lastOutcome: 'offline' }))
    window.dispatchEvent(new StorageEvent('storage', { key: SYNC_KEY }))
    expect(store.getState().sync?.lastOutcome).toBe('offline')
  })
})

describe('applySync', () => {
  // Given a joined device
  // When a cycle stores its outcome without changing the document
  // Then fft:sync is written, fft:data is not, and nothing is queued
  test('writes fft:sync always and fft:data only when it changed, fft:data first', () => {
    const { storage, store } = setup({ sync: joined })
    storage.writes = []
    expect(store.applySync((data, sync) => ({ data, sync: { ...sync, lastOutcome: 'ok', lastSyncAt: NOW } }))).toBe(true)
    expect(storage.writes).toEqual([SYNC_KEY])
    expect(store.getState().sync?.lastOutcome).toBe('ok')

    storage.writes = []
    const added = (data: AppData) => ({ ...data, festivals: [...data.festivals, festival('f3')] })
    expect(store.applySync((data, sync) => ({ data: added(data), sync }))).toBe(true)
    expect(storage.writes).toEqual([DATA_KEY, SYNC_KEY])
    expect(storedData(storage).festivals.map((f) => f.id)).toEqual(['f1', 'f2', 'f3'])
    expect(storedSync(storage).queue).toEqual([])
    expect(store.getState().data.festivals).toHaveLength(3)
  })

  // Given a joined device and a pull bringing a new festival with a later cursor
  // When the merge is stored, with the storage inspected after every single write
  // Then no intermediate state holds the advanced cursor without the pulled festival
  // (another tab saving in between would build on that document and lose the row for good)
  test('the stored cursor never runs ahead of the stored document', () => {
    const { storage, store } = setup({ sync: joined })
    const states: Array<{ cursor: string | null; ids: string[] }> = []
    const write = storage.setItem.bind(storage)
    storage.setItem = (key: string, value: string) => {
      write(key, value)
      states.push({ cursor: storedSync(storage).cursor, ids: storedData(storage).festivals.map((f) => f.id) })
    }
    const pulled = (data: AppData) => ({ ...data, festivals: [...data.festivals, festival('f3')] })
    expect(store.applySync((data, sync) => ({ data: pulled(data), sync: { ...sync, cursor: 'next' } }))).toBe(true)
    expect(states.length).toBeGreaterThan(0)
    for (const state of states) if (state.cursor === 'next') expect(state.ids).toContain('f3')
    expect(storedSync(storage).cursor).toBe('next')
  })

  // Given a storage refusing the fft:sync write (robustness: fft:data is now written first)
  // When a pull merge with backup changes the document
  // Then false, fft:data back to its previous value, fft:sync untouched, no backup left behind
  test('a failing fft:sync write restores fft:data and drops the backup', () => {
    const { storage, store } = setup({ sync: joined })
    const rawData = storage.items.get(DATA_KEY)
    const rawSync = storage.items.get(SYNC_KEY)
    storage.failKey = SYNC_KEY
    const change = (data: AppData, sync: SyncState) => ({ data: { ...data, attendance: [] }, sync: { ...sync, cursor: 'next' } })
    expect(store.applySync(change, { backup: true })).toBe(false)
    expect(storage.items.get(DATA_KEY)).toBe(rawData)
    expect(storage.items.get(SYNC_KEY)).toBe(rawSync)
    expect([...storage.items.keys()].some((k) => k.startsWith('fft:data:backup-'))).toBe(false)
    expect(store.getState().data).toEqual(doc)
    expect(store.getState().error).toBe(storageMessages.unavailable)
  })

  // Given a backup taken at one rejoin and a document unchanged since
  // When the code is entered again later (applySync with backup)
  // Then no second, identical fft:data:backup-* key is created
  test('no duplicate backup of a document unchanged since the last backup', () => {
    const storage = new SpyStorage({ [DATA_KEY]: JSON.stringify(doc), [SYNC_KEY]: JSON.stringify(joined) })
    let clock = NOW
    const store = createAppStore(storage, () => new Date(clock), { sync: true })
    const keep = (data: AppData, sync: SyncState) => ({ data, sync: { ...sync, notice: null } })
    expect(store.applySync(keep, { backup: true })).toBe(true)
    clock = '2027-06-02T08:00:00.000Z'
    expect(store.applySync(keep, { backup: true })).toBe(true)
    expect([...storage.items.keys()].filter((k) => k.startsWith('fft:data:backup-'))).toEqual([`fft:data:backup-${NOW}`])
  })

  // Given a backup, then a local edit, then (robustness) an unreadable-data backup that is older
  // When the code is entered again
  // Then the changed document gets its own backup: only an identical latest copy is skipped
  test('a document changed since the last backup is backed up again', () => {
    const storage = new SpyStorage({ [DATA_KEY]: JSON.stringify(doc), [SYNC_KEY]: JSON.stringify(joined), [ME_KEY]: 'p1', 'fft:data:backup-2020-01-01T00:00:00.000Z': '{broken' })
    let clock = NOW
    const store = createAppStore(storage, () => new Date(clock), { sync: true })
    const keep = (data: AppData, sync: SyncState) => ({ data, sync: { ...sync, notice: null } })
    expect(store.applySync(keep, { backup: true })).toBe(true)
    clock = '2027-06-02T08:00:00.000Z'
    expect(store.toggleAttendance('f2')).toBe(true)
    expect(store.applySync(keep, { backup: true })).toBe(true)
    const backups = [...storage.items.keys()].filter((k) => k.startsWith('fft:data:backup-')).sort()
    expect(backups).toEqual(['fft:data:backup-2020-01-01T00:00:00.000Z', `fft:data:backup-${NOW}`, `fft:data:backup-${clock}`])
    expect(storage.items.get(`fft:data:backup-${clock}`)).toBe(storage.items.get(DATA_KEY))
  })

  // Given a second tab on the same storage
  // When that tab queues an edit while this tab's sync result is being computed
  // Then the edit is still queued after applySync writes fft:sync (an edit is never lost silently)
  test("a change queued by another tab during a sync result stays queued", () => {
    const { storage, store } = setup({ sync: joined })
    const other = createAppStore(storage, now, { sync: true })
    const outcome = (data: AppData, sync: SyncState) => {
      expect(other.toggleAttendance('f2')).toBe(true)
      return { data, sync: { ...sync, cursor: 'next', lastOutcome: 'ok' as const } }
    }
    expect(store.applySync(outcome)).toBe(true)
    expect(storedSync(storage).queue.map((c) => c.key)).toEqual(['attendance:f2:p1'])
    expect(storedSync(storage).cursor).toBe('next')
    expect(store.getState().sync?.queue.map((c) => c.key)).toEqual(['attendance:f2:p1'])
  })

  // Given a queued change that the push settles, and another tab queueing a new one meanwhile
  // When the push outcome is stored
  // Then only the other tab's entry remains: a settled entry is never brought back
  test('settled entries stay dropped while entries added meanwhile are kept', () => {
    const settledChange: Change = { kind: 'person', key: 'person:p2', id: 'p2', updatedAt: OLD, deleted: false, data: { name: 'Léa', color: '#16A34A' } }
    const { storage, store } = setup({ sync: { ...joined, queue: [settledChange] } })
    const other = createAppStore(storage, now, { sync: true })
    const settle = (data: AppData, sync: SyncState) => {
      expect(other.toggleAttendance('f2')).toBe(true)
      return { data, sync: { ...sync, queue: [], lastOutcome: 'ok' as const } }
    }
    expect(store.applySync(settle)).toBe(true)
    expect(storedSync(storage).queue.map((c) => c.key)).toEqual(['attendance:f2:p1'])
  })

  // Given a document holding festivals and people
  // When applySync runs with backup
  // Then the raw document is copied to fft:data:backup-<ISO> first
  test('backup before the change when the document holds something', () => {
    const { storage, store } = setup({ sync: joined })
    const raw = storage.items.get(DATA_KEY)
    expect(store.applySync((_data, sync) => ({ data: { ...doc, festivals: [], people: [], attendance: [] }, sync }), { backup: true })).toBe(true)
    expect(storage.items.get(`fft:data:backup-${NOW}`)).toBe(raw)
    expect(storage.writes.indexOf(`fft:data:backup-${NOW}`)).toBeLessThan(storage.writes.indexOf(DATA_KEY))
  })

  // Given an empty document
  // When applySync runs with backup
  // Then no backup is taken
  test('no backup of an empty document', () => {
    const empty: AppData = { version: 2, festivals: [], people: [], attendance: [] }
    const { storage, store } = setup({ data: empty })
    expect(store.applySync((data, sync) => ({ data: { ...data, festivals: [festival('f1')] }, sync: { ...sync, joined: true } }), { backup: true })).toBe(true)
    expect([...storage.items.keys()].some((k) => k.startsWith('fft:data:backup-'))).toBe(false)
  })

  // Given Théo is the chosen identity
  // When a pulled deletion removes Théo
  // Then fft:me is cleared
  test('clears fft:me when its person disappears', () => {
    const { storage, store } = setup({ sync: joined })
    const withoutTheo = (data: AppData) => ({ ...data, people: data.people.slice(1), attendance: [] })
    expect(store.applySync((data, sync) => ({ data: withoutTheo(data), sync }))).toBe(true)
    expect(store.getState().me).toBeNull()
    expect(storage.items.has(ME_KEY)).toBe(false)
  })

  // Given a read-only store (newer document version)
  // When applySync runs
  // Then it returns false and writes nothing
  test('read-only: false and nothing written', () => {
    const { storage, store } = setup({ sync: joined, data: { ...doc, version: 3 } })
    storage.writes = []
    expect(store.applySync((data, sync) => ({ data, sync: { ...sync, lastOutcome: 'ok' } }))).toBe(false)
    expect(storage.writes).toEqual([])
  })

  // Given a storage refusing the fft:data write
  // When applySync changes the document
  // Then false, fft:sync never written and no backup copy is left behind
  test('a failing fft:data write leaves fft:sync untouched', () => {
    const { storage, store } = setup({ sync: joined })
    const raw = storage.items.get(SYNC_KEY)
    storage.failKey = DATA_KEY
    const change = (data: AppData, sync: SyncState) => ({ data: { ...data, attendance: [] }, sync: { ...sync, cursor: 'next' } })
    expect(store.applySync(change, { backup: true })).toBe(false)
    expect(storage.items.get(SYNC_KEY)).toBe(raw)
    expect(storedData(storage)).toEqual(doc)
    expect([...storage.items.keys()].some((k) => k.startsWith('fft:data:backup-'))).toBe(false)
  })

  // Given a change callback that throws (a bug in a sync transform)
  // When applySync runs it
  // Then the error reaches the caller instead of being swallowed, and nothing is written
  test('an exception thrown by change is rethrown, nothing written', () => {
    const { storage, store } = setup({ sync: joined })
    const before = store.getState()
    storage.writes = []
    expect(() =>
      store.applySync(() => {
        throw new Error('boom')
      }),
    ).toThrow('boom')
    expect(storage.writes).toEqual([])
    expect(store.getState()).toBe(before)
  })

  // Given a storage refusing every write
  // When a background sync result cannot be stored
  // Then the banner shows the 001 failed-write message (storage is the problem, not the network)
  test('a failing applySync write shows the 001 "Impossible d\'enregistrer" message', () => {
    const { storage, store } = setup({ sync: joined })
    storage.failWrites = true
    expect(store.applySync((data, sync) => ({ data, sync: { ...sync, lastOutcome: 'ok' } }))).toBe(false)
    expect(store.getState().error).toBe(storageMessages.unavailable)
    expect(store.getState().readOnly).toBe(false)
  })

  // Given a full flow (token stored, edits queued, outcome written) after the code was typed
  // When every stored value is inspected
  // Then the group code appears nowhere
  test('the group code never appears in a stored value', () => {
    const code = 'festivals-2027'
    const { storage, store } = setup()
    store.applySync((data, sync) => ({ data, sync: { ...sync, joined: true, token: TOKEN } }))
    store.toggleAttendance('f2')
    store.applySync((data, sync) => ({ data, sync: { ...sync, lastOutcome: 'ok', lastSyncAt: NOW } }))
    for (const value of storage.items.values()) expect(value).not.toContain(code)
    expect(storedSync(storage).token).toBe(TOKEN)
  })
})
