# Implementation Plan: Installable app that opens offline

**Branch**: `016-pwa-offline-install` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/016-pwa-offline-install/spec.md`

## Summary

Make the calendar installable (laptop, Android, iPhone through Safari) and launchable with no network after one visit, scenes included, and replace the build tool's default icon with the owner's "Copaines at sunset" drawing. Approach (research R1–R6): `vite-plugin-pwa` in `generateSW` mode precaches every built file and writes the app description; no runtime caching, so Supabase requests never touch the worker; `registerType: 'prompt'` with no prompt UI, so a new version waits and runs on the next launch without reloading an open page. Icons are hand-written SVGs in the Golden Hour palette, rendered to PNGs once with the project's Playwright Chromium. Stored data is untouched.

## Technical Context

**Language/Version**: TypeScript ~7.0 (strict), Node 24 for build scripts

**Primary Dependencies**: Vite ^8.4, React 19; new dev dependency `vite-plugin-pwa` 2.0.0 (brings `workbox-build`, `workbox-window` as its peers)

**Storage**: `localStorage` unchanged (`fft:data`, `fft:me`, `fft:sync`); the worker's Cache Storage holds only built files

**Testing**: Vitest (unit), Playwright (`@pwa` on the production preview, desktop + phone), `scripts/check-bundle.mjs`

**Target Platform**: Chrome/Edge desktop, Chrome Android (install + offline); Safari iOS (manual install + offline); Firefox desktop (offline only)

**Project Type**: static single-page web app on GitHub Pages under `/festival-friend-tracker/`

**Performance Goals**: offline reload shows the calendar within 2 s (SC-002); existing perf budgets unchanged (perf specs block the worker)

**Constraints**: constitution I (no endpoint but Supabase; no CDN; local-only build makes no call at all); no reload of an open page on update; icon colours from the palette

**Scale/Scope**: ~2.0 MB precached per version (entry, calendar, scene engine, CSS, fonts, icons)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Static frontend, one sync endpoint | Worker serves only same-origin built files, no runtime routes, no CDN (R1, R2); fully usable offline is *strengthened*. Wording amended 3.2.0 → 3.3.0 (R8) to name the worker explicitly. | Pass, with amendment in the same lot |
| I. Stored format | No change to `fft:data`/`fft:me`/`fft:sync`; no version bump needed. | Pass |
| II. French UI | Manifest `name`, `short_name`, `description` and `lang: fr` in French; no new visible text in the app. | Pass |
| III. Tests first | Unit, bundle and `@pwa` e2e tests written first and seen red (R7). | Pass (tasks order) |
| IV. Screenshot review | Icon captures at every size, light/dark/round crop, reviewed by the owner (SC-006). | Pass (task) |
| V. Golden Hour | Icon and manifest colours imported from `src/domain/golden-hour.ts`; a test fails on any other colour. Motion: none. | Pass |
| VI. Spec as authority | Spec clarifications record every owner decision (B, quiet update, icon C). | Pass |

Post-design re-check: same table holds; the only governance action is the constitution I amendment.

## Project Structure

### Documentation (this feature)

```text
specs/016-pwa-offline-install/
├── spec.md
├── plan.md                         # this file
├── research.md                     # R1–R8
├── data-model.md                   # app description, kept files, icon set
├── contracts/install-and-offline.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md                        # /speckit-tasks
```

### Source Code (repository root)

```text
pwa.config.ts                       # NEW: typed manifest + plugin options (imported by vite.config.ts and the unit test)
vite.config.ts                      # + VitePWA(pwaOptions)
tsconfig.node.json                  # + pwa.config.ts
index.html                          # + theme-color, apple-touch-icon, app title metas
package.json                        # + vite-plugin-pwa (dev), script "pwa", "e2e" also skips @pwa
public/
├── favicon.svg                     # REPLACED: simplified concept C (16–32 px)
└── icons/
    ├── icon.svg                    # NEW: full concept C
    ├── icon-maskable.svg           # NEW: scene inside the 80 % safe circle
    ├── icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png   # rendered, committed
scripts/
├── make-icons.mjs                  # NEW: SVG → PNG with Playwright Chromium
└── check-bundle.mjs                # + worker guards (R2, R3, R4) and manifest check
tests/unit/
├── pwa-manifest.test.ts            # NEW
└── app-icons.test.ts               # NEW
tests/e2e/
├── pwa-offline.spec.ts             # NEW, @pwa, preview build
├── perf.spec.ts, perf-scenes.spec.ts   # + serviceWorkers: 'block'
└── screenshots.spec.ts             # + icon captures
.specify/memory/constitution.md     # I amended, 3.3.0
book/src/specs/architecture/070-offline-install.md      # NEW
book/src/specs/architecture/700-adr/ADR-0012-service-worker-precache.md   # NEW
book/src/specs/architecture/065-sync-client.md          # gate split note
book/src/specs/dev-guide/003-testing.md, .agents/skills/e2e-test-execution/SKILL.md  # npm run pwa, @pwa
book/src/SUMMARY.md                 # + both pages
specs/001-festival-calendar-ui/contracts/ui.md          # installed app name + icon
```

**Structure Decision**: no change under `src/`: registration is injected into `index.html` by the plugin (`injectRegister: 'script'`), so the React app, the store and the sync layer are untouched. Colours are imported from `src/domain/golden-hour.ts` by `pwa.config.ts`.

## Delivery order

1. Tests red: unit manifest/icons, `check-bundle` worker guards, `@pwa` e2e (offline reload, same-origin log, update, code-screen no-sync).
2. Plugin + `pwa.config.ts` + `index.html` metas → unit and bundle green.
3. Icon SVGs + `make-icons.mjs` + PNGs → icon tests green; capture for the owner (first stop: owner approves the drawings).
4. `@pwa` e2e green on desktop and phone; perf specs block the worker; full `npm run e2e`, `npm run test`, `npm run typecheck`, `npm run perf`.
5. Docs: constitution I, architecture page, ADR, 065 note, testing guide, skill, `ui.md`, `SUMMARY.md`; `mdbook build`.
6. PR, merge, deploy; owner installs on phone and laptop (quickstart §4).

## Complexity Tracking

No constitution violation to justify. One dev dependency added (`vite-plugin-pwa`); the hand-written alternative is rejected in R1.
