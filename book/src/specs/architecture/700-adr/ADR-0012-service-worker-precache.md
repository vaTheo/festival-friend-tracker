# ADR-0012 — A Precache-only Service Worker for Install and Offline Launch

Status: Accepted (feature 016 "installable app that opens offline"; spec, plan and research R1 to R8 in `specs/016-pwa-offline-install/`; owner decisions of 2026-12-14, option B)

## Context

The owner wants the app to install on laptop and phone and to open with no network. The calendar already
keeps its data in `localStorage` and works offline once loaded; what is missing is the app's own files. The
constitution allowed exactly one endpoint, the Supabase project, and 005 asked that nothing load before the
group code. A worker must therefore keep the build without ever touching sync, and must never reload a page
under the person's fingers.

## Decision

- **Tool.** `vite-plugin-pwa` 2.0.0 (dev dependency), strategy `generateSW`: Workbox's precache of every
  built file, plus a generated `manifest.webmanifest`, both from `pwa.config.ts`.
- **Precache only.** Every `js, css, html, woff, woff2, svg, png, webmanifest` file, calendar and scene
  chunks included, is downloaded on the first visit (option B). One navigation fallback to `index.html`. No
  `runtimeCaching`: a Supabase call has no route and behaves as with no worker.
- **Quiet updates.** `registerType: 'prompt'` with no prompt UI, no unconditional `skipWaiting`, no
  `clients.claim`. Revised 2026-12-15 (owner): `injectRegister: false`; the page registers the worker
  (`app-update.ts`), checks for a new version on launch and when shown again, and once nothing is open
  (no dialog, no focused field) asks the waiting worker to take over (`SKIP_WAITING`) and reloads once.
  Before the revision a new worker waited until no window was open, which on a phone could take several
  launches.
- **Guards.** `check-bundle` checks the precache and the absence of an unconditional skip or claim; unit
  and `@pwa` e2e tests cover the rest.
- **Constitution.** Principle I moves to 3.3.0 (MINOR): the app MAY keep its own built files through a
  service worker that serves only same-origin files and never touches the Supabase project.

## Alternatives

- **Hand-written worker and a build hook.** More code, and the hashed names, versioning and old-cache
  cleanup would all be redone by hand.
- **`injectManifest`.** Only worth it for custom worker logic, which this feature does not need.
- **`autoUpdate`.** Skips waiting and reloads open pages: forbidden by FR-009, and it drops the old precache
  under an old page that may still need a scene chunk.
- **Runtime caching** (cache what is fetched). Would touch cross-origin calls or leave an unfinished
  calendar offline; the build is small enough to keep whole.
- **Precache only after the code (option A).** Fits the 2026-12-07 wording literally but a person who
  never got past the code screen cannot open the app offline. Rejected by the owner: the rule is about
  group data, not files.

## Consequences

- The first visit downloads the whole build (largest chunk, the scene engine, about 0.9 MB), even at the
  code screen. `perf.spec.ts` and `perf-scenes.spec.ts` set `serviceWorkers: 'block'` so budgets keep
  measuring the app, not this download.
- Superseded by the 2026-12-15 revision above: an open app now takes a waiting worker and reloads once it is idle (`app-update.ts`). Originally, an open app never changed version; a phone that only suspended the app kept the old version until the
  system killed it.
- Superseded by the same revision: the generated worker's `SKIP_WAITING` message listener is now used; `app-update.ts` sends the message. Originally nothing sent it.
- Another `registerRoute` or an absolute precache URL fails `npm run pwa` and the build job.
- An iPhone home-screen app has its own storage: the group code is typed again.
- Amends constitution principle I and the "Gate split" note of [Sync Client](../065-sync-client.md).
