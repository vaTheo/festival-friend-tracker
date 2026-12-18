# Research: Whole-codebase tidy-up

**Date**: 2026-12-17 · **Base**: `main` 6bba543 · **Spec**: [spec.md](./spec.md)

Part 1 records the decisions the plan rests on. Part 2 is the inventory from the seven read-only audits run on 2026-12-17 (five for the spec, two for the plan). Counts come from greps and scripts, not from a full read of every file: the search phase of each step confirms them before any edit.

## Part 1: Decisions

### R1. How "the same as before" is proved

**Decision**: four kinds of evidence, each with its own rule.

| Evidence | Produced by | Rule |
|---|---|---|
| Screen captures (about 120 images per project, three sizes) | `npm run screenshots` | compared file by file with the baseline |
| Scene gallery (7 scenes × 1, 2, 5, 8 people × before, during, after, both projects: 168 images) | `npm run screenshots -- --grep @gallery` | compared file by file with the baseline |
| Pose record (new, R3) | a unit-level dump of every character's position and rotation | exactly equal |
| Numbers | `npm run perf`, `npm run bench`, build output sizes, test counts | within the margin of R4 |

**Rationale**: the captures already exist, run on seeded data with a frozen date and a paused clock, and cover every screen and every scene. What is missing is only the comparison.

**Alternatives considered**: Playwright `toHaveScreenshot` with committed snapshots (rejected: about 300 PNG files committed for a one-time feature, and a permanent golden set that every later feature would have to refresh); eyeballing captures (rejected: 300 images per step is not reviewable).

### R2. The comparison tool and the noise floor

**Decision**: a new script `scripts/compare-captures.mjs`, no new dependency.

- It first compares each pair of files by hash. Identical files need no decoding.
- Files that differ are decoded in a headless browser page (the method of `tests/support/pixels.ts`, which exists because Node has no PNG decoder) and reported as: number of pixels where a channel differs by more than 1, the largest channel difference, and the bounding box.
- It writes a report (`compare-report.json` and a short Markdown table) and exits non-zero when a capture exceeds its allowance.
- Before any change, `main` is captured **three times** (twice in the first plan; amended in W0 T006) and compared with itself. Each capture is then classed `stable` (byte-identical in every run: allowance zero) or `noisy` (allowance = the largest difference measured and the union of the changed boxes, recorded per file). A capture that is noisy on unchanged `main` is listed with its likely cause (the "before" camp captures wait on page time).
- Baseline images live in a git-ignored folder (`.tidy-baseline/`); the manifest (file, hash, class, allowance) is committed as `specs/020-codebase-tidy-up/baseline/captures.json`. The images can be rebuilt from the baseline commit.

**Rationale**: nothing today asserts that two capture runs match, so a tolerance chosen in advance would be a guess. Measuring it on unchanged `main` gives the spec's "no larger than the natural variation" a number.

**Alternatives considered**: adding `pixelmatch` + `pngjs` (rejected: a dependency for one script when the in-page method is already in the repo); a fixed tolerance of 12 per channel as `changedPixels` uses (rejected: that threshold is for "did the cast change", far too loose for "nothing changed").

### R3. Scene motion needs an exact record

**Decision**: add a pose record. For every scene, the cast sizes 1, 2, 5, 8, the three ambiances and a fixed list of times (including click reactions and a goodbye), dump each character's position, rotation and limb angles rounded to 1e-4, plus per stage the count of meshes and triangles. Built on the existing harnesses (`tests/unit/scenes/*-harness.ts`), generalised to the seven scenes. Written on `main` to `specs/020-codebase-tidy-up/baseline/poses.json`; checked for exact equality after each step that touches `src/features/scenes/` or `src/domain/motion.ts`. It runs only on demand (`npm run poses`, check or write mode), not in `npm run test`.

**Rationale**: the scene unit tests check bounds and "no teleport between frames", not positions, so a changed easing curve or timing would pass them. Captures sample a few instants. Replacing five inline copies of a maths helper is exactly the change that can shift a pose slightly. Seeded scenes make an exact record possible.

