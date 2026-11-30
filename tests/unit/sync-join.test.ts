// T031: code answers, first join, rejoin and refusal (004 research R12, FR-004–FR-006, D19):
// pure transforms of src/sync/join.ts and the engine's submitCode on the fake server.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { AppData } from '@/domain/types'
import { BACKUP_PREFIX, DATA_KEY } from '@/storage/store'
import { acceptToken, firstJoin, lockMinutes, refuse, rejoin } from '@/sync/join'
import { defaultSyncState } from '@/sync/schema'
import type { Change, SyncState } from '@/sync/types'
import { CODE, device, emptyDoc, festival, festivalUpsert, OLD, storedSync, T0, uuid, type DeviceOptions } from '../support/fake-browser'
import { FakeSupabase } from '../support/fake-supabase'
import { callsOf } from '../support/fake-transport'

const TOKEN = 'c'.repeat(64)
const local: AppData = {
  version: 2,
  festivals: [festival('f-local', 'Local')],
  people: [{ id: 'p-local', name: 'Théo', color: '#2563EB', updatedAt: OLD }],
  attendance: [{ festivalId: 'f-local', personId: 'p-local', updatedAt: OLD }],
}
const pair: Change = { kind: 'attendance', key: 'attendance:f-local:p-local', festivalId: 'f-local', personId: 'p-local', updatedAt: OLD, coming: true }

describe('pure transforms', () => {
  const never: SyncState = { ...defaultSyncState(), cursor: 'stale', queue: [pair], lastOutcome: 'offline' }
  const refused: SyncState = { ...defaultSyncState(), joined: true, notice: 'code-changed', cursor: 'kept', queue: [pair], lastOutcome: 'rejected' }

  // Given a device that never joined, with a local document and queue
  // When the first token is accepted
  // Then the document is an empty v2 one, queue and cursor cleared, token stored, joined
  test('firstJoin', () => {
    const { data, sync } = firstJoin(TOKEN)(local, never)
    expect(data).toEqual(emptyDoc())
    expect(sync).toEqual({ ...never, joined: true, token: TOKEN, notice: null, cursor: null, queue: [], lastOutcome: null })
  })

  // Given a device whose token was refused
  // When a new token is accepted
  // Then document, queue and cursor are kept, the notice cleared
  test('rejoin', () => {
    const { data, sync } = rejoin(TOKEN)(local, refused)
    expect(data).toBe(local)
    expect(sync).toEqual({ ...refused, token: TOKEN, notice: null, lastOutcome: null })
  })

  // Given either device
  // When acceptToken runs
  // Then `joined` picks the first-join or the rejoin path
  test('acceptToken picks the path from joined', () => {
    expect(acceptToken(TOKEN)(local, never).data).toEqual(emptyDoc())
    expect(acceptToken(TOKEN)(local, refused).data).toBe(local)
  })

  // Given a joined device
  // When the server refuses its token
  // Then token null, notice code-changed, outcome rejected; document, queue, cursor and joined kept
  test('refuse', () => {
    const state: SyncState = { ...refused, token: TOKEN, notice: null, lastOutcome: 'ok' }
    const { data, sync } = refuse(local, state)
    expect(data).toBe(local)
    expect(sync).toEqual({ ...state, token: null, notice: 'code-changed', lastOutcome: 'rejected' })
  })

  // Given seconds left on a lock
  // When converted for "Trop d'essais, réessaie dans N min"
  // Then minutes are rounded up, at least 1
  test('lockMinutes', () => {
    expect(lockMinutes(61)).toBe(2)
    expect(lockMinutes(900)).toBe(15)
    expect(lockMinutes(60)).toBe(1)
    expect(lockMinutes(0)).toBe(1)
  })
})

