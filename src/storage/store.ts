// The live store over `window.localStorage` (contracts/storage.md): every write re-reads the stored
// document, applies a pure edit from `@/domain/edits`, saves it whole and rolls back on failure.
import { useSyncExternalStore } from 'react'
import { shareUnchanged } from '@/domain/document'
import {
  addFestival,
  addPerson,
  deleteFestival,
  deletePerson,
  markComing,
  moveFestivalDates,
  setAttendees,
  setOutfit,
  toggleAttendance,
  updateFestival,
  updatePerson,
} from '@/domain/edits'
import { newId } from '@/domain/id'
import { festivalSchema, makePersonFormSchema } from '@/domain/schema'
import type { AppData } from '@/domain/types'
import { diffChanges } from '@/sync/diff'
import { enqueue } from '@/sync/queue'
import type { SyncState } from '@/sync/types'
import { BACKUP_PREFIX, DATA_KEY, ME_KEY, storageMessages, SYNC_KEY, type AppState, type AppStore, type StorageLike } from './keys'
import { keepQueuedMeanwhile, latestBackup, loadState, readData, readSync, restore, validMe } from './read'

/** Accessing `window.localStorage` itself can throw when storage is blocked. */
function browserStorage(): StorageLike {
  try {
    return window.localStorage
  } catch {
    const blocked = () => {
      throw new DOMException('Storage unavailable', 'SecurityError')
    }
    return { getItem: blocked, setItem: blocked, removeItem: blocked, key: blocked, length: 0 }
  }
}

