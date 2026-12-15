# Research: Installable app that opens offline (016)

## R1. How the offline layer is built

- **Decision**: `vite-plugin-pwa` 2.0.0 (dev dependency, released 2026-10-03, peer `vite ^8`), strategy `generateSW`. It writes `sw.js` (Workbox precache of every built file) and `manifest.webmanifest` at build time, both served from the site itself. Workbox's runtime is bundled into the build output next to `sw.js`; nothing is loaded from a CDN.
- **Rationale**: hashed file names change at every build; the plugin computes the precache list from Vite's output, versions it and cleans the old cache when a new worker takes over. A hand-written worker would have to redo all of that.
- **Alternatives**: hand-written service worker + build hook (more code, easy to get the cleanup wrong); `injectManifest` (only needed for custom worker logic, which this feature does not need).

## R2. What the worker handles, and what it never touches (FR-004, FR-005, constitution I)

- **Decision**: no `runtimeCaching` at all. The worker answers only (a) precached URLs of the app's own build and (b) navigations inside the scope, with `index.html` (`navigateFallback`). Any other request, and every cross-origin request (the Supabase project), has no route, so the worker does not call `respondWith` and the browser goes to the network as if there were no worker. Sync's own offline queue (004) is unchanged.
- **Guard**: `scripts/check-bundle.mjs` reads `dist/sw.js` and fails if the precache list holds an absolute URL (`://`) or if any `registerRoute` other than the navigation route appears (precache routes are registered by `precacheAndRoute`, not `registerRoute`); also fails if `index.html`, the entry, `CalendarApp` and `scene-engine` chunks are missing from it (FR-003).
- **Navigation fallback denylist**: none needed (the app has one page; the Supabase origin is never a navigation).

## R3. What is kept on the first visit (FR-003, FR-003a)

