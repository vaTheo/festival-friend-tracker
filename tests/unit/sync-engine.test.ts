// T030: the sync engine on the fake server (004 research R11, FR-009, FR-013, FR-014, FR-016,
// FR-018–FR-021, SC-002): cycle, triggers, single cycle per tab, cross-tab lock, outcomes, status.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { AppData } from '@/domain/types'
import { DATA_KEY, ME_KEY, SYNC_KEY } from '@/storage/keys'
import { createAppStore } from '@/storage/store'
import { LOCK_RETRIES, syncView, type SyncEngine, type SyncStore } from '@/sync/engine'
import { defaultSyncState } from '@/sync/schema'
import type { Change, SyncState } from '@/sync/types'
import { device, emptyDoc, fakeLocks, festival, festivalUpsert, NOW, OLD, storedSync, uuid, type DeviceOptions } from '../support/fake-browser'
import { FakeSupabase } from '../support/fake-supabase'
import { callsOf } from '../support/fake-transport'
import { FakeStorage } from './fake-storage'

let fake: FakeSupabase
const engines: SyncEngine[] = []

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW) })
  fake = new FakeSupabase({ now: () => Date.now() })
  fake.changeCode('soleil-de-juin')
})

afterEach(() => {
  engines.splice(0).forEach((e) => e.stop())
  vi.useRealTimers()
})

/** A device that joined earlier: valid token, given document and queue. */
function joined(options: DeviceOptions = {}) {
  const d = device(fake, { ...options, sync: { joined: true, token: fake.issueToken(), ...options.sync } })
  engines.push(d.engine)
  return d
}

/** Lets a cycle started by an event or a timer run to its end (the fake answers at once). */
const flush = () => vi.advanceTimersByTimeAsync(0)

const pairChange = (festivalId: string, personId: string): Change => ({
  kind: 'attendance',
  key: `attendance:${festivalId}:${personId}`,
  festivalId,
  personId,
  updatedAt: NOW,
  coming: true,
})

/** Another device writes straight to the server. */
function serverHas(...changes: Change[]) {
  fake.handle('fft_push', { p_token: fake.issueToken(), p_changes: changes })
}

const addFestival = (data: AppData, id: string, name = 'Local') => ({
  ...data,
  festivals: [...data.festivals, festival(id, name, new Date().toISOString())],
})

describe('one cycle', () => {
  // Given 250 queued changes
  // When a cycle runs
  // Then they are pushed 100, 100, 50, then one pull, and the queue is empty
  test('pushes the queue in batches of 100, then pulls', async () => {
    const queue = Array.from({ length: 250 }, () => pairChange(uuid(), uuid()))
    const d = joined({ sync: { queue } })
    await d.engine.syncNow()
    expect(d.transport.calls.map((c) => c.fn)).toEqual(['fft_push', 'fft_push', 'fft_push', 'fft_pull'])
    expect(callsOf(d.transport, 'fft_push').map((c) => (c.body.p_changes as Change[]).length)).toEqual([100, 100, 50])
    expect(callsOf(d.transport, 'fft_push')[0].body.p_changes).toEqual(queue.slice(0, 100))
    expect(storedSync(d.storage).queue).toEqual([])
    expect(storedSync(d.storage).lastOutcome).toBe('ok')
    expect(storedSync(d.storage).lastSyncAt).toBe(NOW)
  })

  // Given the server holds a newer version of a festival this device edited, and a new person queued
  // When the push answers (before the pull)
  // Then the accepted and the refused entries leave the queue and the refused one shows the server's version
  test('accepted entries leave the queue, refused ones apply current (FR-016)', async () => {
    const f = uuid()
    const p = uuid()
    serverHas(festivalUpsert(festival(f, 'Serveur', NOW)))
    const local = festival(f, 'Local', OLD)
    const person: Change = { kind: 'person', key: `person:${p}`, id: p, updatedAt: NOW, deleted: false, data: { name: 'Léa', color: '#16A34A' } }
    const d = joined({ data: { ...emptyDoc(), festivals: [local] }, sync: { queue: [festivalUpsert(local), person] } })
    const pull = d.transport.pull
    let atPull: { data: AppData; queue: Change[] } | null = null
    d.transport.pull = (token, since) => {
      atPull = { data: d.store.getState().data, queue: d.store.getState().sync?.queue ?? [] }
      return pull(token, since)
    }
    await d.engine.syncNow()
    expect(atPull!.queue).toEqual([])
    expect(atPull!.data.festivals.map((x) => x.name)).toEqual(['Serveur'])
    expect(d.store.getState().data.festivals[0]).toEqual(festival(f, 'Serveur', NOW))
  })

  // Given the server holds rows
  // When two cycles run
  // Then the cursor of the first pull is stored verbatim and sent as p_since by the second
  test('the pulled cursor is stored verbatim and sent next time', async () => {
    serverHas(festivalUpsert(festival(uuid())))
    const d = joined()
    await d.engine.syncNow()
    const first = callsOf(d.transport, 'fft_pull')[0]
    expect(first.body.p_since).toBeNull()
    const cursor = (first.answer as { cursor: string }).cursor
    expect(typeof cursor).toBe('string')
    expect(storedSync(d.storage).cursor).toBe(cursor)
    await d.engine.syncNow()
    expect(callsOf(d.transport, 'fft_pull')[1].body.p_since).toBe(cursor)
  })

  // Given nothing new on the server and an empty queue
  // When a cycle runs
  // Then fft:sync records the outcome and fft:data is not written
  test('an empty pull writes nothing to fft:data', async () => {
    const d = joined({ data: { ...emptyDoc(), festivals: [festival(uuid())] } })
    d.storage.writes = []
    await d.engine.syncNow()
    expect(d.storage.writes).toEqual([SYNC_KEY])
  })
})

