// Browser storage for the whole app (contracts/storage.md).
// Pure functions over a `StorageLike`, wrapped in a tiny external store that
// React reads through `useAppData`. Later features add actions as
// `(data: AppData) => AppData` transforms passed to `store.update`.
import { useSyncExternalStore } from 'react'
import { cleanAttendance, sameRecord, shareUnchanged } from '@/domain/document'
import { newId } from '@/domain/id'
import { shirtAsColour } from '@/domain/outfit'
import {
  appDataSchema,
  appDataV1Schema,
  festivalSchema,
  makePersonFormSchema,
  outfitSchema,
  withoutAutoScene,
  type AppDataV1,
  type FestivalFormValues,
  type PersonFormValues,
} from '@/domain/schema'
import { DATA_VERSION, type AppData, type Festival, type IsoDate, type Outfit } from '@/domain/types'
import { diffChanges } from '@/sync/diff'
import { enqueue } from '@/sync/queue'
import { defaultSyncState, syncStateSchema } from '@/sync/schema'
import type { Change, SyncState } from '@/sync/types'

export { shareUnchanged }

export const DATA_KEY = 'fft:data'
export const ME_KEY = 'fft:me'
export const BACKUP_PREFIX = 'fft:data:backup-'
/** Sync state (feature 004), read and written only by a store created with `{ sync: true }`. */
export const SYNC_KEY = 'fft:sync'
export const SYNC_BACKUP_PREFIX = 'fft:sync:backup-'

export const storageMessages = {
  unreadable: 'Données illisibles, le calendrier repart de zéro',
  unavailable: "Impossible d'enregistrer : le stockage du navigateur est indisponible",
  newerVersion:
    "Ces données viennent d'une version plus récente de l'application : lecture seule, aucune modification ne sera enregistrée",
} as const

/** The part of `Storage` the app uses, so tests can inject a fake. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

export interface AppState {
  data: AppData
  /** Chosen identity (`fft:me`), always an existing person id or null. */
  me: string | null
  /** True when stored data must not be overwritten (newer version, failed read, or failed backup). */
  readOnly: boolean
  /** French message for the error banner, or null. */
  error: string | null
  /** `fft:sync`, or null when the build is not configured for sync. */
  sync: SyncState | null
}

export function emptyData(): AppData {
  return { version: DATA_VERSION, festivals: [], people: [], attendance: [] }
}

/**
 * Stamp given to people and rows read from a version 1 document: older than any real save, so once
 * devices sync, any stamped change made anywhere wins over these unknown-age rows (research R8).
 */
const MIGRATED_AT = '1970-01-01T00:00:00.000Z'

/** Version 1 → current, in memory only: the next save writes the current version (contracts/storage.md). */
function migrateV1(data: AppDataV1): AppData {
  return {
    ...data,
    version: DATA_VERSION,
    people: data.people.map((p) => ({ ...p, updatedAt: MIGRATED_AT })),
    attendance: data.attendance.map((a) => ({ ...a, updatedAt: MIGRATED_AT })),
  }
}

interface CreateOptions {
  id: string
  /** ISO timestamp for `updatedAt` (and a festival's `createdAt`). */
  now: string
}

/** Adds a festival from validated form values; who is coming is saved apart (`setAttendees`). */
export function addFestival(data: AppData, values: FestivalFormValues, { id, now }: CreateOptions): AppData {
  const festival: Festival = withoutAutoScene({ ...values, id, createdAt: now, updatedAt: now })
  return { ...data, festivals: [...data.festivals, festival] }
}

/** Replaces a festival's fields from validated form values; keeps id, createdAt and attendance. */
export function updateFestival(data: AppData, id: string, values: FestivalFormValues, now: string): AppData {
  return {
    ...data,
    festivals: data.festivals.map((f) =>
      f.id === id ? withoutAutoScene({ ...values, id, createdAt: f.createdAt, updatedAt: now }) : f,
    ),
  }
}

/** Removes a festival and all its attendance. */
export function deleteFestival(data: AppData, id: string): AppData {
  return {
    ...data,
    festivals: data.festivals.filter((f) => f.id !== id),
    attendance: data.attendance.filter((a) => a.festivalId !== id),
  }
}

