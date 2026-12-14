# Implementation Plan: Phone top scene runs smooth

**Branch**: `010-phone-top-scene` | **Date**: 2026-12-12 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/010-phone-top-scene/spec.md`, research in [research.md](./research.md).

## Summary

On a touch screen, the topmost scene that is fully visible runs at the hovered rate (30 pictures a
second). Every other scene stays at the ambient rate (12). This is owner decision D94. A laptop with a
mouse does not change. Reduced motion, the still state, pausing and the governor keep priority.

Approach (research R1-R14):

- **One input to the engine**: the engine keeps `hover(key)` as its only "fast stage" input. The
  overlay sends it one focus key: the stage under the mouse, else the boosted stage in touch mode.
  The wake (0.3 s) and settle (0.5 s) easing, the one-fast-stage rule and every priority gate come
  from the existing hover path (R1).
- **Two small engine fixes**: `step()` arms the focused stage when it starts moving, and drops it when
  it stops. A boost lasts the whole phone session, so a stage that gains friends must wake, and an idle
  stage must not keep the canvas at 30 (R2).
- **A pure picker**: `pickBoostedStage(stages, view, covered)` in `src/domain/stage-layout.ts`. It
  returns the topmost fully visible stage, the leftmost on a tie, or null. It never skips an empty
  stage (R3, R4, R6).
- **Settle**: the overlay picks again 300 ms after the last published layout, card change or input
  mode change. Fast scrolling never moves the boost. The settle is the only hysteresis, with the 1 px
  edge slack; no "keep" margin for the current stage. In mouse mode no pick is ever scheduled (R5).
- **Touch only**: the input mode is `touch` when the device has a coarse pointer or once a finger
  presses the calendar. The mouse key always wins while set, so a mouse-only desktop is unchanged and a
  hybrid device follows the spec's edge case (R8).
- **Card**: the box of an open `[role=dialog]` counts as covered (R7).
- **Test hooks, no visible change**: `data-boost-mode` on the overlay, `data-boosted` and
  `data-smooth` on stage markers (R9).
- **Cost**: a phone-sized run of the feature 006 benchmark, old build against new build, with an old
  laptop hover cell to show the desktop cost is unchanged (R12).
- **Desktop proof (FR-005, SC-003)**: mouse mode schedules no pick and reads no dialog box; the desktop
  e2e asserts `data-boost-mode="mouse"` and no `data-boosted` at 1280 × 800 and 640 × 400; every
  existing hover unit test and desktop e2e passes unchanged; benchmark cell 7 (old, hovered) matches
  cell 4 (new, hovered). The one deliberate difference is the `step()` fix of R2, which also reaches a
  mouse hover in two corner cases; it is an owner question (R2 "Desktop deviation").

## Technical Context

**Language/Version**: TypeScript strict (Vite, React 19)

**Primary Dependencies**: React, three (lazy scene chunk); no new dependency

**Storage**: none. The boosted stage is derived from layout and input, never stored and never synced. `fft:data` stays version 4

**Testing**: Vitest (picker function, engine loop with the fake renderer and fake rAF, layout hook); Playwright desktop 1280×800 and phone 375×812 (`npm run e2e`), the page clock for the 300 ms settle; `npm run perf` (SC-004 of 001); a phone-sized benchmark script for SC-005 of 010

**Target Platform**: evergreen browsers; phones and touch tablets gain the boost; mouse devices unchanged

**Project Type**: single-page web app (static), one Supabase endpoint (untouched)

**Performance Goals**: the boost moves to the right stage within 1 s after a scroll stops (SC-002); its extra cost on the phone-sized page is within 10 % of one hovered stage on a laptop, about 6 points of one core (SC-005)

**Constraints**: one fast stage at a time (FR-008); no pick in a scroll frame (only after the settle); no new layout read in the scroll path; no visible UI change; governor still mode stays permanent as today

**Scale/Scope**: 1 pure function, 1 engine change (about 10 lines), 1 overlay change, 1 layout field, 3 test attributes; 16 festivals in the benchmark

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1.*

| Principle | Status | How |
|---|---|---|
| I. Static frontend, storage, one endpoint | Pass | No stored value, no version change, no network call. The boost is derived state (data-model.md) |
| II. French UI | Pass | No visible text changes. Three new test attributes only, recorded in [contracts/ui.md](./contracts/ui.md) and merged into the 001 contract in the docs task |
| III. Tests first | Pass | Picker, engine and layout tests are written red first; e2e for every story at desktop and phone. The settle is checked on the page clock, never with a sleep |
| IV. Screenshot review | Pass, with a note | No screen changes, but phone scene captures driven by the clock may show other poses on the boosted stage. The phone scene states are re-shot and opened; a pose change is expected, any other change is a bug |
| V. Golden Hour, motion | Pass, with a reading | "Hover effects apply only to fine pointers" is about visible hover effects. The boost is a frame-rate rule, not a hover effect: nothing new appears on a touch screen, a scene only moves more smoothly. Reduced motion still freezes every scene (FR-006). Scenes stay decoration, paused when not visible, never blocking input (FR-007) |
| VI. Spec as authority | Pass | D94 and the spec's session calls applied as written. One literal reading: an empty or decor-only topmost stage takes the boost and stays still; the boost does not skip to the next stage (spec US2-5, research R6). It is listed as a question for the owner after the first phone check, not decided here |
| Engineering constraints | Pass | Picker in `src/domain/` (no React, no DOM); `npm run perf` stays green; no `docs/` |
| Delivery gates | Pass | typecheck, test, e2e before each commit touching `src/` or `tests/`; build before close; no `supabase/` change, so no `test:sql` |

Re-check after Phase 1: data model, contracts and quickstart add no other violation.

## Delivery steps

Each step is tested and committed by task id. Steps 1 and 2 have disjoint files and can run in parallel.

0. **Baseline**: gates, and the run time of the phone scene specs before the change (the boost makes
   phone pages draw at 30, so they get slower).
1. **Picker** (FR-001, FR-002, FR-009): `pickBoostedStage` and `ViewBand` in
   `src/domain/stage-layout.ts`, `Box` exported. Unit tests first.
2. **Engine** (FR-003, FR-006, FR-008): `step()` arms and drops the focus by `moving()`; `StageMarks.smooth`;
   doc comment on `hover`. Unit tests first in `tests/unit/scene-engine-loop.test.ts`.
3. **Layout bottom** (FR-001): `viewBottom` in `StagesLayout`, set from the scroller height that
   `measureGrid` already reads, compared in `sameLayout`. Unit test first.
4. **Overlay** (FR-001..FR-005, FR-008, FR-009): input mode, `schedulePick` with
   `BOOST_SETTLE_MS = 300`, the dialog watcher, one `applyRate()` for hover and boost, and the three
   test attributes. e2e first in `tests/e2e/f10-top-scene.spec.ts`.
5. **Priorities and desktop** (US2, FR-005, FR-006, SC-003, SC-004): e2e for reduced motion, governor,
   hidden page, empty festival, desktop with a mouse. Existing scene specs pass unchanged.
6. **Cost** (US3, FR-010, SC-005): phone-sized benchmark, seven cells (R12), results in plain words in
   `specs/010-phone-top-scene/performance.md`.
7. **Close**: captures, contract merge, book, whole-branch review with all gates.

## Project Structure

### Documentation (this feature)

```text
specs/010-phone-top-scene/
├── spec.md              # feature spec (D94, session calls)
├── plan.md              # this file
├── research.md          # Phase 0 decisions R1-R14
├── research-notes/      # three raw research reports (engine-rate, overlay-scroll, tests-perf)
├── data-model.md        # Phase 1: derived state only
├── quickstart.md        # Phase 1 validation guide
├── contracts/ui.md      # test attributes, no visible change
├── checklists/requirements.md
├── tasks.md             # Phase 2
├── performance.md       # written by the benchmark task (FR-010)
└── measurements/        # phonebench.mjs, raw .json and .log
```

### Source Code (repository root)

```text
src/domain/stage-layout.ts                 # Box exported; ViewBand; pickBoostedStage
src/features/scenes/
├── engine/scene-engine.ts                 # step() arms/drops the focus by moving(); StageMarks.smooth;
│                                          # HoverEngine.hover doc: "mouse hover or touch focus"
├── useStages.ts                           # StagesLayout.viewBottom; sameLayout compares it
├── measure.ts                             # measureGrid returns the scroller height it reads
└── SceneOverlay.tsx                       # input mode, schedulePick, dialog watcher, applyRate,
                                           # data-boost-mode, data-boosted, data-smooth