describe('triggers', () => {
  // Given a joined, visible device
  // When the engine starts, the page becomes visible again, gets focus, or the network returns
  // Then each runs one cycle; becoming hidden runs none
  test('start, visible, focus and online each run one cycle', async () => {
    const d = joined()
    const pulls = () => callsOf(d.transport, 'fft_pull').length
    d.engine.start()
    await flush()
    expect(pulls()).toBe(1)
    d.target.isVisible = false
    d.target.emit('visibilitychange')
    await flush()
    expect(pulls()).toBe(1)
    d.target.isVisible = true
    d.target.emit('visibilitychange')
    await flush()
    expect(pulls()).toBe(2)
    d.target.emit('focus')
    await flush()
    expect(pulls()).toBe(3)
    d.target.emit('online')
    await flush()
    expect(pulls()).toBe(4)
  })

  // Given a started device
  // When three local edits are saved 500 ms apart
  // Then exactly one cycle runs, 2 s after the last edit, pushing the three changes
  test('debounce: one cycle 2 s after the last of three edits', async () => {
    const d = joined()
    d.engine.start()
    await flush()
    for (let i = 0; i < 3; i++) {
      if (i > 0) await vi.advanceTimersByTimeAsync(500)
      d.store.update((data) => addFestival(data, uuid()))
    }
    await vi.advanceTimersByTimeAsync(1999)
    expect(callsOf(d.transport, 'fft_push')).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(callsOf(d.transport, 'fft_push')).toHaveLength(1)
    expect(callsOf(d.transport, 'fft_push')[0].body.p_changes).toHaveLength(3)
    expect(callsOf(d.transport, 'fft_pull')).toHaveLength(2)
    expect(storedSync(d.storage).queue).toEqual([])
  })

  // Given a started device
  // When time passes while visible, then while hidden
  // Then a cycle runs every 30 s only while visible
  test('30 s interval only while visible', async () => {
    const d = joined()
    const pulls = () => callsOf(d.transport, 'fft_pull').length
    d.engine.start()
    await flush()
    await vi.advanceTimersByTimeAsync(90_000)
    expect(pulls()).toBe(4)
    d.target.isVisible = false
    d.target.emit('visibilitychange')
    await vi.advanceTimersByTimeAsync(90_000)
    expect(pulls()).toBe(4)
    d.target.isVisible = true
    d.target.emit('visibilitychange')
    await flush()
    expect(pulls()).toBe(5)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(pulls()).toBe(6)
  })

  // Given a started engine
  // When it stops
  // Then its listeners and timers are gone: no more cycles
  test('stop removes listeners and timers', async () => {
    const d = joined()
    d.engine.start()
    await flush()
    d.engine.stop()
    expect(d.target.count()).toBe(0)
    d.target.emit('focus')
    d.store.update((data) => addFestival(data, uuid()))
    await vi.advanceTimersByTimeAsync(120_000)
    expect(callsOf(d.transport, 'fft_pull')).toHaveLength(1)
  })
})

