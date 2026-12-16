# 017 – Research (search reports, 2026-12-15)

Read-only reports from two search agents, before any change. Line numbers are on origin/main c6ba606.

## A. Phone runs: which need the phone project

### Answer
In scope, 328 phone runs are listed. 68 already skip on phone (describe-level or `beforeEach` skips). Of the other 260, I classed 187 DESKTOP-ONLY-OK, 60 PHONE-NEEDED and 13 UNSURE. Dropping the 187 is safe. Dropping the UNSURE ones too would save up to about 200 runs, roughly 75% of the active in-scope phone runs.

Counts come from `npx playwright test --list`: 540 tests per project, 1080 in all, 328 per project after removing the excluded specs. That is not the ~590 you quoted.

### Findings
Format is spec: counts (DESKTOP-OK / PHONE-NEEDED / UNSURE) among its phone-active runs, then lines. Line numbers are the `test(` line in `tests/e2e/<spec>`.

- a11y 5/0/0; cross-tab 3/0/0; f2-participants 7/0/0; f3-offline 2/0/0; f4-code-changed 2/0/0; f4-local-only 3/0/0; f4-sync 8/0/0 (line 275 is already desktop-only); f6-scene-choice 3/0/0; f6-ambiance 9/0/0; f7-sync 4/0/0; f7-outfit-scenes 5/0/0; f9-shirt-dot-legacy 3/0/0; us6 4/0/0. All pure logic, storage, sync or role behaviour.
- f10-top-scene 0/13/0: PN 111,122,138,151,169,196,211,230,251,276,292,309,329 (feature 010 touch boost, phone-only describes). 357x2 and 384x2 are already desktop-only.
- f12-skin 1/1/0: PN 59 (phone-only).
- f2-edit-drag 0/2/0: PN 408,427. The other 16 already skip phone.
- f2-fullpage 1/4/0: PN 71 (x2, `minRow` and `targetWeeks` by project, lines 46-49), 82, 99. OK 140. Lines 119, 163 and 185 already skip phone.
- f3-card 4/1/0: PN 114 (15-cast fits the sheet at 375, viewport width asserted, lines 121-124).
- f3-identity 7/2/1: PN 203 header (`expectHeader` isPhone branch: mandala hidden, lines 59-71) and 273 (no sideways scroll, phone only). UNSURE 203 "dots in a sand ring" (the ring class differs by breakpoint: `FestivalBar.tsx:142` has `ring-1 sm:ring-2`). The six 337 variants already skip phone.
- f3-motion 4/2/1: PN 214, 238 (touch). UNSURE 162 (cast walk-in on a narrow phone stage). 142 and 190 skip phone.
- f3-robust 20/3/0: PN 299 (print test branches on project, line 304), 441, 449 (phone-only describe). Line 216 sets a 1920 viewport itself, so it is OK.
- f3-scenes-input 0/2/0: PN 170, 181. The other 6 are desktop-only.
- f3-webgl-smoke: desktop-only already.
- f4-code-screen 9/1/1: PN 219 (375 px no horizontal scroll, `scrollWidth` check at lines 225-226). UNSURE 200 (eye box ≥44 px, lines 212-213; unclear if a class branches).
- f4-offline 8/1/0: PN 97 (header sentence fits at 375 px, lines 113-115). Line 137 has a desktop-only drag branch, so the phone run only omits steps.
- f6-cast 6/0/3: UNSURE 74, 89, 108. Phone cells are about 53 px, so the stage is `narrow` (`widthClass`, `src/domain/stage-layout.ts:118-120`) against `medium` on desktop. Cast segment pick uses `MIN_CAST_WIDTH=90`.
- f6-click 1/8/0: PN 309,325,340,352,366,379 (`touchscreen.tap`), 421, 442 (project branch, lines 406 and 414). OK 287. The 13 desktop tests skip phone.
- f6-scenes 11/4/4: PN 285 (phone cast set, line 300), 325 (`onToday` branch, line 332), 347 (`cast` branch, line 358), 500 (phone-only, 90 px decor). UNSURE 196, 209, 222, 252 (stage and cell geometry at narrow width). The 1920 block (8 tests), 365, 404, 433, 460, 473 and 487 already skip phone.
- f7-identity 6/0/0 and f7-invite 9/0/0: all OK. 103 (f7-identity) and 105, 123x2 (f7-invite) call `setViewportSize` to 375 or 360 themselves, so the phone project adds only `isMobile`.
- f7-picker 6/3/1: PN 133 (drops the "outside" exit on phone, line 143), 195 (44 px controls and fit), 237 (phone-only). UNSURE 299 (WebGL preview size).
- f9-shirt-dot 12/3/0: PN 90 (22 swatches of 44 px inside the viewport), 290 (exits branch, line 302), 391 (phone-only tap budget).
- polish 3/3/0: PN 39, 57 (`1 juil.` against `1 juillet`), 91. OK 70, 83, 110.
- shell 1/1/0: PN 4 (scrollWidth check "also at phone width", lines 18-21). OK 29.
- us1-scroll 2/1/0: PN 44 (3 rows against 4, line 58). OK 67, 86.
- us2-add 4/1/1: PN 196 (two taps). UNSURE 230 ("+N" overflow depends on row height). 145 and 173 are desktop-only.
- us3-card 5/2/0: PN 112 (panel fits the viewport), 134 (`data-side` bottom against right).
- us4 3/1/0: PN 104 (dots and "+N" must fit the bar width).
- us5 6/1/1: PN 79 (21 swatches fit, no horizontal scroll). UNSURE 96 (CSS-only border check, title says "desktop and phone").

