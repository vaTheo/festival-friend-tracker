// Access flows as pure `(data, sync) => { data, sync }` transforms for `store.applySync`
// (004 research R12, FR-004–FR-006, D19): first join, rejoin after a code change, refusal.
import { DATA_VERSION, type AppData } from '@/domain/types'
import type { SyncState } from './types'

export type SyncTransform = (data: AppData, sync: SyncState) => { data: AppData; sync: SyncState }

/** What the code screen shows after "Entrer"; `storage` when the token could not be kept. */
export type CodeResult =
  | { ok: true }
  | { error: 'empty' | 'wrong' | 'offline' | 'storage' }
  | { error: 'locked'; minutes: number }

/** N of "Trop d'essais, réessaie dans N min": rounded up, at least 1 (contracts/ui.md). */
export function lockMinutes(retryAfterS: number): number {
  return Math.max(1, Math.ceil(retryAfterS / 60))
}

/**
 * Never joined: the local calendar gives way to the group's (the caller backs it up first) and
 * nothing local is sent, so the queue goes too; the cursor is cleared for a full pull (D19).
 */
export function firstJoin(token: string): SyncTransform {
  return (_data, sync) => ({
    data: { version: DATA_VERSION, festivals: [], people: [], attendance: [] },
    sync: { ...sync, joined: true, token, notice: null, cursor: null, queue: [], lastOutcome: null },
  })
}

/** Same group, same calendar: document, queue and cursor kept, the queue is pushed next (FR-006). */
export function rejoin(token: string): SyncTransform {
  return (data, sync) => ({ data, sync: { ...sync, token, notice: null, lastOutcome: null } })
}

/** `joined` tells a first join (replace) from a rejoin (keep), read from the stored state. */
export function acceptToken(token: string): SyncTransform {
  return (data, sync) => (sync.joined ? rejoin(token) : firstJoin(token))(data, sync)
}

/** The server refused the token (code changed): back to the code screen, nothing local dropped. */
export function refuse(data: AppData, sync: SyncState): { data: AppData; sync: SyncState } {
  return { data, sync: { ...sync, token: null, notice: 'code-changed', lastOutcome: 'rejected' } }
}
