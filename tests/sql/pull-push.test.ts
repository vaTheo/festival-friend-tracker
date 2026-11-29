// T010: fft_pull cursor and fft_push rules (FR-011, FR-016, FR-025–FR-027, research R6–R7).
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import type { PullPayload, PushResult } from '@/sync/types'
import { freshDatabase, type FreshDatabase } from './db.ts'
import {
  ANY_IP,
  at,
  attendanceChange,
  festivalChange,
  festivalData,
  festivalDelete,
  join,
  personChange,
  personDelete,
  pull,
  push,
  setCode,
  uuid,
} from './fft.ts'

const ISO_MS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

let db: FreshDatabase
let token: string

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
  token = await join(db)
})

function ok(result: PullPayload): Extract<PullPayload, { status: 'ok' }> {
  if (result.status !== 'ok') throw new Error(`pull ${JSON.stringify(result)}`)
  return result
}

function results(result: PushResult) {
  if (result.status !== 'ok') throw new Error(`push ${JSON.stringify(result)}`)
  return result.results
}

// Given festivals, a person, attendance and a tombstone on the server
// When a device pulls with a null cursor
// Then it gets every row, tombstones included, with a cursor
test('a null cursor pulls everything, tombstones included', async () => {
  const [f1, f2, p] = [uuid(), uuid(), uuid()]
  results(
    await push(db, token, [
      festivalChange(f1, at(1), 'Hadra'),
      festivalChange(f2, at(1), 'Hellfest'),
      personChange(p, at(1), 'Théo'),
      attendanceChange(f1, p, at(2), true),
      festivalDelete(f2, at(3)),
    ]),
  )
  const all = ok(await pull(db, token, null))
  expect(all.cursor).toEqual(expect.any(String))
  expect(all.festivals).toEqual([
    { id: f1, updatedAt: at(1), deleted: false, data: festivalData('Hadra') },
    { id: f2, updatedAt: at(3), deleted: true, data: null },
  ])
  expect(all.people).toEqual([{ id: p, updatedAt: at(1), deleted: false, data: { name: 'Théo', color: '#3B82F6' } }])
  expect(all.attendance).toEqual([{ festivalId: f1, personId: p, updatedAt: at(2), coming: true, deleted: false }])
})

// Given a device that pulled once
// When it pulls again with that cursor, then another device pushes and it pulls again
// Then the second pull is empty with the same cursor and the third returns only the push
test('cursor round-trip returns only newer rows and keeps the cursor when empty', async () => {
  results(await push(db, token, [festivalChange(uuid(), at(1), 'Avant')]))
  const first = ok(await pull(db, token, null))
  const empty = ok(await pull(db, token, first.cursor))
  expect(empty).toEqual({ status: 'ok', cursor: first.cursor, festivals: [], people: [], attendance: [] })
  const later = uuid()
  results(await push(db, token, [festivalChange(later, at(2), 'Après')]))
  const next = ok(await pull(db, token, first.cursor))
  expect(next.festivals.map((f) => f.id)).toEqual([later])
  expect(next.cursor).not.toBe(first.cursor)
})

// Given a stored festival
// When a newer update, then an equal and an older one arrive
// Then the newer is accepted and the others refused with the stored row as current
test('festival LWW: strictly newer wins, equal and older refused with current', async () => {
  const id = uuid()
  expect(results(await push(db, token, [festivalChange(id, at(5), 'v1')]))).toEqual([
    { key: `festival:${id}`, accepted: true },
  ])
  expect(results(await push(db, token, [festivalChange(id, at(6), 'v2')]))).toEqual([
    { key: `festival:${id}`, accepted: true },
  ])
  const stored = { id, updatedAt: at(6), deleted: false, data: festivalData('v2') }
  expect(results(await push(db, token, [festivalChange(id, at(6), 'égal'), festivalChange(id, at(4), 'vieux')]))).toEqual([
    { key: `festival:${id}`, accepted: false, current: stored },
    { key: `festival:${id}`, accepted: false, current: stored },
  ])
})

// Given a stored person
// When a newer, an equal and an older update arrive
// Then only the newer is accepted
test('person LWW likewise', async () => {
  const id = uuid()
  results(await push(db, token, [personChange(id, at(5), 'Théo')]))
  const res = results(
    await push(db, token, [personChange(id, at(6), 'Théo B'), personChange(id, at(6), 'Égal'), personChange(id, at(1), 'Vieux')]),
  )
  const current = { id, updatedAt: at(6), deleted: false, data: { name: 'Théo B', color: '#3B82F6' } }
  expect(res).toEqual([
    { key: `person:${id}`, accepted: true },
    { key: `person:${id}`, accepted: false, current },
    { key: `person:${id}`, accepted: false, current },
  ])
})

