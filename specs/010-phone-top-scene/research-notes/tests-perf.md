# Research notes: tests and measurement (feature 010)

Topic: how to prove the phone top-scene boost, and how to measure its cost (SC-005).
Read-only research on `010-phone-top-scene` (base `ed344c8`). Nothing was run except reading files.

Paths are relative to the worktree `/home/tvincent/code/festival-friend-tracker-010`.

## What exists today (facts the proposals build on)

- The engine has one easing target, `hovered`, and a map `mixes` of eased stages
  (`src/features/scenes/engine/scene-engine.ts:236-240`). Wake 0.3 s, settle 0.5 s
  (`scene-engine.ts:95-96`). `rateOf(mix)` eases 12 to 30 (`scene-engine.ts:108`).
- `hover(key)` only adds a mix when the stage is already in `items` and moving
  (`scene-engine.ts:528-536`). `step()` only walks keys already in `mixes` (`scene-engine.ts:285-293`).
- The canvas runs at 30 as soon as any mix exists (`scene-engine.ts:259`).
- Reduced motion and governor still mode clear every mix (`scene-engine.ts:369`, `allowed()` at `:246`).
- The governor has two levels only, 0 and 2 (`src/features/scenes/governor.ts:7`, `:37-40`).
  Its budget is 40 % of the period in force: about 13 ms at 30 fps, 33 ms at 12 (`governor.ts:30-31`).
- The overlay ignores touch pointers for hover (`src/features/scenes/SceneOverlay.tsx:229-230`).
  It finds the hovered stage by box math on the last layout (`SceneOverlay.tsx:46-50`, `:136-143`).
- The layout carries `viewTop` but no bottom edge (`src/features/scenes/useStages.ts:31-35`).
  The bottom is the scroller height, read in `measureGrid` (`src/features/scenes/measure.ts:46-56`).
- Stage markers expose `data-stage-active` but nothing says which stage is at 30
  (`SceneOverlay.tsx:81-93`; `tests/e2e/helpers.ts:112-161`). So no e2e test can see the boost today.
- On a phone the card is a bottom sheet, at most 85 % of the screen high
  (`src/features/festival/FestivalPanel.tsx:26-38`).
- The phone project is `Desktop Chrome` at 375 x 812, `isMobile`, `hasTouch` (`playwright.config.ts`, `projects`).
- Unit engine tests already drive a fake renderer, fake rAF and fake `performance.now`
  (`tests/unit/scene-engine-loop.test.ts:100-134`), with hover tests at `:427-458` and priorities at `:477-521`.

## Q1. Where does the pure picker live, and what are its unit tests?

**Decision**
- One pure module, `src/features/scenes/top-stage.ts` (no React, no DOM), with two parts:
  - `topFullyVisible(stages, view)`: geometry only. `view = { top, bottom }` in scroller pixels;
    `top = viewTop`, `bottom = min(scroller height, card top)`. Returns a stage key or null.
  - `createSettle(settleMs = 300)`: a tiny state machine fed `(candidate, nowMs)`. It returns the
    committed key, which changes only after the candidate held still for `settleMs`.
- Unit file `tests/unit/top-stage.test.ts`. Every case below is one `test(...)` with its
  Given/When/Then block (`tests/AGENTS.md:24-29`).

Picker cases (geometry):
1. Three stages fully inside: the one with the smallest `top` wins.
2. Same `top` (two festivals on one row): the leftmost wins. Deterministic tie-break.
3. Top stage cut by the weekday header (`top < viewTop`): the next fully visible one wins.
4. Bottom stage cut by the bottom edge: not a candidate.
5. None fully visible (all cut, or a stage taller than the view): null (FR-002).
6. Card open: `bottom` = card top; a stage that crosses the card top is not a candidate (FR-009).
7. Sub-pixel tolerance: a box 0.5 px over an edge at 2x still counts (1 px tolerance, like the
   `near` of `tests/e2e/f6-scenes.spec.ts:47`). A box 2 px over does not.
8. Two segments of one festival: each segment is a stage of its own; the topmost one counts,
   cast or not (spec edge case "Two scenes of the same festival").
9. Empty list: null.

