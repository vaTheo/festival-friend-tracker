// Wire types of the sync endpoint (004 data-model "Change" / "Pulled row", contracts/supabase-api.md).
import type { Festival, Outfit, Person } from '@/domain/types'

/** Festival fields sent and stored as the server's `data` jsonb. */
export type FestivalData = Omit<Festival, 'id' | 'updatedAt'>
/** Person fields sent and stored as the server's `data` jsonb. */
export type PersonData = Pick<Person, 'name' | 'color'> & { outfit?: Outfit }

export type FestivalKey = `festival:${string}`
export type PersonKey = `person:${string}`
export type AttendanceKey = `attendance:${string}:${string}`

/** A queued local change, also one item of a push. */
export type Change =
  | { kind: 'festival'; key: FestivalKey; id: string; updatedAt: string; deleted: false; data: FestivalData }
  | { kind: 'festival'; key: FestivalKey; id: string; updatedAt: string; deleted: true }
  | { kind: 'person'; key: PersonKey; id: string; updatedAt: string; deleted: false; data: PersonData }
  | { kind: 'person'; key: PersonKey; id: string; updatedAt: string; deleted: true }
  | {
      kind: 'attendance'
      key: AttendanceKey
      festivalId: string
      personId: string
      updatedAt: string
      coming: boolean
    }

export interface PulledFestival {
  id: string
  updatedAt: string
  deleted: boolean
  data: FestivalData | null
}

export interface PulledPerson {
  id: string
  updatedAt: string
  deleted: boolean
  data: PersonData | null
}

export interface PulledAttendance {
  festivalId: string
  personId: string
  updatedAt: string
  coming: boolean
  deleted: boolean
}

export type PulledRow = PulledFestival | PulledPerson | PulledAttendance

/** Pulled rows grouped by kind, as `fft_pull` returns them and `mergePulled` takes them. */
export interface PulledRows {
  festivals: PulledFestival[]
  people: PulledPerson[]
  attendance: PulledAttendance[]
}

export type PullPayload =
  | {
      status: 'ok'
      /** Opaque: stored and sent back verbatim, never parsed (research R6). */
      cursor: string | null
      festivals: PulledFestival[]
      people: PulledPerson[]
      attendance: PulledAttendance[]
    }
  | { status: 'rejected' }

export interface PushItemResult {
  key: string
  accepted: boolean
  /** The stored row, for every refusal of an existing row. */
  current?: PulledRow
}

export type PushResult = { status: 'ok'; results: PushItemResult[] } | { status: 'rejected' }

export type CheckResult =
  | { status: 'ok'; token: string }
  | { status: 'wrong' }
  | { status: 'locked'; retryAfterS: number }

/** Server answer, or `offline` for any network or HTTP failure (research R2). */
export type TransportResult<T> = T | { status: 'offline' }

export interface Transport {
  check(code: string): Promise<TransportResult<CheckResult>>
  pull(token: string, since: string | null): Promise<TransportResult<PullPayload>>
  push(token: string, changes: Change[]): Promise<TransportResult<PushResult>>
}

/** The device's sync state, stored under `fft:sync` (004 data-model "Sync state"). */
export interface SyncState {
  version: 1
  /** True once this device joined at least once; a refused token never resets it. */
  joined: boolean
  /** 64-hex device token from `fft_check`; null shows the code screen. */
  token: string | null
  notice: 'code-changed' | null
  /** Opaque server cursor; null asks for a full pull. */
  cursor: string | null
  /** Waiting changes, at most one per key, in first-queued order. */
  queue: Change[]
  lastOutcome: 'ok' | 'offline' | 'rejected' | null
  lastSyncAt: string | null
}

export interface SyncConfig {
  /** Project URL without a trailing slash. */
  url: string
  key: string
}
