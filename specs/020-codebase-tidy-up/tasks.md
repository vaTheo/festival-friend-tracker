---

description: "Task list for the whole-codebase tidy-up"
---

# Tasks: Whole-codebase tidy-up

**Input**: Design documents from `/specs/020-codebase-tidy-up/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/layout.md, contracts/verification.md, quickstart.md

**Tests**: no new behaviour, so no behaviour tests. The guard rules of `tests/unit/layout-rules.test.ts` are written first and seen red (constitution III); each goes green in the task named beside it.

**Organization**: phases follow the waves of plan.md, because each wave moves files the next one reads. Each phase is one pull request from a branch `020-wN-<name>` off fresh `main`. The story label says which user story of spec.md the task delivers; US1 (the app is the same) and US2 (search, modify, verify) are delivered by Phase 1 and by the rule below, applied to every task.

## Rule for every task from Phase 2 on

Each task is a **step** (data-model.md, Step) and runs three phases in order:

1. **Search**: list every source file, test, script and document the task touches (contracts/layout.md, "What a move must update") before any edit.
2. **Modify**.
3. **Verify** with the evidence of the task's class, given in brackets after the task: **D** docs, **T** tests, **S** source, **U** screen, **G** scene (contracts/verification.md, "Classes of step" and "Pass rules").

Then write the step record in `specs/020-codebase-tidy-up/steps.md` (format in contracts/verification.md, "Step record"), tick the task here, and commit as `T0NN: <title>`. A failed comparison follows "When a comparison fails": the step is fixed or dropped, never merged with a widened allowance.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 to US7 of spec.md

---

## Phase 1: Baseline and tools (W0) 🎯 MVP

**Purpose**: the proof machinery of US1 and US2. Nothing under `src/` changes.

**Branch**: `020-w0-baseline`

- [x] T001 Create `specs/020-codebase-tidy-up/steps.md` (heading and the record format), `specs/020-codebase-tidy-up/exceptions.md` (the two empty tables of data-model.md, Exception list) and `specs/020-codebase-tidy-up/baseline/`; add `.tidy-baseline/` to `.gitignore`
- [x] T002 [US2] Write `scripts/compare-captures.mjs` with the subcommands `save <dir>`, `classify <run1> <run2>` and `check <dir>` per research R2 (hash first, in-page decode of differing files as in `tests/support/pixels.ts`, report as JSON and Markdown, non-zero exit when an allowance is exceeded, missing or extra capture is a failure); no new dependency
- [x] T003 [US2] Prove T002: it reports zero differences on two copies of one capture set, and reports a planted one-pixel change with its position; record both outputs in `steps.md`
- [x] T004 [P] [US1] Write the pose record in `tests/unit/scenes/pose-record.ts` (+ a runner under `scripts/` or a Vitest config, whichever is shorter) and the npm script `poses` (check by default, `-- --write` to write) per research R3: seven scenes × cast 1, 2, 5, 8 × three ambiances × fixed times including a click reaction and a goodbye; positions, rotations and limb angles rounded to 1e-4; mesh and triangle counts per stage; excluded from `npm run test`
- [x] T005 [US1] Prove T004: two writes are identical; a planted 1e-3 change in one easing of `src/domain/motion.ts` is reported, then reverted; record in `steps.md`
- [x] T006 [US1] Record the capture baseline on `main` 6bba543 per quickstart.md section 1: two full runs (`npm run screenshots` and the `@gallery` run) saved to `.tidy-baseline/run-1` and `run-2`, classified into `specs/020-codebase-tidy-up/baseline/captures.json` (data-model.md, Baseline: `class`, `allowance`, `cause`); every noisy capture gets a cause
- [x] T007 [P] [US1] Write `specs/020-codebase-tidy-up/baseline/poses.json` with `npm run poses -- --write`
- [x] T008 [P] [US1] Record `specs/020-codebase-tidy-up/baseline/numbers.json`: sizes of `dist/` (total JS, total CSS, entry chunk, raw and gzip, chunks statically reached from the entry), `npm run perf` medians for desktop and phone, `npm run bench` counts per scene from `test-results/perf-scenes.json`
- [x] T009 [P] [US1] Record `specs/020-codebase-tidy-up/baseline/tests.json`: test titles and counts per suite (unit, e2e desktop, e2e phone, `@scenes`, sql) in the format of `specs/017-faster-tests/baseline-e2e.json`
- [x] T010 [US3] Write `tests/unit/layout-rules.test.ts` with the ten rules of contracts/layout.md; run it and record each rule's failures on today's tree in `steps.md`; mark each failing rule as expected-to-fail with the task that fixes it (rules 2 and 3: T027, T033; rule 4: T033; rule 6: T057; rule 8: T056; rule 10: T064); rules already true go live now
- [x] T011 Check that `.claude/worktrees/agent-a9c27f73d0e2664fd` holds no unmerged or uncommitted work (`git worktree list`, branch log against `main`), then remove it; if it holds work, leave it and report
- [x] T012 Wave gate: `npm run typecheck`, `npm run test`, `npm run e2e`; no file under `src/` changed (`git diff --stat main`); pull request, CI green, merge

**Checkpoint**: any later change can be compared with `main` by the commands of quickstart.md section 2.

---

## Phase 2: Tests tidy (W1) — US3 "one obvious place", test side

**Goal**: every test helper exists once; `src/` is frozen so the tidied tests are proved against unchanged code.

**Independent test**: `npm run e2e` and `npm run test` pass with titles and counts equal to `baseline/tests.json`.

**Branch**: `020-w1-tests`

- [x] T013 [US3] Move the `dialog` locator (23 specs) and `openApp`, `overlay`, `cardStage`, `dotTitles`, `expectNoHorizontalScroll`, `skipUnlessDesktop` into `tests/e2e/helpers.ts`; a local copy is replaced only when its body is the same, variants stay local and are listed under "Kept as is" [T]
- [x] T014 [P] [US3] Move `openCard` (8 specs) into `tests/e2e/helpers.ts` and update `f2-participants`, `f4-offline`, `f4-sync`, `f6-ambiance`, `f6-cast`, `f6-scene-choice`, `f9-shirt-dot-scenes`, `us6-edit-delete` [T]
- [x] T015 [P] [US3] Move the people and picker helpers `openPeople`, `peopleSheet`, `picker`, `boxOf`, `personRow`, `theo`, `theoLook` into `tests/e2e/helpers.ts` and update the `f7-*`, `f9-shirt-dot*`, `f12-skin`, `f19-hair`, `f2-participants`, `us5-people`, `f4-*` specs that redefine them [T]
- [x] T016 [P] [US3] Move the sync helpers `groupServer`, `twoDevices`, `festivalId`, `personId`, `renameFestival`, `addFestival`, `writeFromOtherTab` into `tests/e2e/supabase-mock.ts` or `tests/support/` (where their neighbours live) and update `f4-code-changed`, `f4-code-screen`, `f4-offline`, `f4-sync`, `f7-sync`, `pwa-offline`, `cross-tab` [T]
- [x] T017 [P] [US3] Move the scene capture helpers `sceneData`, `openStages`, `looks`, `line`, `sheet`, `open`, `reopenWith`, `captureStage`, `cardShot`, `rgbOf`, `median` into `tests/e2e/helpers.ts` or `tests/support/pixels.ts` and update `f6-pixels`, `f7-pixels`, `f7-outfit-scenes`, `f9-shirt-dot*`, `f11-unicorn`, `f15-star-beanie`, `perf`, `perf-scenes` [T, with `npm run scenes`]
- [x] T018 [US3] Backlog item 17: replace the first-bar `toBeAttached()` wait with `calendarReady(page)` at the 11 sites that follow a page load (`cross-tab.spec.ts:61`, `f12-skin.spec.ts:33`, `f6-ambiance.spec.ts:37,66,100`, `f6-cast.spec.ts:77`, `f6-scenes.spec.ts:39,384`, `f7-outfit-scenes.spec.ts:36`, `f9-shirt-dot-legacy.spec.ts:26`, `f9-shirt-dot.spec.ts:208`); decide `f3-card.spec.ts:141` (after a scroll) on what it waits for and record the decision; run each touched spec on both projects [T]
- [x] T019 [P] [US3] One `festival()` builder and one set of `OLD`/`NOW`/`stamp` constants in `tests/support/` for the 11 unit files that redefine them (`attendance`, `attendees`, `festival-edit`, `move-dates`, `people`, `store-v2`, `store-v4`, `store-sync`, `store-sharing`, `sync-diff`, `sync-merge` under `tests/unit/`) [T]
- [x] T020 [P] [US3] One colour-distance helper in `tests/support/` (using `src/domain/contrast.ts` for hex parsing) for `tests/unit/scene-colors.test.ts`, `scene-skies.test.ts`, `hair.test.ts`, `contrast.test.ts` [T]
- [x] T021 [P] [US3] Type or justify the 25 `as unknown as` casts under `tests/e2e/` and `tests/unit/` (a typed mock helper where several share a shape; a one-line reason where a cast is the only way) [T]
- [x] T022 [US4] Remove `outfitsOf` from `tests/support/outfit-casts.ts` and drop `export` from test-support symbols with no outside user (`CAST_NAMES`, `RecordingStorage`, `FakeAnswer`, `FakeCall`, `SkyProbe`, `CAPPED`, `SceneState`, `defaultSync`, `SYNC_KEY_E2E`) [T]
- [x] T023 Wave gate: `npm run typecheck`, `npm run test`, `npm run e2e`, `npm run scenes`, `npm run screenshots` (the capture spec uses the helpers: compare with baseline); titles and counts equal to `baseline/tests.json`; no file under `src/` changed; pull request, CI green, merge

**Checkpoint**: the safety net is tidy and verified; `src/` work can start.

---

## Phase 3: Dead code (W2) — US4 "no dead weight"

**Independent test**: the dead-code audit of research Part 2 B, rerun, reports nothing outside `exceptions.md`.

**Branch**: `020-w2-dead-code`

- [x] T024 [US4] Remove the production symbols nothing but their tests use, with those tests, per research R8: `displayToIso` (`src/domain/dates.ts`), `visibleWeeks` (`src/domain/rows.ts`), `sinceChange` (`src/domain/scene-people.ts`), `isPsyStyle` (`src/domain/scene-pick.ts`), `lastAnyClick`, `clickPhase`, `clickCount` (`src/domain/motion.ts`), `gameOf` (`src/features/scenes/scenarios/games/layout.ts`), `markComing`, `AppState`, `SYNC_BACKUP_PREFIX` (`src/storage/store.ts`), `FINE_POINTER_QUERY` (`src/lib/use-media-query.ts`); a symbol named as planned work in a spec or a `SCENE.md` idea list stays and goes to `exceptions.md`; list each removed test under "Removed tests" [S]
- [x] T025 [US4] Remove the unused scene accents `lightBeam`, `swayingFlower` (`src/features/scenes/engine/accents.ts`) and `flowerBorder` (`src/features/scenes/engine/flowers.ts`) with their tests, same exception rule; record `DOT_EDGE` and `CSS_TOKENS` (`src/domain/golden-hour.ts`) in `exceptions.md` as kept for the token mirror guard [G]
- [x] T026 [US4] Drop `export` from the symbols used only in their own file (list in research Part 2 B, 17 files and 26 symbols under `src/sync/`, `src/domain/`, `src/features/`); decide `temporal-polyfill` in `package.json` (remove only if no package needs it as a peer: check `npm ls temporal-polyfill` and a build); wave gate (`typecheck`, `test`, `e2e`, build and size check), pull request, CI green, merge [S]

---

## Phase 4: Storage split (W3) — US3

**Goal**: `src/storage/store.ts` cut by job (research R5, contracts/layout.md "Tree" and rules 1 to 3).

**Independent test**: the store unit tests for every stored version pass with only import paths edited; the entry chunk's content is unchanged.

**Branch**: `020-w3-storage`

- [x] T027 [US3] Make the guard rules "storage is React-free" and "sync imports no storage" live in `tests/unit/layout-rules.test.ts` (red now, green at T031)
- [x] T028 [US3] Move the pure edits (`addFestival`, `updateFestival`, `deleteFestival`, `toggleAttendance`, `setAttendees`, `moveFestivalDates`, `addPerson`, `updatePerson`, `setOutfit`, `deletePerson`, `emptyData`) from `src/storage/store.ts` to `src/domain/edits.ts`; update the importing tests' paths only [S]
- [x] T029 [US3] Cut `src/storage/keys.ts` (key names, `storageMessages`, `StorageLike`, store types) and `src/storage/read.ts` (`readData`, `migrateV1`, `backUpUnreadable`, `loadState`, `readMe`, `validMe`, `readSync`, `latestBackup`, `entryId`, `keepQueuedMeanwhile`, `restore`) out of `src/storage/store.ts`; `createAppStore`, `browserStorage`, `getAppStore`, `defaultStore` and the cross-tab listener stay in `store.ts` with the write order and rollback untouched; no re-export shim; update importers (`src/main.tsx`, `src/App.tsx`, `src/features/sync/CodeScreen.tsx`, tests) [U, with `npm run pwa`]
- [x] T030 [US3] Move `useAppData` to `src/features/shell/use-app-data.ts`; update `src/features/shell/CalendarApp.tsx` and the 6 test files that import it [U]
- [x] T031 [US3] In `src/sync/engine.ts`, declare the store port the engine needs and drop the type import from `@/storage/store`; `AppStore` must satisfy it structurally (a type test, no cast) [S]
- [x] T032 [US3] Follow-ups of the move in the same wave: `scripts/quick-select.mjs` rules and `tests/unit/e2e-links.test.ts` if a path rule changes; `book/src/specs/architecture/020-data-and-storage.md`; the storage lines of `AGENTS.md`; wave gate (`typecheck`, `test`, `e2e` including cross-tab, offline and sync specs, `pwa`, size check), pull request, CI green, merge [D]

---

## Phase 5: Loops and scene separation (W4) — US3

**Goal**: no loop between features; drawing separate from the React side (contracts/layout.md rules 4, 5, 7).

**Independent test**: `layout-rules` feature-direction rule green; `check-bundle: OK`; captures, gallery and pose record equal to baseline.

**Branch**: `020-w4-loops`

- [x] T033 [US3] Make the guard rules "feature direction", "engine and scenarios are React-free" and "nothing below features imports a feature" live in `tests/unit/layout-rules.test.ts` (red now, green at T038); widen `tests/unit/no-color-literals.test.ts` to `src/lib/` and `src/components/` outside `ui/`
- [x] T034 [P] [US3] Move `src/features/calendar/grid-dom.ts` to `src/lib/grid-dom.ts`; update `RollingCalendar.tsx`, `src/features/scenes/measure.ts`, `tests/unit/measure.test.ts` [U]
- [x] T035 [P] [US3] Move `src/features/shell/page-ready.ts` to `src/lib/page-ready.ts` (its module state stays in one module: layout rule 7); update `SceneOverlay.tsx`, `PageLoader.tsx` and tests [U]
- [x] T036 [P] [US3] Move `MandalaWeb` from `src/features/shell/Mandala.tsx` to `src/components/Mandala.tsx`; update `CodeScreen.tsx`, `PageLoader.tsx`; confirm it stays in the entry chunk and pulls nothing new into it [U]
- [x] T037 [US3] Create `src/features/scenes/overlay/` and move the React side there: `SceneOverlay.tsx`, `useStages.ts`, `NameBubbles.tsx`, `measure.ts`, `ambiance-store.ts`, `after-open.ts`, `after-paint.ts`; move `src/features/festival/card-engine.ts` in (warm engine slot stays single); update importers in `calendar`, `festival`, `people`, tests and `vi.mock` paths [G]
- [x] T038 [US3] Move `src/features/scenes/governor.ts` into `src/features/scenes/engine/`; move the `SceneStage` type to the engine side so `engine/scene-engine.ts` no longer imports from the overlay; `scripts/check-bundle.mjs` literals unchanged (`engine/scene-engine.ts`, `shell/CalendarApp.tsx` keep their paths) [G]
- [x] T039 [US3] Follow-ups in the same wave: `scripts/quick-select.mjs` (`featureFolder`, full-run rules) and `tests/unit/e2e-links.test.ts`; `book/src/specs/architecture/010-source-layout.md` and `050-scene-overlay.md` paths; the seven `src/features/scenes/scenarios/*/SCENE.md` where they name a moved file; wave gate (`typecheck`, `test`, `e2e`, `scenes`, captures, gallery, poses, bench counts, bundle), pull request, CI green, merge [D]

---

## Phase 6: Scene duplicates (W5) — US3

**Goal**: shared maths and formulas exist once; no scene moves differently (FR-021, FR-022).

**Independent test**: `npm run poses` prints equal after every task.

**Branch**: `020-w5-scene-duplicates`

- [x] T040 [US3] Replace inline clamps (about 20 sites, e.g. `engine/portrait.ts:38`, `games/clicks.ts:78`, `swim/layout.ts:89-90`) and inline lerps (`engine/accents.ts:293,300,301`, `engine/props.ts:325`, `engine/scenery.ts:312`) with `clamp` and `lerp` of `src/domain/motion.ts`, one commit per scene folder [G]
- [x] T041 [US3] Replace the copies of `smoothstep` (`engine/portrait.ts:37`, `engine/scene-engine.ts:108`), `wrapAngle` (`engine/characters.ts:364`) and `bump` (`living-festival/pose.ts:56`) with those of `src/domain/motion.ts`, only where the formula is the same; `dance-circle/layout.ts:63` (a different curve) stays and is listed under "Kept as is" [G] — done: `bump` kept (not identical: 1e-16 left after a bump changes the ola `up > 0` test; the pose record caught it)
- [x] T042 [US3] Use `goodbyeTotal`, `GOODBYE_SPEED` and `EXIT_MARGIN` of `src/features/scenes/engine/kit.ts` in `dance-circle/reactions.ts` and `games/reactions.ts` (and `living-festival/layout.ts` for the margin) where the values are equal; `camp` (0.9 s wave), `swim/change.ts:160` and `living-festival/index.ts:268` variants stay unless proven equal [G]
- [x] T043 [P] [US3] One `camSide` (`engine/scenario.ts`) for the identical copies in `living-festival/pose.ts:59` and `spin-jam/act-kit.ts:90`; `dance-circle/acts.ts:153` (different signature) stays [G]
- [x] T044 [P] [US3] One `tinted` (`engine/accents.ts:358`, `engine/characters.ts:201`), one `walkTime` (`engine/ambiances.ts:289`, `living-festival/director.ts:66`), one hex parser (`engine/accents.ts:21`, `engine/props.ts:54`, `src/domain/contrast.ts:15`), each only if the bodies agree on every input in use [G]
- [x] T045 [US3] Compare `sameCast` in `engine/living-stage.ts:152` and the stages hook (the second also compares names): merge only if one definition serves both without changing when a stage rebuilds; otherwise rename them to say how they differ [G]
- [x] T046 [US3] Search phase only, then decide: whole-file comparison of `decor.ts`, `layout.ts`, `pose.ts`, `reactions.ts` between the seven scenes and of the four `tests/unit/scenes/*-harness.ts`; merge what is proven identical as extra G steps, list the rest under "Kept as is" (`TWO_HAND_ACTS`, walk and settle timings stay per scene); wave gate (`typecheck`, `test`, `e2e`, `scenes`, captures, gallery, poses, bench counts), pull request, CI green, merge [G]

---

## Phase 7: Long files, nested functions, names (W6) — US3

**Goal**: every file 400 lines or fewer, or in `exceptions.md` (research R6, R7; layout rules 6 to 8).

**Independent test**: `layout-rules` size rule green with 5 exceptions or fewer; pose record and bench counts equal.

**Branch**: `020-w6-long-files`

- [x] T047 [P] [US3] Split `src/features/scenes/engine/accents.ts` (578) into one file per accent family on a shared helper file [G]
- [x] T048 [P] [US3] Split `src/features/scenes/engine/props.ts` (442) into materials-and-caches and catalogue; `flatCache`, `mappedCache`, `lycraCache` stay single [G]
- [x] T049 [P] [US3] Split `src/features/scenes/engine/scenery.ts` (424) into catalogue, outside-and-treeline, static merge [G]
- [x] T050 [US3] Split `src/features/scenes/engine/batching.ts` (490) into draw helpers and instancing / stage batching; `instanceMaterials`, `stageMaterial`, `prepared` and the scratch objects live in one file both import [G]
- [x] T051 [US3] Split `src/features/scenes/engine/ambiances.ts` (654) into pile-and-tent layout / poses and acts / stage; hoist the nested functions of L527–635 that capture nothing [G]
- [x] T052 [US3] Split `src/features/scenes/engine/characters.ts` (582) into materials-and-geometry-table / character builder; `toonCache` and the shared materials stay single; update the five engine files that import `toon`, `G`, `bakeParts` [G]
- [x] T053 [US3] Split `src/features/scenes/engine/renderer.ts` (580) into types / context-loss claims / frame loop / renderer; update the `vi.mock('…/engine/renderer')` in `tests/unit/scene-engine-loop.test.ts` if the mocked members move [G]
- [x] T054 [P] [US3] Split `src/features/calendar/RollingCalendar.tsx` (452): render callbacks and class constants to a sibling file, position helpers to `src/lib/grid-dom.ts` if they are grid knowledge [U]
- [x] T055 [P] [US3] Split `src/features/scenes/overlay/SceneOverlay.tsx` (433): geometry helpers and the stage marker to sibling files [G]
- [x] T056 [US3] Rename the hook files to kebab-case (`use-sync.ts`, `use-stages.ts`, `use-drag-auto-scroll.ts`) and update importers; hoist the nested functions of `src/features/shell/app-update.ts` and `src/sync/engine.ts` that capture nothing, list those kept (research R7); make layout rule 8 live [U]
- [x] T057 [US3] Decide `engine/living-stage.ts` (559) and `engine/scene-engine.ts` (558): split if a seam reads better, otherwise write each in `specs/020-codebase-tidy-up/exceptions.md` with its reason; make the 400-line rule live in `tests/unit/layout-rules.test.ts`; update `010-source-layout.md` and the `SCENE.md` files for renamed engine files; wave gate (`typecheck`, `test`, `e2e`, `scenes`, captures, gallery, poses, bench counts, bundle, sizes), pull request, CI green, merge [G]

---

## Phase 8: Comments (W7) — US5

**Goal**: comments say why, briefly (research R9; layout rule 10).

**Independent test**: `layout-rules` comment rule green; the build output is byte-identical to the build before the wave.

**Branch**: `020-w7-comments`

- [x] T058 [US5] Build before the wave and keep the hashes of `dist/assets/*`; this is the comparison for T059 to T063 (comment-only edits must not change any output file)
- [x] T059 [P] [US5] `src/domain/`, `src/storage/`, `src/sync/`, `src/lib/`: remove task, requirement, research and decision numbers from comments keeping the why; headers to one or two lines; add purpose comments to `domain/schema.ts`, `domain/types.ts`, `lib/use-media-query.ts`; collect displaced detail in `steps.md` for T066/T071 [S]
- [x] T060 [P] [US5] `src/features/calendar/`, `festival/`, `people/`, `sync/`, `shell/`, `src/App.tsx`, `src/main.tsx`: same; purpose comments on `calendar/range.ts` and `calendar/use-drag-auto-scroll.ts` [S]
- [x] T061 [P] [US5] `src/features/scenes/engine/`: same [S]
- [x] T062 [P] [US5] `src/features/scenes/scenarios/` and `src/features/scenes/overlay/`: same [S]
- [x] T063 [US5] Check `src/index.css` comments for the same patterns; rebuild and compare with the hashes of T058 (identical); a difference means a non-comment edit slipped in: find and revert it [S]
- [x] T064 [US5] Make the "no spec number in comments" rule live in `tests/unit/layout-rules.test.ts`; wave gate (`typecheck`, `test`, `e2e`), pull request, CI green, merge

---

## Phase 9: Documentation against code (W8) — US6

**Independent test**: the documentation audit of research Part 2 D, rerun, finds zero mismatches; a script checks that every backticked path and npm command in the touched pages exists.

**Branch**: `020-w8-docs`

- [ ] T065 [US6] Write the path-and-command checker used by T066 to T070 as a scratch script (not committed unless it is worth keeping as a unit test: then `tests/unit/docs-paths.test.ts`)
- [ ] T066 [US6] Rewrite `book/src/specs/architecture/010-source-layout.md` from the final tree (every `src/` folder and file group, the layout rules by link to the guard test, 21 colours, 220 px stage, seven scenes); place here the detail displaced from headers in Phase 8 [D]
- [x] T067 [P] [US6] Fix `040-design-system.md:110`, `040-golden-hour-tokens.md:109` (`scenesOn`), `050-scene-overlay.md:57`, `800-limits-roadmap.md` (the character editor exists), `book/src/specs/README.md` section map (12 ADRs, sync and offline pages) [D]
- [x] T068 [P] [US6] Refresh `book/src/specs/implementation/README.md` to features 001–020 with true statuses; `dev-guide/001-getting-started.md` CI jobs (`e2e`, `e2e-report`, deploy waits for e2e) [D]
- [x] T069 [P] [US6] Bring `specs/001-festival-calendar-ui/contracts/storage.md` and `data-model.md` to stored version 4, with links to the 006 and 007 deltas (these two are named sources of truth in `AGENTS.md`) [D]
- [ ] T070 [P] [US6] `README.md` structure (`src/sync/`, `src/lib/`, `src/components/`, `scripts/`) and commands (`bench`, `scenes`, `poses`); tick or explain the unticked steps in `specs/012-skin-tone/plan.md`, `specs/013-sleep-pile-visible/plan.md`, `specs/017-faster-tests/plan.md`, `specs/018-quick-tests/plan.md`, `specs/019-hair-colour/plan.md`; `mdbook build`; pull request, CI green, merge [D]

---

## Phase 10: AI harness documentation (W9) — US7

**Goal**: an agent arriving cold can work anywhere (FR-032 to FR-038).

**Independent test**: the answer key of quickstart.md section 5 can be filled from the agent documents alone.

**Branch**: `020-w9-agent-docs`

- [ ] T071 [US7] Root `AGENTS.md`: structure list with all six feature folders, `scenes/{engine,scenarios,overlay}`, `src/lib/`, `src/components/`, `scripts/`; every npm command including `bench`, `scenes`, `poses`; language policy (code, comments, commits in English; visible text in French); gates as the constitution states them (`quick` per commit, `test:sql` for `supabase/`, full gates and `build` for the pull request); one dev-server port instruction; scoped guides named as the second exception to the book-only rule, each linked; keep `CLAUDE.md` and `.claude/skills` symlinks [D]
- [ ] T072 [US7] `tests/AGENTS.md`: keep the rules; move the folder inventory (lines 32–33) and the per-feature capture lists (lines 53–64) to `book/src/specs/dev-guide/003-testing.md`, which also gains the specs of features 009–019; leave a link [D]
- [ ] T073 [P] [US7] New `src/features/scenes/AGENTS.md`: purpose; the three folders and their import rule; start files; shared scene rules by link (`specs/006-living-scenes/scenes.md`, ADR-0006, 0007, 0009, 0010, `050-scene-overlay.md`); `SCENE.md` in the same commit; performance rules (no lowered resolution, measure before and after, `bench`); the pose record and when to rewrite it; tests to run [D]
- [ ] T074 [P] [US7] Procedures "add a living scene" and "add an outfit item or a picker row" as step lists (files to touch in order, drawn from features 011, 012, 015, 019: `src/domain/outfit.ts`, `engine/outfits.ts`, the picker, tests, contracts, `SCENE.md`), in the scenes guide or a skill under `.agents/skills/`, whichever keeps the guide under about 150 lines [D]
- [x] T075 [P] [US7] New `supabase/AGENTS.md`: migrations as the only backend definition; how to add one; grants; `npm run test:sql` and what it needs; the group code is set with `fft_set_code` and never written in the repository; tests never call a real project [D]
- [ ] T076 [P] [US7] Procedures "change the stored format" (version, schema, migration, backup of unreadable data, contract, tests for every older version, effect on `fft:sync`) and "spec cycle in this project" (sequential numbering, 005 and 008 skipped, which artefacts are expected, where the backlog lives, wave pull requests) as a section of the root guide or a skill [D]
- [x] T077 [US7] Reconcile duplicated rules to one home each (research Part 2 E): capture sizes (three, per the constitution) in `AGENTS.md`, `.agents/skills/global-rules/SKILL.md`, `.agents/skills/e2e-test-execution/SKILL.md`; gate list in `.github/pull_request_template.md` (`quick`, `test:sql`); the busy-port instruction; rules repeated between `tests/AGENTS.md`, `003-testing.md` and the two test skills [D]
- [ ] T078 [US7] Run the path-and-command checker of T065 over every `AGENTS.md` and `SKILL.md`; check each skill named in the root guide exists and each has `name` and `description`; pull request, CI green, merge [D]

---

## Phase 11: Close (W10)

**Purpose**: prove every success criterion (quickstart.md section 4).

**Branch**: `020-w10-close`

- [ ] T079 Rerun the five audits of 2026-12-17 with their original prompts (research Part 2 A to E); every item is fixed as an extra step of its class or listed in `exceptions.md`; append the results to `steps.md` (SC-005 to SC-009)
- [ ] T080 Final comparison on the final tree: captures and gallery against `baseline/captures.json`, `npm run poses`, sizes and `bench` counts against `baseline/numbers.json`, `npm run perf` with alternating reruns, test titles against `baseline/tests.json` with only listed removals (SC-001 to SC-004)
- [ ] T081 Full gates: `npm run typecheck`, `npm run test`, `npm run e2e`, `npm run scenes`, `npm run test:sql`, `npm run build`, `npm run pwa`, CI green
- [ ] T082 The cold-agent check of quickstart.md section 5: eleven prompts, a fresh agent each, graded against the key; a wrong answer is fixed in the documentation and the prompt rerun with another fresh agent; record the eleven results in `steps.md` (SC-010)
- [ ] T083 Read `steps.md` end to end: every merged step has its searched list and evidence (SC-011); mark feature 020 done in `book/src/specs/implementation/README.md`; pull request, CI green, merge

---

## Dependencies & Execution Order

### Phase dependencies

```text
Phase 1 (W0) ─► Phase 2 (W1) ─► Phase 3 (W2) ─► Phase 4 (W3) ─► Phase 5 (W4) ─► Phase 6 (W5) ─► Phase 7 (W6) ─► Phase 8 (W7) ─► Phase 9 (W8) ─► Phase 10 (W9) ─► Phase 11 (W10)
```

- Phases 2 to 8 are strictly sequential: each moves or edits files the next one reads, and each is compared with the same baseline.
- Phase 9 needs the final tree (after Phase 7) and the displaced comment detail (Phase 8). Phase 10 needs Phase 9's pages to link to.
- Within Phase 1: T002 → T003 → T006; T004 → T005 → T007; T008, T009 in parallel; T010 after T001.

### Story coverage

| Story | Tasks |
|---|---|
| US1 the app is the same | T004–T009, the verify phase of every step, T080, T081 |
| US2 search, modify, verify | T002, T003, the rule for every task, T083 |
| US3 one obvious place | T010, T013–T021, T027–T057 |
| US4 no dead weight | T022, T024–T026, T079 |
| US5 comments | T058–T064 |
| US6 documentation is true | T065–T070, T079 |
| US7 agents arriving cold | T071–T078, T082 |

### Parallel opportunities

- Phase 1: T004 beside T002; T007, T008, T009 together.
- Phase 2: T014 to T017 (disjoint helper families, but they all edit `tests/e2e/helpers.ts`: one agent per family in its own worktree, merged in order, or sequential if conflicts cost more than they save); T019, T020, T021 together.
- Phase 5: T034, T035, T036 together, before T037.
- Phase 6: T043, T044 together.
- Phase 7: T047, T048, T049 together; T054 and T055 together.
- Phase 8: T059 to T062 together (disjoint folders).
- Phases 9 and 10: the [P] tasks touch different documents.

### Parallel example: Phase 8

```text
Agent A: T059  src/domain, src/storage, src/sync, src/lib
Agent B: T060  calendar, festival, people, sync, shell
Agent C: T061  scenes/engine
Agent D: T062  scenes/scenarios, scenes/overlay
then one run: T063 build hash comparison
```

## Implementation Strategy

- **MVP**: Phase 1 alone. It changes nothing in the app and leaves the project with a way to prove any refactor safe.
- **Incremental**: each phase is one merged pull request that leaves `main` green and better than before; the feature can stop after any phase.
- **Order of value against risk**: tests and dead code first (cheap, safe), structure in the middle with the full comparison, documentation last so it is written once.
- **If a step fails its comparison**: drop it, go on, and list it in `steps.md`; the close phase reports what was left.

## Notes

- One commit per task, `T0NN: <title>`, task ticked here in the same commit.
- `npm run quick` before every commit touching `src/` or `tests/`.
- Never raise a timeout, add a sleep or retry to make a check pass.
- Line numbers in tasks come from `main` 6bba543 and drift as phases merge: the search phase finds the current place.
