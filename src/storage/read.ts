// Reads, migrates and backs up the stored keys over an injected `StorageLike`: loading never writes
// a valid document, and an unreadable value is kept under a backup key before the app starts empty.
import { cleanAttendance } from '@/domain/document'
import { emptyData } from '@/domain/edits'
import { appDataSchema, appDataV1Schema, type AppDataV1 } from '@/domain/schema'
import { DATA_VERSION, type AppData } from '@/domain/types'
import { enqueue } from '@/sync/queue'
import { defaultSyncState, syncStateSchema } from '@/sync/schema'
import type { Change, SyncState } from '@/sync/types'
import {
  BACKUP_PREFIX,
  DATA_KEY,
  ME_KEY,
  storageMessages,
  SYNC_BACKUP_PREFIX,
  SYNC_KEY,
  type AppState,
  type StorageLike,
} from './keys'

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

type ReadResult = Pick<AppState, 'data' | 'readOnly' | 'error'>

export function readData(storage: StorageLike, now: () => Date): ReadResult {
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
export function validMe(me: string | null, data: AppData): string | null {
  return me !== null && data.people.some((p) => p.id === me) ? me : null
}

/**
 * `fft:sync`, or the defaults when missing; an unreadable value is kept under a backup key first
 * (004 contracts/storage.md), so a damaged queue is never silently lost.
 */
export function readSync(storage: StorageLike, now: () => Date): SyncState {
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
export function latestBackup(storage: StorageLike): string | null {
  let latest: string | null = null
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key?.startsWith(BACKUP_PREFIX) && (latest === null || key > latest)) latest = key
  }
  return latest === null ? null : storage.getItem(latest)
}

const entryId = (change: Change) => `${change.key}@${change.updatedAt}`

/** Adds to `next` the entries queued in `latest` since `before` was read (another tab); settled ones stay dropped. */
export function keepQueuedMeanwhile(next: SyncState, before: SyncState, latest: SyncState): SyncState {
  const known = new Set(before.queue.map(entryId))
  const added = latest.queue.filter((change) => !known.has(entryId(change)))
  return added.length === 0 ? next : { ...next, queue: enqueue(next.queue, added) }
}

/** Writes back a key's previous raw value (null: the key did not exist). */
export function restore(storage: StorageLike, key: string, raw: string | null): void {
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