/**
 * Marks or unmarks a person as coming ("Je viens" / "Je ne viens plus"); a new pair is stamped `now`.
 * The (festival, person) pair stays unique; unknown ids change nothing.
 */
export function toggleAttendance(data: AppData, festivalId: string, personId: string, now: string): AppData {
  if (!data.festivals.some((f) => f.id === festivalId) || !data.people.some((p) => p.id === personId)) {
    return data
  }
  const isPair = (a: { festivalId: string; personId: string }) =>
    a.festivalId === festivalId && a.personId === personId
  const attendance = data.attendance.some(isPair)
    ? data.attendance.filter((a) => !isPair(a))
    : [...data.attendance, { festivalId, personId, updatedAt: now }]
  return { ...data, attendance }
}

/** Marks a person as coming; already coming or unknown ids change nothing. */
export function markComing(data: AppData, festivalId: string, personId: string, now: string): AppData {
  const coming = data.attendance.some((a) => a.festivalId === festivalId && a.personId === personId)
  return coming ? data : toggleAttendance(data, festivalId, personId, now)
}

/**
 * Sets who is coming to a festival: exactly the given known people, once each.
 * An unknown festival changes nothing; other festivals keep their rows.
 * A pair that stays keeps its row (and `updatedAt`): only new pairs are stamped `now`.
 */
export function setAttendees(data: AppData, festivalId: string, personIds: readonly string[], now: string): AppData {
  if (!data.festivals.some((f) => f.id === festivalId)) return data
  const known = new Set(data.people.map((p) => p.id))
  const ids = [...new Set(personIds)].filter((id) => known.has(id))
  const kept = new Map(data.attendance.filter((a) => a.festivalId === festivalId).map((a) => [a.personId, a]))
  return {
    ...data,
    attendance: [
      ...data.attendance.filter((a) => a.festivalId !== festivalId),
      ...ids.map((personId) => kept.get(personId) ?? { festivalId, personId, updatedAt: now }),
    ],
  }
}

/**
 * Moves a festival to new dates (drag or resize on the calendar), keeping its
 * times, attendance and creation date. Throws when the result breaks the
 * festival rules (end before start, one day with end time before start time).
 */
export function moveFestivalDates(
  data: AppData,
  id: string,
  startDate: IsoDate,
  endDate: IsoDate,
  now: string,
): AppData {
  const festival = data.festivals.find((f) => f.id === id)
  if (!festival) return data
  const moved = festivalSchema.parse({ ...festival, startDate, endDate, updatedAt: now })
  return { ...data, festivals: data.festivals.map((f) => (f.id === id ? moved : f)) }
}

/** Adds a person stamped `now`; throws when the name is taken or the values are invalid. */
export function addPerson(data: AppData, values: PersonFormValues, { id, now }: CreateOptions): AppData {
  const { name, color } = makePersonFormSchema(data.people).parse(values)
  return { ...data, people: [...data.people, { id, name, color, updatedAt: now }] }
}

/** Renames or recolours a person, stamped `now`; throws when the name is taken or the values are invalid. */
export function updatePerson(data: AppData, id: string, values: PersonFormValues, now: string): AppData {
  const { name, color } = makePersonFormSchema(data.people, id).parse(values)
  // Spread: a rename or recolour must keep the outfit, here and, through sync, for the group (007 R5).
  return { ...data, people: data.people.map((p) => (p.id === id ? { ...p, name, color, updatedAt: now } : p)) }
}

/**
 * Saves a person's outfit, stamped `now` (009 contracts/storage.md "Writes"): a picked colour becomes
 * `color` with the shirt `'own'`, in one write. An unknown person, or colour and outfit both equal to the
 * stored ones, changes nothing, so no sync change is queued; the plain look is still a choice.
 */
export function setOutfit(data: AppData, personId: string, outfit: Outfit, now: string): AppData {
  const person = data.people.find((p) => p.id === personId)
  if (!person) return data
  // Same cleaning and reading as a load, so a reload of this save keeps the person's identity.
  const next = shirtAsColour({ ...person, outfit: outfitSchema.parse(outfit) })
  if (person.outfit && next.color === person.color && sameRecord(person.outfit, next.outfit)) return data
  return { ...data, people: data.people.map((p) => (p === person ? { ...next, updatedAt: now } : p)) }
}

