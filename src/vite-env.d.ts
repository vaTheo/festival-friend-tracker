/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  // Dev-only sync endpoint override set by Playwright init scripts (004 R13).
  __FFT_SYNC_CONFIG__?: { url: string; key: string }
}
