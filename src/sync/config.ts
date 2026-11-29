// Whether this build syncs, and with which Supabase project (research R13, FR-007): both build
// values set, or in dev builds only the Playwright override `window.__FFT_SYNC_CONFIG__`.
import type { SyncConfig } from './types'

export interface SyncEnv {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_KEY?: string
}

function configOf(url: unknown, key: unknown): SyncConfig | null {
  if (typeof url !== 'string' || typeof key !== 'string') return null
  const cleanUrl = url.trim().replace(/\/+$/, '')
  const cleanKey = key.trim()
  return cleanUrl && cleanKey ? { url: cleanUrl, key: cleanKey } : null
}

/** `isDev` is `import.meta.env.DEV` at the call site, so production never reads the override. */
export function readSyncConfig(env: SyncEnv, override: unknown, isDev: boolean): SyncConfig | null {
  if (isDev && typeof override === 'object' && override !== null) {
    const { url, key } = override as { url?: unknown; key?: unknown }
    const fromOverride = configOf(url, key)
    if (fromOverride) return fromOverride
  }
  return configOf(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_KEY)
}
