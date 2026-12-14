// 016: the installable app's description and its offline worker (research R1-R5, contracts/install-and-offline.md).
// The worker only precaches the app's own build; no runtime route, so Supabase calls never reach it (constitution I).
import type { ManifestOptions, VitePWAOptions } from 'vite-plugin-pwa'
import { DUSK, SAND } from './src/domain/golden-hour'

export const appManifest: Partial<ManifestOptions> = {
  name: 'Festivals entre copaines',
  short_name: 'Festivals',
  description: 'Le calendrier des festivals de la bande : qui vient, quand, et la scène qui va avec.',
  lang: 'fr',
  // Relative to the manifest, which sits at the Vite base: same build at /festival-friend-tracker/ or a root.
  start_url: './',
  scope: './',
  display: 'standalone',
  theme_color: DUSK,
  background_color: SAND,
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
  ],
}

export const pwaOptions: Partial<VitePWAOptions> = {
  // 'prompt' without any prompt UI: a new version waits until no window is open, never reloads one (FR-009, R4).
  registerType: 'prompt',
  injectRegister: 'script',
  manifest: appManifest,
  includeAssets: [],
  workbox: {
    globPatterns: ['**/*.{js,css,html,woff,woff2,svg,png,webmanifest}'],
    navigateFallback: 'index.html',
  },
  devOptions: { enabled: false },
}