### Inferred
- Viewport and touch branches in `src`, from grep only except `use-media-query.ts`, which I read:
  - `src/lib/use-media-query.ts:20,22,28` — WIDE_QUERY `(min-width: 640px)`, TOUCH_QUERY `(pointer: coarse), (max-width: 639px)`, ANY_COARSE_QUERY.
  - `src/features/calendar/RollingCalendar.tsx:210,213` — `touch` and `wide` flags.
  - `RollingCalendar.tsx:284,291` — month label short (`1 juil.`) or long.
  - `RollingCalendar.tsx:401,427,435` — no auto-scroll, `editable` or `selectable` on touch; two-tap range selection at 234-244.
  - `RollingCalendar.tsx:118` — `max-sm` day header.
  - `src/features/festival/FestivalPanel.tsx:23,27` — `side` is `right` or `bottom`.
  - `src/features/scenes/SceneOverlay.tsx:51` — boost mode `touch` or `mouse` from `any-pointer: coarse`.
  - `SceneOverlay.tsx:314,356` — pointerType handling.
  - `src/features/festival/CardStage.tsx:157` — ignores `pointerType === 'touch'`.
  - `src/features/shell/CalendarApp.tsx:235,246,248,249,258` — `sm:` and `max-sm:` header wrap and button sizes.
  - `src/features/people/OutfitPicker.tsx:178-185` — full-screen on `max-sm`, dialog on `sm`.
  - `src/features/people/OutfitInvite.tsx:23,37-44` — 44 px icon-only chip on phone.
  - `src/features/people/PeopleScreen.tsx:169-178` — 44 px buttons on phone.
  - `src/features/calendar/FestivalBar.tsx:99,118,142` and `src/features/calendar/MonthLabel.tsx:12` — `max-sm` and `sm:` sizes.
  - `src/features/sync/CodeScreen.tsx:80` — `max-sm` padding.
  - `src/components/ui/dialog.tsx:62,108` and `src/components/ui/sheet.tsx:65` — `sm:` layout.
  - `src/index.css:236,247` — `(hover: hover) and (pointer: fine)` hover styles.
  - Scene layouts branch on the stage width class: `spin-jam/layout.ts:38`, `dance-circle/layout.ts:53`, `camp/layout.ts:77`, `games/layout.ts:49`. Phone stages are `narrow`.
  - Reduced-motion queries (`PageLoader`, `CardStage`, `OutfitPreview`) are not viewport branches.

### Gaps
- I did not read every body in f3-robust, f6-ambiance, f6-cast motion tests, f4-sync or f4-offline in full. Their OK status rests on titles plus targeted greps for layout calls (`boundingBox`, `scrollWidth`, `viewportSize`, `tap`).
- The 68 already-skipped count is my hand tally of skip lines against `--list` output. The list does not apply `test.skip`.
- I did not run any test.

### Searched
`playwright.config.ts`; `tests/e2e/*.spec.ts` (all in-scope specs: titles, skips, layout and touch greps, targeted reads); `src/` for `useMediaQuery`, `matchMedia`, `max-sm:`, `sm:`, `pointer: coarse`, `isMobile`; `npx playwright test --list`.

Confidence: medium. Counts are exact from the list. Classes rest on titles, greps and partial reads.

## B. Merges, overlaps, heavy tests

### Answer
The biggest wins are a handful of webgl specs where every test reloads the same seed. In `f6-scenes`, `f3-robust`, `f10-top-scene`, `f6-click`, `f3-scenes-input`, `f6-ambiance`, `f6-cast` and `f3-offline`, about 45 engine starts per project can go. That is roughly 3 to 4 minutes of worker time per project, before dividing by 6 workers. There are also 8 near-duplicate tests (lists 2 and 3 below). I have not run any of this, so the estimates come from reading the code.

### Findings

