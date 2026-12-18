import { useEffect, useState } from 'react'
import { loadCalendar, loadedCalendar } from '@/features/shell/calendar-loader'
import { CodeScreen } from '@/features/sync/CodeScreen'
import { useSync } from '@/features/sync/use-sync'
import type { AppStore } from '@/storage/keys'
import { getAppStore } from '@/storage/store'
import type { SyncConfig } from '@/sync/types'

interface AppProps {
  /** Injected in tests; the app uses the default localStorage store. */
  store?: AppStore
  /** Set by a configured build (004): the store must then be created with `{ sync: true }`. */
  syncConfig?: SyncConfig | null
}

/**
 * FR-001: without a device token only the code screen renders, never the calendar or its data. Its
 * program is not even fetched before the gate opens (005, owner: "nothing load before code is written").
 */
export default function App({ store = getAppStore(), syncConfig = null }: AppProps) {
  const sync = useSync(store, syncConfig)
  const [Calendar, setCalendar] = useState(loadedCalendar)
  // Fetched from the moment the code is accepted (device token stored), alongside the first pull.
  useEffect(() => {
    if (!sync.joined && syncConfig !== null) return
    if (Calendar) return
    let live = true
    // A component is a function: wrap it, or React would call it as a state updater.
    loadCalendar().then((screen) => live && setCalendar(() => screen), () => {})
    return () => {
      live = false
    }
  }, [sync.joined, syncConfig, Calendar])

  if (sync.needsCode) {
    return <CodeScreen onSubmit={sync.submit} pending={sync.pending} error={sync.error} notice={sync.notice} />
  }
  // Plain page colour while the chunk arrives after the code: no layout to jump, no text to flash.
  if (!Calendar) return <div aria-busy="true" className="h-dvh bg-background" />
  return <Calendar store={store} syncView={sync.view} />
}
