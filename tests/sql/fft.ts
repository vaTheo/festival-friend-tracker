// Calls of the fft functions as Supabase would make them (role anon, request headers), plus fixtures.
import { randomUUID } from 'node:crypto'
import type { Change, CheckResult, FestivalData, PullPayload, PushResult } from '@/sync/types'
import type { FreshDatabase, RequestHeaders } from './db.ts'

export const CODE = 'soleil-de-juin'
export const ANY_IP = '198.51.100.1'

async function call<T>(db: FreshDatabase, headers: RequestHeaders, sql: string, params: unknown[]): Promise<T> {
  return db.asAnon(db.client, headers, async (client) => {
    const { rows } = await client.query<{ r: T }>(`select ${sql} as r`, params)
    return rows[0].r
  })
}

/** Owner step, as `postgres` from the SQL editor. */
export async function setCode(db: FreshDatabase, code: string): Promise<void> {
  await db.client.query('select public.fft_set_code($1)', [code])
}

export function check(db: FreshDatabase, headers: RequestHeaders, code: string): Promise<CheckResult> {
  return call(db, headers, 'public.fft_check($1)', [code])
}

export function pull(db: FreshDatabase, token: string, since: string | null): Promise<PullPayload> {
  return call(db, ANY_IP, 'public.fft_pull($1, $2)', [token, since])
}

/** `changes` is typed loosely on purpose: tests also send malformed items. */
export function push(db: FreshDatabase, token: string, changes: readonly unknown[]): Promise<PushResult> {
  return call(db, ANY_IP, 'public.fft_push($1, $2::jsonb)', [token, JSON.stringify(changes)])
}

/** Sets the code and returns a fresh device token. */
export async function join(db: FreshDatabase, code = CODE): Promise<string> {
  await setCode(db, code)
  const result = await check(db, ANY_IP, code)
  if (result.status !== 'ok') throw new Error(`check refused: ${JSON.stringify(result)}`)
  return result.token
}

export function festivalData(name: string): FestivalData {
  return {
    name,
    startDate: '2027-07-01',
    endDate: '2027-07-03',
    startTime: null,
    endTime: null,
    camping: false,
    musicStyle: 'Électro',
    volunteering: false,
    eventUrl: null,
    ticketUrl: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
  }
}

export function festivalChange(id: string, updatedAt: string, name: string): Change {
  return { kind: 'festival', key: `festival:${id}`, id, updatedAt, deleted: false, data: festivalData(name) }
}

export function festivalDelete(id: string, updatedAt: string): Change {
  return { kind: 'festival', key: `festival:${id}`, id, updatedAt, deleted: true }
}

export function personChange(id: string, updatedAt: string, name: string): Change {
  return { kind: 'person', key: `person:${id}`, id, updatedAt, deleted: false, data: { name, color: '#3B82F6' } }
}

export function personDelete(id: string, updatedAt: string): Change {
  return { kind: 'person', key: `person:${id}`, id, updatedAt, deleted: true }
}

export function attendanceChange(festivalId: string, personId: string, updatedAt: string, coming: boolean): Change {
  return { kind: 'attendance', key: `attendance:${festivalId}:${personId}`, festivalId, personId, updatedAt, coming }
}

export const uuid = randomUUID

/** Fixed past instants: `at(3)` = 2026-01-01T10:03:00.000Z. */
export function at(minute: number): string {
  return `2026-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`
}