describe('submitCode on the fake server', () => {
  let fake: FakeSupabase

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(T0) })
    fake = new FakeSupabase({ now: () => Date.now() })
    fake.changeCode(CODE)
  })

  afterEach(() => vi.useRealTimers())

  const setup = (options: DeviceOptions = {}) => device(fake, options)

  // Given a field holding only spaces
  // When submitted
  // Then "empty" and no server call
  test('empty after trim: no transport call', async () => {
    const d = setup()
    expect(await d.engine.submitCode('   ')).toEqual({ error: 'empty' })
    expect(d.transport.calls).toEqual([])
  })

  // Given a wrong code, an offline server, then locks of 61 s and 900 s
  // When submitted
  // Then wrong, offline, locked 2 min and locked 15 min; nothing stored
  test('wrong, offline and locked answers', async () => {
    const d = setup()
    const before = d.storage.items.get('fft:sync')
    expect(await d.engine.submitCode('pas-le-bon-code')).toEqual({ error: 'wrong' })
    fake.offline = true
    expect(await d.engine.submitCode(CODE)).toEqual({ error: 'offline' })
    fake.offline = false
    fake.lockFor(61)
    expect(await d.engine.submitCode(CODE)).toEqual({ error: 'locked', minutes: 2 })
    fake.lockFor(900)
    expect(await d.engine.submitCode(CODE)).toEqual({ error: 'locked', minutes: 15 })
    expect(d.storage.items.get('fft:sync')).toBe(before)
    expect(d.store.getState().sync?.token).toBeNull()
  })

  // Given a device that never joined, with a local calendar, a queue of local edits and a stale cursor
  // When the right code is entered (padded with spaces)
  // Then backup, the group's calendar replaces the local one, token stored, full pull, nothing pushed
  test('first join: backup, replace, full pull, nothing pushed (D19, FR-005)', async () => {
    const group = festival(uuid(), 'Du groupe', T0)
    fake.handle('fft_push', { p_token: fake.issueToken(), p_changes: [festivalUpsert(group)] })
    const d = setup({ data: local, me: 'p-local', sync: { cursor: 'stale', queue: [pair] } })
    const raw = d.storage.items.get(DATA_KEY)
    expect(await d.engine.submitCode(`  ${CODE}  `)).toEqual({ ok: true })
    expect(d.transport.calls.map((c) => c.fn)).toEqual(['fft_check', 'fft_pull'])
    expect(callsOf(d.transport, 'fft_pull')[0].body.p_since).toBeNull()
    expect(d.storage.items.get(`${BACKUP_PREFIX}${T0}`)).toBe(raw)
    expect(d.store.getState().data).toEqual({ ...emptyDoc(), festivals: [group] })
    expect(d.store.getState().me).toBeNull()
    const sync = storedSync(d.storage)
    expect(sync).toMatchObject({ joined: true, notice: null, queue: [], lastOutcome: 'ok' })
    expect(sync.token).toMatch(/^[0-9a-f]{64}$/)
    expect(sync.cursor).toBe((callsOf(d.transport, 'fft_pull')[0].answer as { cursor: string }).cursor)
  })

  // Given a device that never joined, with an empty calendar
  // When the right code is entered
  // Then no backup is taken
  test('first join of an empty calendar: no backup', async () => {
    const d = setup()
    expect(await d.engine.submitCode(CODE)).toEqual({ ok: true })
    expect([...d.storage.items.keys()].filter((k) => k.startsWith(BACKUP_PREFIX))).toEqual([])
  })

  // Given a device whose token was refused, with a kept queue and cursor, and a new row on the server
  // When the new code is entered
  // Then backup before the first pull, notice cleared, kept queue pushed, pull from the kept cursor (FR-006)
  test('rejoin: backup, queue pushed, pull from the kept cursor', async () => {
    const f = uuid()
    const p = uuid()
    const writer = fake.issueToken()
    fake.handle('fft_push', { p_token: writer, p_changes: [festivalUpsert(festival(uuid(), 'Ancien', OLD))] })
    const cursor = (fake.handle('fft_pull', { p_token: writer, p_since: null }) as { cursor: string }).cursor
    fake.changeCode('nouveau-code-2027')
    fake.handle('fft_push', { p_token: fake.issueToken(), p_changes: [festivalUpsert(festival(uuid(), 'Nouveau', T0))] })
    const data: AppData = { ...emptyDoc(), festivals: [festival(f, 'Hors ligne')] }
    const queue: Change[] = [
      festivalUpsert(festival(f, 'Hors ligne')),
      { kind: 'person', key: `person:${p}`, id: p, updatedAt: T0, deleted: false, data: { name: 'Léa', color: '#16A34A' } },
    ]
    const d = setup({ data, sync: { joined: true, token: null, notice: 'code-changed', lastOutcome: 'rejected', cursor, queue } })
    const raw = d.storage.items.get(DATA_KEY)
    expect(await d.engine.submitCode('nouveau-code-2027')).toEqual({ ok: true })
    expect(d.transport.calls.map((c) => c.fn)).toEqual(['fft_check', 'fft_push', 'fft_pull'])
    expect(callsOf(d.transport, 'fft_push')[0].body.p_changes).toEqual(queue)
    expect(callsOf(d.transport, 'fft_pull')[0].body.p_since).toBe(cursor)
    // The backup holds the document as it was before the pull brought "Nouveau".
    expect(d.storage.items.get(`${BACKUP_PREFIX}${T0}`)).toBe(raw)
    expect(d.store.getState().data.festivals.map((x) => x.name).sort()).toEqual(['Hors ligne', 'Nouveau'])
    expect(storedSync(d.storage)).toMatchObject({ joined: true, notice: null, queue: [], lastOutcome: 'ok' })
  })

  // Given a joined device with a local calendar already in the group, and nothing new on the server
  // When the code is entered three times, an hour apart, without any change in between
  // Then a single fft:data:backup-* key exists: re-entering the code does not pile up identical copies
  test('rejoin with an unchanged calendar adds no duplicate backup', async () => {
    const shared = festival(uuid(), 'Partagé', OLD)
    const token = fake.issueToken()
    fake.handle('fft_push', { p_token: token, p_changes: [festivalUpsert(shared)] })
    const cursor = (fake.handle('fft_pull', { p_token: token, p_since: null }) as { cursor: string }).cursor
    const d = setup({ data: { ...emptyDoc(), festivals: [shared] }, sync: { joined: true, token: null, notice: 'code-changed', cursor } })
    for (let i = 0; i < 3; i++) {
      expect(await d.engine.submitCode(CODE)).toEqual({ ok: true })
      vi.advanceTimersByTime(3_600_000)
    }
    expect([...d.storage.items.keys()].filter((k) => k.startsWith(BACKUP_PREFIX))).toEqual([`${BACKUP_PREFIX}${T0}`])
  })

  // Given a wrong attempt, then a first join and a sync with an edit
  // When every stored value is inspected
  // Then the code appears nowhere (FR-004)
  test('the code is never written to storage', async () => {
    const d = setup({ data: local })
    await d.engine.submitCode('mauvais-code-1')
    await d.engine.submitCode(CODE)
    d.store.update((data) => ({ ...data, festivals: [festival(uuid(), 'Après')] }))
    await d.engine.syncNow()
    for (const value of d.storage.items.values()) {
      expect(value).not.toContain(CODE)
      expect(value).not.toContain('mauvais-code-1')
    }
  })

  // Given a read-only store
  // When a code is entered
  // Then "storage" without any server call: the token could not be kept
  test('read-only store: storage error, no call', async () => {
    const d = setup({ data: { ...emptyDoc(), version: 3 } as unknown as AppData })
    expect(await d.engine.submitCode(CODE)).toEqual({ error: 'storage' })
    expect(d.transport.calls).toEqual([])
  })
})
