# Offline Launch and Install

Feature 016 makes the app installable (laptop and phone) and lets it open with no network. This page
records how it works today; the choice of tool is in
[ADR-0012](700-adr/ADR-0012-service-worker-precache.md). Contracts and decisions:
`specs/016-pwa-offline-install/` (`contracts/install-and-offline.md`, `data-model.md`, research R1 to R8).
Constitution principle I (3.3.0) allows the worker, with the limits below.

## Pieces

| Piece | Role |
|---|---|
| `pwa.config.ts` | Typed manifest and `VitePWA` options. Colours come from `src/domain/golden-hour.ts`, not typed again. A unit test imports it. |
| `vite.config.ts` | Registers `VitePWA(pwaOptions)`. |
| `dist/sw.js` | Generated worker (Workbox `generateSW`): precache list plus one navigation route. |
| `dist/manifest.webmanifest` | Generated app description, at the Vite `base`. |
| `src/features/shell/app-update.ts` | Registers `sw.js` itself (`injectRegister: false`, so no `registerSW.js` is generated), checks for updates and sends `SKIP_WAITING` once the page is idle. |
| `public/icons/`, `public/favicon.svg` | Icon sources and PNGs. |

The dev server registers no worker (`devOptions.enabled: false`), so every offline behaviour is tested on a
production build.

## What the worker does

- **Precache.** Every file of `dist/` matching `js, css, html, woff, woff2, svg, png, webmanifest`, with a
  revision, is downloaded on the first online visit. That includes the `CalendarApp` and `scene-engine`
  chunks, even while the code screen is showing (owner decision B, 2026-12-14). All chunks stay under
  Workbox's default 2 MiB limit. Workbox would only warn and skip a larger file, so `check-bundle` fails
  when the calendar or scene chunk is missing from the list.
- **Navigation fallback.** A navigation inside the scope is answered with `index.html`
  (`navigateFallback`). The app has one page, so there is no denylist.
- **No runtime route.** There is no `runtimeCaching`. Any request that is not in the precache list, and
  every cross-origin request (the Supabase project), has no route: the worker does not call
  `respondWith`, and the browser goes to the network as if there were no worker. The worker never caches,
  answers, delays or replays a sync call, and it holds no user data. Sync's own offline queue
  ([Sync Client](065-sync-client.md)) is unchanged.
- **Base path.** `start_url` and `scope` are `./`, relative to the manifest, which sits at the Vite `base`.
  The same build works at `/festival-friend-tracker/` and at a root. Precache URLs are relative too.

## Updates apply once the page is idle

Revised by the owner on 2026-12-15 (before: a new version waited until every window closed, so a phone
that only suspends the app could take several launches). `registerType: 'prompt'` keeps the worker from
ever skipping waiting by itself; `injectRegister: false`, and the page registers the worker itself in
`src/features/shell/app-update.ts`:

```text
launch, or the app shown again ─► registration.update(): the browser fetches sw.js
new worker installs in the background, precaches its files, then WAITS
page idle? (no [role=dialog|alertdialog], no focused text field)
   no  ─► the old worker and old precache keep serving (every old chunk, scene engine included);
          checked again every second
   yes ─► page posts SKIP_WAITING ─► new worker activates, old cache deleted
       ─► controllerchange ─► the page reloads once onto the new version
a worker left waiting by an earlier launch ─► applied at once on the next launch
```

- No notice and no button: the reload is the update. The very first install reloads nothing (no worker
  controlled the page before).
- Another window switching the version (`controllerchange` without asking) still waits for this page's
  own dialog or field before reloading.
- Why not `autoUpdate`: it skips waiting the moment the worker installs, whatever the page is doing, and
  deletes the old precache while an old page with a form open may still need a chunk.

## Icons

Three hand-written SVGs, colours only from the Golden Hour palette (FR-013):

- `public/icons/icon.svg`: the full "Copaines at sunset" drawing, full-bleed (launchers apply their own
  corner mask).
- `public/icons/icon-maskable.svg`: the same scene inside the 80 % safe circle, so a round crop keeps the
  three friends and the sun whole.
- `public/favicon.svg`: simplified for 16 to 32 px (no raised arms), replaces Vite's bolt.

The ground strip under the friends is dusk `#3D1A3A`, not ink (owner choice 2026-12-15), so the
icon's lower edge stays visible on a very dark wallpaper or launcher.

The PNGs (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` at 180 px) are
rendered by `node scripts/make-icons.mjs` and committed. The script uses the Playwright Chromium the project
already has (a data-URL image, no new dependency); the PNGs are RGB without alpha, because the iPhone fills
transparency with black. Re-run it after editing an SVG. The manifest declares 192 and 512 (`any`), 512
(`maskable`) and `favicon.svg`; `index.html` adds `theme-color`, `apple-touch-icon`,
`apple-mobile-web-app-title` and `mobile-web-app-capable`.

## Guards

- **`scripts/check-bundle.mjs`, `checkWorker()`** (run by `npm run pwa`, `npm run perf` and CI's build):
  `dist/sw.js` exists; the precache has only relative URLs (no `://` or `//`) and holds `index.html`, the
  entry, the `CalendarApp` chunk and the `scene-engine` chunk; no unconditional `skipWaiting()` or
  `clientsClaim()` (the message-driven one is allowed); no `registerRoute` other than the navigation route;
  `manifest.webmanifest` exists with `start_url` and `scope` equal to `./`.
- **Unit**: `tests/unit/pwa-manifest.test.ts` (name, `short_name` of at most 12 characters, `lang`, start URL
  and scope, colours from the palette, icons, `registerType: 'prompt'`, no `runtimeCaching`, dev worker off,
  `index.html` tags) and `tests/unit/app-icons.test.ts` (every declared icon exists at its size read from the
  PNG header, the iPhone icon is opaque, every SVG colour is in the palette, the favicon is no longer Vite's).
- **E2E `@pwa`** (`tests/e2e/pwa-offline.spec.ts`, production preview, see
  [Tests et captures](../dev-guide/003-testing.md)): offline reload shows the saved calendar; a scene draws
  offline; an offline edit survives an offline reload; every request stays on the app's origin except calls
  to the sync server; the code screen of a sync build keeps the files and the mocked server gets no pull or
  push before the code; Chromium reports the app installable; an idle page reloads once onto a new
  version; an open form holds that reload until it is closed.
- **Screenshot** `70-pwa-icons`: every icon size on sand and ink plus a round crop, for the owner's review.

## Decision B and the gate split

The 2026-12-07 rule "nothing loads before the code is written" is about **group data**: no pull or push
before the right code. That still holds and is tested. Decision B (2026-12-14) widens what may be
**downloaded**: the worker fetches the calendar and scene files on the first visit, even at the code screen,
because the app must open offline afterwards. The import split of
[Sync Client](065-sync-client.md) is unchanged: the entry still does not import the calendar before the code.

## Installing, and the iPhone

- Chromium (Android, desktop Chrome and Edge) offers the install itself; the app draws no install button,
  banner or update notice.
- iPhone: "Add to Home Screen" from Safari. A home-screen app has storage separate from Safari, so the
  person types the group code again there; the calendar saved in Safari is not shared with it.
- Real install dialogs are checked by the owner after deploy (`specs/016-pwa-offline-install/quickstart.md`).
