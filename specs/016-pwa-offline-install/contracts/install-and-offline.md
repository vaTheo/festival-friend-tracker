# Contract: install and offline launch (016)

What browsers, the hosting and the sync server can rely on. Tests that enforce each line are named in brackets.

## The worker

1. Is registered only in a production build, from `index.html`, at the Vite `base`; the dev server registers none. [pwa-manifest.test.ts]
2. Answers only: requests for files in its precache list, and navigations inside its scope (with `index.html`). [check-bundle]
3. Never answers, caches, delays or replays a cross-origin request; Supabase calls behave exactly as with no worker. [check-bundle, pwa-offline "same-origin log", f4 suites unchanged]
4. Does not call `skipWaiting` or `clients.claim`: a new version waits until no window of the app is open. [check-bundle, pwa-offline "update"]
5. Starts no exchange with the sync server; before the right code no pull or push happens (004 SC-004, 016 FR-003a). [pwa-offline "code screen"]

## The app description

`manifest.webmanifest` at the `base`, fields as in [data-model.md](../data-model.md); linked from `index.html`. [pwa-manifest.test.ts, check-bundle]

## `index.html` additions

| Tag | Value |
|---|---|
| `<link rel="manifest">` | injected by the plugin |
| `<meta name="theme-color">` | `#3D1A3A` (DUSK) |
| `<link rel="apple-touch-icon">` | `icons/apple-touch-icon.png` |
| `<meta name="apple-mobile-web-app-title">` | Festivals |
| `<meta name="mobile-web-app-capable">` | yes |
| `<link rel="icon">` | `favicon.svg` (new drawing) |

## Visible to people (to copy into `specs/001-festival-calendar-ui/contracts/ui.md`)

- Installed app name: "Festivals entre copaines"; under the icon: "Festivals".
- Icon: "Copaines at sunset" (full drawing at 48 px and up, simplified at tab size).
- No install button, banner or update notice anywhere in the app.