Settle cases (time):
10. First candidate commits after 300 ms of no change, not before (299 ms: still the old one).
11. Hysteresis under a flick: the candidate changes every 100 ms for 2 s; the committed key never
    changes during it, and changes once, 300 ms after the last change (SC-002, FR-004).
12. A candidate that changes and comes back within 300 ms commits nothing new.
13. Candidate becomes null: commits null after 300 ms (no stale boost).
14. A layout change with the same candidate (resize, rotate) does not restart a committed key.

**Rationale**
- The project wants logic out of React, tested in Vitest (`AGENTS.md`, "Architecture First";
  `tests/AGENTS.md:11`).
- A time-stamped state machine needs no fake timers, so the test reads as a table.
- The same 300 ms then runs on `page.clock` in e2e, if the overlay schedules it with page time
  (`setTimeout` or `performance.now()` in the measure pass), which `page.clock.install` fakes
  (`tests/e2e/fixtures.ts:145-148`, `:192-193`).

**Alternatives**
- Put the picker in `src/domain/stage-layout.ts` next to `stageSpans`. Fine too; it is pure
  geometry. Rejected only because the settle part is scene behaviour, not domain.
- Use the `scrollend` event instead of a timer. Rejected: it does not cover layout changes
  (rotate, card open, cast change), and the spec says "scroll or layout" (FR-004).
- Vitest fake timers inside the overlay. Rejected: it tests React wiring, not the rule.

**Risks**
- "Hysteresis" can be read as "keep the old stage while it stays fully visible". The spec says
  the topmost one wins (FR-001), so the only hysteresis is the 300 ms settle and the 1 px tolerance.
  The plan must say so in one line.
- Empty or decor-only topmost stage: the picker picks it by geometry, the engine draws it still,
  so no stage is boosted (US2-5, SC-004). The other reading ("skip to the next stage with friends")
  changes FR-001. Tests 8 and engine test E4 pin the literal reading; the plan must confirm it.

## Q2. Engine tests: boost rate and priorities

**Decision**
- Add a second target to the engine: `boost(key | null)`. The effective target is
  `hovered ?? boosted`. Mixes, wake and settle stay the hover ones.
- Add one mark: `StageMarks.boost: 'hover' | 'top' | null`, shown as `data-stage-boost` on the
  marker, set only while that stage is the target AND moving. Add `boost` to `SceneStageMarker`
  in `tests/e2e/helpers.ts`. Contract line in `specs/001-festival-calendar-ui/contracts/ui.md:48`.
- New `describe('touch boost (010)')` in `tests/unit/scene-engine-loop.test.ts`, reusing
  `twoStages()`, `runTo`, `onBeat`, `fake.draws` (`scene-engine-loop.test.ts:100-154`, `:389-394`):
  - E1. `boost(HADRA)`: canvas period goes to 1000/30 at once; after 0.6 s HADRA is on the 30 beat,
    OTHER on the 12 beat; 30 draws in the next second (copy of `:431-443`).
  - E2. Boost moves HADRA to OTHER: HADRA eases down within 0.5 s, OTHER up within 0.3 s; after 1 s
    exactly one stage is on the 30 beat (FR-003, FR-008).
  - E3. Hover wins: `boost(HADRA)` then `hover(OTHER)`: OTHER at 30, HADRA back to 12, marks say
    `OTHER: hover`, `HADRA: null`. `hover(null)`: HADRA wakes again (FR-005, hybrid edge case).
  - E4. Boosted stage with nobody, or decor-only: `still:true`, no frame asked, mark null (SC-004).
  - E5. Reduced motion (`engine('still')`) and governor level 2 (`fake.detail`): boost ignored,
    no frame, mark null; back to running, the boost wakes again (FR-006).
  - E6. Hidden tab and boosted stage off the canvas: paused, no draw (copy of `:494-521`).
  - E7. Boost set before its stage is laid out: it wakes when the stage arrives. Today `hover()`
    adds the mix only if the item exists (`scene-engine.ts:533-534`), and the overlay calls
    `hover()` before `setStages()` (`SceneOverlay.tsx:205-207`). This test will be red at first.
  - E8. A boosted empty stage that gains a friend wakes to 30 (same root cause as E7).
  - E9. `boost(null)`: back to the ambient period within 0.5 s, still running.
