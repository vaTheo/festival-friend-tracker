# Research: Phone top scene runs smooth (feature 010)

Phase 0 of the plan. Three read-only research agents (2026-12-12) studied the engine rate, the overlay
and scroll, and the tests and measurement. Their full reports are in [research-notes/](./research-notes/).
Each decision below says what was chosen, why, and what else was weighed. Where two notes disagree, the
decision says which one wins. Paths are relative to the repository; line numbers are at the branch base
`ed344c8`.

## Engine

### R1. One engine input: `hover(key)` carries the focus

- **Decision**: the engine gets no new method. The overlay computes one focus key,
  `mouseKey ?? (mode === 'touch' ? boostedKey : null)`, in one `applyRate()`, and sends it through
  `engine.hover()`. `resolveHover` (`src/features/scenes/SceneOverlay.tsx:136-143`), the settled pick
  and the engine-creation effect (`SceneOverlay.tsx:205`) all go through it. The doc comment of
  `HoverEngine.hover` says "the stage at the smooth rate (mouse hover or touch focus)".
- **Rationale**: the engine already treats one key as fast and eases every other down
  (`src/features/scenes/engine/scene-engine.ts:285-293`), so FR-003 and FR-008 hold with no new code.
  Every FR-006 gate already sits on the hover path (R10). Hover is already tested
  (`tests/unit/scene-engine-loop.test.ts:416-490`). The card engine calls `hover()` too and is untouched.
- **Which note wins**: engine-rate Q1 and overlay-scroll Q8 win over tests-perf Q2, which proposed a
  `boost(key)` method with a `hover ?? boost` rule in the engine. The overlay already knows both inputs,
  and one key means the hybrid case can never have two fast stages. The marker still tells the two
  sources apart (R9).
- **Alternatives**: `boost(key)` in the engine (a second method, a priority rule, more tests); several
  fast keys (breaks FR-008 and SC-005).

### R2. The focus arms when it moves and drops when it stops

- **Decision**: in `step()`, the target is `hovered` only while its item is `moving()`. If it moves and
  has no mix, create one at 0. Every other key, and a focus that stopped moving, eases down and is
  deleted at 0. `hover()` keeps its immediate `mixes.set`, so the canvas goes to 30 at once.
- **Rationale**: a mouse hover is short; a phone focus lasts the whole session. Two gaps show:
  - Gap A, no re-arm: `hover()` returns early on the same key (`scene-engine.ts:529`) and seeds a mix
    only if the stage moves now (`:534`). A focused stage that is empty, not yet built, or frozen by
    reduced motion never wakes when that changes.
  - Gap B, stale fast loop: when the focused stage stops moving, its mix stays at 1 (`:289`), so the
    canvas runs at 30 (`:259`) with only ambient stages moving.
  One change in `step()` fixes both, for mouse and touch alike. An empty stage is still never animated,
  because the target is taken only from moving stages (US2-5, SC-004).
- **Alternatives**: the overlay calls `hover(null)` then `hover(key)` on each settle, like the card
  engine (`src/features/festival/card-engine.ts:144-147`). It fixes gap A only after a scroll and never
  fixes gap B. Seeding in `refresh` and `setStages` (overlay-scroll Q8) fixes gap A only.
- **Risks**: `step()` runs only while the loop runs; at 12 the arm waits at most one ambient beat
  (83 ms). A desktop hover set before the stage moves now wakes a little later; desktop specs must stay
  green (SC-003).
- **Desktop deviation (owner to confirm)**: because the fix sits in the shared hover path, a mouse hover
  changes in exactly two cases, both invisible in today's tests: a hovered stage that gains a friend
  while the pointer rests on it now wakes to 30 (before: stayed at 12 until the pointer left and came
  back), and a hovered stage whose last farewell ends now lets the canvas go back to 12 (before: stayed
  at 30 with nothing moving). FR-005 reads "existing hover behaviour MUST be unchanged"; this plan treats
  both as fixes of the same gaps, not as a behaviour change, and proves the rest unchanged (existing
  hover unit tests and desktop e2e green unchanged, benchmark cell 7 against cell 4). If the owner wants
  the literal reading, the arm and drop in `step()` apply only when the overlay is in touch mode (an
  engine option), and the two gaps stay on desktop.
