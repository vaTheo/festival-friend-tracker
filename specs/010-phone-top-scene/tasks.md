---
description: "Task list for feature 010 phone top scene runs smooth"
---

# Tasks: Phone top scene runs smooth

**Input**: design documents in `specs/010-phone-top-scene/` (spec.md, plan.md, research.md, data-model.md, contracts/ui.md, quickstart.md)
**Prerequisites**: feature 009 merged (main at `ed344c8` or later); branch `010-phone-top-scene` with the spec and plan commits.
**Tests**: tests first for every behaviour (project rule, `tests/AGENTS.md`): write the failing test, see it fail for the expected reason, then implement. Existing desktop scene tests are never edited to pass (SC-003).
**Model tags**: `{opus}` for the engine, the picker function, the overlay wiring and the final whole-branch review; `{sonnet}` for simple, fully specified work, docs, the benchmark and every review. Each batch closes with a `{sonnet}` review; an `{opus}` agent fixes what it finds.

## Format: `[ID] [P?] [Story] {model} Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 the scene I look at is smooth, US2 nothing changes where it was already fine, US3 battery stays reasonable (spec.md)
- Rules for every task: work in `/home/tvincent/code/festival-friend-tracker-010`; distinct `FFT_DEV_PORT` / `FFT_PREVIEW_PORT` per parallel agent (5183/4183 and up); Playwright with `--workers=2`; never open a visible browser window; stage explicit paths only; tick the task in this file in the same commit.

---

## Phase 1: Setup

- [x] T190 {sonnet} Baseline in Notes below: `npm run typecheck`, `npm run test`, `npm run e2e -- --workers=2` (counts, failures, duration). Time the phone scene specs before any change: `npx playwright test tests/e2e/f6-click.spec.ts tests/e2e/f6-cast.spec.ts tests/e2e/f3-motion.spec.ts --project=phone --reporter=list` (research R13). Record whether `(any-pointer: coarse)` matches on the phone project and not on desktop (one `page.evaluate` in a scratch run, not committed). If it does not match on phone, or matches on desktop, stop and report to the lead before T195: the "at load" and "mouse only" checks depend on it.

---

## Phase 2: Foundational — picker, engine, layout bottom (plan steps 1-3, blocks every story)

**Purpose**: the pure rule "which stage", the engine fixes for a long-lived focus, and the bottom edge; unit tests only.

- [x] T191 [P] {opus} Picker (FR-001, FR-002, FR-009, research R3, R4): tests first in `tests/unit/stage-layout.test.ts` — three whole stages, the topmost wins; same top, the leftmost wins; top stage 2 px under the header, the next wins; 0.5 px over an edge still counts, 2 px does not; a stage cut by the bottom is not a candidate; a stage taller than the band never wins; covered by a bottom box and by a right box (a box that only touches the covered edge still counts); two segments of one festival, only the whole one wins; empty list and no candidate give null. Then export `Box`, add `ViewBand`, `ENTER_SLACK = 1` and `pickBoostedStage` to `src/domain/stage-layout.ts`, with a one-line comment on the tie-break.
- [x] T192 [P] {opus} OWNER D95: apply the `step()` fix for everyone; run the existing hover unit tests and, in T199, the full desktop e2e; if anything breaks, switch to the touch-only option of research R2 and say so in Notes. Engine (FR-003, FR-006, FR-008, research R1, R2, R9, R10): tests first in `tests/unit/scene-engine-loop.test.ts`, new `describe('touch focus (010)')` reusing `twoStages()`, `runTo`, `onBeat`, `fake.draws` — focus wakes to 30 within 0.3 s, the other stays on the 12 beat; focus A to B eases A down within 0.5 s and B up within 0.3 s, then one stage on the 30 beat; focus set before its stage exists wakes when `setStages` brings it (gap A, red today); a focused empty stage that gains a friend wakes (gap A, red today); reduced motion clears, and the focus wakes again when it ends (gap A, red today); the focus's farewell ends and the canvas period goes back to 1000/12 (gap B, red today); governor level 2 and a hidden page: no frame; a focus whose box is off the canvas is never drawn ("off canvas"); `smooth` mark true only on the moving focus in `running`. Then in `src/features/scenes/engine/scene-engine.ts`: `step()` arms the focus with a mix at 0 while it moves and eases it down when it stops; `StageMarks.smooth` in `reportMarks`; the `HoverEngine.hover` comment says "mouse hover or touch focus". Run the existing hover tests (`scene-engine-loop.test.ts:416-521`) and `tests/unit/card-engine.test.ts`: green unchanged.
- [x] T193 [P] {sonnet} Layout bottom (FR-001, research R3): tests first in `tests/unit/use-stages-layout.test.ts` — `viewBottom` equals the scroller height; a height-only change publishes a new layout. Then `measureGrid` in `src/features/scenes/measure.ts` returns the scroller height it already reads; `StagesLayout.viewBottom` in `src/features/scenes/useStages.ts`; `sameLayout` compares it.
- [x] T194 {sonnet} Review T191-T193 against FR-001..FR-003, FR-006, FR-008, data-model.md invariants 1, 4, 6, 7 and research R1-R4; check each new test was red first for the expected reason (commit order or a mutation); typecheck and unit gates.

