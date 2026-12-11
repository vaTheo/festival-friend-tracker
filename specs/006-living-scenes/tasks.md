---
description: "Task list for feature 006 living scenes"
---

# Tasks: Living scenes

**Input**: Design documents from `specs/006-living-scenes/` (spec.md, plan.md, research.md R1-R23,
data-model.md, contracts/ui.md, contracts/storage.md, quickstart.md, scenes.md, each
`src/features/scenes/scenarios/<key>/SCENE.md`, performance.md).

**Tests**: REQUIRED (constitution III): every task writes its failing test first and sees it fail for
the expected reason. Each user story has at least one Playwright test at desktop and phone widths.

**Model tags** (owner D74): `{opus}` = reflection or hard coding; `{sonnet}` = easy, fully specified
coding, reviews, test runs. Every batch ends with a `{sonnet}` review task.

**Prototype sources**: `../festival-friend-tracker-spike` (branch `spike/scene-scenarios`, `spike/shared/**`,
`spike/scenarios/**`, `spike/tests/scenes.spec.ts`) and `../festival-friend-tracker-opt-combined`
(branch `opt/combined`, presets in `src/features/scenes/engine/opt.ts`, `spike/shared/batching.ts`,
`spike/shared/stage.ts`). Port and clean; never copy spike-only scaffolding (research R3).

**Gates per commit** touching `src/` or `tests/`: `npm run typecheck`, `npm run test`, `npm run e2e`;
UI changes add `npm run screenshots` and opening each touched capture. Commit with the task id
(`T094: ...`) and tick the task here in the same commit. Book pages and contracts change in the same
batch as the code they describe (FR-043, D26). Ports: dev 5186, preview 4186 (quickstart).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T094 {sonnet} Confirm the worktree `../festival-friend-tracker-006` is on branch `006-living-scenes`, clean, with `main` 54a5a71 as base; run `npm ci` and the full gates once (typecheck, test, e2e) to record the green baseline counts in `specs/006-living-scenes/tasks.md` Notes; configure dev/preview ports 5186/4186 for this worktree as 004 did (playwright config env, not committed if 004 kept it local).

---

## Phase 2: Foundational (blocking: domain, data v3, building blocks, new engine core)

**Purpose**: Pure domain logic, stored format, colour constants and the new engine core on the single
surface with ONE scene (Le cercle) so the app stays green between batches. No story is shippable before this.

### Domain (pure, unit-tested)

- [x] T095 [P] {sonnet} Add `src/domain/motion.ts` (pure easing and timing helpers from spike `shared/motion.ts`, plus the merged duplicates `yawTo`, `seg`, `mixSpot`, `lerpAngle`/`wrapAngle` listed in research R3) with `tests/unit/motion.test.ts`.
- [x] T096 [P] {sonnet} Add `src/domain/scene-people.ts` (cast from attendees in attendance order; `peopleDiff`/`peopleChange` keyed by person id; `FAREWELL_S`; chained changes never cut), per data-model.md `Cast` and `Cast change`, research R4; `tests/unit/scene-people.test.ts` covers repeated colours, join+leave at once, last leave to empty, more than 12.
- [x] T097 [P] {sonnet} Extend `src/domain/stage-layout.ts` with `MIN_DECOR_WIDTH` (40), `MIN_CAST_WIDTH` (90), `widthClass`, and `castSegment(spans, today)` per data-model.md `Stage.castHere` and research R12; replace the 72 px minimum for decor stages; update `tests/unit/stage-layout.test.ts` first.
- [x] T098 [P] {sonnet} Add `src/domain/ambiance.ts` `ambianceFor(festival, today)` per data-model.md `Ambiance` with `tests/unit/ambiance.test.ts` (day before start, first day, last day, day after, one-day festival).
- [x] T099 [P] {sonnet} Add `src/domain/scene-pick.ts`: `SCENE_KEYS`, French names (FR-009 order), `pickScene(festival)` with the FR-028 rule order and accent/case-insensitive word matching, `isPsyStyle` moved from `scene-spec.ts`; `tests/unit/scene-pick.test.ts` covers every rule, rule order, accents, and the fallback.

### Stored format v3 (FR-029, FR-030)

