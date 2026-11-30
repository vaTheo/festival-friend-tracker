// In-memory stand-in for the fft_* SQL functions (004 R14): same rules as the migration, an injectable
// clock and test switches. Proven against the SQL by the shared scenarios (tests/support/sync-scenarios.ts).
import type {
  CheckResult,
  FestivalData,
  PersonData,
  PulledAttendance,
  PulledRow,
  PullPayload,
  PushItemResult,
  PushResult,
} from '@/sync/types'

/** Mirror of `public.fft_limits()` in supabase/migrations/20261129000000_fft_sync.sql. */
export const LIMITS = {
  failuresBeforeLock: 5,
  failureWindowMs: 15 * 60_000,
  firstLockMs: 15 * 60_000,
  maxLockMs: 24 * 3_600_000,
  clientResetMs: 24 * 3_600_000,
  brakeFailures: 100,
  brakeWindowMs: 3_600_000,
  brakeLockMs: 15 * 60_000,
  minCodeLength: 8,
  futureCapMs: 5 * 60_000,
  maxChanges: 200,
  maxDataBytes: 32_768,
} as const

export type FakeFunction = 'fft_check' | 'fft_pull' | 'fft_push'
export type FakeAnswer = CheckResult | PullPayload | PushResult

/** What the SQL raises (PostgREST answers HTTP 400); the e2e mock maps it to a 400. */
export class FakeRaise extends Error {}

interface ItemRow<D> {
  updatedAt: number
  deletedAt: number | null
  data: D | null
  seq: number
}

interface AttendanceRow {
  festivalId: string
  personId: string
  coming: boolean
  updatedAt: number
  deletedAt: number | null
  seq: number
}

interface FailureRow {
  failures: number
  windowStartedAt: number
  lockCount: number
  lockedUntil: number | null
  lastFailureAt: number
}

