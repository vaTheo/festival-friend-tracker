// The names of the stored keys, the banner messages and the store's types: shared by the reader
// (read.ts) and the live store (store.ts), and read by the screens without pulling either in.
import type { FestivalFormValues, PersonFormValues } from '@/domain/schema'
import type { AppData, IsoDate, Outfit } from '@/domain/types'
import type { SyncState } from '@/sync/types'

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