// Given a festival with two attendees
// When the festival is deleted
// Then it becomes a tombstone and both attendance rows are coming = false with deleted_at
test('deleting a festival tombstones it and cascades to its attendance', async () => {
  const [f, p1, p2] = [uuid(), uuid(), uuid()]
  results(
    await push(db, token, [
      festivalChange(f, at(1), 'Hadra'),
      personChange(p1, at(1), 'A'),
      personChange(p2, at(1), 'B'),
      attendanceChange(f, p1, at(2), true),
      attendanceChange(f, p2, at(2), true),
    ]),
  )
  const before = ok(await pull(db, token, null))
  expect(results(await push(db, token, [festivalDelete(f, at(3))]))).toEqual([{ key: `festival:${f}`, accepted: true }])
  const { rows } = await db.client.query('select data, deleted_at from public.festivals where id = $1', [f])
  expect(rows[0].data).toBeNull()
  expect(rows[0].deleted_at).toBeInstanceOf(Date)
  const after = ok(await pull(db, token, before.cursor))
  expect(after.festivals).toEqual([{ id: f, updatedAt: at(3), deleted: true, data: null }])
  expect(after.attendance).toHaveLength(2)
  expect(after.attendance.every((a) => !a.coming && a.deleted)).toBe(true)
})

// Given a person coming to a festival
// When the person is deleted
// Then the person is a tombstone and the attendance row is coming = false, deleted
test('deleting a person cascades likewise', async () => {
  const [f, p] = [uuid(), uuid()]
  results(await push(db, token, [festivalChange(f, at(1), 'F'), personChange(p, at(1), 'P'), attendanceChange(f, p, at(2), true)]))
  results(await push(db, token, [personDelete(p, at(3))]))
  const all = ok(await pull(db, token, null))
  expect(all.people).toEqual([{ id: p, updatedAt: at(3), deleted: true, data: null }])
  expect(all.attendance).toEqual([{ festivalId: f, personId: p, updatedAt: at(2), coming: false, deleted: true }])
})

// Given a deleted festival
// When an edit with a later updatedAt arrives
// Then it is refused with the tombstone as current
test('an edit after a delete is refused with the tombstone', async () => {
  const f = uuid()
  results(await push(db, token, [festivalChange(f, at(1), 'F'), festivalDelete(f, at(2))]))
  expect(results(await push(db, token, [festivalChange(f, at(9), 'Trop tard')]))).toEqual([
    { key: `festival:${f}`, accepted: false, current: { id: f, updatedAt: at(2), deleted: true, data: null } },
  ])
})

// Given an id the server never saw
// When a delete for it arrives
// Then a tombstone is inserted
test('deleting an unknown id inserts a tombstone', async () => {
  const f = uuid()
  expect(results(await push(db, token, [festivalDelete(f, at(4))]))).toEqual([{ key: `festival:${f}`, accepted: true }])
  expect(ok(await pull(db, token, null)).festivals).toEqual([{ id: f, updatedAt: at(4), deleted: true, data: null }])
})

// Given a deleted festival and a deleted person
// When attendance on either arrives
// Then it is refused
test('attendance on a tombstoned parent is refused', async () => {
  const [f, p, f2, p2] = [uuid(), uuid(), uuid(), uuid()]
  results(
    await push(db, token, [
      festivalChange(f, at(1), 'F'),
      personChange(p, at(1), 'P'),
      festivalChange(f2, at(1), 'F2'),
      personChange(p2, at(1), 'P2'),
      festivalDelete(f, at(2)),
      personDelete(p2, at(2)),
    ]),
  )
  const res = results(await push(db, token, [attendanceChange(f, p, at(5), true), attendanceChange(f2, p2, at(5), true)]))
  expect(res.map((r) => r.accepted)).toEqual([false, false])
})

// Given attendance pushed coming at 10:02
// When "not coming" arrives dated 10:01, then dated 10:03
// Then the older one is refused with current coming, the newer is accepted
test('attendance coming then not coming is ordered by updatedAt', async () => {
  const [f, p] = [uuid(), uuid()]
  results(await push(db, token, [festivalChange(f, at(1), 'F'), personChange(p, at(1), 'P'), attendanceChange(f, p, at(2), true)]))
  expect(results(await push(db, token, [attendanceChange(f, p, at(1), false), attendanceChange(f, p, at(3), false)]))).toEqual([
    {
      key: `attendance:${f}:${p}`,
      accepted: false,
      current: { festivalId: f, personId: p, updatedAt: at(2), coming: true, deleted: false },
    },
    { key: `attendance:${f}:${p}`, accepted: true },
  ])
  expect(ok(await pull(db, token, null)).attendance).toEqual([
    { festivalId: f, personId: p, updatedAt: at(3), coming: false, deleted: false },
  ])
})