#### 1. MERGE (same setup, read-only or chainable). Saving is page loads per project; "×2" means the test runs on both projects.
- `tests/e2e/f6-scenes.spec.ts:146-312` — `calendarScenarios()` runs 7 tests, each with `openApp` (webgl, seedData). They all read markers, so merge them into one test, keeping "reload gives identical stages" (:271) last. The block runs at the project size and again at 1920 (:316). Saves about 6 + 6 on desktop and 6 on phone, so 18 loads.
- Add to that merged test, same seed: `:386` (reduced motion still), `:500` (phone decor-only; phone's Hellfest check is already at :196), `:160 %` (:467) and `:200 %` (:481), each of which only needs a different viewport. Saves about 3 more per project.
- `f6-scenes.spec.ts:520-531` — the "stored scene choice" loop does 7 loads of Hellfest, one per scene key. Seven festivals (one per key, on different weeks) in one document would do it. Saves 6 ×2 = 12.
- `f3-robust.spec.ts:142,171,233,250,271,299,575` — 7 tests with `openApp` + `showStagedWeek(HELLFEST_WEEK)` under reduced motion. Chain them in this order: still, a11y tree, hidden tab, context loss and restore, print, loader-never-seen. Put the engine-request listener (:271) and `watchLoader` (:575) in the same test as init scripts. Saves about 6 ×2.
- `f3-robust.spec.ts:333,349,363,385,406` — 5 motion-allowed tests with identical `openDriven` + `showHoveredWeek` + running. They chain as hidden tab, empty week, live reduced-motion toggle, rAF counts, then the slow-frames test last, because it fakes `performance.now`. Saves 4 ×2.
- `f3-robust.spec.ts:311-321` — the dark-theme test only reads `--background` but opens with webgl via `openApp`. Dropping webgl there saves 1 ×2 engine starts.
- `f10-top-scene.spec.ts:111,122,138,151,169,196,211,230,251` — phone only, 9 tests on `openCalendar(topData)`, motion allowed. Each starts with an explicit scroll or `scrollAndSettle`, so they chain. `:292` (hidden tab) and `:309` (slow frames, last) use `openData(topData)` and can join the chain. About 8 loads saved on phone.
- `f6-click.spec.ts:79,121,169,201,236` — 5 desktop tests, same `openStage([lea])`. Chain click Léa (reaction, bubble, scroll), then the miss click (form, bubble cleared). Saves about 4.
- `f6-click.spec.ts:309,340,352` — phone taps on `[lea]`. Merge into one test, saving 2.
- `f6-click.spec.ts:421,442` — both do `openStage` then `openCard`, on both projects. Merge them, saving 1 ×2.
- `f6-click.spec.ts:291-297` — the "heads before canvas" check could become the first lines of `openStage`. Saves 1 ×2.
- `f3-scenes-input.spec.ts:54,66,86,108,126,148` — 6 desktop tests on `openWithScenes(seedData)`. Mutating ones can be chained (click bar, drag empty days, stretch, move, then delete last). `:126` needs extra festivals added to the seed. Saves about 4. Phone `:170,:181` merge, saving 1.
- `f6-ambiance.spec.ts:44,60,87,105` — all desktop+phone, webgl, now = DATES[0] except the arrows test. Merge "follows avant", "switch updates", "localStorage unchanged" and the arrow keys. Saves about 3 ×2.
- `f6-ambiance.spec.ts:105,87` — these two only read `card-stage data-ambiance`. They may not need webgl at all (not checked).
- `f6-cast.spec.ts:98,111` — the "longFestival" tests use the same data except for 2 vs 3 attendees. Merge them, saving 1 ×2.
- `f6-cast.spec.ts:218,236` — both open `castData([three],[3])` and cancel or delete. Chaining them is possible but weakens one of the two scenarios (medium risk). Saves 1.
- `f3-offline.spec.ts:39,49` — both are webgl `seed` + `goto`. Read fonts inside the request-recording test. Saves 1 ×2.
- `f12-skin.spec.ts:30` + `f7-picker.spec.ts:299` — both are webgl, open the picker with `data-preview=webgl`. Put the arrow step and canvas ≤ 2 check into f12. Saves 1 ×2.
- `f3-card.spec.ts:92,141` — the card stage for swim vs automatic, same Hellfest load. Use two festivals in one document, plus merge into :92. Saves about 2 ×2.
- `f9-shirt-dot-legacy.spec.ts:49-62` — see list 2 (cast 'b' is redundant).
- Non-webgl, cheaper per load:
  - `f3-identity.spec.ts:144-149,201-209` — 7 loads of the same seed, merge to 1 (plus the 1920 block at :333, 1).
  - `us3-card.spec.ts:24,71,82` — 3 reads of the same seed; merge to 1.
  - `f7-picker.spec.ts:195,237` — phone measurements; merge to 1.
  - `f2-edit-drag.spec.ts:358,368` and `:408,427` — merge each pair.
  - `polish.spec.ts:39,57` — phone only; merge to 1.
  - `f7-invite.spec.ts:105,123` — phone width checks (the :123 test is a parameter loop).

#### 2. OVERLAP
- `f3-motion.spec.ts:162-180` vs `f6-cast.spec.ts:155-178` — both do "Je viens" → `walking=in` → +1 character → gone after `fastForward(2100)`. The f6-cast version also checks walk-out. Drop f3-motion :162. Saves 1 webgl load ×2. The f3-motion header says it is the 003-to-006 walk-in; confirm that no FR is cited only there.
- `f3-robust.spec.ts:193` is a subset of `:204`. Same setup, both assert paused; :204 also checks pixels. Drop :193, saving 1 ×2.
- `f3-robust.spec.ts:441` (phone mandala still) duplicates `:142`. `:142` is not project-skipped and asserts the same `runningMandalaAnimations`. Drop :441, saving 1 phone load.
- `f9-shirt-dot-legacy.spec.ts:49-62` — cast 'b' and cast 'a' assert the same dot colours (the expectations depend only on `shirtOf(i)`, never on the item). Drop 'b'. 'a' is largely covered by "each migration row" (:65), which also checks look keys. Saves 1 to 2 ×2.
- `f7-outfit-scenes.spec.ts:64,78,90` vs `f9-shirt-dot.spec.ts:242,269,353`:
  - Same flows: save on all stages, second save replaces first, two friends with the same colour told apart by name.
  - f9 asserts more (dots, People line, identity dot).
  - Drop :64 and :78 from f7. Keep :90 only if SC-006 isn't also cited in f9. Saves up to 3 ×2.
  - Keep f7 :111 (colour change via the People screen).
- `f6-scenes.spec.ts:325` (ambiance follows today) vs `f6-ambiance.spec.ts:44` (follows the dates). Partial overlap. :325's unique part is the cast on today's segment, so merge them rather than drop.
- `f3-scenes-input.spec.ts:86,108` vs `f6-scenes.spec.ts:404,433` — drag and stretch with the stage following. f6 checks more on the stage. `f3-scenes-input.spec.ts:86` could go; :108 checks "only start or end changes" and `f2-edit-drag.spec.ts:109` already checks that without webgl.
- `f6-click.spec.ts:121,135` vs `f3-scenes-input.spec.ts:66` — "drag/click on a free stage spot behaves as before". Partial overlap; keep f6-click.
- `f6-scenes.spec.ts:520-531` (scene key on the stage) vs `tests/unit/scene-pick.test.ts:132` ("the stored scene wins over the pick") — keep one e2e load for the marker, not 7.
- `f6-ambiance.spec.ts:44` vs `tests/unit/ambiance.test.ts:8-25` — the date logic is unit-covered. The e2e adds marker and card wiring only.

#### 3. HEAVY
- `f10-top-scene.spec.ts:320` — `runFor(4000)` with a fake `performance.now` (slow-frames governor, ~250 frames). It repeats `f3-robust.spec.ts:423-425` (`runFor(1000)` then `runFor(3000)`), except for the phone boost marker. Keep one of them as the only governor test, or shrink both.
- `f10-top-scene.spec.ts:179-182` — 8 scroll steps with `runFor(100)` each, then `runFor(1000)`. `:125-131` scrolls 5 offsets with `runFor(400)` and a `driveUntil` each. `:357-376` repeats a scroll+hover loop at 2 sizes. `:340` has `runFor(1000)`.
- `f6-scenes.spec.ts:285-299` — scrolls 5 weeks, each with `scenesReady` + `stageProblems`. Also `:460-463` (3 weeks, 2×). Both run at every `calendarScenarios` size.
- `f6-scenes.spec.ts:413,440` — 10-step drags. `f6-cast.spec.ts:168-261` — 7 `fastForward(2100)` calls plus `runFor(100)`; cheap, but each follows a `driveUntil` of up to 50×100 ms.
- `f9-shirt-dot.spec.ts:276` — 37 sequential clicks (more than one lap of 22 choices). 20 or fewer would still test the wrap.
- Non-webgl `runFor(30_000)`: `f4-offline.spec.ts:302`, `f4-sync.spec.ts:100`, `f4-sync.spec.ts:204/287` (`fastForward(60_000)`). Cheap without the engine.
- `f2-edit-drag.spec.ts:379-398` and `us2-add.spec.ts:172-193` — auto-scroll drags held at the bottom edge. Related, but one is a move and the other a range selection; keep both.

### Inferred
- Savings assume `driveUntil`, `scenesReady` and `goto` dominate each test. Not measured; no timing data was read.
- Chaining may need small order fixes (`scrollToWeek` resets, `Escape` to close cards).

### Gaps
- Not read in detail: `f4-*`, `f7-sync`, `f7-identity`, `f7-invite`, `us1-6`, `a11y`, `f2-fullpage` (titles and setup only). Per-test FR/SC mapping was not cross-checked against specs/, so confirm before removing any single-FR test.
- webgl-needed status of `f6-ambiance` tests not verified.

### Searched
`tests/e2e/*.spec.ts` (excluding @screenshots, @perf, @bench, @scenes, @gallery, @pwa specs), `tests/support/outfit-casts.ts`, titles in `tests/unit/` for overlap; grep for `runFor`, `fastForward`, `steps`, loops, `seed(`.

Confidence: medium — setups and assertions were read; no timings or FR/SC mapping verified.

## C. Measurements

2026-12-15, worktree `017-faster-tests` at origin/main 12fa626 (code of the baseline c6ba606 plus PWA update), this laptop, 20 cores. Raw e2e rows of the 6-worker baseline: `baseline-e2e.json`.

### Unit tests (`npx vitest run`)

Wall time 55.7 s (653 s user, 1261 % CPU), 100 files, 2292 tests: 2289 passed, 3 failed. The 3 failures are all `tests/unit/app.test.tsx` with `Test timed out in 5000ms` (header shows the title and the main controls; read-only message cannot be dismissed; sync gate goes straight to the calendar). Another session was loading the machine (load 16 right after the run), so they are load timeouts, not logic failures; no change was made to them.

Slowest files (ms, `endTime - startTime`, parallel so inflated by contention):

| # | File | ms |
|---|---|---|
| 1 | scenes/ambiances.test.ts | 49524 |
| 2 | scenes/camp.test.ts | 28436 |
| 3 | scenes/living-festival.test.ts | 26207 |
| 4 | app.test.tsx | 26099 |
| 5 | scenes/games.test.ts | 24010 |
| 6 | scenes/parade-outfits.test.ts | 20360 |
| 7 | scenes/parade.test.ts | 19189 |
| 8 | scenes/games-outfits.test.ts | 18374 |
| 9 | outfit-picker.test.tsx | 16835 |
| 10 | scenes/swim.test.ts | 16179 |
| 11 | scenes/dance-circle.test.ts | 15316 |
| 12 | scenes/spin-jam-outfits.test.ts | 13176 |
| 13 | scenes/spin-jam.test.ts | 12121 |
| 14 | scenes/spin-jam-changes.test.ts | 10937 |
| 15 | scenes/living-festival-outfits.test.ts | 10792 |

Unit tests are about 1 min against 11 min of e2e: not worth trimming here.

`app.test.tsx` (T7): every `App` render mounted the real ~105-week grid in jsdom (735 day cells, ~6 000 nodes, 0.3–0.7 s a render on an idle machine; 3.3 s of test time for the file's 7 tests), so the load slowdown pushed three over 5 s. Those tests check the shell around the grid (header, alerts, read-only, sync gate) and every e2e test mounts the grid, so the file now mocks `RollingCalendar` with a section carrying the same `data-testid="calendar"`: 0.45 s of test time (file 2 s wall), no timeout raised. Full unit run after: 100 files, 2292 passed, 48 s.

### E2E worker counts

Command: `FFT_DEV_PORT=5183 npx playwright test --grep-invert "@screenshots|@perf|@bench|@scenes|@gallery|@pwa" --reporter=dot --workers=N`. 102 tests skipped in every run (same selection).

| Workers | Wall | Passed | Failed | Notes |
|---|---|---|---|---|
| 6 (baseline, c6ba606) | 11.2 min | 573 | 0 real (7 trace ENOENT from a second run, 2 known `f2-participants:46` flake) | run of the plan header |
| 8 | 16.7 min | 524 | 62 | load before start 1.9; during the run another session (armtek tests, a Flutter language server, an rsync) and the T8 agent's vite on 5187 pushed load to 16-21; 6 timeout messages |
| 10 | 16.3 min | 374 | 212 | load before start 2.9, median 36 and max 58 during the run (samples every 15 s); 52 timeout messages |

Reading: the machine is not idle during these runs (shared with other sessions, so load before start was 1.9 and 2.9, not below 2 for the 10-worker run, and it rose well above the 20 cores). Even so, 10 workers alone saturate it (SwiftShader draws are CPU-bound: 50 min user + 15 min sys), and failures are timeouts, which is what an overloaded run looks like. Neither 8 nor 10 is faster than the 6-worker baseline, and both fail.

Call: keep the local default at 6 workers (not raised). The failures at 8 and 10 are timeouts under saturation and were not investigated test by test.

### Phone project after `@phone` (T2)

`npx playwright test --list --project=phone --grep-invert "@screenshots|@perf|@bench|@scenes|@gallery|@pwa"`: 344 tests listed before, 87 after (24 files). The 87 are research A's PHONE-NEEDED and UNSURE tests, the desktop-skipping blocks, and the 14 tests of `f9-shirt-dot-scenes` (left out of A because its header mentions `@scenes` in a comment; its SC-003 names the phone row). Phone run of the 87 with `--workers=4`: 87 passed in 3.3 min. Tagged suites (screenshots, scenes, perf, pwa, bench, gallery) keep the same phone lists.

### CI

GitHub CI (4 shards) already took 5.8-8.7 min per shard on the untrimmed suite.

## Removed tests

| Spec:line (d50e3bd) | Title | Covered by | Why |
|---|---|---|---|
| `f3-robust.spec.ts:193` | a week without festival pauses the still scenes | `f3-robust` « a week without festival shows no leftover scene » (`:204` on d50e3bd) | Same setup (`openApp`, Hellfest week, scroll to `2028-03-06`); `:204` asserts the same `data-scene-state="paused"` and waits for `data-scenes-ready="true"` (`scenesReady`), then also checks the pixels. No FR/SC cited only there (the file header cites FR-023 to FR-027, SC-010 for the whole spec). Lane B, T4. |
| `f3-scenes-input.spec.ts:86` | dragging a bar one week moves the festival and its stage | `f6-scenes` « a moved festival keeps its scene and its stage follows the new days » (`:406` on d50e3bd) | Same gesture over a scene (bar dragged, toast, stage follows the new first cell); f6-scenes checks more on the stage (hidden during the drag, same scene and cast). `barDays` / stored dates after a move are `f2-edit-drag`. No FR/SC cited only there. Lane C, T5. |
| `f7-outfit-scenes.spec.ts:64` | a save shows on every stage of that person within 1 s, without reload | `f9-shirt-dot` « every dot and every data-outfits follow within 1 s, without reload » (`:242`) | Same flow: picker save, both festivals' look keys within 1 s, the other person untouched, `__kept` (no reload). The picker saves the whole outfit through one `setOutfit`, so a shirt save and an item save take the same path; a look key carrying an item is read by `f6-cast` « data-outfits ». FR-008 / SC-003 (007) stay cited by the file header and its other tests. Lane C, T5. |
| `f7-outfit-scenes.spec.ts:78` | a second save replaces the first on all stages | `f9-shirt-dot` « a second save replaces the first on the dots and the stages » (`:269`) | Same robustness check (two saves in a row, never back to the older look), f9 also checks the dots. Lane C, T5. |
| `f9-shirt-dot-legacy.spec.ts:49` (cast `b`) | legacy cast b: read as colours, nothing rewritten | the same loop's cast `a` (now one test) and « each migration row is read as the table says » (`:65`) | The expected dots depend only on `shirtOf(i)`, never on the item: cast b asserts the same colours as cast a. Lane C, T5. |

Kept, against the brief (controller decision): `f3-robust:441` (phone mandala still: its desktop twin does not run on phone since T2) and `f3-motion:162` (the only phone walk-in check since f6-cast's walk tests went desktop-only).

## D. Lane B times

Touched specs only, `--workers=3`, shared dev server on 5183, other lanes running (load average 18 to 30, then up to 75 during the repeat run): ratios are meaningful, absolute times are not. Sum of test durations in s (beforeAll time is counted in the first test of a serial describe).

| Spec | Project | Baseline c6ba606 (6 workers, alone) | d50e3bd (before T4) | After T4 |
|---|---|---|---|---|
| f3-robust | desktop | 159.4 | 363.4 | 175.9 |
| f3-robust | phone | 190.2 | 31.3 | 29.0 |
| f3-card | desktop | 26.4 | 73.3 | 45.5 |
| f3-card | phone | 39.8 | 16.8 | 17.7 |
| f3-offline | desktop | 7.6 | 20.8 | 13.0 |
| f3-offline | phone | 15.3 | 0 (T2) | 0 |
| Wall, 3 specs | both | | 177 s | 111 s |

Engine starts saved per `npm run e2e` (desktop): f3-robust 10 (6 reduced motion to 1, 5 motion allowed to 1, `:193` removed; dark theme opens without WebGL), f3-card 2 (3 loads to 1), f3-offline 1.

## D. Lane A times

Lane A (T3) removed no test: every check of `f6-scenes` and `f6-ambiance` is kept (expect count 66 → 66 and 32 → 34).
Touched specs only, `--workers=3`, shared dev server on 5183, other runs on the machine (load average about 25 for d50e3bd, about 11 for the after run): ratios are rough, absolute times are not meaningful. Sum of test durations in s, per run (beforeAll time is counted in the first test of a serial describe).

| Spec | Project | Baseline c6ba606 (6 workers, alone) | d50e3bd (before T3) | After T3 |
|---|---|---|---|---|
| f6-scenes | desktop | 250.0 | 553.5 | 116.4 |
| f6-scenes | phone | 110.8 | 92.6 | 22.7 |
| f6-ambiance | desktop | 116.5 | 158.9 | 73.6 |
| f6-ambiance | phone | 90.3 | 0 (T2) | 0 |
| Wall, 2 specs | both | | 287 s (1 run) | 165 s (2 runs, `--repeat-each=2`) |

Page loads saved per `npm run e2e`: f6-scenes desktop 21 (1280×800 block with reduced motion, 160 % and 200 % zoom: 10 to 1; 1920×1080 block: 7 to 1; stored scene choice: 7 to 1), phone 5 (6 to 1); f6-ambiance desktop 5 new pages (6 to 1, reached by 2 reloads for the other dates). Kept apart: `f6-scenes` "ambiance and cast segment follow today" (folding it into f6-ambiance needs its own date, so it would save no load), drag and stretch, motion allowed, 2× screen.

## D. Lane C times

Lane C (T5) touched `f6-click`, `f3-scenes-input`, `f6-cast`, `f10-top-scene`, `f9-shirt-dot`, `f9-shirt-dot-scenes`, `f9-shirt-dot-legacy`, `f7-outfit-scenes`; `f4-sync` and `f4-offline` are unchanged (see below). The machine ran another session's repeat runs the whole time (load average 20 to 90 on 20 cores, page loads past the 5 s `toBeAttached` failing in every spec, untouched tests included): the sums below are indicative only. "Before" is d50e3bd, 3 workers, one run; "after" is the mean of `--repeat-each=2` at 2 workers; skipped and serial-skipped tests are not counted.

| Spec | Project | Baseline c6ba606 (6 workers) | d50e3bd (before T5) | After T5 |
|---|---|---|---|---|
| f6-click | desktop | 137 | 233 | 104 |
| f6-click | phone | 63 | 98 | 48 |
| f3-scenes-input | desktop | 70 | 69 | 35 (one failed run) |
| f3-scenes-input | phone | 19 | 32 | load failure in `beforeAll` |
| f6-cast | desktop | 66 | 147 | 98 |
| f6-cast | phone | 68 | 34 | 30 |
| f10-top-scene | desktop | 27 | 47 | 64 (untouched tests, load) |
| f10-top-scene | phone | 127 | 213 | 76 |
| f9-shirt-dot | desktop | 94 | 183 | 193 (load) |
| f9-shirt-dot | phone | 81 | 45 | 32 |
| f9-shirt-dot-scenes | desktop | 141 | 235 | 283 (load, 2 timeouts) |
| f9-shirt-dot-scenes | phone | 130 | 289 | 237 |
| f9-shirt-dot-legacy | desktop | 15 | 18 | 25 (load) |
| f7-outfit-scenes | desktop | 32 | 53 | 36 |

Page loads saved per `npm run e2e`: f6-click desktop 4 (5 to 1) and 1 (`:291` folded into `openStage`), phone 2 (3 to 1), card 1 per project; f3-scenes-input desktop 5 (6 to 1, `:86` removed), phone 1; f6-cast 1 per project; f10-top-scene phone 10 (11 to 1); f9-shirt-dot-legacy 1; f7-outfit-scenes 2.

`f9-shirt-dot-scenes` trace (camp, desktop, `--trace on`): load and first draw about 8 s, then most of the rest was one `toHaveCSS` round trip per dot (9 dots × 4 stages in the sweep, 21 + the bar's in the 21-colour test), 120 to 180 ms each because the page's main thread is busy with the software-GL scenes; card open 3 to 4 s, each ambiance switch about 2 s. Cut: each stage's dots are read in one `evaluateAll` (name → computed colour), polled until equal to the same expected colours. Same session, same scene: 26.7 s + 19.0 s before, 9.7 s + 6.8 s after (the load average also fell, from about 40 to 25). Tried and dropped: one page per scene for both tests (the two casts at two festivals of one document): the 30 extra characters slowed every step and saved nothing (45.7 s → 45.5 s per scene).

`f9-shirt-dot:276`: 37 presses → 23 (one lap of 22 plus one, landing on Moutarde instead of Bleu ciel).

### f4-sync and f4-offline: where the time goes (T5 step 4)

Traces (`--trace on`, desktop): the « Qui vient » test (« … give the same dots on B ») took 17.6 s at load average 30, of which device A's cold load was 4.8 s (`goto` 1.3 s, then 3.5 s until `sync-status`) and device B's 5.6 s; the clicks and sync cycles after are under 1 s each, and every 2 s debounce or 30 s interval is a page-clock jump, not a real wait. A cold dev-server load fetches about 120 to 170 modules per page, in a new context with no HTTP cache. Two cuts were tried and reverted:
- `mockSupabase` with a RegExp instead of a function (a function predicate makes Playwright intercept every request and `continue` the origin's ones from Node: 236 round trips per two-device test). Four alternating A/B pairs at one worker showed no difference beyond the noise (e.g. 8.1 s vs 7.1 s, 7.2 s vs 11.8 s), so `supabase-mock.ts` is unchanged.
- Opening both devices at once (`Promise.all`): under load, 7 of 9 `f4-sync` tests then missed the 5 s `sync-status` wait.

The cost is inherent: one or two cold page loads of the dev build per test (one per device context, as two contexts are needed to keep two `localStorage`s). Both specs are left as they are. A production build for e2e (`E2E_PREVIEW=1`) would load faster; that is a CI choice, not a spec change.

## E. Final gate (Task 7b)

HEAD fe12b91, dev server on port 5183. The machine was NOT quiet: load average 15 to 21 during every run (other worktrees and an unrelated browser app), against a baseline taken at low load. Treat the e2e timings and the failures below as load-contaminated, not as a clean measurement.

### Unit and types
- `npm run typecheck`: pass, 2.1 s. `npm run test`: pass, 100 files / 2292 tests, 49 s wall.

### Full e2e (6 workers, without @screenshots @perf @bench @scenes @gallery @pwa)
| | Baseline | Run A | Run B |
|---|---|---|---|
| Wall | 11.2 min | 10.6 min (638.8 s) | 11.9 min (712.8 s) |
| Test time (sum of durations) | 66 min (3963 s) | 60.5 min (3629 s) | 65.8 min (3947 s) |
| Desktop / phone test time | 36 / 30 min | 47 / 13.5 min | 53 / 12.8 min |
| Passed / failed / skipped | 573 / 9 / 102 | 376 / 7 / 34 | 362 / 19 / 36 (2 did not run) |

Green twice: NOT met. Both runs had failures; the failing set differs between runs (load-dependent), only f3-robust.spec.ts:311 (phone) fails in both.
Phone time dropped from 30 to about 13 min because phone-redundant tests were removed from the phone project; desktop grew because of load and the tests that moved.

Run A failures (all phone; first error line is `expect(locator).toBeVisible()/toBeAttached() failed`):
- f2-fullpage.spec.ts:71, :99 (`[data-date="2027-06-01"]` not visible)
- f3-identity.spec.ts:205 (`festival-bar f-hellfest`), :275
- f3-robust.spec.ts:311, :473 (toBeAttached)
- f6-cast.spec.ts:74 (toBeAttached)

Run B failures:
- phone: f2-fullpage:82, f3-identity:205, f3-robust:311, polish:39, polish:57 (toHaveText), shell:4, us1-scroll:44
- desktop: f3-identity:275, f3-motion:256 (30 s timeout), f3-robust:294, :311, :329, :535 (30 s timeout), f3-scenes-input:109, f4-code-changed:80, :112, f4-code-screen:141, :232, f6-scenes:429 (toEqual)
- No flaky (retry-passed) tests in either run.

### Screenshots
- `--grep @screenshots --list`: branch 220 (desktop 110 / phone 110), origin/main 220 (110 / 110); the lists are identical (no difference).
- `npm run screenshots`: 607.9 s, exit 1: 178 passed, 12 skipped, remaining 30 failed or did not run (the failure count line was cut off by my output tail; not re-run). 376 PNG files in test-results/screenshots/ (more than 220 because several tests write more than one PNG).

### Per-file seconds, before (baseline-e2e.json) vs after (run A)
| File | Base desktop | Base phone | Base total | After desktop | After phone | After total |
|---|---|---|---|---|---|---|
| a11y.spec.ts | 19 | 30 | 49 | 39 | 0 | 39 |
| cross-tab.spec.ts | 16 | 28 | 44 | 37 | 0 | 37 |
| f10-top-scene.spec.ts | 26 | 126 | 152 | 53 | 58 | 111 |
| f12-skin.spec.ts | 8 | 25 | 33 | 18 | 15 | 33 |
| f2-edit-drag.spec.ts | 95 | 10 | 105 | 203 | 16 | 219 |
| f2-fullpage.spec.ts | 25 | 26 | 51 | 53 | 33 | 86 |
| f2-participants.spec.ts | 31 | 48 | 79 | 82 | 0 | 82 |
| f3-card.spec.ts | 26 | 39 | 65 | 34 | 13 | 47 |
| f3-identity.spec.ts | 48 | 50 | 98 | 94 | 23 | 117 |
| f3-motion.spec.ts | 41 | 58 | 99 | 81 | 36 | 117 |
| f3-offline.spec.ts | 7 | 15 | 22 | 11 | 0 | 11 |
| f3-robust.spec.ts | 159 | 190 | 349 | 125 | 24 | 149 |
| f3-scenes-input.spec.ts | 70 | 18 | 88 | 31 | 9 | 40 |
| f3-webgl-smoke.spec.ts | 0 | 0 | 0 | 0 | 0 | 0 |
| f4-code-changed.spec.ts | 19 | 18 | 37 | 29 | 0 | 29 |
| f4-code-screen.spec.ts | 27 | 30 | 57 | 47 | 4 | 51 |
| f4-local-only.spec.ts | 15 | 15 | 30 | 21 | 0 | 21 |
| f4-offline.spec.ts | 121 | 82 | 203 | 115 | 22 | 137 |
| f4-sync.spec.ts | 134 | 86 | 220 | 144 | 0 | 144 |
| f6-ambiance.spec.ts | 116 | 90 | 206 | 121 | 0 | 121 |
| f6-cast.spec.ts | 66 | 67 | 133 | 94 | 22 | 116 |
| f6-click.spec.ts | 136 | 63 | 199 | 101 | 39 | 140 |
| f6-scene-choice.spec.ts | 25 | 20 | 45 | 39 | 0 | 39 |
| f6-scenes.spec.ts | 250 | 110 | 360 | 203 | 36 | 239 |
| f7-identity.spec.ts | 24 | 24 | 48 | 45 | 0 | 45 |
| f7-invite.spec.ts | 33 | 32 | 65 | 64 | 0 | 64 |
| f7-outfit-scenes.spec.ts | 31 | 27 | 58 | 35 | 0 | 35 |
| f7-picker.spec.ts | 51 | 48 | 99 | 98 | 49 | 147 |
| f7-sync.spec.ts | 27 | 21 | 48 | 43 | 0 | 43 |
| f9-shirt-dot-legacy.spec.ts | 15 | 13 | 28 | 17 | 0 | 17 |
| f9-shirt-dot-scenes.spec.ts | 141 | 130 | 271 | 196 | 248 | 444 |
| f9-shirt-dot.spec.ts | 93 | 81 | 174 | 150 | 35 | 185 |
| polish.spec.ts | 17 | 23 | 40 | 36 | 29 | 65 |
| seed-clock.spec.ts | 0 | 0 | 0 | 9 | 9 | 18 |
| shell.spec.ts | 14 | 10 | 24 | 23 | 13 | 36 |
| us1-scroll.spec.ts | 21 | 12 | 33 | 26 | 6 | 32 |
| us2-add.spec.ts | 59 | 31 | 90 | 82 | 23 | 105 |
| us3-card.spec.ts | 32 | 24 | 56 | 53 | 15 | 68 |
| us4-attendance.spec.ts | 25 | 17 | 42 | 38 | 6 | 44 |
| us5-people.spec.ts | 43 | 32 | 75 | 66 | 15 | 81 |
| us6-edit-delete.spec.ts | 30 | 20 | 50 | 48 | 0 | 48 |

### Clean gate: CI run 49778968376 (fix wave, HEAD dcfb3dc)

The laptop was shared during Task 7b, so CI on isolated runners is the clean measure (final review I3). Run <https://github.com/vaTheo/festival-friend-tracker/actions/runs/49778968376>: every job green on the first try, no re-run.

| Job | First CI run 49513799291 (21a852c, untrimmed suite) | Run 49778968376 (dcfb3dc) |
|---|---|---|
| e2e shard 1 | 8m40 (failed) | 2m57 |
| e2e shard 2 | 5m46 | 5m10 |
| e2e shard 3 | 7m19 (failed) | 4m18 |
| e2e shard 4 | 6m19 | 4m45 |
| check | 1m30 | 1m36 |
| build | 18 s | 18 s |
| e2e-report | 17 s | 21 s |
| Whole run (first start to last end) | 9m01 | 5m39 |

Merged report: 421 tests, 385 passed (desktop 296, phone 89), 36 skipped, 0 failed, **0 flaky**. `f3-robust:311` (phone), which failed in both Task 7b local runs, passed on its first try. Sum of test durations: 1634 s (desktop 1255, phone 379), on 2 workers per shard.

The first run also carried failed tests and their retries (f2-participants, fixed in Task 8), so part of its 8m40 is retries. Shard 1 is now the lightest (2m57 against 5m10): Playwright splits by test order, not by time; balanced enough, the slowest shard is well under the 10 min target.

Per-file seconds on CI (sum of test durations, desktop / phone / total), for the re-measure the review asked about `f9-shirt-dot-scenes` (M7): 80 / 95 / 175. The 444 s of Task 7b run A was load: on CI the file is under the laptop baseline (271 s, not the same machine, so a direction, not a ratio). Other heavy files: f6-scenes 92 / 19 / 111, f6-click 67 / 20 / 87, f4-sync 85 / 0 / 85, f4-offline 68 / 10 / 78, f9-shirt-dot 60 / 16 / 76, f3-robust 56 / 16 / 73, f2-edit-drag 65 / 8 / 72.

Flaky list: empty. Backlog: nothing to add from this run; `f3-robust:311` (phone) stays noted from the Task 7b load runs only.

### Screenshot run (2026-12-16)

- `--grep @screenshots`, 6 workers, idle laptop at start: 188 passed, 20 failed, 12 skipped in 9.9 min (load rose to 13).
- The 20 failed (scene ambiances, outfit picker, toast, identity picker): all passed on `--last-failed --workers=2` in 3.3 min.
- Conclusion: screenshot failures at 6 workers are load timeouts; same pattern as main (30 failed under load).