tests/unit/
├── stage-layout.test.ts                   # pickBoostedStage cases
├── scene-engine-loop.test.ts              # describe('touch focus (010)')
└── use-stages-layout.test.ts              # viewBottom

tests/e2e/
├── f10-top-scene.spec.ts                  # NEW: phone US1, US2 and desktop checks
├── helpers.ts                             # SceneStageMarker gains boosted, smooth
└── screenshots.spec.ts                    # only if a phone scene state needs re-shooting

specs/010-phone-top-scene/measurements/phonebench.mjs   # copy of 006 appbench.mjs, phone context
specs/001-festival-calendar-ui/contracts/ui.md          # merge of contracts/ui.md
book/src/specs/architecture/050-scene-overlay.md        # the touch focus rule
book/src/specs/architecture/700-adr/ADR-0009-scene-quality-and-power.md  # "amended by 010" pointer
```

**Structure Decision**: single web project, existing folders. The rule "which stage" is a pure domain
function; "when" lives in the overlay, which already owns pointer input and layout; "how fast" stays in
the engine's hover path. The card engine (`src/features/festival/card-engine.ts`) does not change.

## Agent routing

- **Opus**: the engine change and its tests (R2), the picker function and its tests (R3, R4), the
  overlay wiring (timer, observer, input mode, one focus key; R5, R7, R8), and the final whole-branch
  review.
- **Sonnet**: simple, fully specified work and every review: baseline, the layout field, the e2e specs
  written from the quickstart table, the benchmark run and its write-up, captures, contracts, book, and
  the review after each batch.

## Risks

- **Governor while scrolling with a boost** (research R10): with the canvas at 30, layout draws during
  a scroll are judged against a 13 ms budget instead of 33 ms. A long scroll on a slow phone could push
  the governor into still mode, which is permanent. The benchmark records `data-scene-detail`. If it
  trips, record layout draws against the ambient period (a separate governor period argument in
  `renderer.draw`). Not done before a measurement shows the need.
- **Copy textures while scrolling** (R11): a partly clipped stage changes height on every scroll frame,
  so its held picture is reallocated each frame. Measure; if it matters, skip captures while the layout
  moves.
- **Real phone GPU**: the benchmark runs on the laptop. Framebuffer copies can cost more on tiled
  mobile GPUs. The real-phone check is the owner's, after release (spec assumption).
- **Slower phone e2e**: every phone page with a scene now draws at 30. Existing phone scene specs get
  slower and clock-driven phone captures may show other poses. T190 records the time before; the
  review compares (T093 budget of about 15 s a test).
- **Existing phone tests that use the mouse** (`hoverStage` on the phone project): the mouse key wins
  while it hovers, and the boost comes back when it leaves. Each such test is checked to still mean
  what it says.
- **"Nothing smooth" too often**: on a 375 × 812 page only one or two rows are whole after most stops,
  and a long festival's whole row may be decor-only. The literal reading is kept (R6); the owner judges
  after the phone check.
- **Momentum scroll on iOS**: scroll events go on until the fling stops, so the timer waits for the end.
  A slow drag with pauses over 300 ms re-picks mid-gesture; that is "settled" by the spec's definition.

## Complexity Tracking

| Choice | Why needed | Simpler alternative rejected because |
|---|---|---|
| Engine arms and drops the focus in `step()` | On a phone the focus lasts the whole session; without it a stage that gains friends never wakes, and an idle focus keeps the canvas at 30 | Re-sending `hover(null)` then `hover(key)` on each settle fixes only the first gap and only after a scroll. Cost: the same fix reaches a mouse hover in two corner cases (R2 "Desktop deviation"); a touch-only option is the fallback if the owner reads FR-005 literally |
| Input mode from `(any-pointer: coarse)` or a first touch press | The spec wants the touch rule on a hybrid device whenever no mouse hovers | `TOUCH_QUERY` matches a narrow desktop window by width and would boost there (breaks FR-005); the last pointer type would drop the boost on a hybrid device after any mouse move |
| Dialog box as `covered` | FR-009 on a touch tablet, where the right sheet leaves whole stages on the left | "No boost while any dialog is open" is the fallback if the geometry proves fragile |