/** Removes a person and all their attendance. */
export function deletePerson(data: AppData, id: string): AppData {
  return {
    ...data,
    people: data.people.filter((p) => p.id !== id),
    attendance: data.attendance.filter((a) => a.personId !== id),
  }
}

type ReadResult = Pick<AppState, 'data' | 'readOnly' | 'error'>

function readData(storage: StorageLike, now: () => Date): ReadResult {
  let raw: string | null
  try {
    raw = storage.getItem(DATA_KEY)
  } catch {
    // Data may exist but cannot be read: never overwrite it.
    return { data: emptyData(), readOnly: true, error: storageMessages.unavailable }
  }
  if (raw === null) return { data: emptyData(), readOnly: false, error: null }

  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return backUpUnreadable(storage, raw, now)
  }

  const version = (json as { version?: unknown } | null)?.version
  if (typeof version === 'number' && version > DATA_VERSION) {
    // Written by a newer app: show what we can understand, never overwrite.
    const parsed = appDataSchema.safeParse(json)
    return {
      data: parsed.success ? cleanAttendance(parsed.data) : emptyData(),
      readOnly: true,
      error: storageMessages.newerVersion,
    }
  }

  if (version === 1) {
    const v1 = appDataV1Schema.safeParse(json)
    if (!v1.success) return backUpUnreadable(storage, raw, now)
    // Not written back here: loading never writes, the next save stores the current version.
    return { data: cleanAttendance(migrateV1(v1.data)), readOnly: false, error: null }
  }

  const parsed = appDataSchema.safeParse(json)
  if (!parsed.success || parsed.data.version < 2) return backUpUnreadable(storage, raw, now)
  // Versions 2 and 3 are version 4 without any scene (2) and outfit: read as is, the next save writes
  // the current version (006 R14, 007 R2).
  return { data: cleanAttendance({ ...parsed.data, version: DATA_VERSION }), readOnly: false, error: null }
}

/**
 * Keeps the raw value under a backup key and starts empty. If the backup
 * cannot be written, the original is left untouched and the app is read-only.
 */
function backUpUnreadable(storage: StorageLike, raw: string, now: () => Date): ReadResult {
  try {
    storage.setItem(`${BACKUP_PREFIX}${now().toISOString()}`, raw)
    storage.removeItem(DATA_KEY)
    return { data: emptyData(), readOnly: false, error: storageMessages.unreadable }
  } catch {
    return { data: emptyData(), readOnly: true, error: storageMessages.unreadable }
  }
}

function readMe(storage: StorageLike, data: AppData): string | null {
  let me: string | null = null
  try {
    me = storage.getItem(ME_KEY)
  } catch {
    return null
  }
  if (me !== null && !data.people.some((p) => p.id === me)) {
    try {
      storage.removeItem(ME_KEY)
    } catch {
      // Nothing to do: the stale id is ignored anyway.
    }
    return null
  }
  return me
}

/** The identity if it is still a known person, else null. */
function validMe(me: string | null, data: AppData): string | null {
  return me !== null && data.people.some((p) => p.id === me) ? me : null
}

/**
 * `fft:sync`, or the defaults when missing; an unreadable value is kept under a backup key first
 * (004 contracts/storage.md), so a damaged queue is never silently lost.
 */
function readSync(storage: StorageLike, now: () => Date): SyncState {
  let raw: string | null
  try {
    raw = storage.getItem(SYNC_KEY)
  } catch {
    return defaultSyncState()
  }
  if (raw === null) return defaultSyncState()
  try {
    const parsed = syncStateSchema.safeParse(JSON.parse(raw))
    if (parsed.success) return parsed.data
  } catch {
    // Not JSON: backed up below like an invalid shape.
  }
  try {
    storage.setItem(`${SYNC_BACKUP_PREFIX}${now().toISOString()}`, raw)
    storage.removeItem(SYNC_KEY)
  } catch {
    // Storage refuses writes: the next save fails too, so the raw value stays in place.
  }
  return defaultSyncState()
}

/** Raw value of the most recent `fft:data:backup-<ISO>` key (ISO suffixes sort by time), or null. */
function latestBackup(storage: StorageLike): string | null {
  let latest: string | null = null
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key?.startsWith(BACKUP_PREFIX) && (latest === null || key > latest)) latest = key
  }
  return latest === null ? null : storage.getItem(latest)
}