describe('one cycle at a time', () => {
  // Given a cycle waiting on the server
  // When three triggers arrive during it
  // Then exactly one more cycle runs after it
  test('a trigger during a cycle runs exactly one more after it', async () => {
    const d = joined()
    let release = () => {}
    d.transport.gate = new Promise<void>((resolve) => (release = resolve))
    d.engine.start()
    await flush()
    d.target.emit('focus')
    d.target.emit('online')
    d.target.emit('focus')
    expect(callsOf(d.transport, 'fft_pull')).toHaveLength(1)
    d.transport.gate = null
    release()
    await flush()
    expect(callsOf(d.transport, 'fft_pull')).toHaveLength(2)
  })

  // Given another tab holds the fft-sync lock
  // When a cycle is asked
  // Then this tab skips it: no server call
  test('lock not available: the tab skips', async () => {
    const locks = fakeLocks(false)
    const d = joined({ locks, sync: { queue: [pairChange(uuid(), uuid())] } })
    await d.engine.syncNow()
    expect(locks.names).toEqual(['fft-sync:true'])
    expect(d.transport.calls).toEqual([])
    expect(storedSync(d.storage).queue).toHaveLength(1)
  })

  // Given the lock is free, or the browser has no navigator.locks
  // When a cycle is asked
  // Then it runs
  test('lock available, or no navigator.locks: the cycle runs', async () => {
    const locks = fakeLocks(true)
    const withLock = joined({ locks })
    await withLock.engine.syncNow()
    expect(locks.names).toEqual(['fft-sync:true'])
    expect(callsOf(withLock.transport, 'fft_pull')).toHaveLength(1)
    const without = joined({ locks: null })
    await without.engine.syncNow()
    expect(callsOf(without.transport, 'fft_pull')).toHaveLength(1)
  })
})

describe('outcomes', () => {
  // Given a queued change and an unreachable server
  // When a cycle runs, then the network returns
  // Then the outcome is offline with the queue kept, then the online event sends it
  test('offline keeps the queue; online sends it', async () => {
    const d = joined({ sync: { queue: [pairChange(uuid(), uuid())] } })
    fake.offline = true
    d.engine.start()
    await flush()
    expect(storedSync(d.storage).lastOutcome).toBe('offline')
    expect(storedSync(d.storage).queue).toHaveLength(1)
    expect(d.engine.view()).toEqual({ status: 'offline', pending: 1 })
    fake.offline = false
    d.target.emit('online')
    await flush()
    expect(storedSync(d.storage).lastOutcome).toBe('ok')
    expect(d.engine.view()).toEqual({ status: 'synced', pending: 0 })
  })

  // Given the group code changed on the server (every token revoked)
  // When a cycle pushes
  // Then token null, notice code-changed, outcome rejected; document, queue and cursor kept; no more calls
  test('rejected: token dropped, document, queue and cursor kept (FR-006)', async () => {
    const queue = [pairChange(uuid(), uuid())]
    const data = { ...emptyDoc(), festivals: [festival(uuid())] }
    const d = joined({ data, sync: { queue, cursor: '000000000007' } })
    fake.changeCode('nouveau-code-2027')
    await d.engine.syncNow()
    expect(d.transport.calls.map((c) => c.fn)).toEqual(['fft_push'])
    const sync = storedSync(d.storage)
    expect(sync).toMatchObject({ token: null, notice: 'code-changed', lastOutcome: 'rejected', joined: true, cursor: '000000000007', queue })
    expect(JSON.parse(d.storage.items.get(DATA_KEY)!)).toEqual(data)
    d.target.emit('focus')
    await d.engine.syncNow()
    expect(d.transport.calls).toHaveLength(1)
  })

  // Given a rejected pull (empty queue)
  // When a cycle runs
  // Then the same refusal rule applies
  test('rejected pull: same rule', async () => {
    const d = joined({ sync: { cursor: '000000000003' } })
    fake.changeCode('nouveau-code-2027')
    await d.engine.syncNow()
    expect(storedSync(d.storage)).toMatchObject({ token: null, notice: 'code-changed', lastOutcome: 'rejected', cursor: '000000000003' })
  })

  // Given a cycle waiting on its pull, and another tab storing a new token meanwhile (a rejoin)
  // When the old token's pull answers
  // Then its rows and cursor are dropped: they belong to the replaced token
  test('a result obtained with a replaced token is dropped', async () => {
    serverHas(festivalUpsert(festival(uuid(), 'Pulled', NOW)))
    const d = joined()
    let release = () => {}
    d.transport.gate = new Promise<void>((resolve) => (release = resolve))
    const done = d.engine.syncNow()
    const other: SyncState = { ...storedSync(d.storage), token: 'd'.repeat(64), lastOutcome: null }
    d.storage.items.set(SYNC_KEY, JSON.stringify(other))
    d.transport.gate = null
    release()
    await done
    expect(storedSync(d.storage)).toEqual(other)
    expect(d.store.getState().data.festivals).toEqual([])
  })

  // Given a read-only store (document from a newer app version)
  // When a cycle is asked
  // Then no server call is made and the status is offline (FR-021)
  test('read-only store: no transport call, status offline', async () => {
    const d = joined({ data: { ...emptyDoc(), version: 5 }, sync: { queue: [pairChange(uuid(), uuid())] } })
    expect(d.store.getState().readOnly).toBe(true)
    d.engine.start()
    await d.engine.syncNow()
    expect(d.transport.calls).toEqual([])
    expect(d.engine.view().status).toBe('offline')
  })
})