- **Off screen**: `moving()` does not look at visibility, so a focus that scrolls off screen during a
  fling keeps its mix (the canvas stays at 30, its stage is not drawn) until the next pick moves the
  focus, at most 300 ms after the scroll stops plus the 0.5 s ease. This is the same as a mouse hover
  today; the off-screen stage itself is never drawn (FR-006).

## Which stage

### R3. "Fully visible" and the bottom edge

- **Decision**: a stage is fully visible when its whole `box` is inside the band
  `[viewTop - 1, viewBottom + 1]` and does not overlap the covered box (R7). `box` is the day-cell area,
  bar band included. `freeHeight` is not used. `viewBottom` is new in `StagesLayout`: the scroller
  height that `measureGrid` already reads (`src/features/scenes/measure.ts:46-56`), compared in
  `sameLayout` (`src/features/scenes/useStages.ts:107-108`).
- **Rationale**: boxes are already in scroller coordinates (`useStages.ts:18-19`). `viewTop` is the
  bottom of the sticky weekday header (`useStages.ts:31-35`). The markers already use the same 1 px
  slack at the top (`SceneOverlay.tsx:333-337`). The canvas and the renderer clip use the scroller
  height (`engine/renderer.ts:505-507`), so it is the drawn bottom.
- **Alternatives**: only the area under the bars (a stage whose bars hide under the header would
  count); a visible share like 90 % (the owner chose "fully visible", spec D94); reading
  `scroller.clientHeight` at pick time (a second source of the same number).

### R4. The pure picker

- **Decision**: in `src/domain/stage-layout.ts` (pure rect rules):

  ```ts
  export interface ViewBand { top: number; bottom: number }
  /** Topmost fully visible stage, then leftmost; null when none. */
  export function pickBoostedStage(stages: readonly StageBox[], view: ViewBand, covered: Box | null): StageBox | null
  ```

  Rules: candidate when inside the band with 1 px slack (`ENTER_SLACK = 1`) and not strictly
  overlapping `covered`; the smallest `top` wins; on a tie the smallest `left`; no candidate gives null
  (FR-002). `Box` is exported. The overlay turns the result into a key with `stageKeyOf`
  (`useStages.ts:73`).
- **Rationale**: no React and no DOM in the domain (constitution, Engineering Constraints), so Vitest
  drives every case. Stages of one row share their top (`stage-layout.ts:97`); left-first is reading
  order and keeps the pick stable.
- **Which note wins**: tests-perf Q1 wins on hysteresis: the only hysteresis is the 300 ms settle (R5)
  and the 1 px slack. Overlay-scroll Q3 proposed a 6 px "keep slack" for the current stage; it is
  dropped, because the pick runs only on a settled page and the spec says the topmost one wins
  (FR-001). Overlay-scroll Q3 wins on the place: `stage-layout.ts`, not a new `top-stage.ts`, because
  the settle is a timer in the overlay, not a pure state machine.
- **Alternatives**: a pure settle state machine fed `(candidate, nowMs)` (tests-perf Q1). Testable as a
  table, but it adds a module for one debounce that the e2e checks on the page clock anyway. Nearest the
  middle (rejected by the owner, D94).

### R5. When the pick runs: 300 ms after the last change (FR-004)

- **Decision**: one `schedulePick()` in `SceneOverlay`: `clearTimeout`, then `setTimeout(pick,
  BOOST_SETTLE_MS)` with `BOOST_SETTLE_MS = 300`. It is called from `onLayout` (every published layout),
  from the dialog watcher (R7) and on an input mode change (R8). `pick()` reads the last layout, calls
  `pickBoostedStage`, stores the key and calls `applyRate()`. In `mouse` mode `schedulePick()` returns
  at once: no timer, no dialog box read, so a mouse-only desktop runs no new code per layout (FR-005).
- **Hysteresis**: the 300 ms settle is the only hysteresis, plus the 1 px slack of R4. The timer is
  reset by every published layout, so it fires once per settled page; a pick that returns the same key
  changes nothing (`applyRate()` sends `hover()` only on a new key, and `hover()` returns early on the
  same key).