const entryId = (change: Change) => `${change.key}@${change.updatedAt}`

/** Adds to `next` the entries queued in `latest` since `before` was read (another tab); settled ones stay dropped. */
function keepQueuedMeanwhile(next: SyncState, before: SyncState, latest: SyncState): SyncState {
  const known = new Set(before.queue.map(entryId))
  const added = latest.queue.filter((change) => !known.has(entryId(change)))
  return added.length === 0 ? next : { ...next, queue: enqueue(next.queue, added) }
}

/** Writes back a key's previous raw value (null: the key did not exist). */
function restore(storage: StorageLike, key: string, raw: string | null): void {
  try {
    if (raw === null) storage.removeItem(key)
    else storage.setItem(key, raw)
  } catch {
    // Storage just failed a write; nothing more can be done.
  }
}

/** Reads, validates and cleans the stored keys. */
export function loadState(storage: StorageLike, now: () => Date = () => new Date(), sync = false): AppState {
  const result = readData(storage, now)
  return { ...result, me: readMe(storage, result.data), sync: sync ? readSync(storage, now) : null }
}

export interface AppStore {
  getState(): AppState
  subscribe(listener: () => void): () => void
  /** Called after an action of this tab queued changes (sync on); never for reloads or sync results. */
  subscribeEdits(listener: () => void): () => void
  /**
   * Re-reads the stored document (another tab may have saved since), applies
   * the change to it and saves it whole; rolled back if the write fails.
   * Returns false when nothing was saved (failed write or read-only). With sync on it also
   * queues the diff in `fft:sync`, written first and restored if the `fft:data` write fails.
   */
  update(change: (data: AppData) => AppData): boolean
  /**
   * Sync results (pull merge, push outcome, join): re-reads both keys, applies `change`, backs up
   * a non-empty document first when `backup` is set (skipped when identical to the latest backup),
   * writes `fft:data` only when the document changed, then `fft:sync`; writes nothing when `change` returns the sync state it was given and the
   * same document. Never queues. False and nothing written when read-only or not syncing; a
   * failed write shows the 001 "Impossible d'enregistrer" message. An exception thrown by `change`
   * propagates to the caller, nothing written.
   */
  applySync(
    change: (data: AppData, sync: SyncState) => { data: AppData; sync: SyncState },
    options?: { backup?: boolean },
  ): boolean
  /**
   * Saves a new festival and, when given, exactly these people as coming, in one write;
   * returns its id, or null when nothing was saved.
   */
  addFestival(values: FestivalFormValues, attendeeIds?: readonly string[]): string | null
  /** Fields and, when given, who is coming, in one write; false when the festival is unknown or nothing was saved. */
  updateFestival(id: string, values: FestivalFormValues, attendeeIds?: readonly string[]): boolean
  /** Also removes its attendance; false when the festival is unknown or nothing was saved. */
  deleteFestival(id: string): boolean
  /** "Je viens" / "Je ne viens plus" for the current identity; false when there is none or nothing was saved. */
  toggleAttendance(festivalId: string): boolean
  /** Marks a person as coming unless they already are; false when an id is unknown or nothing was saved. */
  markComing(festivalId: string, personId: string): boolean
  /** Exactly these people are coming; false when the festival is unknown or nothing was saved. */
  setAttendees(festivalId: string, personIds: readonly string[]): boolean
  /** New dates, times kept; false when the festival is unknown, the dates are invalid or nothing was saved. */
  moveFestivalDates(id: string, startDate: IsoDate, endDate: IsoDate): boolean
  /** Saves a new person; returns their id, or null when invalid (e.g. duplicate name) or not saved. */
  addPerson(values: PersonFormValues): string | null
  /** False when invalid or not saved. */
  updatePerson(id: string, values: PersonFormValues): boolean
  /** Also removes their attendance and clears the identity if it was them. */
  deletePerson(id: string): boolean
  /** True when saved or already equal; false when the person is unknown or nothing was saved. */
  setOutfit(personId: string, outfit: Outfit): boolean
  /** False when the person is unknown, the store is read-only, or the write failed. */
  setMe(personId: string | null): boolean
  /** Clears the banner; the read-only message stays while the store is read-only. */
  dismissError(): void
  /** Reloads both keys from storage, e.g. after another tab changed them. */
  reload(): void
}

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
