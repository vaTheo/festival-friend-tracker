// The sync loop (004 research R11, R12): push the queue then pull, on start, visibility, focus,
// network return, 2 s after the last local edit and every 30 s while visible; one cycle at a time
// per tab and one syncing tab per browser. No React and no localStorage: results go through
// `store.applySync`.
import type { AppState, AppStore } from '@/storage/store'
import { acceptToken, lockMinutes, refuse, type CodeResult, type SyncTransform } from './join'
import { mergePulled } from './merge'
import { batches, settle } from './queue'
import type { SyncState, Transport } from './types'

export const PUSH_BATCH = 100
export const DEBOUNCE_MS = 2_000
export const INTERVAL_MS = 30_000
export const LOCK_NAME = 'fft-sync'

export type SyncEvent = 'visibilitychange' | 'focus' | 'online'
export type SyncStatus = 'synced' | 'syncing' | 'offline'

export interface SyncView {
  status: SyncStatus
  /** Queue length, shown as "N modifications en attente" while offline. */
  pending: number
}

/** The page events and visibility the engine listens to. */
export interface SyncTarget {
  visible(): boolean
  /** Returns the function that removes the listener. */
  listen(type: SyncEvent, listener: () => void): () => void
}

/** The part of `navigator.locks` used: `ifAvailable` hands the callback null when another tab holds it. */
export interface SyncLocks {
  request(name: string, options: { ifAvailable: true }, callback: (lock: Lock | null) => Promise<void>): Promise<unknown>
}

export interface EngineTimers {
  setTimeout(callback: () => void, ms: number): ReturnType<typeof setTimeout>
  clearTimeout(id: ReturnType<typeof setTimeout>): void
  setInterval(callback: () => void, ms: number): ReturnType<typeof setInterval>
  clearInterval(id: ReturnType<typeof setInterval>): void
}

export interface SyncEngine {
  /** Listens to the triggers and runs a first cycle. */
  start(): void
  stop(): void
  /** Checks a typed code; on `ok` stores the token (first join or rejoin) and runs a cycle. */
  submitCode(code: string): Promise<CodeResult>
  /** Runs a cycle, or one more after the running one; resolves when they are done. */
  syncNow(): Promise<void>
  view(): SyncView
  subscribe(listener: () => void): () => void
}

export interface EngineOptions {
  store: AppStore
  transport: Transport
  now?: () => Date
  timers?: EngineTimers
  /** `undefined` uses `navigator.locks` when the browser has it; null runs without a lock. */
  locks?: SyncLocks | null
  target?: SyncTarget
}

/** Offline wins (FR-021: read-only too), then a waiting queue; a background pull never shows. */
export function syncView(sync: SyncState, readOnly: boolean): SyncStatus {
  if (readOnly || sync.lastOutcome === 'offline') return 'offline'
  return sync.queue.length > 0 ? 'syncing' : 'synced'
}

// Looked up at call time, so Vitest fake timers apply.
const realTimers: EngineTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (id) => clearTimeout(id),
  setInterval: (callback, ms) => setInterval(callback, ms),
  clearInterval: (id) => clearInterval(id),
}

/** `visibilitychange` fires on document, `focus` and `online` on window. */
export function browserTarget(): SyncTarget {
  return {
    visible: () => document.visibilityState === 'visible',
    listen(type, listener) {
      const on: EventTarget = type === 'visibilitychange' ? document : window
      on.addEventListener(type, listener)
      return () => on.removeEventListener(type, listener)
    },
  }
}

function browserLocks(): SyncLocks | null {
  return typeof navigator !== 'undefined' && navigator.locks ? navigator.locks : null
}

/** What a local edit changes in the queue; the engine's own settles are not edits. */
function queueSignature(state: AppState): string {
  return (state.sync?.queue ?? []).map((c) => `${c.key}@${c.updatedAt}`).join('|')
}