- [x] T100 {opus} Add optional `scene` to `Festival` (`src/domain/types.ts`) and the tolerant zod field (`src/domain/schema.ts`), bump `DATA_VERSION` to 3, keep v2 readable without rewrite (`src/storage/store.ts`), strip explicit `scene: undefined` in writers so `sameRecord` keeps sharing, per data-model.md `Festival.scene` and contracts/storage.md; tests first in `tests/unit/schema.test.ts`, `tests/unit/store.test.ts`, `tests/unit/store-v2.test.ts` (move "newer document" fixtures from version 3 to 4), a sync round trip in `tests/unit/sync-*.test.ts` keeping `scene`, and an unknown-key case reading as absent.

### Colours (FR-002, FR-042, research R5)

- [x] T101 {sonnet} Add the scene decor constants (flowers, stem, hearts, animals, beak, eye, stones, wood… every hex in spike `shared/scenery.ts`, `shared/stage.ts` clear colour and the seven scenarios' decor files) as named constants in `src/domain/golden-hour.ts` (mirror in `src/index.css` only where a token is used by CSS); first add tests: `tests/unit/no-color-literals.test.ts` also rejects numeric `0x` colours, and a new `tests/unit/scene-colors.test.ts` fails when any decor constant is within the 60 RGB person-colour distance of a `PERSON_COLORS` entry; shift the failing decor colours until green.

### Building blocks and engine core (research R1, R2, R3, R6, R7, R8, R9)

- [x] T102 {opus} Extract sky, ground, `fitCamera`, `stageFrame`, river water, sun and dust from `src/features/scenes/engine/build-scene.ts` and `activities/*` into `src/features/scenes/engine/background.ts` with its unit test, leaving the 003 scenes working (pure move, pixel-identical screenshots of the 003 scenes before and after).
- [x] T103 {opus} Add the scenario API `src/features/scenes/engine/scenario.ts` (from spike `shared/types.ts`: identity by person id, width class instead of `days`, `ambiance` and `castHere` in contexts, farewell and kept clicks always on) and the pure `engine/bounds.ts`; port spike `shared/kit.ts` three.js parts into `engine/kit.ts`, `engine/hand-props.ts`, `engine/marks.ts`, `shared/accents.ts` into `engine/accents.ts`, `shared/scenery.ts` into `engine/scenery.ts`, `engine/flowers.ts`, `engine/animals.ts`, `shared/character.ts` into `engine/characters.ts` (looks seeded by person id); unit tests for bounds, kit walk/goodbye timing and looks seeding.
- [x] T104 {opus} Add `engine/still-picture.ts` (colour + depth target, painted once in a throw-away multisampled target and copied, blit with origin offset; opt `stillmsaa`) and `engine/living-stage.ts` (rebuild only the cast on a people change, farewell, kept clicks; opt `keepdecor`, `freedecor`, `asyncbuild` with the app's 3 s cap) with unit tests on the scene graph in jsdom.
- [x] T105 {opus} Rework `engine/renderer.ts` and `engine/scene-engine.ts` for the new stage model on the single surface: `MAX_PIXEL_RATIO` 2, `antialias: true`, aligned 12 fps beat (`floor(now/83.33)`), hovered stage at 30 with the app's wake/settle easing, ambient stages re-rendered at their held beat while hovering, empty/still/unchanged stages blit their cached still, off-screen not drawn, tab hidden stops the loop, graphics-loss retry cap (2nd loss → no antialias, 3rd → unsupported), `__fftSceneInfo` kept; reduce `src/features/scenes/governor.ts` to levels 0 | 2 re-tuned to the 12/30 budget; unit tests for the frame loop slot test, rate switch, retry cap and governor.
- [x] T106 {opus} Add `engine/batching.ts` (opt `batchall` + `fxinst` as plain behaviour when `WEBGL_multi_draw` exists, fallback to one-by-one instanced drawing with the same picture; guard test that fails if the patched three shader chunk is renamed), replacing `engine/instancing.ts`; unit tests for both paths and the fallback choice.
- [x] T107 {opus} Port Le cercle into `src/features/scenes/scenarios/dance-circle/{index,layout,acts,reactions,decor}.ts` (clean split, hoisted functions, width classes, packing beyond 12) and its per-scene test `tests/unit/scenes/dance-circle.test.ts` (port of spike checks: cast count and colours, inside stage, below the bar band, determinism, pair faces each other, group timing, click changes pose, walk-in/out timing, 60 Hz sampler, 1/2/5/8/12/15 people, narrow/medium/wide); fill the "As built" part of its `SCENE.md` in the same commit.
- [x] T108 {opus} Swap the overlay to the new engine: `useStages.ts` passes cast, cast change and `castHere` instead of the 003 spec and jump; `SceneOverlay.tsx` markers per contracts/ui.md (`data-scene`, `data-cast`, `data-ambiance`, `data-walking`, `data-reaction`; remove `data-scene-kind`, `data-gag*`, `data-jump`); every festival temporarily uses Le cercle until US2; delete `src/domain/scene-spec.ts`, `jump-request.ts`, `gag-mirror.ts`, `engine/build-scene.ts`, `engine/activities/**`, the 2.5 s intro and the 003 sky constants with their tests; e2e: WebGL off by default in `tests/e2e/helpers.ts` `seed()`, scene specs opt in; rewrite `tests/e2e/f3-scenes.spec.ts` and `f3-hover.spec.ts` into `tests/e2e/f6-scenes.spec.ts` (written first, red on the old engine); update `book/src/specs/architecture/050-scene-overlay.md`, ADR-0006, ADR-0007 and `specs/001-festival-calendar-ui/contracts/ui.md` (merge the calendar part of contracts/ui.md) in the same batch.
- [x] T109 {sonnet} Review batch T095-T108 against spec FR-001..FR-003, FR-014, FR-034..FR-041 and research R1-R9: read the diff, run the gates, open the screenshots, list findings by severity; the implementer of the batch fixes them before Phase 3.

**Checkpoint**: one scene, correct cast, new engine on the single surface, app green.

---

## Phase 3: User Story 1 - One character per friend who comes (P1) 🎯 MVP

**Goal**: exact cast per festival, empty = still, walk-in and walk-off.
**Independent Test**: quickstart row "1 Cast".

- [x] T110 [US1] {opus} e2e first in `tests/e2e/f6-cast.spec.ts` (desktop and phone projects): festivals with 0, 1, 3, 12, 15 attendees give `data-characters` equal to attendees; empty stage never active; "Je viens" on → `data-walking="in"` then gone; cancel → `data-walking="out"` and one extra character for about 2 s; last cancel → empty and still; multi-row festival has exactly one `data-cast="true"` segment (FR-005); then make it pass in `src/features/scenes/useStages.ts` and `engine/living-stage.ts`. Phone: only a toggle-with-scenes-off test; the cast tests skip non-desktop projects (`skipUnlessDesktop`) and move to phone in T129.
- [x] T111 [US1] {sonnet} Review T110 (FR-001..FR-008, edge cases join+leave at once, deleted person), gates, screenshots of empty / 1 / 5 / leaving states at 1280×800 and 375×812.

**Checkpoint**: MVP: correct cast with Le cercle everywhere.

---

## Phase 4: User Story 2 - Characters play together, in seven scenes (P1)

**Goal**: the six remaining scenes ported, each as its `SCENE.md` describes.
**Independent Test**: each `tests/unit/scenes/<key>.test.ts` green; quickstart row "2 Acts".

- [x] T112 [P] [US2] {opus} Port Le spin jam into `src/features/scenes/scenarios/spin-jam/` with `tests/unit/scenes/spin-jam.test.ts` (same check list as T107; accessory by person id, not by colour), "As built" in its `SCENE.md`.
- [x] T113 [P] [US2] {opus} Port Le camp into `src/features/scenes/scenarios/camp/` with `tests/unit/scenes/camp.test.ts`, "As built" in its `SCENE.md`.
- [x] T114 [P] [US2] {opus} Port La récré into `src/features/scenes/scenarios/games/` with `tests/unit/scenes/games.test.ts`, "As built" in its `SCENE.md`.
- [x] T115 [P] [US2] {opus} Port Le festival vivant into `src/features/scenes/scenarios/living-festival/` with `tests/unit/scenes/living-festival.test.ts`, "As built" in its `SCENE.md`.
- [x] T116 [P] [US2] {opus} Port La baignade into `src/features/scenes/scenarios/swim/` with `tests/unit/scenes/swim.test.ts` (bounded reaction recursion), "As built" in its `SCENE.md`.
- [x] T117 [P] [US2] {opus} Port La parade into `src/features/scenes/scenarios/parade/` with `tests/unit/scenes/parade.test.ts` (dragon spacing beyond 12), "As built" in its `SCENE.md`.
- [x] T118 [US2] {sonnet} Wire the seven scenes: every stage uses `festival.scene ?? pickScene(festival)` (data-model.md `Effective scene`); e2e in `tests/e2e/f6-scenes.spec.ts` asserts `data-scene` per seeded festival; update `npm run screenshots` states (one capture per scene, 5 people) and review them.
- [x] T119 [US2] {sonnet} Review T112-T118 per scene against its `SCENE.md` (FR-009..FR-018), shared-helper duplication, colour constants, file sizes; findings fixed by the scene's implementer.

---

## Phase 5: User Story 3 - Click or tap a character (P2)

**Goal**: click/tap reactions with name bubbles, calendar input untouched elsewhere.
**Independent Test**: quickstart row "3 Click".

- [x] T120 [US3] {opus} e2e first in `tests/e2e/f6-click.spec.ts` (desktop and phone): clicking a point from `__fftSceneInfo.heads()` sets `data-reaction` and shows `scene-name-bubble` with the person's name and opens nothing; a click elsewhere on the stage opens the festival / selects days / starts a drag exactly as before; second click on another character wins; then implement `engine/picking.ts` (`pick`, head+torso box, card radius 34 px), `__fftSceneInfo.pick/heads`, and the capture-phase claim on `[data-calendar-scroller]` in `SceneOverlay.tsx` per research R10.
- [x] T121 [US3] {sonnet} Add `src/features/scenes/NameBubbles.tsx` (aria-hidden, pointer-events none, z-20 in the isolate wrapper, print-hidden in `src/index.css`), shown on fine-pointer hover and after a click/tap; unit test with Testing Library; contract line in `specs/001-festival-calendar-ui/contracts/ui.md`.
- [x] T122 [US3] {sonnet} Review T120-T121 (FR-019..FR-022, accessibility tree unchanged, keyboard focus untouched), gates and screenshots.

---

## Phase 6: User Story 4 - Ambiance follows the dates, switchable (P2)

**Goal**: before / during / after in every scene, card switch, memory only.
**Independent Test**: quickstart row "4 Ambiance".

- [x] T123 [US4] {opus} Design and build the shared ambiance acts in `src/features/scenes/engine/ambiances.ts` per scenes.md "The scene follows the calendar" (before: walk in with backpacks, drop, pitch small tents, wave, click topples; after: sleep pile with floating "z", click sits up and yawns), placed in each scene's decor through a per-scenario spot list in each `scenarios/<key>/layout.ts`; unit tests in `tests/unit/scenes/ambiances.test.ts` for all seven scenes (inside stage, below bar band, cast count, determinism, click); add an "Ambiances" line to each `SCENE.md`.
- [x] T124 [US4] {sonnet} Add `src/features/scenes/ambiance-store.ts` (memory-only overrides, `useSyncExternalStore`) and `src/features/festival/AmbianceSwitch.tsx` (radiogroup "Ambiance", radios "Avant" / "Pendant" / "Après") under the card stage in `FestivalCard.tsx`; the overlay and the card read `override ?? ambianceFor(festival, today)`; cross-fade about 0.3 s (FR-026a); unit tests for the store and the switch; e2e first in `tests/e2e/f6-ambiance.spec.ts` (frozen dates before/inside/after, switch updates card and calendar, reload resets, nothing in `localStorage` or the sync payload).
- [x] T125 [US4] {sonnet} Review T123-T124 (FR-023..FR-026a), gates, screenshots of before/during/after for two scenes and the card switch at desktop and phone.

---

## Phase 7: User Story 5 - Scene choice per festival (P2)

**Goal**: "Scène" in the form, saved and synced; read mode shows it.
**Independent Test**: quickstart row "5 Scene choice".

- [x] T126 [US5] {sonnet} e2e first in `tests/e2e/f6-scene-choice.spec.ts` (desktop and phone): the form shows "Automatique (…)" following FR-028 as fields change; choosing "La baignade" shows it after reload and in the pushed festival `data` (via `page.route`); an old festival reads Automatique; then add the native `<select name="scene">` to the festival form and its zod/react-hook-form schema (`src/features/festival/`), writing data-model.md `Festival.scene` (omitted when Automatique), and "Scène : …" in card read mode; merge the form and card parts of contracts/ui.md into `specs/001-festival-calendar-ui/contracts/ui.md`.
- [x] T127 [US5] {sonnet} Review T126 (FR-027..FR-030, labels French, contract), gates, screenshots of the form at desktop and phone.

---

## Phase 8: User Story 6 - Bigger scenes and phones (P3)

**Goal**: 4 rows desktop, 3 rows phone, scenes on phones with tap.
**Independent Test**: quickstart row "6 Rows, phone".

- [x] T128 [US6] {sonnet} Rows: tests first in `tests/unit/rows.test.ts`, `tests/e2e/f2-fullpage.spec.ts`, `tests/e2e/us1-scroll.spec.ts`; then `src/domain/rows.ts` `TARGET_WEEKS` 4, `TARGET_WEEKS_PHONE` 3, phone max 240 (research R16); update `specs/001-festival-calendar-ui/contracts/ui.md:21` and ADR-0001.
- [x] T129 [US6] {opus} Phones: remove the `SCENES_QUERY` gate (overlay, `RollingCalendar.tsx` transparent cells, `CardStage.tsx`, `PageLoader.tsx`), keep narrow-stage rules (decor-only, cast in card), tap path verified on the phone project; update `tests/e2e/perf.spec.ts:105`, `screenshots.spec.ts` phone states, the specs that skip non-desktop projects (including `tests/e2e/f6-cast.spec.ts` and `tests/e2e/f6-click.spec.ts` `skipUnlessDesktop`: FR-019..FR-021 get phone tap cases, review T122), contract line ui.md:40 and ADR-0006's phone rule; card stage 220 px with the whole cast (`CardStage.tsx`, `card-engine.ts` without governor coupling, research R18).
- [x] T130 [US6] {sonnet} Review T128-T129 (FR-031..FR-033, SC-008), gates, screenshots at 375×812 and 1280×800 of calendar and card, no horizontal scroll.

---

## Phase 9: User Story 7 - Smooth, sharp and frugal (P3)

**Goal**: prove the quality floor and the power budget in the app.
**Independent Test**: quickstart sections 2 (row 7) and 3.

- [x] T131 [US7] {sonnet} Add the opt-in `@scenes` pixel suite in `tests/e2e/f6-pixels.spec.ts` (shirt pixels per person colour with the msaa allowance, nothing drawn in the bar band, close-up captures at deviceScaleFactor 2 for camp at 8 people), excluded from `npm run e2e` like `@perf`; run it once and keep the close-ups under `/tmp/ratatouille/bootstrap-fft-t/006/`.
- [x] T132 [US7] {opus} Owner approved a SHORT check (D77, may open a visible browser window, about 15 min max). Measure SC-005 on the owner's laptop with the real graphics card, smart subset only: one page of 16 festivals with attendees, one hovered, old engine (main 54a5a71) vs new, 2 interleaved repeats; idle and reduced motion = 0 frames checked headless; if above the baseline, switch ambient-while-hover to per-stage last-beat targets (research R8 option b) and measure again; write the numbers into `specs/006-living-scenes/performance.md` ("In the app" section) and `npm run perf` (SC-004) results into Notes below.

---

## Phase 10: Polish and cross-cutting

- [x] T133 [P] {sonnet} Docs: finish `book/src/specs/architecture/050-scene-overlay.md`, `040-golden-hour-tokens.md`, `800-limits-roadmap.md`, set ADR-0009 to Accepted (index and `SUMMARY.md`), check every `SCENE.md` "As built" and change log, `AGENTS.md` scene rules; no `docs/` folder.
- [x] T134 [P] {sonnet} Gallery: `@gallery` screenshot tag in `tests/e2e/screenshots.spec.ts` (7 scenes × 1, 2, 5, 8 people × before/during/after), copy the captures to `/tmp/ratatouille/bootstrap-fft-t/006/gallery/` and open a sample of each scene.
- [x] T135 {sonnet} Dead code and size sweep: no import of deleted modules, no unused exports in `src/features/scenes/**`, no colour literal, no `any`, `scripts/check-bundle.mjs` still green, `npm run build` passes; list the `scene-engine` chunk size before/after in Notes. Notes: scene-engine chunk 898.17 kB before and after (exports only, no size change); 56 unused exports made module-private, no dead symbol, no any, no colour literal.
- [x] T136 {opus} Whole-branch review against spec.md (every FR and SC), plan.md, contracts and the constitution, with fresh eyes; findings fixed, then final gates: typecheck, test, e2e, screenshots, perf, build.

---

## Dependencies and execution order

- Phase 1 → Phase 2 (blocking) → US1 (MVP) → US2 → US3 → US4 → US5 → US6 → US7 → Polish.
- Inside Phase 2: T095-T099 in parallel; T100 and T101 after them; T102 → T103 → T104 → T105 → T106 → T107 → T108 → T109.
- US2 ports T112-T117 run in parallel (separate scene folders), each by its own `{opus}` agent; T118 after all six.
- US4 T123 needs US2 (every scene's layout); US5 needs only Phase 2 and could run in parallel with US3/US4 if staffed.
- US6 T129 needs US3 (tap path) and US4 (card switch placement).
- Reviews ({sonnet}) close every batch; their findings block the next phase.

## Parallel examples

```text
Phase 2 domain: T095, T096, T097, T098, T099 at once (five files).
US2: T112, T113, T114, T115, T116, T117 at once (six scene folders).
Polish: T133 and T134 at once.
```

## Implementation strategy

1. MVP = Phase 2 + US1: correct cast with one scene, new engine, app green.
2. Delivery step 1 (plan) = MVP + US2 + US3 + US7 quality parts already in the engine.
3. Step 2 = US4; step 3 = US5; step 4 = US6; then US7 measurement and Polish.
4. Stop and fix at each checkpoint; never leave the app red between commits.

## Notes

- Baseline gates (T094, main 54a5a71, branch 006-living-scenes clean, ports FFT_DEV_PORT=5186 FFT_PREVIEW_PORT=4186 via env, nothing committed for them): typecheck clean; unit 49 files, 653 tests passed, 0 failed; e2e 302 passed, 0 failed, 102 skipped (4.0 min), no isolated rerun needed.
- Real-phone check: after release, by the owner (spec Assumptions).
- T132 SC-005 (details in `performance.md`, "In the app"): visible headed window refused by the session's safety check, so the real Iris Xe was reached headless (ANGLE over EGL); 16 festivals with friends, 2x, 2 interleaved repeats, main thread / graphics process: old engine 7.4 % / 9.1 % (nothing moves) and 13.1 % / 17.5 % hovered; new engine 15.8 % / 18.0 % (all 16 at 12) and, hovered, 29.1 % / 33.0 % with R8 option a → 21.8 % / 25.2 % with option b (shipped: `engine/beat-picture.ts`, last-beat copies while the canvas runs at 30). Idle (nobody comes) and reduced motion, hovered or not: 0 WebGL pictures, main thread ≤ 0.21 %.
- T132 `npm run perf` (SC-004, ports 5186/6186, under load ~4): phone load median 707 ms (limit 723.8; a first run gave 748, over the SC-011 factor), scroll slowest step 742 ms, open card 415 ms, card stage ready 981 ms, toggle 302 ms: under 1 s. Desktop: the two @perf tests FAIL before and after T132 (checked on 80c3cf5 without the change): `perf.spec.ts` runs on the real date with `bigData()` in June-Sept 2027, so on 2026-12-11 no stage is on screen (`sceneStages` empty, `hoveredSceneSettled` times out). Next task: give those two tests a fixed clock or dates moved to today.
- T136 review (whole branch vs spec, plan, contracts, constitution), four fixes, each tests first: `bd197c5` the production build opened six months early where rows hit their height cap (the first row-fit's deferred restore undid the scroll to today; StrictMode hid it on the dev server): this, not the real date, is why the desktop `@perf` tests failed in T132; `12ed639` the scene canvas follows a browser zoom or a denser screen (density was read once); `ae22b80` the cast row comes from the festival's dates (`castSegmentOf`), so scrolling the wide row away no longer pops the cast onto the narrow one (FR-005, FR-008); `530ee86` card stage characters answer a click or tap with their reaction and name (FR-019, FR-020, R10 card radius). Left to the owner: FR-002 for legacy Golden Hour tokens used in decor (TERRACOTTA, OLIVE, TANGERINE, MUTED_INK, WATER_A, sky mids are within 60 RGB of a person colour; only the new decor constants are checked); SC-005 (21.8 % hovered, measured headless at 2x, vs the 19.1 % visible-window baseline: different method); SC-002 and SC-010 (owner viewing).
- T136 final gates (alone on the machine, ports 5186/6186): typecheck clean; unit 78 files, 1373 passed; e2e 415 passed, 81 skipped, 0 failed (19.8 min, 2 workers); screenshots 121 passed, 11 skipped; `npm run perf` 5 passed, 3 skipped (desktop load median 583 ms, scroll slowest 609 ms, card 682 ms, card stage ready 930 ms, toggle 119 ms, drag step 492 ms, drop 769 ms; phone load median 689 ms, scroll 800 ms, card 450 ms, stage ready 938 ms, toggle 177 ms); `npm run build` passes, `scene-engine` chunk 898.51 kB (gzip 263.71 kB), check-bundle OK.