**Alternatives considered**: relying on gallery captures alone (rejected: three instants per scene); making the record a permanent test (rejected for now: it would fail on every intended scene change; kept as an on-demand tool, documented in the scenes guide).

### R4. Margins for numbers

**Decision**: download size (sum of `dist/` JS and CSS, raw and gzip, and the entry chunk alone) within 1 % of baseline, since a restructure should not add code; load median, scroll, card open and toggle within the existing budgets of `perf.spec.ts` and within 5 % of the baseline medians measured the same day under the same load, alternating runs as `003-testing.md` prescribes; `bench` numbers: GL object counts, stages and characters, renderer programs, geometries and textures, `glProgramsAfterLoad` and the whole Hadra case exactly equal; per-frame averages (draw calls and triangles per frame of June, Fifty and the card toggle) within 5 %; June's last-frame `rendererInfo` not compared; frame times reported only. Baseline numbers are committed as `baseline/numbers.json`.

**Amended in W0 (T008)**: two bench runs on unchanged code gave equal GL objects, stages, characters, programs, geometries, textures and Hadra numbers, but June's last-frame calls (11 vs 29), Fifty's draw calls per frame (32.8 vs 33.7) and the card toggle's calendar calls (54 vs 53) moved: they average over whichever frames the window caught.

**Amended in W6**: `memoryScroll6Months` "after" has two states on unchanged code: Shader / Buffer / VertexArray 20 / 298 / 224 or 22 / 296 / 223 (the second seen in 2 of 4 runs on 6bba543, before any 020 change); either passes (`afterAlsoSeen` in `numbers.json`). A run whose Fifty window drops to `still` (governor, time-based) is a load or cold-start run: its per-frame numbers are not compared; rerun.

**Rationale**: draw calls and triangles are deterministic and catch an accidental change in what is drawn; wall-clock numbers are noisy (`performance.md`: under 10 % main thread is noise), so they are compared with alternating reruns rather than once.

### R5. Target layout

**Decision**: see [contracts/layout.md](./contracts/layout.md). In short:

- `src/storage/store.ts` is cut by job: pure edits to `src/domain/edits.ts`; keys, messages and types to `src/storage/keys.ts`; readers, migration and backup to `src/storage/read.ts`; the live store stays in `store.ts` with `browserStorage()`, still the only place that names `window.localStorage`; the React hook moves to `src/features/shell/use-app-data.ts`. No re-export shim: importers (1 to 15 test files per symbol, at most 4 source files) are updated.
- The type-only edge `src/sync/engine.ts` → storage is removed: the engine declares the store port it needs and the store satisfies it.
- Four moves break the four loops: `calendar/grid-dom.ts` and `shell/page-ready.ts` to `src/lib/`; `MandalaWeb` to `src/components/`; `festival/card-engine.ts` to scenes.
- Scenes stay under `src/features/scenes/` in three folders: `engine/` and `scenarios/` (drawing, no React, paths unchanged) and a new `overlay/` (the React side). `governor.ts` joins `engine/`; the `SceneStage` type moves to the engine side so the engine no longer imports from the overlay.

**Rationale**: every cut follows an existing seam found by the audit (jobs in `store.ts` that already take an injected storage; loops that each hang on one small module). Keeping `engine/` and `scenarios/` where they are leaves untouched the literal paths in `scripts/check-bundle.mjs`, the colour guard glob, the quick-run folder rule and the seven `SCENE.md` files.

