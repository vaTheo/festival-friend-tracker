import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { Toaster } from '@/components/ui/sonner'
import { loadCalendar } from '@/features/shell/calendar-loader'
import { createAppStore } from '@/storage/store'
import { readSyncConfig } from '@/sync/config'

// Configured build (004 R13): both VITE_SUPABASE_* set, or in dev only the Playwright override.
const syncConfig = readSyncConfig(import.meta.env, window.__FFT_SYNC_CONFIG__, import.meta.env.DEV)
const store = createAppStore(undefined, undefined, { sync: syncConfig !== null })

// Gate already open (local-only build, or a device that joined): fetch the calendar first, so the first
// render is the calendar itself. A visitor without a device token fetches none of it (005).
const gateOpen = syncConfig === null || !!store.getState().sync?.token
const ready = gateOpen ? loadCalendar().catch(() => {}) : Promise.resolve()

void ready.then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App store={store} syncConfig={syncConfig} />
      <Toaster />
    </StrictMode>,
  ),
)