- Overlay wiring (touch detection, card bottom) is tested through e2e, not in Vitest.

**Rationale**
- The hover path already passes its R8 tests; reusing it gives FR-003 and FR-006 for free and
  keeps one place for the rate rule.
- A DOM marker is how every scene test reads state (`tests/AGENTS.md:19`, "never on the canvas").
- E7 and E8 matter more for the boost than for hover: the boost is set by layout, often before
  the stage is built or before its cast arrives.

**Alternatives**
- Reuse `hover(key)` for the touch boost from the overlay. Simpler, but then hover and boost
  cannot coexist (hybrid edge case) and the marker cannot say which one acts.
- A test-only hook `__fftSceneInfo.rates()`. Rejected: the overlay markers are the contract.

**Risks**
- `data-stage-boost` is a new contract attribute: `contracts/ui.md` and `helpers.ts` change in
  the same lot (AGENTS.md "Textes visibles", contract rule).
- E7/E8 change hover behaviour slightly (a hover set early now wakes later). Desktop suites must
  stay green (SC-003).

## Q3. End-to-end tests on the phone project

**Decision**
- New spec `tests/e2e/f10-top-scene.spec.ts`. `test.use({ reducedMotion: 'no-preference' })`,
  `seed(page, { clock: 'install', webgl: true, data })`, frames driven by `driveUntil`
  (`tests/e2e/helpers.ts:265-273`). Own small data in the weeks shown at load (1 June 2027),
  built like `castData` (`tests/e2e/f6-cast.spec.ts:24-41`): three festivals on three week rows,
  one to three friends each, plus one empty festival for P5.
- A helper `boosted(page)` returns the markers with `boost === 'top'`. An oracle computes the
  expected key from the markers' boxes, the weekday header bottom and the scroller bottom (same
  reading as `stageProblems`, `tests/e2e/f6-scenes.spec.ts:48-50`).
- Phone tests (`test.skip(project !== 'phone')`):
  - P1. At load, after settle: exactly one `top` marker, the oracle's stage; the others
    `active` without boost (SC-001, US1-1). First assertion: `matchMedia('(hover: none)')` is true
    on this project, so a wrong detection fails loudly.
  - P2. Scroll in 30 px steps by `scroller.scrollBy` (as `tests/e2e/f6-click.spec.ts:242`), one
    `runFor(100)` per step, 8 steps: the boosted key never changes during the steps. Then
    `driveUntil` the oracle's new key, within 10 steps (1 s of page time) (SC-002, US1-2).
  - P3. Scroll so every stage row is cut by the header or the bottom edge: no `top` marker,
    stages still `running` at 12 (FR-002, US1-3).
  - P4. Tap a character of the boosted stage and of another stage (`touchscreen.tap` on
    `sceneHeads`, as `f6-click.spec.ts:279-308`): `data-reaction` and the bubble, no panel (FR-007).
  - P5. The empty festival is the topmost fully visible: no `top` marker anywhere (US2-5).
  - P6. Tap the bar to open the card (bottom sheet): a stage under the sheet loses the boost
    (FR-009).
  - P7. Rotate: `setViewportSize(812, 375)` then back; the boost is recomputed after settle
    (edge case). Robustness test.
  - P8. Hybrid: `page.mouse.move` over another stage on the phone project: that stage gets
    `hover`, no `top` anywhere; mouse leaves: `top` comes back (FR-005 edge case).
- Phone, reduced motion (project default, separate `describe`): no `boost` marker at all, state
  `still` (SC-004, US2-2).
- Desktop tests (`test.skip(project !== 'desktop')`):
  - D1. Pointer away (`mouse.move(1, 1)`), scroll and settle: no `top` marker ever (FR-005, US2-1).
  - D2. `hoverStage` on a stage: that one shows `hover`, nothing shows `top`.
- Governor priority (FR-006, US2-4): one phone test copying the "slow frames" method of
  `tests/e2e/f3-robust.spec.ts:430-450` (`performance.now` jumping 20 ms a call): detail goes to 2,
  the state `still`, no `boost` marker.
