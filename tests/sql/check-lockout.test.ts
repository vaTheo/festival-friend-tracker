// T009: fft_check tokens and lockout (FR-022, FR-023, research R3–R4, contract constants).
import { createHash } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { freshDatabase, type FreshDatabase } from './db.ts'
import { CODE, at, check, festivalChange, join, pull, push, setCode, uuid } from './fft.ts'

const A = '203.0.113.10'
const B = '203.0.113.20'
const WRONG = 'pas-le-bon-code'

let db: FreshDatabase

beforeAll(async () => {
  db = await freshDatabase()
})

afterAll(async () => {
  await db?.drop()
})

beforeEach(async () => {
  await db.client.query(
    'truncate public.groups, public.festivals, public.people, public.attendance, public.device_tokens, public.check_failures, public.check_brake cascade',
  )
})

async function wrongTimes(ip: string, times: number): Promise<string[]> {
  const statuses: string[] = []
  for (let i = 0; i < times; i += 1) statuses.push((await check(db, ip, WRONG)).status)
  return statuses
}

async function clientRow(ip: string) {
  const { rows } = await db.client.query<{ failures: number; lock_count: number; locked_until: Date | null }>(
    'select failures, lock_count, locked_until from public.check_failures where client = $1',
    [ip],
  )
  return rows[0]
}

function retryAfter(result: Awaited<ReturnType<typeof check>>): number {
  if (result.status !== 'locked') throw new Error(`expected locked, got ${JSON.stringify(result)}`)
  return result.retryAfterS
}

async function expireLocks(): Promise<void> {
  await db.client.query("update public.check_failures set locked_until = now() - interval '1 second'")
  await db.client.query("update public.check_brake set locked_until = now() - interval '1 second'")
}

// Given a group code
// When a device checks the right code
// Then it gets a 64-hex token whose sha256 is stored, and the token pulls
test('right code returns a token stored as its sha256', async () => {
  await setCode(db, CODE)
  const result = await check(db, A, CODE)
  if (result.status !== 'ok') throw new Error(JSON.stringify(result))
  expect(result.token).toMatch(/^[0-9a-f]{64}$/)
  const { rows } = await db.client.query<{ token_hash: Buffer }>('select token_hash from public.device_tokens')
  expect(rows).toHaveLength(1)
  expect(rows[0].token_hash.toString('hex')).toBe(createHash('sha256').update(result.token).digest('hex'))
  expect((await pull(db, result.token, null)).status).toBe('ok')
})

// Given a group code, then no group at all
// When a device checks a wrong code
// Then the answer is wrong both times
test('wrong code, and any code before the owner set one, is wrong', async () => {
  expect(await check(db, A, CODE)).toEqual({ status: 'wrong' })
  await setCode(db, CODE)
  expect(await check(db, A, WRONG)).toEqual({ status: 'wrong' })
})

// Given client A typed 4 wrong codes
// When it types a 5th wrong code, then the right one
// Then both are locked for about 15 minutes while client B still gets in
test('5 wrong codes lock one client for 15 minutes, not the others', async () => {
  await setCode(db, CODE)
  expect(await wrongTimes(A, 4)).toEqual(['wrong', 'wrong', 'wrong', 'wrong'])
  const fifth = retryAfter(await check(db, A, WRONG))
  expect(fifth).toBeGreaterThanOrEqual(890)
  expect(fifth).toBeLessThanOrEqual(900)
  expect(retryAfter(await check(db, A, CODE))).toBeLessThanOrEqual(900)
  expect((await check(db, B, CODE)).status).toBe('ok')
})

// Given client A locked
// When the lock time passes and A types the right code
// Then A gets in and its failure row is gone
test('an expired lock lets the right code in and clears the client', async () => {
  await setCode(db, CODE)
  await wrongTimes(A, 5)
  await expireLocks()
  expect((await check(db, A, CODE)).status).toBe('ok')
  expect(await clientRow(A)).toBeUndefined()
})

// Given client A was locked once and the lock passed
// When it fails 5 more times
// Then the second lock lasts about 30 minutes
test('a second lock doubles to 30 minutes', async () => {
  await setCode(db, CODE)
  await wrongTimes(A, 5)
  await expireLocks()
  expect(await wrongTimes(A, 4)).toEqual(['wrong', 'wrong', 'wrong', 'wrong'])
  const second = retryAfter(await check(db, A, WRONG))
  expect(second).toBeGreaterThanOrEqual(1790)
  expect(second).toBeLessThanOrEqual(1800)
  expect((await clientRow(A)).lock_count).toBe(2)
})

// Given a client already locked many times
// When it is locked again
// Then the lock is capped at 24 hours
test('locks are capped at 24 hours', async () => {
  await setCode(db, CODE)
  await wrongTimes(A, 5)
  await db.client.query("update public.check_failures set lock_count = 40, locked_until = now() - interval '1 second'")
  await wrongTimes(A, 4)
  const capped = retryAfter(await check(db, A, WRONG))
  expect(capped).toBeGreaterThanOrEqual(86_390)
  expect(capped).toBeLessThanOrEqual(86_400)
})