**Checkpoint**: the rule and the engine are ready; nothing is wired, so the app behaves as before.

---

## Phase 3: User Story 1 — the scene I look at is smooth (plan step 4, P1)

**Goal**: on a touch screen, the topmost fully visible stage runs smooth after the scroll settles.
**Independent Test**: quickstart rows FR-001, FR-002, FR-004, FR-007, FR-008, FR-009.

- [x] T195 [US1] {sonnet} e2e first: `SceneStageMarker` gains `boosted` and `smooth` in `tests/e2e/helpers.ts`; new `tests/e2e/f10-top-scene.spec.ts` with its own data (quickstart section 2), an oracle from the marker boxes, header bottom and scroller bottom, and a `test.skip` per project. Phone, `reducedMotion: 'no-preference'`: "at load" (first assertion `data-boost-mode="touch"`), "scroll positions", "nothing whole", "settle" (unchanged at 200 ms, moved at 400 ms), "flick" (MutationObserver count of `data-boosted` and `data-smooth`), "rotate", "taps", "card open", "mouse wins". All red for the expected reason (no attribute yet). They land in the T196 commit, so the app is never red between commits.
- [x] T196 [US1] {opus} Overlay wiring (FR-001..FR-005, FR-007, FR-008, FR-009, research R1, R5, R7, R8, R9): in `src/features/scenes/SceneOverlay.tsx` — input mode ref from `(any-pointer: coarse)` and the first touch or pen `pointerdown`; `BOOST_SETTLE_MS = 300` and one `schedulePick()` called from `onLayout`, the dialog watcher and the mode switch, returning at once in mouse mode (no timer, no dialog read on a mouse-only desktop); `pick()` with `pickBoostedStage`, the `[role=dialog]` box in scroller coordinates as `covered` (several open: the box bounding them all); one `MutationObserver` on `document.body` (`childList` only), disconnected on unmount; one `applyRate()` = `mouseKey ?? (mode === 'touch' ? boostedKey : null)` used by `resolveHover`, `pick()` and the engine-creation effect; `data-boost-mode` on the root; `boosted` and `smooth` in the marker props and `sameMarker`, rendered as `data-boosted` and `data-smooth`. Short comments on the invariants (one focus key; no pick in a scroll frame). T195 green on phone and desktop; then full e2e.
- [x] T197 {sonnet} Review T195-T196 (US1, FR-001..FR-005, FR-007..FR-009, SC-001, SC-002, contracts/ui.md): timers and the observer cleaned up on unmount; no layout read in the scroll path; no pick before the settle. Gates incl. full e2e. Time the phone scene specs again with the T190 command and record both times in Notes; flag any test over about 15 s.

---

## Phase 4: User Story 2 — nothing changes where it was already fine (plan step 5, P1)

**Goal**: mouse devices unchanged; reduced motion, still, pausing, empty stages and the governor keep priority.
**Independent Test**: quickstart rows FR-005, FR-006, SC-003, SC-004.