interface BrakeRow {
  windowStartedAt: number
  failures: number
  lockedUntil: number | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISO_START = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
const CURSOR_DIGITS = 12

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseTime(value: unknown): number | null {
  if (typeof value !== 'string' || !ISO_START.test(value)) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

function iso(ms: number): string {
  return new Date(ms).toISOString()
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function itemJson<D>(id: string, row: ItemRow<D>) {
  return { id, updatedAt: iso(row.updatedAt), deleted: row.deletedAt !== null, data: row.data }
}

function attendanceJson(row: AttendanceRow): PulledAttendance {
  return {
    festivalId: row.festivalId,
    personId: row.personId,
    updatedAt: iso(row.updatedAt),
    coming: row.coming,
    deleted: row.deletedAt !== null,
  }
}

function lockedAnswer(until: number, now: number): CheckResult {
  return { status: 'locked', retryAfterS: Math.ceil((until - now) / 1000) }
}

export class FakeSupabase {
  /** Read by the transports under test: when true they behave as if the network were down. */
  offline = false
  /** Free-plan pause: the e2e mock answers HTTP 540 and the fake transport `offline` (research R2). */
  paused = false
  readonly calls: Array<{ fn: FakeFunction; body: Record<string, unknown>; ip: string }> = []

  private readonly now: () => number
  private code: string | null = null
  private readonly tokens = new Set<string>()
  private seq = 0
  private readonly festivals = new Map<string, ItemRow<FestivalData>>()
  private readonly people = new Map<string, ItemRow<PersonData>>()
  private readonly attendance = new Map<string, AttendanceRow>()
  private readonly failures = new Map<string, FailureRow>()
  private brake: BrakeRow | null = null

  constructor(options: { now?: () => number } = {}) {
    this.now = options.now ?? Date.now
  }

  /** Same as the owner's `select fft_set_code(code)`: sets the code and revokes every token. */
  changeCode(code: string): void {
    const trimmed = code.trim()
    if (trimmed.length < LIMITS.minCodeLength) throw new FakeRaise(`fft: code must be at least ${LIMITS.minCodeLength} characters`)
    this.code = trimmed
    this.tokens.clear()
  }

  /** A valid device token without going through fft_check (a device that joined earlier). */
  issueToken(): string {
    if (this.code === null) throw new Error('FakeSupabase: set a code first')
    const token = randomToken()
    this.tokens.add(token)
    return token
  }

  /** Global brake on for `seconds`: every fft_check answers locked. */
  lockFor(seconds: number): void {
    const now = this.now()
    this.brake = { windowStartedAt: this.brake?.windowStartedAt ?? now, failures: this.brake?.failures ?? 0, lockedUntil: now + seconds * 1000 }
  }

  /** Moves one client's failure times `hours` into the past, as a test would age the SQL row. */
  ageFailures(client: string, hours: number): void {
    const row = this.failures.get(client)
    if (!row) return
    row.lastFailureAt -= hours * 3_600_000
    row.windowStartedAt -= hours * 3_600_000
  }

  /** The clients that still have a failure row, sorted like `order by client`. */
  failureClients(): string[] {
    return [...this.failures.keys()].sort()
  }

  /** One RPC call with its JSON body, answered with the function's jsonb; throws FakeRaise where the SQL raises. */
  handle(fn: FakeFunction, body: Record<string, unknown>, ip = 'unknown'): FakeAnswer {
    this.calls.push({ fn, body, ip })
    if (fn === 'fft_check') return this.check(typeof body.p_code === 'string' ? body.p_code : '', ip)
    const token = typeof body.p_token === 'string' ? body.p_token : ''
    if (fn === 'fft_pull') return this.pull(token, typeof body.p_since === 'string' ? body.p_since : null)
    return this.push(token, body.p_changes)
  }

  private nextSeq(): number {
    this.seq += 1
    return this.seq
  }

  private check(code: string, client: string): CheckResult {
    const now = this.now()
    const row = this.failures.get(client)
    const until = Math.max(this.brake?.lockedUntil ?? 0, row?.lockedUntil ?? 0)
    // During a lock: nothing counted, so a flood cannot extend it.
    if (until > now) return lockedAnswer(until, now)

    if (this.code !== null && code.trim() === this.code) {
      this.failures.delete(client)
      const token = randomToken()
      this.tokens.add(token)
      return { status: 'ok', token }
    }

    // Forgotten clients (no failure for clientReset, not locked) are pruned, like the SQL.
    for (const [key, stale] of this.failures) {
      if (stale.lastFailureAt < now - LIMITS.clientResetMs && (stale.lockedUntil ?? 0) <= now) this.failures.delete(key)
    }
    const failure = this.failures.get(client) ?? { failures: 0, windowStartedAt: now, lockCount: 0, lockedUntil: null, lastFailureAt: now }
    const forgotten = failure.lastFailureAt < now - LIMITS.clientResetMs
    if (forgotten) failure.lockCount = 0
    if (forgotten || failure.windowStartedAt < now - LIMITS.failureWindowMs) {
      failure.failures = 1
      failure.windowStartedAt = now
    } else {
      failure.failures += 1
    }
    failure.lastFailureAt = now
    if (failure.failures >= LIMITS.failuresBeforeLock) {
      const lockMs = Math.min(LIMITS.firstLockMs * 2 ** Math.min(failure.lockCount, 20), LIMITS.maxLockMs)
      failure.lockCount += 1
      failure.lockedUntil = now + lockMs
      failure.failures = 0
      failure.windowStartedAt = now
    }
    this.failures.set(client, failure)

    const brake = this.brake ?? { windowStartedAt: now, failures: 0, lockedUntil: null }
    if (brake.windowStartedAt < now - LIMITS.brakeWindowMs) {
      brake.failures = 1
      brake.windowStartedAt = now
    } else {
      brake.failures += 1
    }
    if (brake.failures >= LIMITS.brakeFailures) {
      brake.lockedUntil = now + LIMITS.brakeLockMs
      brake.failures = 0
      brake.windowStartedAt = now
    }
    this.brake = brake

    const after = Math.max(brake.lockedUntil ?? 0, failure.lockedUntil ?? 0)
    return after > now ? lockedAnswer(after, now) : { status: 'wrong' }
  }

  private pull(token: string, since: string | null): PullPayload {
    if (!this.tokens.has(token)) return { status: 'rejected' }
    const after = since === null ? -1 : Number(since)
    const bySeq = <T extends { seq: number }>(a: T, b: T) => a.seq - b.seq
    const festivals = [...this.festivals].filter(([, r]) => r.seq > after).sort(([, a], [, b]) => bySeq(a, b))
    const people = [...this.people].filter(([, r]) => r.seq > after).sort(([, a], [, b]) => bySeq(a, b))
    const attendance = [...this.attendance.values()].filter((r) => r.seq > after).sort(bySeq)
    const last = Math.max(-1, ...festivals.map(([, r]) => r.seq), ...people.map(([, r]) => r.seq), ...attendance.map((r) => r.seq))
    return {
      status: 'ok',
      cursor: last < 0 ? since : String(last).padStart(CURSOR_DIGITS, '0'),
      festivals: festivals.map(([id, r]) => itemJson(id, r)),
      people: people.map(([id, r]) => itemJson(id, r)),
      attendance: attendance.map(attendanceJson),
    }
  }

  private push(token: string, changes: unknown): PushResult {
    if (!this.tokens.has(token)) return { status: 'rejected' }
    if (!Array.isArray(changes)) throw new FakeRaise('fft: changes must be a json array')
    if (changes.length > LIMITS.maxChanges) throw new FakeRaise(`fft: at most ${LIMITS.maxChanges} changes per push`)
    const cap = this.now() + LIMITS.futureCapMs
    return { status: 'ok', results: changes.map((change: unknown) => this.apply(change, cap)) }
  }

  private apply(change: unknown, cap: number): PushItemResult {
    if (!isObject(change)) return { key: '', accepted: false }
    const parsed = parseTime(change.updatedAt)
    const at = parsed === null ? null : Math.min(parsed, cap)
    const kind = change.kind

    if (kind === 'festival' || kind === 'person') {
      const id = typeof change.id === 'string' ? change.id : ''
      const key = `${kind}:${id}`
      if (!UUID.test(id) || at === null || typeof change.deleted !== 'boolean') return { key, accepted: false }
      let data: Record<string, unknown> | null = null
      if (!change.deleted) {
        if (!isObject(change.data) || new TextEncoder().encode(JSON.stringify(change.data)).length > LIMITS.maxDataBytes) {
          return { key, accepted: false }
        }
        data = change.data
      }
      // Like the SQL, the fake stores any object as data: clients validate pulled rows (research R5).
      return kind === 'festival'
        ? this.applyItem(this.festivals, 'festivalId', id.toLowerCase(), key, at, data as FestivalData | null)
        : this.applyItem(this.people, 'personId', id.toLowerCase(), key, at, data as PersonData | null)
    }

    if (kind === 'attendance') {
      const festivalId = typeof change.festivalId === 'string' ? change.festivalId : ''
      const personId = typeof change.personId === 'string' ? change.personId : ''
      const key = `attendance:${festivalId}:${personId}`
      if (!UUID.test(festivalId) || !UUID.test(personId) || at === null || typeof change.coming !== 'boolean') {
        return { key, accepted: false }
      }
      return this.applyAttendance(festivalId.toLowerCase(), personId.toLowerCase(), key, at, change.coming)
    }

    return { key: typeof change.key === 'string' ? change.key : '', accepted: false }
  }

  /** `data === null` is a deletion: final, always accepted, cascaded to attendance. */
  private applyItem<D extends FestivalData | PersonData>(
    table: Map<string, ItemRow<D>>,
    parent: 'festivalId' | 'personId',
    id: string,
    key: string,
    at: number,
    data: D | null,
  ): PushItemResult {
    const row = table.get(id)
    const now = this.now()
    if (data === null) {
      table.set(id, {
        updatedAt: row ? Math.max(row.updatedAt, at) : at,
        deletedAt: row?.deletedAt ?? now,
        data: null,
        seq: this.nextSeq(),
      })
      for (const pair of this.attendance.values()) {
        if (pair[parent] === id && (pair.coming || pair.deletedAt === null)) {
          pair.coming = false
          pair.deletedAt ??= now
          pair.seq = this.nextSeq()
        }
      }
      return { key, accepted: true }
    }
    if (row && (row.deletedAt !== null || row.updatedAt >= at)) {
      // D is FestivalData or PersonData, so the row is a PulledFestival or a PulledPerson.
      return { key, accepted: false, current: itemJson(id, row) as PulledRow }
    }
    table.set(id, { updatedAt: at, deletedAt: null, data, seq: this.nextSeq() })
    return { key, accepted: true }
  }

  private applyAttendance(festivalId: string, personId: string, key: string, at: number, coming: boolean): PushItemResult {
    const pairKey = `${festivalId}:${personId}`
    const row = this.attendance.get(pairKey)
    const parentGone =
      this.festivals.get(festivalId)?.deletedAt != null || this.people.get(personId)?.deletedAt != null
    if (parentGone || (row && row.updatedAt >= at)) {
      return row ? { key, accepted: false, current: attendanceJson(row) } : { key, accepted: false }
    }
    this.attendance.set(pairKey, { festivalId, personId, coming, updatedAt: at, deletedAt: null, seq: this.nextSeq() })
    return { key, accepted: true }
  }
}
