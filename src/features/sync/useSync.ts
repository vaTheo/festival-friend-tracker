// React side of sync (004 research R11, R12): one engine per app, started on mount, and what the
// code screen gate needs. The rules live in the engine and the store, not here.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { AppStore } from '@/storage/store'
import { createSyncEngine, type SyncEngine } from '@/sync/engine'
import { createRpcTransport } from '@/sync/transport'
import type { SyncConfig } from '@/sync/types'
import type { CodeError } from './CodeScreen'

export function useSync(store: AppStore, config: SyncConfig | null) {
  // Created once (a StrictMode double call builds a spare engine that is never started). In dev,
  // StrictMode's start → stop → start makes a joined device pull twice at start-up: harmless.
  const [engine] = useState<SyncEngine | null>(() =>
    config ? createSyncEngine({ store, transport: createRpcTransport(config) }) : null,
  )
  useEffect(() => {
    if (!engine) return
    engine.start()
    return () => engine.stop()
  }, [engine])

  const token = useSyncExternalStore(store.subscribe, () => store.getState().sync?.token ?? null)
  // engine.view() returns the same object until the state it reads changes.
  const view = useSyncExternalStore(store.subscribe, () => engine?.view() ?? null)
  const notice = useSyncExternalStore(store.subscribe, () => store.getState().sync?.notice ?? null)
  const [error, setError] = useState<CodeError | null>(null)
  const [pending, setPending] = useState(false)

  const submit = useCallback(
    async (code: string) => {
      if (!engine) return
      // Cleared first, so the same refusal twice is announced twice.
      setError(null)
      setPending(true)
      try {
        const result = await engine.submitCode(code)
        setError('error' in result ? result : null)
      } finally {
        // A throwing transform is a bug left to surface, but never a code screen stuck busy.
        setPending(false)
      }
    },
    [engine],
  )

  // The code screen stays, busy, until the first pull is merged: the calendar then mounts once with
  // the group's data, instead of empty first with the pull waiting behind that render (SC-005).
  const needsCode = engine !== null && (token === null || pending)
  return { configured: engine !== null, joined: token !== null, needsCode, notice, submit, error, pending, view }
}