- [x] T198 [US2] {sonnet} e2e priorities in `tests/e2e/f10-top-scene.spec.ts`: phone reduced motion (project default): state `still`, no `data-smooth`; phone "hidden": move `setTabHidden` (`tests/e2e/f3-robust.spec.ts:82`) and `rafCallsOver500ms` (`:121`) to `tests/e2e/helpers.ts` and reuse them, state `paused` and 0 rAF calls while hidden; the reduced-motion test also asserts 0 rAF calls (SC-004); phone "slow frames" (method of `f3-robust.spec.ts:430-450`): detail 2, state `still`, no `data-smooth`; phone "empty on top": the empty festival has `data-boosted` and no `data-smooth`, and no other stage has either; desktop "mouse only" at 1280 × 800 and at 640 × 400: `data-boost-mode="mouse"`, no `data-boosted` after scroll and settle, `hoverStage` gives `data-smooth` on that stage only, and the pointer away gives none. Each test written red first where the behaviour is new (mutation of `applyRate` if already green).
- [x] T199 [US2] {sonnet} SC-003 and existing phone specs: full `npm run e2e -- --project=desktop --workers=2` with no test changed, plus the existing hover unit tests (`scene-engine-loop.test.ts` "frame scheduling (R8)", `card-engine.test.ts`) green unchanged; `git diff --stat ed344c8 -- tests/` lists no edited desktop assertion. On phone, every spec that calls `page.mouse` or `hoverStage` (today: `f2-edit-drag`, `f3-motion`, `f3-robust`, `f3-scenes-input`, `f6-cast`, `f6-click`, `f6-scenes`, `f7-outfit-scenes`, `f7-picker`, `f9-shirt-dot`, `us1-scroll`, `us2-add`, `screenshots`, `perf`, `perf-scenes`; re-grep `hoverStage\|page\.mouse`) is checked to still mean what it says (research R8; note each in Notes). `FFT_DEV_PORT=5183 npm run scenes`: green unchanged.
- [x] T200 {sonnet} Review T198-T199 (US2, FR-005, FR-006, SC-003, SC-004, data-model.md invariants 2, 3, 6, 8). Gates incl. full e2e.

---

## Phase 5: User Story 3 — battery stays reasonable (plan step 6, P2)

**Goal**: the boost costs about one hovered stage, measured and written down.
**Independent Test**: quickstart section 3.

- [x] T201 [US3] {sonnet} Short phone-sized benchmark (FR-010, SC-005, research R12): copy `specs/006-living-scenes/measurements/app/appbench.mjs` to `specs/010-phone-top-scene/measurements/phonebench.mjs` with the phone context and the seven cells of research R12; phone cells use `locator.tap()` only, never the mouse. Run quickstart section 3 alone on the machine (2 repeats, 25 s windows). Write `specs/010-phone-top-scene/performance.md` in plain words: each cell's main thread, CPU, frames per second, stages in view, markers, `data-scene-detail`; the phone delta (cells 2-1) and the one-festival delta (cells 5-6) against the laptop hover delta (cells 4-3); old against new laptop hover (cells 7 and 4, desktop unchanged); each verdict ("within 10 %", "over", or "inside the noise"); the idle check; the governor while scrolling (research R10) and copy-texture churn (R11) if seen. Raw `.json` and `.log` next to the script. Stop the preview servers by pid; remove the base worktree.
- [x] T202 {sonnet} Review T201: method matches T132, the pass rule is applied as written, numbers in the page match the raw files, no claim beyond the data. If the governor tripped or the delta is over, report it to the lead with the R10 or R11 fallback; do not change code in this task.

---

## Phase 6: Polish and proof (plan step 7)

- [x] T203 [P] {sonnet} Captures: `npm run screenshots -- --workers=2`; open every phone capture that shows scenes at 375 × 812 and the desktop ones at 1280 × 800 and 1920 × 1080; a pose change on the boosted stage is expected, anything else is fixed. Add a state to `tests/e2e/screenshots.spec.ts` only if a touched state has none (and list it in `tests/AGENTS.md`).
- [x] T204 [P] {sonnet} Contracts and book (research R14): merge contracts/ui.md into `specs/001-festival-calendar-ui/contracts/ui.md` (line 38 and the three attributes, "feature 010"); the touch focus rule in `book/src/specs/architecture/050-scene-overlay.md`; an "amended by 010" pointer in `book/src/specs/architecture/700-adr/ADR-0009-scene-quality-and-power.md`. No `docs/` folder.
- [x] T205 {sonnet} Dead code and leftovers in the touched files: no unused export, no `any`, no colour literal; `npm run build` and `node scripts/check-bundle.mjs` green.
- [x] T206 {opus} Whole-branch review against spec.md (every FR and SC), plan.md, data-model.md, contracts/ui.md and the constitution 3.2.0, with fresh eyes; findings fixed with a test each; then final gates alone on the machine: `npm run typecheck`, `npm run test`, `npm run e2e -- --workers=2`, `npm run scenes`, `npm run perf`, `npm run screenshots -- --workers=2` (captures opened), `npm run build`. Per-FR/SC verdict table in Notes, and the questions for the owner: the empty or decor-only topmost stage (research R6), the `step()` fix reaching a mouse hover in two corner cases (research R2 "Desktop deviation"), any `[role=dialog]` (not only the festival card) counting as covering (R7), the benchmark verdicts, and the real-phone check after release.