- **Decision**: precache every file of `dist/` matching `**/*.{js,css,html,woff,woff2,svg,png,webmanifest}`. All chunks are under the default 2 MiB per-file limit (largest today: `scene-engine` 0.92 MB), so the limit stays at its default and a chunk crossing it fails the build loudly (`check-bundle` asserts the scene engine is in the list).
- **Owner decision B (2026-12-14)**: the calendar and scene chunks are downloaded at the code screen; the 005 rule is about group data, which still waits for the right code. The 005 import split stays (the entry still does not *import* the calendar before the code, and `check-bundle`'s split check is unchanged); only the background download changes. `f4-code-screen` keeps running on the dev server, where no worker exists, so its "no calendar script before the code" assertion still holds there; `065-sync-client.md` gets a note.

## R4. Quiet update (FR-009, FR-010)

- **Decision**: `registerType: 'prompt'` with **no** prompt UI and `injectRegister: 'script'`: the plugin adds a tiny `registerSW.js` to `index.html` that only calls `navigator.serviceWorker.register`. The generated worker has no `skipWaiting()` and no `clients.claim()`. A new version installs in the background and *waits*; the browser activates it once no window of the app is left, so the next launch runs it.
- **Why not `autoUpdate`**: it calls `skipWaiting` and reloads open pages when the new worker activates, which is exactly what FR-009 forbids (reload under the person's fingers). It also deletes the old precache while an old page may still need a scene chunk it never loaded.
- **Why the old page keeps working**: while the old worker controls it, it serves the old precache, which holds every old chunk (including the scene engine) until the new worker activates.
- **Guard**: `check-bundle` fails on `clientsClaim()` or on any `skipWaiting()` outside the plugin's `SKIP_WAITING` message listener (prompt mode generates it; nothing in the app sends that message).
- **Known limit**: on a phone that keeps the app suspended in the background, "all windows closed" happens when the system kills it or the person swipes it away; recorded in the architecture page.

## R5. App description (FR-006, FR-007)

- **Decision**: manifest written by the plugin from a typed object in `pwa.config.ts` (repository root, next to `vite.config.ts`, in `tsconfig.node.json`), so a unit test can import it:
  - `name`: "Festivals entre copaines"; `short_name`: "Festivals" (fits under a home-screen icon; session call); `lang`: `fr`; `description` in French.
  - `display`: `standalone`; `start_url` and `scope`: `./` relative to the manifest, which the plugin places at the Vite `base`, so the same build works at `/festival-friend-tracker/` and at a root (FR-007).
  - `theme_color`: `DUSK` (#3D1A3A, the top of the icon's sky; window bar); `background_color`: `SAND` (#FFF1DC, the app's background, launch screen). Both imported from `src/domain/golden-hour.ts`, not typed again (constitution V).
  - `icons`: `icon-192.png`, `icon-512.png` (purpose `any`), `icon-maskable-512.png` (purpose `maskable`), `favicon.svg` (`any`, sizes `any`).
- `index.html` gains: `<meta name="theme-color">`, `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">` (180 px, opaque), `<meta name="apple-mobile-web-app-title" content="Festivals">`, `<meta name="mobile-web-app-capable" content="yes">`. Vite rewrites these public paths to the base.

## R6. Icon drawings and their PNGs (FR-012, FR-013)

- **Decision**: three hand-written SVG sources under `public/icons/`, colours only from the Golden Hour palette (LAGOON, MAGENTA, SAND, SUN, INK, DUSK, BERRY, CORAL):
  - `icon.svg`: the full concept C (approved mockup), full-bleed square; launchers apply their own corner mask.
  - `icon-maskable.svg`: the same scene scaled into the central 80 % safe circle on the same sky, so a round crop keeps the three friends and the sun whole.
  - `public/favicon.svg` (replaces Vite's bolt): the simplified drawing for 16–32 px: sun, three heads and shirts, no raised arms, thicker shapes, rounded-square background.
- PNGs (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) are rendered from the SVGs by `scripts/make-icons.mjs` with the Playwright Chromium already in the project (no new dependency, no `sharp`), and committed. A unit test fails if a PNG is missing, has the wrong pixel size (read from the PNG header), or if an SVG uses a colour outside the palette.
- **Alternative**: `@vite-pwa/assets-generator` (adds `sharp`, a native dependency, for four files generated once).

## R7. How it is tested

- **Unit** (`tests/unit/pwa-manifest.test.ts`, `tests/unit/app-icons.test.ts`): manifest fields, colours from the palette, icons declared ⇔ files present at the right size, SVG colours ⊂ palette, `registerType` is `prompt`, no `runtimeCaching`.
- **Bundle** (`scripts/check-bundle.mjs`, run in CI's build job): R2, R3, R4 guards; `manifest.webmanifest` present with relative `start_url`/`scope`.
- **E2E** (`tests/e2e/pwa-offline.spec.ts`, tag `@pwa`, production build through `E2E_PREVIEW=1`, desktop + phone): the dev server registers no worker (`devOptions.enabled: false`), so the offline tests need the preview. New script `npm run pwa` builds with the e2e sync values (`VITE_SUPABASE_URL=https://fft-e2e.supabase.test`, `VITE_SUPABASE_KEY=sb_publishable_e2e`) so a joined device and the code screen run on the production preview, then `check-bundle` and `E2E_PREVIEW=1 playwright test --grep @pwa --workers 2`; Supabase is mocked on the whole context. Scenarios:
  1. First visit online, wait for `navigator.serviceWorker.ready` and control; `context.setOffline(true)`; reload: calendar with the seeded festivals, a scene canvas draws; add a festival; reload offline: still there (US1, SC-001, SC-002 measured with `performance.now`).
  2. Request log of a whole online + offline session in the local-only build: every request is same-origin (SC-003).
  3. Update (desktop only, one `sw.js` for both projects): append a line to `dist/sw.js` on disk, since the browser's update check bypasses Playwright routes, restored in `finally`; trigger `registration.update()`: the page is not reloaded (a window marker survives), `registration.waiting` is set, a not-yet-loaded scene still opens; close every page and relaunch, up to twice (FR-010): the new worker is active and the data is intact (US3, SC-005).
  5. Installability (desktop): CDP `Page.getInstallabilityErrors` and `Page.getAppManifest` report no error, and every declared icon is fetched as an image, because Chromium's report does not fetch icons.
  4. Code screen in a sync build (mocked Supabase, as in `f4-code-screen`): the worker downloads the files, and the mocked server receives **no** pull/push before the code (FR-003a).
- **Perf** runs on the preview too: `perf.spec.ts`/`perf-scenes.spec.ts` set `serviceWorkers: 'block'` so the worker's first-visit downloads do not skew the existing budgets.
- **Screenshots**: a `@screenshots` case renders the icons at 512, 180, 48, 32 and 16 px on sand and on ink, and in a round crop, for the owner's approval (SC-006).
- Real install dialogs (Android Chrome, desktop Chrome/Edge, iPhone Safari) are checked by the owner after deploy; quickstart lists the steps.

## R8. Documentation and rules (FR-014)

- Constitution I, 3.2.0 → 3.3.0 (MINOR, clarifies without removing): "The app MAY keep its own built files on the device through a service worker for offline launch; the worker MUST only serve those same-origin files and MUST NOT cache, answer, delay or replay any request to the Supabase project. This adds no endpoint."
- New page `book/src/specs/architecture/070-offline-install.md` + `ADR-0012-service-worker-precache.md`, both in `SUMMARY.md`; note in `065-sync-client.md` (gate split, R3); `003-testing.md` and the e2e skill list `npm run pwa` and the `@pwa` tag; `contracts/ui.md` gets the installed app's name and icon (visible to users).