- **Rationale**: every scroll frame that moves a box publishes a layout (`useStages.ts:175-187`); so do
  resize, rotation and range growth (`:189-203`). An unchanged layout is not published (`:182`), so a
  still page does not reset the timer. During a fling the boost stays on the old stage; if it scrolls
  away, the engine stops drawing it (off-screen pause). 300 ms is longer than the sheet slide
  (`src/components/ui/sheet.tsx:65`, 200 ms). `setTimeout` runs on the page clock, so e2e steps it with
  the installed clock (`tests/e2e/fixtures.ts:145-148`).
- **Alternatives**: the `scrollend` event (no resize, rotation or range growth; recent on iOS Safari);
  a debounce in `useStages` (would delay the engine's own layout, which must stay in the scroll frame).

### R6. Empty, decor-only and split stages

- **Decision**: the pick works on stage boxes, one per festival per week row (key `festivalId:segment`).
  It never skips a stage because it is empty or decor-only. The engine never arms a stage that does not
  move (R2), so such a stage stays still and no stage is boosted.
- **Rationale**: the spec says an empty topmost scene stays still (US2-5) and that only the topmost
  fully visible stage counts, wherever the cast is (edge case "Two scenes of the same festival").
- **Open question for the owner** (not decided here): on a long festival the topmost whole row may often
  be its decor-only row, so no scene is smooth. "Skip to the next stage with friends" would change
  FR-001. Ask after the first phone check.

### R7. The open card covers the calendar (FR-009)

- **Decision**: at pick time, read the box of the open `[role=dialog]` (the test
  `src/features/shell/CalendarApp.tsx:37-45` already uses; with several open, the box that bounds them
  all) and pass it in scroller coordinates as `covered`. One `MutationObserver` on
  `document.body` with `childList: true` calls `schedulePick()` when a dialog mounts or unmounts.
- **Rationale**: the card is a Radix `Sheet` portalled to the body: a bottom sheet under 640 px (at most
  85svh), a right sheet from 640 px (`src/features/festival/FestivalPanel.tsx:23-39`). On a phone the
  space left above the sheet is less than one row, so nothing is boosted. On a touch tablet the left
  columns may keep a whole stage. The modal locks scrolling, so the box does not move while open. One
  `getBoundingClientRect` per settled pick, never in a scroll frame.
- **Alternatives**: no boost while any dialog is open (simpler; the fallback if the geometry proves
  fragile); a `panelOpen` prop down to the overlay (re-renders the FullCalendar host,
  `src/features/calendar/RollingCalendar.tsx:71`).
- **Risks**: the "+N" popover is body-level too; if it has `role=dialog` it also covers, which is fine.

### R8. Touch only: the input mode (FR-005)

- **Decision**: an input mode ref, `'touch' | 'mouse'`. It is `touch` when `matchMedia('(any-pointer:
  coarse)')` matches at start, or as soon as a `pointerdown` of type `touch` or `pen` reaches the
  scroller; otherwise `mouse`. It never goes back to `mouse` in the session. The switch to `touch`
  calls `schedulePick()`. `TOUCH_QUERY` is not used.
- **Rationale**:
  - The spec's edge case: on a device with both a touch screen and a mouse, "the mouse hover wins while
    the pointer is over a scene; otherwise the touch rule applies". So the mode says whether the device
    has touch, and the mouse key wins in `applyRate()` only while it is set. When the mouse leaves
    (`SceneOverlay.tsx:236-241`) the focus falls back to the boost.
  - A mouse-only desktop has no coarse pointer and never sends a touch `pointerdown`, so it stays in
    `mouse` mode and nothing changes (FR-005, SC-003).
  - `TOUCH_QUERY` (`src/lib/use-media-query.ts:22`) also matches a narrow desktop window by width and
    would boost on a mouse device.
  - The first touch `pointerdown` covers a browser that hides its touch screen from the media query.
  - Touch never sets the hover pointer today (`SceneOverlay.tsx:229-231`), so a tap never counts as
    hover.
- **Which note wins**: the spec wins over overlay-scroll Q7, which let the last pointer type set the
  mode. With that rule a hybrid laptop goes to `mouse` mode after any mouse move and loses the boost when
  the mouse leaves, which the spec's edge case rules out.
- **Alternatives**: `(pointer: coarse)` alone (a touch laptop's primary pointer is fine, so it would
  never boost); `navigator.maxTouchPoints` (some desktop browsers report touch points with no screen).
- **Risks**: a touch laptop used only with its trackpad gets the boost when no mouse hovers. That is
  the spec's rule; the cost is one smooth stage. The phone e2e project emulates touch
  (`playwright.config.ts`, `isMobile`, `hasTouch`); the first e2e asserts that the mode reads `touch`
  there at load, and the desktop e2e that it reads `mouse`.

## Tests and contract

### R9. Test attributes

- **Decision**:
  - `scene-overlay` root: `data-boost-mode` = `touch` | `mouse` (the input mode).
  - `scene-stage` marker: `data-boosted="true"` on the stage the touch pick chose, absent elsewhere and
    absent in mouse mode.
  - `scene-stage` marker: `data-smooth="true"` while the engine runs that stage towards the smooth rate
    (it is the focus key, it moves, and the state is `running`). From a new `StageMarks.smooth`.
- **Rationale**: `data-boosted` checks the choice (SC-001, SC-002); `data-smooth` checks the effect and
  is absent for an empty, decor-only, reduced-motion or still-governor stage (SC-004, US2). Tests read
  markers, never the canvas (`tests/AGENTS.md`). Both flip only on a pick or a state change, so the
  marks signature stays quiet (`scene-engine.ts:260-270`).
- **Which note wins**: overlay-scroll Q9 wins over tests-perf Q2 (`data-stage-boost` = `hover` | `top`),
  because R1 keeps one engine input: the engine does not know why a key is the focus. Together
  `data-smooth` and `data-boosted` give the same information.
- **Alternatives**: an easing value `data-mix` (changes every frame, re-renders markers); a test hook on
  `window` (the markers are already the contract).

### R10. Priorities (FR-006): no new gate

- **Decision**: no new gate. The focus goes through `hover()`, so the existing gates apply in the same
  order: reduced motion and still mode (`allowed()`, `scene-engine.ts:246`; `refresh` clears the mixes,
  `:369`); governor still level (`renderer.ts:454`); hidden page and no visible stage (`paused`,
  `scene-engine.ts:255`); off-screen stage (`renderer.ts:402`); empty stage (`moving()`). The rate is
  capped at `HOVER_FPS` (`scene-engine.ts:108`), so the boost never exceeds what hover gets.
- **Rationale**: one path, already tested. Taps do not read hover (`scene-engine.ts:390-401`,
  `SceneOverlay.tsx:256-301`), so FR-007 holds.
- **Risk, governor while scrolling**: a scroll draws from `refresh()` on every layout frame, judged
  against `1000 / loopFps()` (`scene-engine.ts:351`). With a boost that is 33 ms, so the budget is about
  13 ms instead of 33 ms, and no held picture matches while boxes move. A long scroll on a slow phone
  could push the governor into still mode, which is permanent (`src/features/scenes/governor.ts:56-58`).
  Measure first (R12). If it trips, judge layout draws against the ambient period with a separate
  governor-period argument in `renderer.draw` (today `periodMs` also decides `hold`, `renderer.ts:457`).
- **Not done**: making `rateOf` read `renderer.detail.hoverFps`. It changes nothing while the governor
  has only levels 0 and 2.

### R11. Held beat pictures stay as they are

- **Decision**: keep 006 option b. With a focus, the canvas runs at 30. Ambient stages are drawn back
  from their copies between beats (`renderer.ts:415-421`); only the boosted stage renders live. This is
  the steady state of a hovered laptop, which 006 measured at 21.8 % main thread against 15.8 % with no
  hover, about +6 points (`specs/006-living-scenes/performance.md:234-236`). That is the SC-005
  reference.
- **Risks**: the copies stay alive the whole phone session (at most one canvas area, about 4.9 MB at
  375 × 812 × 2). The framebuffer read-back may cost more on tiled mobile GPUs (not measured). A partly
  clipped stage reallocates its copy texture on every scroll frame (`beat-picture.ts:75-78`); measure,
  and skip captures while the layout moves if it matters.

### R12. Cost measurement (FR-010, SC-005)

- **Decision**: `specs/010-phone-top-scene/measurements/phonebench.mjs`, a copy of
  `specs/006-living-scenes/measurements/app/appbench.mjs` with a phone context. Same T132 method:
  production builds, headless Chromium on the real Intel card through ANGLE over EGL, no window, CPU
  from `/proc`, main thread from CDP. Two builds: old = `ed344c8`, new = this branch. Same 16-festival
  data. Cells, two repeats, order swapped on the second, 25 s window after 5 s of rest:
  1. old, phone (375 × 812 at 2x, `isMobile`, `hasTouch`);
  2. new, phone, same context (one stage boosted);
  3. new, laptop (1280 × 800 at 2x, mouse), pointer away;
  4. new, laptop, one stage hovered;
  5. new, phone, one festival only (US3-2);
  6. old, phone, one festival only (US3-2 reference);
  7. old, laptop, one stage hovered (desktop unchanged, FR-005).
  Pass rules, main thread, same run: SC-005 (cell 2 - cell 1) ≤ 1.1 × (cell 4 - cell 3); US3-2
  (cell 5 - cell 6) ≤ 1.1 × (cell 4 - cell 3); FR-005 cell 7 and cell 4 differ by no more than the 006
  noise rule. Each cell also records
  frames per second, stages in view, the `data-boosted` and `data-smooth` markers at window start and
  end, and `data-scene-detail`. An idle check (reduced motion, nobody coming) expects 0 WebGL pictures.
  Results in plain words in `specs/010-phone-top-scene/performance.md`, raw files next to the script.
- **Rationale**: same tool and card as T132, so numbers compare with the laptop rows; laptop hover is
  measured again in the same run, so no two-day comparison. The old build is the honest "boost off".
- **Risks**: the 10 % margin equals the main-thread noise rule (`performance.md:47-48`): a result inside
  noise is written as "inside the noise", not as a pass or a fail. The phone page shows fewer, smaller
  stages, so its delta may be smaller; report stages in view next to each delta. Phone cells never use
  the mouse (`locator.tap()` only), or they would trigger hover. Build with empty `VITE_SUPABASE_URL`
  and `VITE_SUPABASE_KEY`. The helper lib lives in another worktree
  (`../festival-friend-tracker-opt-combined/spike/bench/lib.mjs`). One timed benchmark at a time.

### R13. Tests to write first

- **Vitest, picker** (`tests/unit/stage-layout.test.ts`): three whole stages, the topmost wins; same top,
  the leftmost wins; top stage 2 px under the header, the next wins; 0.5 px over an edge still counts,
  2 px does not; a stage cut by the bottom is not a candidate; a stage taller than the band never wins;
  covered by a bottom box and by a right box (touching the edge still counts); two segments of one
  festival, only the whole one wins; empty list and no candidate give null.
- **Vitest, engine** (`tests/unit/scene-engine-loop.test.ts`, `describe('touch focus (010)')`, reusing
  `twoStages()`, `runTo`, `onBeat`, `fake.draws`): focus wakes to 30 in 0.3 s, others stay at 12; focus
  moves A to B, A eases down in 0.5 s, B up in 0.3 s, then one stage at 30; focus set before its stage
  exists wakes when it arrives (gap A); a focused empty stage that gains a friend wakes (gap A); reduced
  motion clears, and the focus wakes again when it ends (gap A); the focus's farewell ends and the loop
  returns to 12 (gap B); governor level 2 and a hidden page: no frame; a focus off the canvas is never
  drawn; `smooth` mark only on the moving focus.
- **Vitest, layout** (`tests/unit/use-stages-layout.test.ts`): `viewBottom` equals the scroller height
  and a height-only change publishes a new layout.
- **Playwright** (`tests/e2e/f10-top-scene.spec.ts`, own data in the weeks shown on 1 June 2027, page
  clock installed, WebGL on, frames driven by `driveUntil`): see quickstart.md for the full list.
  An oracle computes the expected key from the marker boxes, the weekday header and the scroller
  bottom.
- **Risk**: phone e2e gets slower everywhere (about 3 frames per `runFor(100)` instead of 1.2 under
  SwiftShader). Time the phone scene specs before and after; keep about 15 s a test.

### R14. Documentation

- **Decision**: merge [contracts/ui.md](./contracts/ui.md) into
  `specs/001-festival-calendar-ui/contracts/ui.md` (line 38 "30 under the mouse" gains "or, on a touch
  screen, the topmost fully visible stage"; the three attributes). Add the touch focus rule to
  `book/src/specs/architecture/050-scene-overlay.md` and an "amended by 010" pointer in
  `book/src/specs/architecture/700-adr/ADR-0009-scene-quality-and-power.md`. No new ADR: the decision
  extends the 006 power rule and adds no new mechanism. No `docs/` folder.