---

## Dependencies and execution order

- T190 → Phase 2: T191, T192, T193 in parallel (disjoint files) → T194.
- Phase 3 after T194: T195 → T196 → T197.
- Phase 4 after T197: T198 and T199 in parallel → T200.
- Phase 5 after T200 (the benchmark needs the final wiring): T201 → T202. Only one timed benchmark on the machine.
- Phase 6 last: T203 and T204 in parallel, then T205, then T206.

## Parallel examples

```text
Phase 2: the picker (T191), the engine (T192) and the layout bottom (T193) at once.
Phase 4: the priority e2e (T198) and the existing-spec sweep (T199) at once.
Phase 6: captures (T203) and docs (T204) at once.
```

## Implementation strategy

1. MVP = Phase 2 + T196: the topmost fully visible stage is smooth on a phone.
2. Then the priority and desktop proof (Phase 4), the cost (Phase 5), polish and docs (Phase 6).
3. Stop and fix at each review; never leave the app red between commits.

## Notes

(Filled during implementation: baseline gates, phone spec times before and after, phone tests that use the mouse, benchmark result, verdict table.)

### T190 baseline (main at ed344c8 + 010 docs, no code change; origin/main had not moved)

- `npm run typecheck`: green. `npm run test`: 95 files, 2045 tests passed (37 s).
- `npm run e2e -- --workers=2` (machine loaded by other agents, load average 8-12): 521 passed, 83 skipped, 38 failed, 39 min. A rerun of the 6 spec files holding the failures, alone: 162 passed, 9 failed, 43 skipped. The 9 left: f6-cast.spec.ts:88 and :106 (reduced motion, desktop and phone, the stages poll gives 0: same family as the known reduced-motion issue), f6-click.spec.ts:349 (phone reduced motion, known), f6-scenes.spec.ts:346 (desktop, "friends animate without hover"), f9-shirt-dot-scenes.spec.ts:106 phone games / living-festival / swim (7-8 s, look like load). The code is main's, so all 9 are pre-existing; compare against them after the changes. f2-participants:46 failed in the full run (known flaky).
- Phone scene specs (f6-click, f6-cast, f3-motion, `--project=phone --workers=2`, 23 passed, 14 skipped, 1 failed): 1.8 min wall (106 s); slowest passing test 12.9 s, most 6-8 s; the failure is the known f6-click.spec.ts:349 reduced motion (30 s timeout).
- `(any-pointer: coarse)`: phone project true (also `pointer: coarse` true, `hover: hover` false); desktop project false (`pointer: coarse` false, `hover: hover` true). The "at load" and "mouse only" checks hold.

### T192 engine (step() fix for everyone, D95)

- The `step()` fix applies to mouse and touch alike; nothing broke, so the touch-only option of R2 is not used. `StageMarks.smooth` is `true` or absent (never `false`), so the existing exact `toEqual` marks assertions (`scene-engine-loop.test.ts` lines 238, 468, 472, 487) stay unchanged. The fake renderer gained `fake.offCanvas` (festival ids outside the canvas) for the "off canvas" test.
- New `describe('touch focus (010)')`: 10 tests; 6 red first for the expected reason (no `smooth` mark; gap A: no wake on a late stage, new friends, end of reduced motion; gap B: period stayed 33 ms). The two "wake" checks allow the 0.3 s ease plus two 30 fps ticks.
- Gates: typecheck green; `npm run test` 95 files, 2069 passed (includes T191/T193 tests in flight); hover tests and `card-engine.test.ts` green unchanged. e2e f6-scenes, f6-cast, f6-click, f3-motion, f3-robust, f7-outfit-scenes, f3-scenes-input on both projects (load 11-14): 160 passed, 47 skipped, 7 failed; f7-outfit-scenes (4, desktop) green alone; f6-click.spec.ts:257 (desktop reduced motion) also fails without the engine change (pre-existing, same family as :349); f6-cast:106 and f6-click:349 known.