describe('status', () => {
  const base: SyncState = { ...defaultSyncState(), joined: true, token: 'a'.repeat(64) }
  const queued = { ...base, queue: [pairChange('f', 'p')] }

  // Given each combination of outcome, queue and read-only
  // When syncView computes the status
  // Then offline wins, then a waiting queue shows syncing, else synced
  test('syncView', () => {
    expect(syncView(base, false)).toBe('synced')
    expect(syncView({ ...base, lastOutcome: 'ok' }, false)).toBe('synced')
    expect(syncView(queued, false)).toBe('syncing')
    expect(syncView({ ...queued, lastOutcome: 'offline' }, false)).toBe('offline')
    expect(syncView({ ...base, lastOutcome: 'offline' }, false)).toBe('offline')
    expect(syncView(base, true)).toBe('offline')
    expect(syncView(queued, true)).toBe('offline')
  })

  // Given an empty queue and new rows on the server
  // When a background cycle pulls them
  // Then every state seen during the cycle shows synced, never syncing
  test('a background pull with an empty queue never shows syncing', async () => {
    serverHas(festivalUpsert(festival(uuid(), 'Pulled', NOW)))
    const d = joined()
    const seen: string[] = []
    d.engine.subscribe(() => seen.push(d.engine.view().status))
    await d.engine.syncNow()
    expect(d.store.getState().data.festivals.map((f) => f.name)).toEqual(['Pulled'])
    expect(seen.length).toBeGreaterThan(0)
    expect(new Set(seen)).toEqual(new Set(['synced']))
  })

  // Given the same store state
  // When view() is called twice
  // Then the same object comes back (stable snapshot for useSyncExternalStore)
  test('view() is a stable snapshot', () => {
    const d = joined({ sync: { queue: [pairChange(uuid(), uuid())] } })
    expect(d.engine.view()).toBe(d.engine.view())
    expect(d.engine.view()).toEqual({ status: 'syncing', pending: 1 })
  })
})