export function createAppStore(
  storage: StorageLike = browserStorage(),
  now: () => Date = () => new Date(),
  options: { sync?: boolean } = {},
): AppStore {
  const syncOn = options.sync === true
  let state = loadState(storage, now, syncOn)
  const listeners = new Set<() => void>()
  const editListeners = new Set<() => void>()

  const set = (next: AppState) => {
    state = next
    listeners.forEach((listener) => listener())
  }

  const writeMe = (personId: string | null): boolean => {
    try {
      if (personId === null) storage.removeItem(ME_KEY)
      else storage.setItem(ME_KEY, personId)
      return true
    } catch {
      return false
    }
  }

  let readOnlyMessage = state.error ?? storageMessages.unavailable
  /** While read-only, the message explaining why stays on screen (FR-013). */
  const refuse = () => {
    if (state.error === null) set({ ...state, error: readOnlyMessage })
    return false
  }

  /** The identity after a save: cleared, in storage too, when its person is gone (FR-013). */
  const dropMissingMe = (data: AppData): string | null => {
    const me = state.me
    if (me === null || data.people.some((p) => p.id === me)) return me
    writeMe(null)
    return null
  }

  /** A failed write: back to what is stored, with the 001 "Impossible d'enregistrer" message. */
  const failSave = (base: AppData, sync: SyncState | null) => {
    set({ ...state, data: base, me: validMe(state.me, base), sync, error: storageMessages.unavailable })
    return false
  }

  const store: AppStore = {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    subscribeEdits(listener) {
      editListeners.add(listener)
      return () => editListeners.delete(listener)
    },

    update(change) {
      if (state.readOnly) return refuse()
      // Another tab may have saved since: build on what is stored, never discard it.
      const fresh = readData(storage, now)
      if (fresh.readOnly) {
        readOnlyMessage = fresh.error ?? storageMessages.unavailable
        set({ ...state, ...fresh, me: validMe(state.me, fresh.data) })
        return false
      }
      // The change starts from the shared document, so what it leaves alone keeps its identity.
      const base = shareUnchanged(state.data, fresh.data)
      let data: AppData
      try {
        data = change(base)
      } catch {
        // Invalid against the fresh data (e.g. a name another tab just took).
        set({ ...state, data: base, me: validMe(state.me, base) })
        return false
      }
      const freshSync = syncOn ? readSync(storage, now) : null
      // Diffed against the stored document, so another tab's change is never queued as ours (R9).
      const changes = freshSync ? diffChanges(base, data, now().toISOString()) : []
      const sync = freshSync && changes.length > 0 ? { ...freshSync, queue: enqueue(freshSync.queue, changes) } : freshSync
      let previousSync: string | null = null
      try {
        if (sync !== freshSync) {
          previousSync = storage.getItem(SYNC_KEY)
          storage.setItem(SYNC_KEY, JSON.stringify(sync))
        }
      } catch {
        return failSave(base, freshSync)
      }
      try {
        storage.setItem(DATA_KEY, JSON.stringify(data))
      } catch {
        // The queue must never hold a change the document does not have.
        if (sync !== freshSync) restore(storage, SYNC_KEY, previousSync)
        return failSave(base, freshSync)
      }
      const error = fresh.error ?? (state.error === storageMessages.unavailable ? null : state.error)
      set({ ...state, data, me: dropMissingMe(data), sync, error })
      if (sync !== freshSync) editListeners.forEach((listener) => listener())
      return true
    },

    applySync(change, { backup = false } = {}) {
      if (!syncOn || state.readOnly) return false
      const fresh = readData(storage, now)
      if (fresh.readOnly) {
        readOnlyMessage = fresh.error ?? storageMessages.unavailable
        set({ ...state, ...fresh, me: validMe(state.me, fresh.data) })
        return false
      }
      const base = shareUnchanged(state.data, fresh.data)
      const freshSync = readSync(storage, now)
      // Not caught: a throwing sync transform is a bug, and nothing has been written yet.
      const result = change(base, freshSync)
      const data = shareUnchanged(base, result.data)
      // An unchanged pull or a repeated offline outcome: no write, so no storage event in other tabs.
      if (result.sync === freshSync && data === base && !backup) return true
      // First join or rejoin: keep the local document before the group's data replaces it.
      const backupKey = backup && (base.festivals.length > 0 || base.people.length > 0) ? `${BACKUP_PREFIX}${now().toISOString()}` : null
      let previousData: string | null = null
      let dataWritten = false
      let backedUp = false
      let sync = result.sync
      try {
        previousData = storage.getItem(DATA_KEY)
        // An identical latest copy is enough: re-entering the code must not pile up backup keys.
        if (backupKey && previousData !== null && previousData !== latestBackup(storage)) {
          storage.setItem(backupKey, previousData)
          backedUp = true
        }
        // fft:data before fft:sync: the cursor never points past rows the document lacks (a lost
        // fft:sync write only means a re-pull). update() does the reverse so no saved edit escapes the queue.
        if (data !== base) {
          storage.setItem(DATA_KEY, JSON.stringify(data))
          dataWritten = true
        }
        // Re-read just before writing: an edit another tab queued since `freshSync` must not be lost.
        sync = keepQueuedMeanwhile(result.sync, freshSync, readSync(storage, now))
        storage.setItem(SYNC_KEY, JSON.stringify(sync))
      } catch {
        // Nothing written on failure: undo the fft:data write and the backup copy.
        if (dataWritten) restore(storage, DATA_KEY, previousData)
        if (backedUp && backupKey) restore(storage, backupKey, null)
        return failSave(base, freshSync)
      }
      const error = fresh.error ?? (state.error === storageMessages.unavailable ? null : state.error)
      set({ ...state, data, me: dropMissingMe(data), sync, error })
      return true
    },

    // One update for festival + participants: a failed write rolls both back, so
    // "Enregistrer" again cannot leave a duplicate festival or half an edit (FR-008).
    addFestival(values, attendeeIds) {
      const id = newId()
      const options = { id, now: now().toISOString() }
      const change = (data: AppData) => {
        const next = addFestival(data, values, options)
        return attendeeIds ? setAttendees(next, id, attendeeIds, options.now) : next
      }
      return store.update(change) ? id : null
    },

    updateFestival(id, values, attendeeIds) {
      const known = () => state.data.festivals.some((f) => f.id === id)
      if (!known()) return false
      const stamp = now().toISOString()
      const change = (data: AppData) => {
        const next = updateFestival(data, id, values, stamp)
        return attendeeIds ? setAttendees(next, id, attendeeIds, stamp) : next
      }
      // A save that found the festival deleted by another tab changed nothing.
      return store.update(change) && known()
    },

    deleteFestival(id) {
      if (!state.data.festivals.some((f) => f.id === id)) return false
      return store.update((data) => deleteFestival(data, id))
    },

    toggleAttendance(festivalId) {
      const me = state.me
      if (me === null) return false
      const stamp = now().toISOString()
      return store.update((data) => toggleAttendance(data, festivalId, me, stamp))
    },

    markComing(festivalId, personId) {
      const known = (data: AppData) =>
        data.festivals.some((f) => f.id === festivalId) && data.people.some((p) => p.id === personId)
      if (!known(state.data)) return false
      const stamp = now().toISOString()
      return store.update((data) => markComing(data, festivalId, personId, stamp)) && known(state.data)
    },

    setAttendees(festivalId, personIds) {
      const known = () => state.data.festivals.some((f) => f.id === festivalId)
      if (!known()) return false
      // A save that found the festival deleted by another tab changed nothing.
      const stamp = now().toISOString()
      return store.update((data) => setAttendees(data, festivalId, personIds, stamp)) && known()
    },

    moveFestivalDates(id, startDate, endDate) {
      const festival = state.data.festivals.find((f) => f.id === id)
      if (!festival || !festivalSchema.safeParse({ ...festival, startDate, endDate }).success) return false
      const stamp = now().toISOString()
      return (
        store.update((data) => moveFestivalDates(data, id, startDate, endDate, stamp)) &&
        state.data.festivals.some((f) => f.id === id)
      )
    },

    addPerson(values) {
      if (!makePersonFormSchema(state.data.people).safeParse(values).success) return null
      const options = { id: newId(), now: now().toISOString() }
      return store.update((data) => addPerson(data, values, options)) ? options.id : null
    },

    updatePerson(id, values) {
      if (!makePersonFormSchema(state.data.people, id).safeParse(values).success) return false
      const stamp = now().toISOString()
      return store.update((data) => updatePerson(data, id, values, stamp))
    },

    deletePerson(id) {
      return store.update((data) => deletePerson(data, id))
    },

    setOutfit(personId, outfit) {
      const known = () => state.data.people.some((p) => p.id === personId)
      if (!known()) return false
      const stamp = now().toISOString()
      // A save that found the person deleted by another tab changed nothing.
      return store.update((data) => setOutfit(data, personId, outfit, stamp)) && known()
    },

    setMe(personId) {
      if (personId !== null && !state.data.people.some((p) => p.id === personId)) return false
      if (state.readOnly) return refuse()
      if (!writeMe(personId)) {
        set({ ...state, error: storageMessages.unavailable })
        return false
      }
      set({ ...state, me: personId })
      return true
    },

    dismissError() {
      if (state.readOnly) return
      set({ ...state, error: null })
    },

    reload() {
      const next = loadState(storage, now, syncOn)
      if (next.readOnly) readOnlyMessage = next.error ?? storageMessages.unavailable
      // Another tab's save: only what it changed gets new objects (T092).
      set({ ...next, data: shareUnchanged(state.data, next.data) })
    },
  }
  // SC-003: another tab saved; show its data instead of a stale copy.
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
      const ours = event.key === null || event.key === DATA_KEY || event.key === ME_KEY
      if (ours || (syncOn && event.key === SYNC_KEY)) store.reload()
    })
  }
  return store
}

let defaultStore: AppStore | undefined

/** The app-wide store over `window.localStorage`, created on first use. */
export function getAppStore(): AppStore {
  defaultStore ??= createAppStore()
  return defaultStore
}

/** App state plus actions. Pass a store in tests; the app uses the default one. */
export function useAppData(store: AppStore = getAppStore()) {
  const state = useSyncExternalStore(store.subscribe, store.getState)
  return {
    ...state,
    /** Latest data, for callbacks that run later (a toast action) and must not use a stale render. */
    getData: () => store.getState().data,
    /** True when the banner shows a storage problem (read-only or failed write), right after an action. */
    storageFailed: () => {
      const { readOnly, error } = store.getState()
      return readOnly || error === storageMessages.unavailable
    },
    setMe: store.setMe,
    addFestival: store.addFestival,
    updateFestival: store.updateFestival,
    deleteFestival: store.deleteFestival,
    toggleAttendance: store.toggleAttendance,
    markComing: store.markComing,
    setAttendees: store.setAttendees,
    moveFestivalDates: store.moveFestivalDates,
    addPerson: store.addPerson,
    updatePerson: store.updatePerson,
    deletePerson: store.deletePerson,
    setOutfit: store.setOutfit,
    dismissError: store.dismissError,
  }
}