### T194 review fixes

- Minor findings only. Comments added: why `smooth` is written `|| undefined` (omitted key keeps the marks signature stable) in `scene-engine.ts`, and that `measureGrid`'s `viewBottom` is the scroller's border box in `measure.ts`. For T195/T196: the e2e oracle must use the same scroller bottom (`getBoundingClientRect().bottom`, border box), not `clientHeight`.
- Not changed: `items.find` per `step()` tick (a handful of stages, negligible).
- Red-first for T192 confirmed by the reviewer's mutation (T190 engine restored: 6 of 10 touch focus tests fail; the other 4 are guards green by design).

### T196 overlay wiring (T195 tests land in this commit)

- `SceneOverlay.tsx`: input mode from `(any-pointer: coarse)` (`ANY_COARSE_QUERY` in `src/lib/use-media-query.ts`) or the first touch or pen `pointerdown` on the scroller; `schedulePick()` (300 ms) from `onLayout`, the body `MutationObserver` (created only in touch mode, disconnected and timer cleared on unmount) and the mode switch; `pick()` passes the bounding box of every shown `[role=dialog]` as `covered`; one `applyRate()` for hover, pick and engine creation; `data-boost-mode`, `data-boosted`, `data-smooth`.
- T195 test fixes, both from one wrong assumption: a stage scrolled under the header loses its marker (not an attribute change). "settle" now boosts row 2 first, then scrolls row 1 back in (both markers stay), so "unchanged at 200 ms" still reads `['b:0']`. "flick" now settles on row 3 and flicks back up 8 x 30 px; it counts one `data-boosted` change on `c` and one on `a`. Mutation `BOOST_SETTLE_MS = 0`: both fail (settle at :130, flick "nothing moves during the flick").
- Gates: typecheck green; `npm run test` 2068 passed, 1 failed (`sync-merge.test.ts` 16 ms median timing, load average 20; green alone, 15/15). f10-top-scene: 9 passed (phone), 9 skipped (desktop, T198). Scene specs on both projects (f3-motion, f3-robust, f3-scenes-input, f6-*, f7-outfit-scenes, f9-shirt-dot-scenes, us1-scroll, f10): 234 passed, 65 skipped, 9 failed; 4 are the T190 pre-existing ones (f6-cast:88, :106, f6-scenes:346, f6-click:349), 5 are f6-pixels `@scenes` run with 2 workers outside `npm run scenes`; f6-pixels alone with `--project desktop --workers=1` as `npm run scenes`: 9 passed.
- Captures: phone `@screenshots` 92 passed; desktop 24-scenes-june. Opened 24-scenes-june (phone, desktop), 26-scene-dance-circle and 07-festival-card (phone): no visible change.

### T197 review (T195-T196)

- No important finding. Gates: typecheck green; `npm run test` 2068 passed, 1 timing flake (`sync-merge.test.ts`, green alone 15/15); full `npm run e2e -- --workers=2`: 561 passed, 92 skipped, 7 failed (34 min): f2-participants:46 (known flaky), f6-cast:88 and :106, f6-click:257, f6-scenes:346 (pre-existing, T190/T192), f9-shirt-dot-scenes:72 and :106 desktop (load: 20 passed alone). Screenshots green; opened 24-scenes-june (phone, desktop) and 07-festival-card (phone): no visible change.
- Phone scene specs (f6-click, f6-cast, f3-motion + f10): 33 passed, 14 skipped, 1.9 min (T190 baseline 1.8 min without f10, 1 known failure); slowest 12.1 s, f10 tests 6-10 s; none over 15 s.

### T198 priorities (phone) and mouse only (desktop)

- `tests/e2e/f10-top-scene.spec.ts` gains "priorities over the boost (phone)": reduced motion (`still`, no `data-smooth`, 0 rAF calls over 500 ms), hidden tab (`paused`, 0 rAF calls while hidden, smooth back on return), slow frames (detail 2, `still`, no `data-smooth`), empty on top (the empty stage is boosted, nothing is smooth, and since T200 no `data-smooth` change at all over 1 s); and "mouse only (desktop)" at 1280 × 800 and 640 × 400 (`data-boost-mode="mouse"`, never boosted, hover alone gives `data-smooth`). `setTabHidden` and `rafCallsOver500ms` moved from `f3-robust.spec.ts` to `tests/e2e/helpers.ts`.
- SC-004 in the "empty on top" test: 0 rAF calls cannot hold there, because the other stages (with friends) animate; the test checks instead that no stage ever takes the smooth rate.