describe('two devices on one server', () => {
  // Given two joined devices, each adding a different festival
  // When they sync in turn
  // Then both end with both festivals (SC-002)
  test('different festivals: both end with both edits', async () => {
    const a = joined()
    const b = joined()
    const fa = uuid()
    const fb = uuid()
    a.store.update((data) => addFestival(data, fa, 'A'))
    b.store.update((data) => addFestival(data, fb, 'B'))
    await a.engine.syncNow()
    await b.engine.syncNow()
    await a.engine.syncNow()
    const ids = (d: typeof a) => d.store.getState().data.festivals.map((f) => f.id).sort()
    expect(ids(a)).toEqual([fa, fb].sort())
    expect(ids(b)).toEqual([fa, fb].sort())
    expect(storedSync(a.storage).queue).toEqual([])
    expect(storedSync(b.storage).queue).toEqual([])
  })

  // Given both devices edit the same festival, B one second after A, and B syncs first
  // When A syncs its older edit, then B syncs again
  // Then both show B's later save
  test('same festival: the later save everywhere', async () => {
    const f = uuid()
    const data = { ...emptyDoc(), festivals: [festival(f, 'Avant')] }
    const a = joined({ data })
    const b = joined({ data })
    const rename = (name: string) => (doc: AppData) => ({
      ...doc,
      festivals: doc.festivals.map((x) => ({ ...x, name, updatedAt: new Date().toISOString() })),
    })
    a.store.update(rename('Par A'))
    vi.advanceTimersByTime(1000)
    b.store.update(rename('Par B'))
    await b.engine.syncNow()
    await a.engine.syncNow()
    await b.engine.syncNow()
    expect(a.store.getState().data.festivals.map((x) => x.name)).toEqual(['Par B'])
    expect(b.store.getState().data.festivals.map((x) => x.name)).toEqual(['Par B'])
    expect(storedSync(a.storage).queue).toEqual([])
  })

  // Given device B's identity is Léa, and device A deletes Léa
  // When A syncs, then B syncs
  // Then B's identity is cleared, in storage too (FR-013)
  test('a pulled deletion of the identity person clears fft:me', async () => {
    const p = uuid()
    const data: AppData = { ...emptyDoc(), people: [{ id: p, name: 'Léa', color: '#16A34A', updatedAt: OLD }] }
    const a = joined({ data })
    const b = joined({ data, me: p })
    expect(b.store.getState().me).toBe(p)
    a.store.deletePerson(p)
    await a.engine.syncNow()
    await b.engine.syncNow()
    expect(b.store.getState().data.people).toEqual([])
    expect(b.store.getState().me).toBeNull()
    expect(b.storage.items.has(ME_KEY)).toBe(false)
  })
})