- Hidden page stays in unit tests (E6); `setTabHidden` of `f3-robust.spec.ts:82-87` can be reused
  if the plan wants an e2e copy.
- SC-003: the existing `f6-*`, `f3-*`, `f7-*` and `f9-*` specs pass unchanged on desktop.

**Rationale**
- `driveUntil` counts page time, so the 300 ms settle and the 1 s of SC-002 are exact and do
  not depend on worker load (`tests/AGENTS.md:41`).
- Markers, not pixels, are the rule (`tests/AGENTS.md:19`).
- Each test owns its data, so counts like "exactly one" are allowed (`tests/AGENTS.md:32`).

**Alternatives**
- Native touch-scroll gestures: Playwright has no swipe on the touchscreen API; `scrollBy` gives
  the same scroll events and is already used.
- Counting WebGL draws per second in e2e: it shows the canvas rate, not which stage is fast.

**Risks**
- Phone e2e gets slower everywhere: the boosted stage makes the canvas draw at 30 instead of 12,
  so each `runFor(100)` draws about 3 frames instead of 1.2 under SwiftShader. This touches every
  existing phone scene test (`f6-click`, `f6-cast`, `f3-motion`, `f7-*`, screenshots). Time the
  phone project before and after; keep the T093 budget of about 15 s a test (`tests/AGENTS.md:43`).
- Phone screenshots driven on the clock (`35-scene-click-reaction`, `26-scene-*`) will show
  another pose on the boosted stage. Not an error, but the reviewer must know why.
- Existing phone tests call `page.mouse` (`hoverStage` in `f6-scenes.spec.ts:355`). With P8's rule
  a mouse move on the phone project switches to hover. Check those tests still mean what they say.
- If touch detection uses width (`TOUCH_QUERY`, `src/lib/use-media-query.ts:22`) instead of the
  pointer, desktop tests at 640 x 400 (`f6-scenes.spec.ts:480-487`) would get a top boost. D1 must
  also run in that block.

## Q4. Phone-sized benchmark for SC-005

**Decision**
- New script `specs/010-phone-top-scene/measurements/phonebench.mjs`, a copy of
  `specs/006-living-scenes/measurements/app/appbench.mjs` with a phone context. Same T132 method:
  production builds, headless Chromium on the real Intel card through ANGLE over EGL, no window
  (`appbench.mjs:182-184`; `performance.md:221-226`), shared lock, CPU from `/proc`, CDP main thread.
- Two builds: "old" = `main` at `ed344c8` (no boost), "new" = this branch. Same 16-festival data
  (`appbench.mjs:19-40`).
- Cells, two repeats, interleaved and order swapped on repeat 2 (`appbench.mjs:214-223`),
  25 s window after 5 s of rest:
  1. old, phone (375 x 812, `deviceScaleFactor: 2`, `isMobile`, `hasTouch`): all ambient.
  2. new, phone, same context: one stage boosted.
  3. new, laptop (1280 x 800 at 2x, mouse), pointer away.
  4. new, laptop, one stage hovered (f7, as `appbench.mjs:131-140`).
  5. new, phone, one festival only (US3-2): cost of a single smooth scene.
- Pass rule for SC-005: (cell 2 - cell 1) <= 1.1 x (cell 4 - cell 3), main thread, same run.
  T132 gives the laptop delta as 21.8 - 15.8 = 6.0 points (`performance.md:234-236`).
- Each cell also records: frames per second (about 30 when boosted, 12 otherwise), stages in view,
  the `data-stage-boost` markers at window start and end (exactly one `top` in cell 2, none in
  cell 1), and `data-scene-detail` (must stay 0).
- Idle check (SC-004), headless software graphics with the pinned clock (`appbench.mjs:77-101`):
  phone context, reduced motion and nobody coming: 0 WebGL pictures.
- Result written in plain words in `specs/010-phone-top-scene/performance.md` (FR-010), with the
  raw `.json` and `.log` next to the script.

**Rationale**
- The same tool, card and settings as T132 keep the numbers comparable with the laptop rows.
- Measuring the laptop hover again in the same run avoids comparing two days
  (`performance.md:313-314`, noise rule).
- The old build is the honest "boost off": it is exactly today's phone.