### T199 SC-003 and phone specs that use the mouse (research R8)

- Desktop: full desktop e2e, the hover unit tests ("frame scheduling (R8)", `card-engine.test.ts`) and `npm run scenes` green with the `step()` fix for everyone. `git diff --stat ed344c8 -- tests/` holds no edited desktop assertion: only additions, the helper move out of `f3-robust.spec.ts`, and one fake change in `tests/unit/scene-engine-loop.test.ts` (T192: `visible` also checks `fake.offCanvas`, empty by default), which changes no assertion.
- Phone, one verdict per spec that calls `page.mouse` or `hoverStage` (a mouse pointer on the phone project wins over the boost, `applyRate` = `mouseKey ?? boostedKey`, so a hover still means the hovered stage; a click or drag does not touch the boost):
  - `f2-edit-drag`: mouse drag desktop only; the phone test (:402) uses taps. Unchanged.
  - `f3-motion`: hover (:184) and drag (:143) desktop only; the touch part (:208) asserts motion, not the rate. Unchanged.
  - `f3-robust`: `showHoveredWeek` hovers Hellfest; on phone the mouse wins, so Hellfest is still the 30 fps stage. Unchanged meaning.
  - `f3-scenes-input`: mouse clicks desktop only (:48); the phone taps (:164). Unchanged.
  - `f6-cast`: "an empty stage stays still, even hovered" (:146) holds on phone too: an empty boosted or hovered stage stays still. Unchanged.
  - `f6-click`: mouse tests desktop only (:70, :74); the phone tap path (:271) and `touchscreen.tap` (:376). Unchanged.
  - `f6-scenes`: `mouse.move(1, 1)` and the hover of the decor-only and empty stages (:348-:355) assert `active`, not the rate; the drag test is desktop only. Unchanged.
  - `f7-outfit-scenes`: `mouse.click` on a head opens the name bubble; the boost does not change heads or picks. Unchanged.
  - `f7-picker`: `mouse.click(2, 2)` closes the picker (outside click); nothing about scenes. Unchanged.
  - `f9-shirt-dot`: outside click and a head click for the name bubble, as in `f7-outfit-scenes`. Unchanged.
  - `us1-scroll`: `mouse.wheel` scrolls the calendar; the test asserts the week reached. Unchanged.
  - `us2-add`: mouse drag desktop only (:145, :173); the phone uses two taps (:196). Unchanged.
  - `screenshots`: hover only on desktop (:781) or on a hovered-scene state (:795, same as the f3-robust case); the drag (:275) is a desktop capture. Pose changes on the boosted stage are expected (T203).
  - `perf`: hover and wheel (:103-:120) measure the desktop budget; the phone timing runs without asserting a rate. Unchanged.
  - `perf-scenes`: the bench is desktop only (:415, :645). Unchanged.
- The phone runs of all these specs passed in the T200 full e2e.

### T200 review fixes

- No important finding. Minor fixes: these T198/T199 notes; `f10-top-scene.spec.ts` "mouse only" waits for the marker boxes to read the same twice 100 ms apart (`settleMarkers`) before aiming the hover, and drives up to 5 s of page time (it failed once under load with an empty smooth list after 2 s); "empty on top" logs every mark change over 1 s and expects none (`watchMarks`, shared with "flick").

### T203 captures

- `npm run screenshots -- --workers=2`: 101 passed, 0 failed. Opened 24-scenes-june (phone, desktop 1280 x 800, 1920 x 1080), 25-scenes-crossing-week (phone), 26-scene-swim (phone), 26-scene-camp (desktop): scenes, markers, bars and layout look as before; no state lacks a capture, so `screenshots.spec.ts` and `tests/AGENTS.md` are unchanged. Copies in /tmp/ratatouille/bootstrap-fft-t/010/.

### T206 whole-branch review and final gates