export function createSyncEngine(options: EngineOptions): SyncEngine {
  const { store, transport } = options
  const now = options.now ?? (() => new Date())
  const timers = options.timers ?? realTimers
  const locks = options.locks === undefined ? browserLocks() : options.locks
  const target = options.target ?? browserTarget()

  let running: Promise<void> | null = null
  let again = false
  let applying = false
  let started = false
  let debounce: ReturnType<typeof setTimeout> | null = null
  let interval: ReturnType<typeof setInterval> | null = null
  let cleanups: Array<() => void> = []
  let signature = ''
  let viewCache: { sync: SyncState | null; readOnly: boolean; view: SyncView } | null = null

  /** Results only apply while the token they were obtained with is still the stored one. */
  function apply(token: string, change: SyncTransform): boolean {
    applying = true
    try {
      let current = true
      const ok = store.applySync((data, sync) => {
        current = sync.token === token
        return current ? change(data, sync) : { data, sync }
      })
      return ok && current
    } finally {
      applying = false
    }
  }

  function outcome(token: string, status: 'offline' | 'rejected'): void {
    apply(token, (data, sync) => (status === 'rejected' ? refuse(data, sync) : { data, sync: { ...sync, lastOutcome: 'offline' } }))
  }

  async function cycle(): Promise<void> {
    const { sync, readOnly } = store.getState()
    if (!sync || readOnly || sync.token === null) return
    const token = sync.token
    // A snapshot: edits made during the cycle wait for the next one (debounce or `again`).
    for (const sent of batches(sync.queue, PUSH_BATCH)) {
      const result = await transport.push(token, sent)
      if (result.status !== 'ok') return outcome(token, result.status)
      const settled = apply(token, (data, fresh) => {
        const { queue, current } = settle(fresh.queue, sent, result.results)
        return { data: mergePulled(data, current, queue), sync: { ...fresh, queue } }
      })
      if (!settled) return
    }
    const cursor = store.getState().sync?.cursor ?? null
    const pulled = await transport.pull(token, cursor)
    if (pulled.status !== 'ok') return outcome(token, pulled.status)
    apply(token, (data, fresh) => ({
      data: mergePulled(data, pulled, fresh.queue),
      sync: { ...fresh, cursor: pulled.cursor, lastOutcome: 'ok', lastSyncAt: now().toISOString() },
    }))
  }

  /** Another tab holding the lock already syncs; its writes reach this tab through storage events. */
  async function lockedCycle(): Promise<void> {
    if (!locks) return cycle()
    await locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
      if (lock) await cycle()
    })
  }

  async function loop(): Promise<void> {
    try {
      do {
        again = false
        await lockedCycle()
      } while (again)
    } finally {
      running = null
    }
  }

  function syncNow(): Promise<void> {
    if (running) {
      again = true
      return running
    }
    running = loop()
    return running
  }

  // Event-driven cycles: a rejection is a bug in a transform, left to surface as unhandled.
  const trigger = () => void syncNow()

  function startInterval(): void {
    if (interval === null) interval = timers.setInterval(trigger, INTERVAL_MS)
  }

  function stopInterval(): void {
    if (interval !== null) timers.clearInterval(interval)
    interval = null
  }

  function onVisibility(): void {
    if (target.visible()) {
      startInterval()
      trigger()
    } else stopInterval()
  }

  function onStore(): void {
    const next = queueSignature(store.getState())
    const edited = next !== signature && !applying && (store.getState().sync?.queue.length ?? 0) > 0
    signature = next
    if (!edited) return
    if (debounce !== null) timers.clearTimeout(debounce)
    debounce = timers.setTimeout(() => {
      debounce = null
      trigger()
    }, DEBOUNCE_MS)
  }

  async function submitCode(code: string): Promise<CodeResult> {
    const trimmed = code.trim()
    if (!trimmed) return { error: 'empty' }
    if (store.getState().readOnly) return { error: 'storage' }
    const result = await transport.check(trimmed)
    if (result.status === 'locked') return { error: 'locked', minutes: lockMinutes(result.retryAfterS) }
    if (result.status !== 'ok') return { error: result.status }
    // Backup taken by the store when the document holds a festival or person (FR-005, FR-006).
    const stored = store.applySync(acceptToken(result.token), { backup: true })
    if (!stored) return { error: 'storage' }
    await syncNow()
    return { ok: true }
  }

  return {
    start() {
      if (started) return
      started = true
      signature = queueSignature(store.getState())
      cleanups = [
        target.listen('visibilitychange', onVisibility),
        target.listen('focus', trigger),
        target.listen('online', trigger),
        store.subscribe(onStore),
      ]
      if (target.visible()) startInterval()
      trigger()
    },

    stop() {
      started = false
      cleanups.forEach((cleanup) => cleanup())
      cleanups = []
      stopInterval()
      if (debounce !== null) timers.clearTimeout(debounce)
      debounce = null
    },

    submitCode,
    syncNow,

    view() {
      const { sync, readOnly } = store.getState()
      if (viewCache?.sync !== sync || viewCache.readOnly !== readOnly) {
        const view: SyncView = { status: sync ? syncView(sync, readOnly) : 'offline', pending: sync?.queue.length ?? 0 }
        viewCache = { sync, readOnly, view }
      }
      return viewCache.view
    },

    subscribe: (listener) => store.subscribe(listener),
  }
}