**Alternatives**
- Toggle the boost in one build (mouse context at 375 px). Cheaper, but `isMobile` and touch also
  change the layout and scrollbars, so the two cells would not be the same page.
- A `@bench` Playwright test in `perf-scenes.spec.ts`. It runs on SwiftShader; graphics cost lands
  on the processor, so it says nothing about a GPU (`performance.md:306-307`).
- A real phone. Out of scope by the spec's assumption; the owner checks after release.

**Risks**
- The 10 % margin equals the noise rule on the main thread (`performance.md:47-48`). A result
  inside noise must be written as "inside the noise", not as a pass or a fail.
- The phone page shows fewer, smaller stages than the laptop page, so the phone delta may be
  smaller than 6 points. Report the stages in view next to each delta.
- Never use the mouse in phone cells: the script's `click()` and `mouse.move(4, 4)`
  (`appbench.mjs:123-127`) would send mouse pointer events and trigger hover, not the boost.
  Use `locator.tap()` for "Aujourd'hui" and no column-header click (the old-engine intro is gone).
- Build with empty `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY`, or the sync code screen hides the
  calendar (`playwright.config.ts`, `webServer.env`).
- The helper lib lives in another worktree, `../festival-friend-tracker-opt-combined/spike/bench/lib.mjs`
  (`appbench.mjs:7-9`). It exists today; a cleanup would break the script.
- The governor's 13 ms budget at 30 fps is tighter than at 12. On a slow phone the boost may push
  every scene to still mode. The bench must record `data-scene-detail`; a real phone check stays
  with the owner.
- Only one timed benchmark at a time on the machine (`performance.md:315`).

## Exact commands

Unit and types (safe in parallel with anything):

```bash
npm run typecheck
npx vitest run tests/unit/top-stage.test.ts
npx vitest run tests/unit/scene-engine-loop.test.ts
npm run test
```

End-to-end, from the 010 worktree, on its own ports (`tests/AGENTS.md:75-76`):

```bash
ss -ltnp | grep -E ':5183|:4183'
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npx playwright test tests/e2e/f10-top-scene.spec.ts --project=phone
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npx playwright test tests/e2e/f10-top-scene.spec.ts --project=desktop
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npx playwright test tests/e2e/f6-scenes.spec.ts tests/e2e/f6-click.spec.ts tests/e2e/f6-cast.spec.ts tests/e2e/f3-robust.spec.ts tests/e2e/f3-motion.spec.ts --project=desktop
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npm run e2e
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npm run screenshots
```

Phone timing check (before and after, same machine load):

```bash
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npx playwright test tests/e2e/f6-click.spec.ts tests/e2e/f6-cast.spec.ts tests/e2e/f3-motion.spec.ts --project=phone --reporter=list
```

Benchmark (T132 method). Old build in a detached worktree, so the `main` checkout is untouched:

```bash
git worktree add --detach /home/tvincent/code/festival-friend-tracker-010-base ed344c8
npm --prefix /home/tvincent/code/festival-friend-tracker-010-base ci
VITE_SUPABASE_URL= VITE_SUPABASE_KEY= npm --prefix /home/tvincent/code/festival-friend-tracker-010-base run build
VITE_SUPABASE_URL= VITE_SUPABASE_KEY= npm --prefix /home/tvincent/code/festival-friend-tracker-010 run build
```

Serve both (each in the background, from its own worktree folder):

```bash
npx vite preview --port 6286 --strictPort    # in festival-friend-tracker-010-base: old
npx vite preview --port 6186 --strictPort    # in festival-friend-tracker-010: new
```

Run (one timed benchmark at a time):

```bash
node specs/010-phone-top-scene/measurements/phonebench.mjs --mode egl --old 6286 --new 6186 --out /tmp/ratatouille/bootstrap-fft-t/010/phone --reps 2 --window 25000 --settle 5000
node specs/010-phone-top-scene/measurements/phonebench.mjs --mode idle --new 6186 --out /tmp/ratatouille/bootstrap-fft-t/010/phone
```

Then copy the `.json` and `.log` files into `specs/010-phone-top-scene/measurements/` and stop both
preview servers by pid.