// Given a client with 4 failures and 3 locks, the last failure 25 hours ago
// When it fails once more, then 4 more times
// Then the first is only wrong and the next lock is back to 15 minutes
test('24 hours without failure resets the client', async () => {
  await setCode(db, CODE)
  await wrongTimes(A, 4)
  await db.client.query(
    "update public.check_failures set lock_count = 3, last_failure_at = now() - interval '25 hours', window_started_at = now() - interval '25 hours'",
  )
  expect(await check(db, A, WRONG)).toEqual({ status: 'wrong' })
  expect(await wrongTimes(A, 3)).toEqual(['wrong', 'wrong', 'wrong'])
  expect(retryAfter(await check(db, A, WRONG))).toBeLessThanOrEqual(900)
  expect((await clientRow(A)).lock_count).toBe(1)
})

// Given client A typed 4 wrong codes 16 minutes ago
// When it types a wrong code now
// Then the old window is forgotten and it is not locked
test('failures older than the 15-minute window are forgotten', async () => {
  await setCode(db, CODE)
  await wrongTimes(A, 4)
  await db.client.query("update public.check_failures set window_started_at = now() - interval '16 minutes'")
  expect(await check(db, A, WRONG)).toEqual({ status: 'wrong' })
  expect((await clientRow(A)).failures).toBe(1)
})

// Given 100 different clients
// When each types one wrong code
// Then every client, and a new one, is locked about 15 minutes by the global brake
test('100 failures in an hour lock every client', async () => {
  await setCode(db, CODE)
  const ips = Array.from({ length: 100 }, (_, i) => `198.18.0.${i + 1}`)
  // Each wrong code costs one bcrypt: spread them over 5 connections (also exercises concurrent counting).
  const lanes = await Promise.all(Array.from({ length: 5 }, () => db.connect()))
  await Promise.all(
    lanes.map(async (lane, l) => {
      for (const ip of ips.filter((_, i) => i % lanes.length === l)) {
        await db.asAnon(lane, ip, (c) => c.query('select public.fft_check($1)', [WRONG]))
      }
    }),
  )
  const brake = await db.client.query<{ failures: number }>('select failures from public.check_brake')
  expect(brake.rows).toEqual([{ failures: 0 }])
  for (const ip of [...ips, '192.0.2.99']) {
    const wait = retryAfter(await check(db, ip, CODE))
    expect(wait).toBeGreaterThanOrEqual(890)
    expect(wait).toBeLessThanOrEqual(900)
  }
})

// Given client A locked and, separately, the global brake on
// When a device holding a valid token pulls and pushes
// Then both work: the lockout only guards fft_check
test('a valid token keeps pulling and pushing during both locks', async () => {
  const token = await join(db)
  await wrongTimes(A, 5)
  expect((await pull(db, token, null)).status).toBe('ok')
  expect((await push(db, token, [festivalChange(uuid(), at(1), 'Pendant le verrou')])).status).toBe('ok')
  await db.client.query("update public.check_brake set locked_until = now() + interval '15 minutes'")
  expect(retryAfter(await check(db, B, CODE))).toBeGreaterThan(0)
  expect((await pull(db, token, null)).status).toBe('ok')
  expect((await push(db, token, [festivalChange(uuid(), at(2), 'Pendant le frein')])).status).toBe('ok')
})

// Given client A locked, and the global brake on
// When more wrong codes arrive during the locks
// Then no failure is counted for the client nor for the brake
test('no failure is counted while locked', async () => {
  await setCode(db, CODE)
  await wrongTimes(A, 5)
  const before = await clientRow(A)
  await wrongTimes(A, 3)
  expect(await clientRow(A)).toEqual(before)
  const brakeBefore = await db.client.query('select failures from public.check_brake')
  await db.client.query("update public.check_brake set locked_until = now() + interval '15 minutes'")
  await wrongTimes(B, 3)
  expect(await clientRow(B)).toBeUndefined()
  const brakeAfter = await db.client.query('select failures from public.check_brake')
  expect(brakeAfter.rows).toEqual(brakeBefore.rows)
})

// Given requests coming through Cloudflare, a proxy chain, a bare proxy, or no header
// When each client fails 5 times
// Then the client id is cf-connecting-ip, else the first x-forwarded-for entry, else x-real-ip, else 'unknown'
test('client id follows cf-connecting-ip, x-forwarded-for, x-real-ip, unknown', async () => {
  await setCode(db, CODE)
  const cases: Array<[Record<string, string>, string]> = [
    [{ 'cf-connecting-ip': '192.0.2.1', 'x-forwarded-for': '10.0.0.1' }, '192.0.2.1'],
    [{ 'x-forwarded-for': ' 192.0.2.2 , 10.0.0.2' }, '192.0.2.2'],
    [{ 'x-real-ip': '192.0.2.3' }, '192.0.2.3'],
    [{ 'cf-connecting-ip': '' }, 'unknown'],
  ]
  for (const [headers, client] of cases) {
    await check(db, headers, WRONG)
    expect((await clientRow(client)).failures).toBe(1)
  }
})