// Given a device whose clock is one day ahead
// When it pushes a festival
// Then the stored updatedAt is at most now + 5 minutes
test('a far-future updatedAt is capped at now + 5 minutes', async () => {
  const f = uuid()
  const ahead = new Date(Date.now() + 86_400_000).toISOString()
  results(await push(db, token, [festivalChange(f, ahead, 'Futur')]))
  const { rows } = await db.client.query<{ capped: boolean }>(
    "select updated_at <= now() + interval '5 minutes' and updated_at > now() + interval '4 minutes' as capped from public.festivals where id = $1",
    [f],
  )
  expect(rows[0].capped).toBe(true)
})

// Given a valid token
// When 201 changes are pushed, or a non-array
// Then the call raises (HTTP 400 through PostgREST)
test('more than 200 changes raise', async () => {
  const many = Array.from({ length: 201 }, () => festivalChange(uuid(), at(1), 'X'))
  await expect(push(db, token, many)).rejects.toThrow()
  const two = Array.from({ length: 200 }, () => festivalChange(uuid(), at(1), 'X'))
  expect(results(await push(db, token, two))).toHaveLength(200)
  await expect(
    db.asAnon(db.client, ANY_IP, (c) => c.query("select public.fft_push($1, '{}'::jsonb)", [token])),
  ).rejects.toThrow()
})

// Given malformed changes (bad uuid, bad time, unknown kind, oversized data)
// When they are pushed among a valid one
// Then each is refused without current and the valid one is accepted
test('malformed changes are refused without current', async () => {
  const good = uuid()
  const res = results(
    await push(db, token, [
      { ...festivalChange(good, at(1), 'Bon'), id: 'pas-un-uuid', key: 'festival:pas-un-uuid' },
      { ...festivalChange(good, at(1), 'Bon'), updatedAt: 'hier' },
      { kind: 'concert', key: 'concert:x', id: good, updatedAt: at(1) },
      { ...festivalChange(good, at(1), 'Bon'), data: { ...festivalData('Gros'), notes: 'x'.repeat(40_000) } },
      { ...festivalChange(good, at(1), 'Bon'), data: 'texte' },
      { kind: 'attendance', key: 'attendance:a:b', festivalId: 'a', personId: good, updatedAt: at(1), coming: true },
      festivalChange(good, at(1), 'Bon'),
    ]),
  )
  expect(res.map((r) => r.accepted)).toEqual([false, false, false, false, false, false, true])
  expect(res.every((r) => !('current' in r))).toBe(true)
  expect(res[0].key).toBe('festival:pas-un-uuid')
})

// Given a token revoked by a new code
// When the device pulls or pushes
// Then both answer rejected
test('a revoked token is rejected for pull and push', async () => {
  await setCode(db, 'un-autre-code-2027')
  expect(await pull(db, token, null)).toEqual({ status: 'rejected' })
  expect(await push(db, token, [festivalChange(uuid(), at(1), 'X')])).toEqual({ status: 'rejected' })
  expect(await pull(db, 'f'.repeat(64), null)).toEqual({ status: 'rejected' })
})

// Given rows stored with microsecond precision
// When they are pulled
// Then every updatedAt is YYYY-MM-DDTHH:MM:SS.mmmZ
test('updatedAt in results uses millisecond UTC ISO', async () => {
  const [f, p] = [uuid(), uuid()]
  const microseconds = '2026-01-01T12:00:00.123456+02:00'
  results(await push(db, token, [festivalChange(f, microseconds, 'F'), personChange(p, at(1), 'P'), attendanceChange(f, p, at(2), true)]))
  const all = ok(await pull(db, token, null))
  const stamps = [...all.festivals, ...all.people, ...all.attendance].map((r) => r.updatedAt)
  expect(stamps.every((s) => ISO_MS.test(s))).toBe(true)
  expect(all.festivals[0].updatedAt).toBe('2026-01-01T10:00:00.123Z')
})

// Given client 2 holds an open fft_push transaction
// When client 1 starts a pull, then client 2 commits
// Then the pull waited for the push and no pushed row is skipped by the cursor (FR-026, R6)
test('a pull during an open push waits and never skips its rows', async () => {
  const before = ok(await pull(db, token, null))
  const pusher = await db.connect()
  const watcher = await db.connect()
  const f = uuid()
  await pusher.query('begin')
  await pusher.query('set local role anon')
  await pusher.query('select public.fft_push($1, $2::jsonb)', [token, JSON.stringify([festivalChange(f, at(7), 'Concurrent')])])

  const pending = pull(db, token, before.cursor)
  await expect
    .poll(async () => {
      const { rows } = await watcher.query(
        "select 1 from pg_stat_activity where wait_event_type = 'Lock' and wait_event = 'advisory' and query like '%fft_pull%'",
      )
      return rows.length
    })
    .toBe(1)
  await pusher.query('commit')

  const during = ok(await pending)
  const after = ok(await pull(db, token, during.cursor))
  const seen = [...during.festivals, ...after.festivals].map((row) => row.id)
  expect(seen).toContain(f)
  expect(during.festivals.map((row) => row.id)).toEqual([f])
})