- Review of `git diff main...HEAD` against spec.md, plan.md, data-model.md, contracts/ui.md and the constitution 3.2.0: no bug found in the code. One test gap fixed (commit "T206: e2e for the mouse to touch switch"): the contract's "once a finger or a pen has pressed the calendar" path had no test. Two desktop e2e (touch, pen) now check that a mouse press keeps `mouse`, and that a touch or pen press switches to `touch` and boosts the oracle's stage after the settle. Both were red first with the `enterTouch` call removed.
- Checked with no change needed: timers and the body observer are cleared on unmount; `onLayout` fires only on a changed layout, so the 300 ms wait cannot be restarted forever by marker re-renders (`data-boosted` is not in the scroller's attribute filter); the sheet and dialog animations last at most 200 ms, under the 300 ms settle; the card stage (segment -1) has its own engine and never reaches the picker; no `any`, no colour literal, no new French text.
- Final gates (alone on the machine, `FFT_DEV_PORT=5186`): typecheck green; `npm run test` 95 files, 2069 passed; `npm run e2e -- --workers=2` 573 passed, 100 skipped, 3 failed (29.3 min): f2-participants:46 on desktop and phone (known flaky) and f6-click:257 desktop reduced motion (fails on main too, T192 notes); `npm run screenshots -- --workers=2` 195 passed, 11 skipped (opened 24-scenes-june phone, desktop 1280 x 800 and 1920 x 1080, 07-festival-card phone: no visible change); `npm run scenes` 30 passed; `npm run perf` 5 passed, 3 skipped; `npm run build` green; `node scripts/check-bundle.mjs` OK.

| Requirement | Verdict | Evidence |
|---|---|---|
| FR-001 topmost fully visible stage smooth, others ambient | met | `pickBoostedStage` unit tests; f10 "at load", "scroll positions" (oracle over 5 offsets) |
| FR-002 none fully visible, none boosted | met | unit "no candidate gives null"; f10 "nothing whole" |
| FR-003 eases up and down | met | engine "touch focus (010)" A to B easing tests; same `hover()` path as the mouse |
| FR-004 change only after 300 ms of stillness | met | f10 "settle" (unchanged at 200 ms, moved at 400 ms), "flick" |
| FR-005 mouse unchanged, no scroll boost under the mouse | met (with the R2 desktop deviation, owner call) | f10 "mouse only" at 1280 x 800 and 640 x 400, "mouse wins"; desktop e2e unchanged; benchmark cell 7 against 4 within the noise |
| FR-006 priorities (reduced motion, still, hidden, empty, governor) | met | f10 "reduced motion", "hidden tab", "slow frames", "empty on top"; engine guard tests |
| FR-007 taps unchanged | met | f10 "taps"; f6-click phone tap tests green |
| FR-008 one boosted stage | met | single focus key in `applyRate`; f10 "flick" counts one change per stage |
| FR-009 covered by the open card, not boosted | met (any `[role=dialog]` counts, owner call R7) | unit "covered by a bottom box / right box"; f10 "card open" |
| FR-010 cost measured, plain words | met | `performance.md` |
| SC-001 exactly one smooth stage in 100 % of tested positions | met | f10 "scroll positions", "rotate" |
| SC-002 right stage within 1 s, at most one change per stage during a scroll | met | f10 "settle" (400 ms), "flick" |
| SC-003 desktop tests pass unchanged | met | full desktop e2e green but the known f2-participants:46 and f6-click:257 (both fail on main); no desktop assertion edited (T199) |
| SC-004 0 extra pictures under reduced motion, hidden, empty | met | f10 rAF counts (0 under reduced motion and hidden), "empty on top" never smooth; idle check 0 pictures |
| SC-005 phone delta within 10 % of a laptop hover | met as R12 reads it (at most 1.1 x) | phone delta 3.06 points against laptop hover 5.56 (ratio 0.55); read literally as "within ±10 %" it is far below, not near: owner call |

- Calls for the owner: (1) an empty or decor-only topmost stage is boosted and stays still, no skip (R6, matches D95); (2) the `step()` fix also changes two desktop hover corner cases: a hovered stage that gains a friend now wakes to 30, and a hovered stage whose last farewell ends lets the canvas go back to 12 (R2); (3) any open `[role=dialog]`, not only the festival card, blocks the boost for the stages it covers (R7); (4) benchmark: the phone boost costs about half of a laptop hover (0.55), the one-festival case 0.37, desktop unchanged; SC-005 read as "at most 1.1 x"; (5) the real-phone check after release (battery, scroll cost, governor while scrolling: R10, R11 not measured headless).
