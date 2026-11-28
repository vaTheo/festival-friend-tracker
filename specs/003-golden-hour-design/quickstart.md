# Quickstart: Golden Hour Dancefloor design

## Run

```bash
npm install
npm run dev   # http://localhost:5173 (seed some festivals, or use the e2e data below)
```

## Validate (automated)

```bash
npm run typecheck
npm run test          # seed, contrast, bar colours, stage layout, scene spec, token drift
npm run e2e           # all 001/002 specs unchanged + f3-*.spec.ts, desktop and phone
npm run screenshots   # then open EVERY image (constitution IV)
npm run perf          # SC-004 with scenes animated, SC-011 vs perf-baseline.md, bundle split check
npm run build
```

Playwright runs with `reducedMotion: 'reduce'` and `--enable-unsafe-swiftshader`
(`playwright.config.ts`); tests of animation opt out per file. If a scene test reports
`data-scene-state="unsupported"` everywhere, headless Chromium has no WebGL: check the flag first.
After installing `three`, delete `node_modules/.vite` once; `vite.config.ts` pre-bundles `three`
(`optimizeDeps.include`) so the dev server never reloads the page mid-test. Before `npm run e2e` or
`npm run perf`, make sure ports 5173 and 4173 are free (`ss -ltnp | grep -E ':5173|:4173'`):
Playwright reuses a running server, which may serve other code.

## Manual scenarios

Use the e2e data (`tests/e2e/fixtures.ts`, today = 1 June 2027) or equivalent festivals.

1. **Identity (Story 1)** at 1280×800, 1920×1080 and 375×812: dusk header with the Shrikhand title and
   a slowly turning mandala; sand calendar; today's number on a sun disc; each bar a gradient
   wristband, readable text; dots keep their colours with a sand ring. Open the card, add form, edit
   form, People screen, identity picker, delete confirmation, a toast, and the storage error banner:
   all warm, no grey default left. At 375 px no horizontal scroll anywhere.
2. **Scenes (Story 2)**, desktop: wait for `data-scenes-ready="true"` on `scene-overlay`. Hellfest and
   Eurockéennes show the river scene, Hadra the dancefloor; Hellfest (Fri 18 → Mon 21 June) shows one scene in each week
   row; on 20–21 June only Hellfest's or Download's scene (the top bar; the other festival shows no scene on
those days, FR-011). Reload: same pictures. Click a
   bar (card opens), select empty days (form opens), drag Hellfest a week later and stretch an edge:
   all work as in feature 002; the scene follows. Scroll: scenes stay on their days and never cover
   the weekday header.
3. **Micro-animations (Story 3)**, motion allowed: add a festival (bar rises, rays flash); tick a person
   in "Qui vient" (dot pulses); drag a bar (toast rises, undo icon spins once); hover a bar and a
   button (sweep, lift). Everything settles in under 1 s.
4. **Calm and robust (Story 4)**: turn on reduced motion in the OS or DevTools → still scenes, mandala
   stopped. DevTools → Rendering → disable WebGL (or `chrome://flags`) → warm calendar, no scenes, no
   error. Switch tab and back → `data-scene-state` goes `paused` then back. 50 festivals: run
   `npm run perf`.
5. **Gags and card stage (Story 5)**: leave a scene running a few minutes → a rare gag fits the scene;
   open a card on desktop → information first, then the stage scene fades in; on phone a gradient
   header only.

## Screenshot loop additions

Every state at 1280×800 (`desktop`), 375×812 (`phone`) and 1920×1080 (on the desktop project,
`shoot()` also resizes to 1920×1080 and captures `<name>-desktop-1920.png`), reduced motion, after
`document.fonts.ready` and `scenesReady()` (`data-scenes-ready="true"` on `scene-overlay`, true on
every project):

| Image | State |
|---|---|
| existing 01–23 | every existing state, now in the new look (review each one again) |
| `24-scenes-june` | June 2027 with Nuits sonores, Hellfest + Download overlap |
| `25-scenes-crossing-week` | Hellfest across the weeks of 14 and 21 June |
| `26-scene-dancefloor` | Hadra week (dancefloor) |
| `26b-scene-circus` | the circus fixture's week (kind pinned in `tests/unit/scene-spec.test.ts`) |
| `26c-scene-river` | Hellfest week (river) |
| `27-scenes-no-webgl` | calendar with WebGL disabled |
| `28-sunrise-midway` | a new bar mid-animation (clock-controlled, motion allowed) |
| `29-dot-pulse` | a pulsing dot (clock-controlled) |
| `30-toast-undo` | move toast with the undo icon |
| `31-card-stage` | festival card with the stage scene (desktop) / gradient header (phone) |
| `32-fifty-festivals` | the perf data set, scenes on (desktop) |

Review each image for: readability of bar text and day numbers over scenes, scenes inside their days
and below the weekday header, at most one scene per day area, dots distinct from the bar colour,
focus rings visible, no grey leftovers, no horizontal overflow at 375 px. Fix and repeat until clean.

## Final validation (T078–T080, 2026-11-28)

For the PR description (`.github/pull_request_template.md`):

- `npm run typecheck`: no error. `npm run test`: 27 files, 378 tests passed.
- `npm run e2e`: 227 passed, 91 skipped (project-specific tests), 0 failed.
- `npm run screenshots`: 67 passed, 9 skipped; 117 images in `test-results/screenshots/`.
- `npm run perf`: bundle check OK, 3 passed, 1 skipped; timings in [perf-baseline.md](./perf-baseline.md).
- `npm run build`: built (entry 819 kB / 249 kB gzip, lazy `scene-engine` 624 kB / 162 kB gzip).

T078 review found and fixed two defects: scenes left on the canvas after scrolling to weeks
without a festival (they showed through the weekend cells, `03-scrolled-3-months`), and circus
festoon poles standing on the sand margin outside the rounded sky window (`20-bar-edge-hover`,
`20c-dates-impossibles`). Owner review set (SC-013): every `01`–`32` image with its `b`/`c`
variants, at `-desktop` (1280×800), `-desktop-1920` and `-phone` (375×812); `19*`, `20*`, `23`,
`30` and `22*` exist on desktop only, by design.

### Re-run after the owner follow-ups (T081, T082)

The bigger crowd (T081) and the festive page loader (T082) came after T080, so T078 and T080
ran again on that tree:

- `npm run typecheck`: no error. `npm run test`: 27 files, 397 tests passed.
- `npm run e2e`: 234 passed, 96 skipped (project-specific tests), 0 failed.
- `npm run screenshots`: 68 passed, 10 skipped; 119 images (new `33-page-loader`, desktop and
  1920 only, by design).
- `npm run perf`: bundle check OK, 3 passed, 1 skipped; timings in [perf-baseline.md](./perf-baseline.md).
- `npm run build`: built (entry 823 kB / 251 kB gzip, lazy `scene-engine` 625 kB / 162 kB gzip).

The review of `24`–`26c`, `31`, `32` and `33` (1280, 1920 and phone) found nothing to fix. Dancefloor rows
read as a packed party with the booth visible, circus and river stay readable, and the loader is
centred at both widths. `32-fifty-festivals` shows 2 or 3 characters per scene because the
governor steps down under SwiftShader load, as designed. The owner review set is now `01`–`33`.

Contracts: [contracts/ui-delta.md](./contracts/ui-delta.md); derived models:
[data-model.md](./data-model.md); decisions: [research.md](./research.md).