**Alternatives considered**: a top-level `src/scenes/` for the engine (rejected: about 110 files move, the constitution's "no colour literal under `src/features/`" guard and the quick-run linkage must be rewritten, for no gain in clarity over a folder rule); barrel `index.ts` files per feature as a public surface (rejected: a barrel can pull the lazy calendar or engine chunk into the entry; a direction rule checked by a test gives the same guarantee); keeping `'@/storage/store'` re-exports for tests (rejected: it recreates "exported only for tests").

### R6. Files over 400 lines

**Decision**: split along the groups the audit found, in this order of confidence.

| File | Lines | Cut |
|---|---|---|
| `storage/store.ts` | 720 | R5 |
| `engine/accents.ts` | 578 | one file per accent family (water, cloth, fire and smoke, living things) on a shared helper file |
| `engine/props.ts` | 442 | materials and caches / catalogue |
| `engine/scenery.ts` | 424 | catalogue / outside and treeline / static merge |
| `engine/batching.ts` | 490 | draw-call helpers and instancing / stage batching; shared module state stays in one file that both import |
| `engine/ambiances.ts` | 654 | pile and tent layout / poses and acts / stage |
| `engine/characters.ts` | 582 | materials and geometry table / character builder |
| `engine/renderer.ts` | 580 | types / context-loss claims / frame loop / renderer |
| `calendar/RollingCalendar.tsx` | 452 | render callbacks and class constants / position helpers / component |
| `scenes/SceneOverlay.tsx` | 433 | geometry helpers / stage marker / component |
| `engine/living-stage.ts` | 559 | one 400-line class: candidate exception |
| `engine/scene-engine.ts` | 558 | one 384-line closure: candidate exception |
| `engine/outfits.ts` | 400 | at the limit, not over: untouched |

Module-level caches (`toonCache`, `flatCache`, `instanceMaterials`, `stageMaterial`, `prepared`) must stay single: a split never duplicates one, it moves it to the file both halves import. Exceptions are capped at 5 (SC-005) and each is written in `exceptions.md` with its reason.

**Rationale**: the limit is a way to find files doing several jobs; a class or closure that is one job reads worse in pieces.

### R7. Nested functions

**Decision**: hoist a nested named function to module level only when it captures nothing from its enclosing function. The 12 in `sync/engine.ts` and the 6 in `ambiances.ts` that share closure state stay, unless the long-file split of R6 gives them a natural home. Each kept one is counted in the step record.

**Rationale**: FR-015 says "where that does not change behaviour"; passing a closure's state as parameters to hoisted functions changes call shapes across the sync engine for no reader benefit.

### R8. Production code used only by tests

**Decision**, per symbol (confirmed in the search phase):

- Remove with their tests: `lightBeam`, `swayingFlower`, `flowerBorder` (scene accents no scene uses), `displayToIso`, `visibleWeeks`, `sinceChange`, `isPsyStyle`, `lastAnyClick`, `clickPhase`, `clickCount`, `gameOf`, `markComing`, `FINE_POINTER_QUERY`, and from test support `outfitsOf`.
- Keep with a reason: `DOT_EDGE`, `CSS_TOKENS` (the token mirror test is the guard the constitution names).
- About 40 symbols used only in their own file lose `export`; about 55 used by their file and by tests are deliberate test seams and stay.
- `temporal-polyfill`: no reference found; confirm against FullCalendar's peer needs before removing.

If a "dead" symbol turns out to be documented as planned work in a spec or `SCENE.md` idea list, it stays and is listed as an exception.

### R9. Comments

**Decision**: in `src/` only. Remove task, requirement, research and decision numbers (`T082`, `FR-026a`, `SC-005`, `(007 R13)`, `D91`) and keep the sentence that says why. Headers go to one or two lines; a header that needs more is a sign the detail belongs in the architecture page or the scoped guide, where it moves. Test files keep their requirement references: `tests/AGENTS.md` uses them for traceability.

### R10. Guards that keep it tidy

**Decision**: one new unit test file, `tests/unit/layout-rules.test.ts`, checks from the source text: feature import directions (contracts/layout.md), no React in `domain/`, `sync/`, `storage/`, `scenes/engine/`, `scenes/scenarios/`; `localStorage` named only in `storage/store.ts`; no source file over 400 lines outside `exceptions.md`; no spec number pattern in `src/` comments. The colour guard `no-color-literals.test.ts` is widened to `src/components/` (outside `ui/`) and `src/lib/`. Each rule is written first, seen red on the current tree, and turns green in the step that fixes it.

**Rationale**: satisfies FR-017 and constitution III (a test seen to fail first), and stops the next ten features from undoing the work.

### R11. Order and delivery

**Decision**: eleven waves, each its own short-lived branch and pull request from `main`, merged when its evidence is complete and CI is green. Tests are tidied first, while `src/` is frozen, so the safety net is itself verified against unchanged code; documentation comes after the moves so it is written once.

| Wave | Content | Touches |
|---|---|---|
| W0 | baseline, compare script, pose record, guards written (red, skipped until their wave) | scripts, tests, specs |
| W1 | test tidy: shared helpers, `calendarReady`, casts | tests only |
| W2 | dead code, `export` trimming | src, tests |
| W3 | storage split | src/storage, src/domain, tests |
| W4 | loops and scenes overlay/engine separation | src/features, src/lib, src/components |
| W5 | scene duplicates | scenes, src/domain/motion |
| W6 | long files, nested functions, file names | src |
| W7 | comments | src |
| W8 | documentation versus code | book, specs, README, SCENE.md |
| W9 | AI harness documentation | AGENTS files, skills, book |
| W10 | audits rerun, full gates, cold-agent check | none expected |

**Alternatives considered**: one long branch (rejected: unreviewable and not revertible in parts, against FR-004); documentation first (rejected: W3 to W6 would stale it again).

### R12. The cold-agent check (SC-010)

**Decision**: at W10, a fresh agent with no conversation context is given eleven prompts (one per area of FR-032's list grouped into six, and the five procedures of FR-034) and must answer, citing files: where to start, which rules apply, which checks to run. The answers are graded against an answer key written beforehand in `quickstart.md`. A wrong or "not found" answer is a documentation defect to fix, then the prompt is rerun with another fresh agent.

## Part 2: Inventory

### A. Layout (audit 4, plan audit 2)

- Layer rules hold: no React in `src/domain` or `src/sync`; no storage access outside `store.ts`; `src/domain` imports nothing from features, lib or components; 0 `any`, 0 `@ts-ignore`; 0 `../` imports; 2 justified `eslint-disable`.
- `store.ts` 720 lines, declarations by job: transforms L84–200 (`addFestival`, `updateFestival`, `deleteFestival`, `toggleAttendance`, `markComing`, `setAttendees`, `moveFestivalDates`, `addPerson`, `updatePerson`, `setOutfit`, `deletePerson`, `emptyData`); parsing and migration (`migrateV1` L68, `readData` L205, `backUpUnreadable` L251, `loadState` L341); keyed reads (`readMe`, `validMe`, `readSync`, `latestBackup`, `entryId`, `keepQueuedMeanwhile`, `restore`, `browserStorage` L404, the only `window.localStorage`); closure `createAppStore` L415–684 with the cross-tab listener L677–682; `getAppStore` L689 and `defaultStore` L686 (only module state); hook `useAppData` L695–720.
- Importers: `createAppStore` 15 files (1 src: `main.tsx`), `DATA_KEY` 14 (tests), `storageMessages` 10 (1 src: `CodeScreen.tsx`), `ME_KEY` 9, `useAppData` 7 (1 src: `CalendarApp.tsx`), `AppStore` type 5 (4 src), transforms 1 test file each. No `vi.mock` of the store; tests inject a fake storage.
- Delicate: `update` writes `fft:sync` first and `applySync` writes `fft:data` first, with rollback; the listener is added once per `createAppStore`; `App.tsx` uses `getAppStore()` as a default parameter.
- Loop edges: `scenes/SceneOverlay.tsx:10` → `shell/page-ready` (`markScenesReady`); `scenes/measure.ts:6` → `calendar/grid-dom` (`DAY_CELLS`, `topWeekIndex`, `visibleTop`); `sync/CodeScreen.tsx:8` → `shell/Mandala` (`MandalaWeb`); `people/OutfitPreview.tsx:8` → `festival/card-engine` (`acquireWarmEngine`). Engine → overlay: `engine/scene-engine.ts:19` imports type `SceneStage` from `useStages`; engine → `scenes/governor` (`scene-engine.ts:11`, `renderer.ts:9`).
- Allowed edges today: shell → calendar, festival, people, sync; calendar → scenes (`SceneOverlay`, `hideStagesOf`, `markStagesDirty`), people (`PersonDot`); festival → scenes (after-open, after-paint, ambiance-store, `NameBubbles`, types), people (`PersonDot`, `PersonChoices`); people → scenes (after-open, type).
- Entry and lazy boundary: `shell/calendar-loader.ts:16` dynamic import; `check-bundle.mjs:21-22` names `src/features/scenes/engine/scene-engine.ts` and `src/features/shell/CalendarApp.tsx`; modules in both the entry and the calendar closure: `storage/store.ts`, `sync/{diff,queue,schema}.ts`, `shell/Mandala.tsx`, `components/ui/{button,input}.tsx`, eleven `domain` files. Anything the entry imports must stay free of scenes, calendar and `three`.
- Paths named literally elsewhere: `scripts/quick-select.mjs` (`FULL_RUN` and `NO_E2E` regexes on `src/storage/`, `src/features/shell/`, `src/components/`, `src/lib/`; `featureFolder()` on `src/features/<name>/`), `tests/unit/e2e-links.test.ts`, `tests/unit/no-color-literals.test.ts:5-10` (glob on `/src/features/**`), tests importing `@/features/scenes/engine/*`, `vi.mock` of `engine/renderer`, `engine/living-stage`, `engine/scene-engine`.
- Over 400 lines: the 13 files of R6. Line groups per file are in R6 and in the audit (RollingCalendar: callbacks L76–132, helpers L137–152, component L157–452; SceneOverlay: helpers L50–70, marker L78–103, component L128–433).
- Nested named functions: `sync/engine.ts` 12 (L121–239), `ambiances.ts` 6 (L527–635), `shell/app-update.ts` 2 (L34, L45).
- File names: hooks `useSync.ts`, `useStages.ts`, `useDragAutoScroll.ts` against `lib/use-media-query.ts`. Convention chosen: kebab-case for every non-component module, so the three camelCase hook files are renamed.
- Purpose comment missing on non-obvious modules: `domain/schema.ts`, `domain/types.ts`, `calendar/range.ts`, `calendar/useDragAutoScroll.ts`, `lib/use-media-query.ts` (19 headerless files in all, 13 obvious by name).
- Comments: about 291 lines in 96 files carry spec numbers (densest: `scene-engine.ts` 26, `SceneOverlay.tsx` 22, `renderer.ts` 18, `RollingCalendar.tsx` 17, `dress.ts` 16); 226 comment blocks over 3 lines, many file headers of 4 to 7 lines.
- `as unknown as` in tests: 25 (13 e2e, 12 unit), 1 justified.

### B. Dead code (audit 1)

- Unused: `lib/use-media-query.ts:26` `FINE_POINTER_QUERY`; `store.ts` `markComing`, `AppState`, `SYNC_BACKUP_PREFIX` (no importer).
- Used only by tests: the list of R8.
- `export` to drop (used in own file only), by file: `sync/engine.ts` (`PUSH_BATCH`, `LOCK_NAME`, `DEBOUNCE_MS`, `INTERVAL_MS`, `EngineTimers`, `EngineOptions`, `browserTarget`), `sync/transport.ts` (`TIMEOUT_MS`, `Timers`), `sync/config.ts` (`SyncEnv`), `sync/schema.ts` (`pulledFestivalSchema`, `pulledAttendanceSchema`), `domain/schema.ts:232` (`attendanceSchema`), `domain/outfit.ts` (`OutfitRow`), `festival/FestivalForm.tsx:14`, `festival/card-engine.ts:44`, `calendar/dots.ts` (`DOT_PX`, `DOT_GAP_PX`), `calendar/attendee-board.ts`, `engine/scene-engine.ts` (`SceneEngine`), `engine/ambiances.ts` (`PileSlot`), `engine/scenery.ts` (`SunGap`), `engine/portrait.ts` (`STAR_ZOOM`), `shell/PageLoader.tsx`, `shell/app-update.ts`, `shell/calendar-loader.ts`.
- Test support: `outfit-casts.ts:24` `outfitsOf` unused; exported with no outside user: `CAST_NAMES`, `RecordingStorage`, `FakeAnswer`, `FakeCall`, `SkyProbe`, `CAPPED`, `helpers.ts:184` `SceneState`, `fixtures.ts` `defaultSync`, `supabase-mock.ts` `SYNC_KEY_E2E`.
- None found: unused files, commented-out code, TODO or FIXME, unreachable branches, unused scripts. Not checked: CSS classes and keyframes systematically, `tests/unit` helpers, transitive dead code.

### C. Duplicates (audit 2)

- Scenes: `smoothstep` (`engine/portrait.ts:37`, `engine/scene-engine.ts:108`; `dance-circle/layout.ts:63` is a different curve), `wrapAngle` (`engine/characters.ts:364`), `bump` (`living-festival/pose.ts:56`), about 20 inline clamps, 5 inline lerps, all against `domain/motion.ts`; goodbye formula inlined at `dance-circle/reactions.ts:82` and `games/reactions.ts:152` against `engine/kit.ts:32` `goodbyeTotal`; `EXIT_MARGIN = 0.6` in 4 files, `LEAVE_SPEED`/`GOODBYE_SPEED = 3.2` in 3; `camSide` in `engine/scenario.ts:35`, `living-festival/pose.ts:59`, `spin-jam/act-kit.ts:90` (identical) and `dance-circle/acts.ts:153` (different signature); `sameCast` in `engine/living-stage.ts:152` and `useStages.ts:85` (the second also compares names: not identical); `tinted` in `accents.ts:358` and `characters.ts:201`; `walkTime` in `ambiances.ts:289` and `living-festival/director.ts:66`; hex parsing in `accents.ts:21`, `props.ts:54`, `domain/contrast.ts:15`.
- Different on purpose until proven otherwise: `TWO_HAND_ACTS` (5 scenes, different contents), `BYE_WAVE_S` 0.9 in camp against 0.7, `WALK_V`, `WALK_SPEED`, `SETTLE_S` (4 values each).
- Outfit picker: rows already share `SwatchGroup` and `ChoiceRow`; `ShirtSwatches` and `SkinSwatches` are 30-line parallel wrappers; `stepHair`, `stepItem`, `stepShirtRow` follow one pattern. Low value: touch only if it shortens the code.
- e2e helpers redefined per spec: `dialog` 23, `openCard` 8, `picker` 8, `openPeople` 6, `groupServer` 6, `boxOf` 5, `peopleSheet` 4, `openApp` 4, `overlay` 4, `open` 4, `dotTitles` 3, `cardStage` 3, and pairs (`theo`/`theoLook`, `sceneData`, `openStages`, `looks`, `cardShot`, `reopenWith`, `captureStage`, `median`, `rgbOf`, `twoDevices`, `festivalId`, `personId`).
- First-bar waits (backlog item 17): `cross-tab.spec.ts:61`, `f12-skin.spec.ts:33`, `f3-card.spec.ts:141` (after a scroll, not a load), `f6-ambiance.spec.ts:37,66,100`, `f6-cast.spec.ts:77`, `f6-scenes.spec.ts:39,384`, `f7-outfit-scenes.spec.ts:36`, `f9-shirt-dot-legacy.spec.ts:26`, `f9-shirt-dot.spec.ts:208`.
- Unit: local `festival()` builder in 11 files; `rgb`/`distance` in `scene-colors.test.ts`, `scene-skies.test.ts`, `hair.test.ts`, `contrast.test.ts`.
- Not checked: whole-file diffs between scenes (`decor.ts`, `layout.ts`, `pose.ts`), the four scene harnesses, `dress.ts` against `outfits.ts`.

### D. Documentation against code (audit 3)

- `book/.../architecture/010-source-layout.md`: "12 person colours" (21), card stage "160 px" (220), "Ported so far: dance-circle" (7 scenes), files never mentioned (six `domain` files, the swatch components, `app-update.ts`, `calendar-loader.ts`, `after-open.ts`, `after-paint.ts`, `NameBubbles.tsx`, four engine files).
- `040-design-system.md:110`, `050-scene-overlay.md:57`: "until the seven scenes are wired"; `040-golden-hour-tokens.md:109` names `scenesOn` (gone).
- `800-limits-roadmap.md`: "no editor for characters".
- `book/src/specs/README.md:13-16`: names 3 of 12 ADRs, omits sync and offline pages.
- `implementation/README.md:19-40`: features 001 to 003 only.
- `dev-guide/001-getting-started.md:37`: CI jobs without `e2e` and `e2e-report`; `003-testing.md` names none of the specs of features 009 to 019.
- `specs/001-.../contracts/storage.md:3,40` and `data-model.md:3,46`: version 2 (code: 4), no link to the 006 and 007 deltas.
- `README.md`: commands without `bench` and `scenes`; structure without `src/sync/`, `src/lib/`, `scripts/`.
- Unticked steps in merged plans: 012 (4), 013 (4), 018 (3), 017 (1), 019 (1).
- Clean: `SUMMARY.md`, both UI contracts, the seven `SCENE.md` (they must follow any file rename), no `docs/` folder.

### E. Agent documentation (audit 5)

- Files: `AGENTS.md` 119 lines (`CLAUDE.md` symlink); `tests/AGENTS.md` 110 lines but 59 KB (lines 32–33 are 18 KB and 14 KB of folder inventory; lines 53–64 per-feature capture lists); three project skills and nine spec-kit skills; no scoped guide outside `tests/`.
- Gaps: `AGENTS.md:11` lists four of six feature folders; no `src/lib/` or `scripts/` entry; commands without `bench`, `scenes`; no language policy; commit gate without the constitution's `test:sql` and `build`; PR template without `quick` and `test:sql`; three instructions for a busy dev-server port (`AGENTS.md:92`, `global-rules:34`, e2e skill and `tests/AGENTS.md:100`); capture sizes stated with two sizes in two files and three in two others (the constitution says three).
- Scene rules scattered over `AGENTS.md:19,30`, `specs/006-living-scenes/scenes.md` L21–148, ADR-0006, 0007, 0009, 0010, `050-scene-overlay.md`, seven `SCENE.md`, `tests/AGENTS.md:51-62`.
- Procedures: add an outfit item or picker row — missing; add a scene — rules but no steps; change the stored format — rule only; add a migration — no steps; spec cycle here — no note on numbering (005 and 008 skipped; `feature_numbering: sequential`) or on which artefacts recent features produced (`design.md` + `plan.md` only for 011–015, 018, 019).
- Leftovers: `.claude/worktrees/agent-a9c27f73d0e2664fd` (stale clone, git-ignored); `.specify/feature.json` is git-ignored and now points at 020.

### F. Comparison tooling (plan audit 1)

- Captures: `screenshots.spec.ts` (about 60 tests, 111 capture call sites, files `test-results/screenshots/<name>-{phone|desktop|desktop-1920}.png`); gallery L1353–1375 (`gallery/<scene>-<count>-<ambiance>-<project>.png`); date frozen by `fixtures.ts:204-210`; reduced motion by default (`playwright.config.ts:34`), software GL (`:40`), Paris time zone and French locale (`:31-32`).
- Existing pixel rules: byte-equal across a reload (`f6-pixels.spec.ts:238-247`); one stored image within 1 per channel (`:249-261`); `changedPixels` threshold 12 (`tests/support/pixels.ts`).
- No image-difference dependency, no snapshot folder, no compare script, no recorded download size; `perf` prints to stdout, `bench` writes `test-results/perf-scenes.json` and never fails on a number; `check-bundle.mjs` checks chunk boundaries and secrets, not sizes.
- `specs/017-faster-tests/baseline-e2e.json`: per-test durations, a format to reuse for test counts.
