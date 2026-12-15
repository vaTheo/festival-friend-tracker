# Tasks: Installable app that opens offline (016)

**Input**: `specs/016-pwa-offline-install/` (spec, plan, research R1–R8, data-model, contracts/install-and-offline.md, quickstart)

Tests first (constitution III): each test task is run and seen red before its implementation task.

## Phase 1: Setup

- [x] T001 Add `vite-plugin-pwa@2.0.0` as a dev dependency, script `pwa` (build with the e2e sync values, `check-bundle`, `@pwa` on the preview, 2 workers; research R7), and `@pwa` in the `e2e` script's `--grep-invert` in `package.json`
- [x] T002 Add `pwa.config.ts` to `include` in `tsconfig.node.json`

## Phase 2: Foundational (app description and worker; blocks every story)

- [x] T003 [P] Write `tests/unit/pwa-manifest.test.ts` (red): manifest fields per data-model.md `App description.name`, `.short_name` (≤ 12), `.lang`, `.start_url`/`.scope` (`./`), `.display`, `.theme_color` = `DUSK`, `.background_color` = `SAND`, `.icons`; plugin options `registerType: 'prompt'`, `injectRegister: 'script'`, no `workbox.runtimeCaching`, `devOptions.enabled` false, precache globs per data-model.md `Kept app files`
- [x] T004 [P] Extend `scripts/check-bundle.mjs` (red on today's build): `dist/sw.js` exists; its precache list has only relative URLs (no `://`) and holds `index.html`, the entry, the `CalendarApp` and `scene-engine` chunks; `sw.js` has no `clientsClaim()` and no `skipWaiting()` outside the `SKIP_WAITING` message listener; `dist/manifest.webmanifest` has relative `start_url`/`scope` (contract §worker 2–4)
- [x] T005 Create `pwa.config.ts` (typed manifest + `VitePWA` options, colours imported from `src/domain/golden-hour.ts`) and register `VitePWA(pwaOptions)` in `vite.config.ts`; T003 and T004 green
- [x] T006 Add the `index.html` tags of contracts/install-and-offline.md (`theme-color`, `apple-touch-icon`, `apple-mobile-web-app-title`, `mobile-web-app-capable`)

## Phase 3: US1 - Open the calendar with no network (P1) 🎯 MVP

**Independent test**: preview build, one online visit, offline reload shows the saved calendar and a scene; an offline edit survives another offline reload.

- [x] T007 [US1] Write `tests/e2e/pwa-offline.spec.ts` `@pwa` (red before T005): wait for worker control, `context.setOffline(true)`, reload → calendar with seeded festivals within 2 s (SC-002), a scene draws, add a festival, reload offline → still there; desktop and phone
- [x] T008 [US1] Same file: request log over a whole online + offline session in the local-only build → every request same-origin (SC-003, FR-005)
- [x] T009 [US1] Same file: code screen in a sync build (mocked Supabase as in `tests/e2e/f4-code-screen.spec.ts`) → the worker installs and the mock receives no pull/push before the code (FR-003a, contract §worker 5)
- [x] T010 [P] [US1] `test.use({ serviceWorkers: 'block' })` in `tests/e2e/perf.spec.ts` and `tests/e2e/perf-scenes.spec.ts` so the budgets keep measuring the app without the worker's first-visit downloads

## Phase 4: US2 - Install it like an app (P1) and US4 - The new icon everywhere (P2)

**Independent test**: manifest valid with icons at declared sizes; captures of every icon size approved by the owner.

- [x] T011 [P] [US4] Write `tests/unit/app-icons.test.ts` (red): every icon in data-model.md `App icon set` exists at its size (PNG header), `apple-touch-icon.png` is opaque, every colour in the three SVGs is in the Golden Hour palette (FR-013), `favicon.svg` is no longer Vite's bolt
- [x] T012 [US4] Draw `public/icons/icon.svg` (full concept C), `public/icons/icon-maskable.svg` (inside the 80 % safe circle) and replace `public/favicon.svg` (simplified, no raised arms)
- [x] T013 [US4] Write `scripts/make-icons.mjs` (Playwright Chromium, SVG → `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` 180 opaque on the sky) and commit the PNGs under `public/icons/`; T011 green
- [x] T014 [US4] Add an `@screenshots` case in `tests/e2e/screenshots.spec.ts`: icons at 512/180/48 (full) and 32/16 (favicon), on sand and on ink, plus a round crop → `pwa-icons-*`; review captures; **stop for owner approval** (SC-006)
- [x] T015 [US2] Check in the preview that Chromium reports the manifest installable (DevTools Application > Manifest, or `page.evaluate` of the manifest link + icons fetch in `tests/e2e/pwa-offline.spec.ts`)

## Phase 5: US3 - Quiet update (P2)

**Independent test**: a new worker waits while a page is open; the open page never reloads; a fresh launch runs the new version.

- [x] T016 [US3] In `tests/e2e/pwa-offline.spec.ts`: append to `dist/sw.js` on disk (desktop only, restored in `finally`), call `registration.update()`; a window marker survives (no reload), `registration.waiting` is set, an unseen scene still opens; close every page and relaunch up to twice → new worker active, data intact (SC-005)

## Phase 6: Polish & documentation

- [x] T017 [P] Amend constitution I (3.2.0 → 3.3.0, sync-impact note) in `.specify/memory/constitution.md` (research R8)
- [x] T018 [P] New `book/src/specs/architecture/070-offline-install.md` and `book/src/specs/architecture/700-adr/ADR-0012-service-worker-precache.md`; add both to `book/src/SUMMARY.md` and the ADR index `book/src/specs/architecture/700-adr/README.md`
- [x] T019 [P] Gate-split note (owner decision B) in `book/src/specs/architecture/065-sync-client.md`; `npm run pwa` and `@pwa` in `book/src/specs/dev-guide/003-testing.md` and `.agents/skills/e2e-test-execution/SKILL.md`
- [x] T020 [P] Installed app name, icon and "no install button / update notice" in `specs/001-festival-calendar-ui/contracts/ui.md`
- [x] T021 Run `npm run typecheck`, `npm run test`, `npm run e2e`, `npm run pwa`, `npm run perf`, `npm run screenshots`, `mdbook build book`; fix until green. 2026-12-15: typecheck, unit (2278) and `npm run pwa` (12 + 2 desktop-only skips) green; `npm run e2e` 69 scene failures that already fail on `main` (backlog item 14); `npm run perf` noisy on this machine, fails on `main` too; `mdbook` not installed here
- [x] T022 PR #22 with test evidence and icon captures, dusk icon ground chosen by the owner, merged 2026-12-15; owner still to check real devices (quickstart §4)

## Dependencies

- T001–T002 → T003/T004 (red) → T005–T006 → every story.
- US1 (T007–T010) and US2/US4 (T011–T015) are independent after Phase 2; US3 (T016) needs T007's setup in the same file.
- T014 owner approval gates T022.

## Parallel examples

- T003 ∥ T004 (different files); T010 ∥ T011 ∥ T017–T020.

## Implementation strategy

MVP = Phase 2 + US1: the app opens offline. Then the icon (owner stop), then the update test, then docs and PR.