// Batch 7 carry-overs from the batch 5 review: write amplification, stop(), lock skips, cross-tab.
describe('quiet cycles, stop and lock skips', () => {
  /** `navigator.locks` whose availability the test flips. */
  function switchableLocks(available: boolean) {
    const locks = fakeLocks(true)
    const state = { available }
    return Object.assign(state, {
      names: locks.names,
      request: ((name, options, callback) => {
        locks.names.push(`${name}:${options.ifAvailable}`)
        return callback(state.available ? { name, mode: 'exclusive' } : null)
      }) satisfies typeof locks.request,
    })
  }

  // Given a device that already synced, nothing new on the server and an empty queue
  // When the next 30 s cycle runs
  // Then nothing is written and the store does not notify: other tabs get no storage event
  test('an unchanged ok cycle writes nothing', async () => {
    const d = joined()
    await d.engine.syncNow()
    expect(storedSync(d.storage).lastOutcome).toBe('ok')
    d.storage.writes = []
    let notified = 0
    d.store.subscribe(() => (notified += 1))
    vi.advanceTimersByTime(30_000)
    await d.engine.syncNow()
    expect(callsOf(d.transport, 'fft_pull')).toHaveLength(2)
    expect(d.storage.writes).toEqual([])
    expect(notified).toBe(0)
  })

  // Given a device whose last cycle was offline
  // When the server is still unreachable on the next cycles
  // Then fft:sync is written once, not on every cycle
  test('a repeated offline outcome writes nothing', async () => {
    const d = joined({ sync: { queue: [pairChange(uuid(), uuid())] } })
    fake.offline = true
    await d.engine.syncNow()
    expect(storedSync(d.storage).lastOutcome).toBe('offline')
    d.storage.writes = []
    await d.engine.syncNow()
    await d.engine.syncNow()
    expect(d.storage.writes).toEqual([])
    expect(d.engine.view()).toEqual({ status: 'offline', pending: 1 })
  })

  // Given a cycle waiting on its pull
  // When the engine stops (the app unmounts), then the answer arrives
  // Then nothing is applied and no further cycle runs
  test('an answer arriving after stop() is not applied', async () => {
    serverHas(festivalUpsert(festival(uuid(), 'Pulled', NOW)))
    const d = joined()
    let release = () => {}
    d.transport.gate = new Promise<void>((resolve) => (release = resolve))
    d.engine.start()
    await flush()
    d.target.emit('focus')
    d.engine.stop()
    d.storage.writes = []
    d.transport.gate = null
    release()
    await flush()
    expect(d.storage.writes).toEqual([])
    expect(d.store.getState().data.festivals).toEqual([])
    expect(callsOf(d.transport, 'fft_pull')).toHaveLength(1)
  })

  // Given a cycle in flight when React's StrictMode runs start → stop → start
  // When the first answer arrives
  // Then it is dropped, but the restarted engine runs its own cycle: the rows still arrive
  test('stop then start while a cycle runs: the restarted engine still pulls', async () => {
    serverHas(festivalUpsert(festival(uuid(), 'Pulled', NOW)))
    const d = joined()
    let release = () => {}
    d.transport.gate = new Promise<void>((resolve) => (release = resolve))
    d.engine.start()
    await flush()
    d.engine.stop()
    d.engine.start()
    d.transport.gate = null
    release()
    await flush()
    expect(callsOf(d.transport, 'fft_pull')).toHaveLength(2)
    expect(d.store.getState().data.festivals.map((f) => f.name)).toEqual(['Pulled'])
  })

  // Given another tab holds the lock when this tab's debounced cycle fires, with an edit waiting here
  // When the lock is free again
  // Then this tab retries on its own 2 s later and pushes the edit, well before the 30 s interval
  test('a cycle skipped for the lock is retried while this tab has waiting changes', async () => {
    const locks = switchableLocks(true)
    const d = joined({ locks })
    d.engine.start()
    await flush()
    locks.available = false
    d.store.update((data) => addFestival(data, uuid()))
    await vi.advanceTimersByTimeAsync(2_000)
    expect(callsOf(d.transport, 'fft_push')).toHaveLength(0)
    locks.available = true
    await vi.advanceTimersByTimeAsync(2_000)
    expect(callsOf(d.transport, 'fft_push')).toHaveLength(1)
    expect(storedSync(d.storage).queue).toEqual([])
  })

  // Given another tab holds the lock for a long time, with an edit waiting here
  // When the retries keep finding the lock taken
  // Then this tab stops retrying after LOCK_RETRIES skips (the 30 s interval and the holder remain),
  // and a new local edit earns a fresh set of retries
  test('lock skips retry a bounded number of times', async () => {
    const locks = switchableLocks(false)
    const d = joined({ locks })
    d.engine.start()
    await flush()
    d.store.update((data) => addFestival(data, uuid()))
    await vi.advanceTimersByTimeAsync(28_000)
    // start + the edit's debounce + LOCK_RETRIES retries, not one request every 2 s
    expect(locks.names).toHaveLength(2 + LOCK_RETRIES)
    d.store.update((data) => addFestival(data, uuid()))
    await vi.advanceTimersByTimeAsync(1_000)
    locks.available = true
    await vi.advanceTimersByTimeAsync(1_000)
    expect(callsOf(d.transport, 'fft_push')).toHaveLength(1)
    expect(storedSync(d.storage).queue).toEqual([])
  })

  // Given another tab holds the lock and this tab has nothing waiting
  // When this tab's cycle is skipped
  // Then no retry is armed: the holder's pull reaches this tab through the storage event
  test('a skipped cycle with an empty queue is not retried', async () => {
    const locks = switchableLocks(false)
    const d = joined({ locks })
    d.engine.start()
    await flush()
    locks.available = true
    await vi.advanceTimersByTimeAsync(29_000)
    expect(d.transport.calls).toEqual([])
  })

  // Given another tab queued a change (written to the shared fft:sync, read here by reload)
  // When the 2 s debounce delay passes in this tab
  // Then this tab runs no cycle: the tab that edited sends its own change
  test("another tab's queued change does not arm a cycle here", async () => {
    const d = joined()
    d.engine.start()
    await flush()
    const queued: SyncState = { ...storedSync(d.storage), queue: [pairChange(uuid(), uuid())] }
    d.storage.items.set(SYNC_KEY, JSON.stringify(queued))
    d.store.reload()
    expect(d.store.getState().sync?.queue).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(d.transport.calls).toHaveLength(1)
  })
})

describe('store port', () => {
  // Given the app store and the port the sync engine declares (sync never imports storage)
  // When the store is assigned to the port type, with no cast
  // Then the compiler accepts it and the port reads the store's sync state
  test('the app store satisfies SyncStore structurally', () => {
    const port: SyncStore = createAppStore(new FakeStorage(), () => new Date(NOW), { sync: true })
    expect(port.getState()).toMatchObject({ sync: defaultSyncState(), readOnly: false })
  })
})
