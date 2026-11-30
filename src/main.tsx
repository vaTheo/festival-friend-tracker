import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { Toaster } from '@/components/ui/sonner'
import { createAppStore } from '@/storage/store'
import { readSyncConfig } from '@/sync/config'

// Configured build (004 R13): both VITE_SUPABASE_* set, or in dev only the Playwright override.
const syncConfig = readSyncConfig(import.meta.env, window.__FFT_SYNC_CONFIG__, import.meta.env.DEV)
const store = createAppStore(undefined, undefined, { sync: syncConfig !== null })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={store} syncConfig={syncConfig} />
    <Toaster />
  </StrictMode>,
)
