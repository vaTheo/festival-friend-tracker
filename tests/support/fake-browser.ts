// Stand-ins for the browser pieces the sync engine listens to (004 R11): page events and
// visibility, and `navigator.locks`; plus shared builders for engine and join tests.
import type { AppData, Festival } from '@/domain/types'
import { createAppStore, DATA_KEY, ME_KEY, SYNC_KEY } from '@/storage/store'
import { createSyncEngine, type SyncEvent, type SyncLocks, type SyncTarget } from '@/sync/engine'
import { defaultSyncState } from '@/sync/schema'
import type { Change, SyncState } from '@/sync/types'
import { FakeStorage } from '../unit/fake-storage'
import type { FakeSupabase } from './fake-supabase'
import { fakeTransport } from './fake-transport'

export class FakeTarget implements SyncTarget {
  isVisible = true
  private readonly listeners = new Map<SyncEvent, Set<() => void>>()

  visible(): boolean {
    return this.isVisible
  }

  listen(type: SyncEvent, listener: () => void): () => void {
    const set = this.listeners.get(type) ?? new Set()
    set.add(listener)
    this.listeners.set(type, set)
    return () => set.delete(listener)
  }

  emit(type: SyncEvent): void {
    for (const listener of this.listeners.get(type) ?? []) listener()
  }

  count(): number {
    return [...this.listeners.values()].reduce((n, set) => n + set.size, 0)
  }
}

/** `navigator.locks` with `ifAvailable`: the callback gets a lock, or null when another tab holds it. */
export function fakeLocks(available: boolean): SyncLocks & { names: string[] } {
  const names: string[] = []
  return {
    names,
    async request(name, options, callback) {
      names.push(`${name}:${options.ifAvailable}`)
      await callback(available ? { name, mode: 'exclusive' } : null)
    },
  }
}

/** Storage that records the keys it writes. */
export class RecordingStorage extends FakeStorage {
  writes: string[] = []
  setItem(key: string, value: string) {
    super.setItem(key, value)
    this.writes.push(key)
  }
}

export const T0 = '2027-06-01T08:00:00.000Z'
export const OLD = '2027-05-01T10:00:00.000Z'
export const CODE = 'soleil-de-juin'

export const uuid = (): string => crypto.randomUUID()

export function festival(id: string, name = 'Hellfest', updatedAt = OLD): Festival {
  return {
    id,
    name,
    startDate: '2027-06-18',
    endDate: '2027-06-21',
    startTime: null,
    endTime: null,
    camping: false,
    musicStyle: '',
    volunteering: false,
    eventUrl: null,
    ticketUrl: null,
    notes: '',
    createdAt: OLD,
    updatedAt,
  }
}

export function festivalUpsert(f: Festival): Change {
  const { id, updatedAt, ...data } = f
  return { kind: 'festival', key: `festival:${id}`, id, updatedAt, deleted: false, data }
}

export const emptyDoc = (): AppData => ({ version: 2, festivals: [], people: [], attendance: [] })

export interface DeviceOptions {
  data?: AppData
  sync?: Partial<SyncState>
  me?: string
  locks?: SyncLocks | null
}

/** One browser: storage, store with sync on, engine over the shared fake, fake page events. */
export function device(fake: FakeSupabase, options: DeviceOptions = {}) {
  const initial: Record<string, string> = {
    [DATA_KEY]: JSON.stringify(options.data ?? emptyDoc()),
    [SYNC_KEY]: JSON.stringify({ ...defaultSyncState(), ...options.sync }),
  }
  if (options.me) initial[ME_KEY] = options.me
  const storage = new RecordingStorage(initial)
  const now = () => new Date()
  const store = createAppStore(storage, now, { sync: true })
  const transport = fakeTransport(fake)
  const target = new FakeTarget()
  const engine = createSyncEngine({ store, transport, now, locks: options.locks ?? null, target })
  return { storage, store, transport, target, engine }
}

export function storedSync(storage: FakeStorage): SyncState {
  return JSON.parse(storage.items.get(SYNC_KEY) ?? 'null') as SyncState
}
