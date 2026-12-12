# Research notes: overlay and scroll (010)

Topic: how the calendar overlay finds the topmost fully visible stage on a touch screen, when it
re-picks, and what it shows to the tests. Paths are relative to the worktree root.

## Q1. What "fully visible" means with the data we already have

- **Decision**: a stage is fully visible when its whole `box` lies in the visible part of the
  scroller: `box.top >= viewTop - 1`, `box.bottom <= viewBottom + 1`, and it does not intersect the
  open card (Q6). `box` is the stage's day-cell area, bar band included. `freeHeight` is not used.
- **Rationale**:
  - Stage boxes are already in scroller coordinates (`src/features/scenes/useStages.ts:18-19`,
    `src/features/scenes/measure.ts:27-30`). The box is the union of the day cells, top to bottom of
    the row (`src/domain/stage-layout.ts:97-98`), so the bar band is inside it.
  - `viewTop` is the bottom of the sticky weekday header (`useStages.ts:31-35`,
    `src/features/calendar/grid-dom.ts:12-15`, `measure.ts:47-48`). The spec says "under the weekday
    header" (spec.md:115).
  - The markers already use "top at least `viewTop - 1`" to mean "not scrolled under the header"
    (`src/features/scenes/SceneOverlay.tsx:333-337`). Same 1 px slack, so a stage with a marker and a
    boosted stage agree.
  - `freeHeight` (`useStages.ts:20-21`) is the camera's fitting room, not visibility. The spec counts
    the whole scene box.
- **Alternatives**: count only the area under the bar band (`box.bottom - freeHeight`): rejected, a
  scene whose bars are hidden under the header would count as visible. Count by visible share
  (for example 90 %): rejected, the owner chose "fully visible" (spec.md:13).
- **Risks**: on a 375x812 phone the rows are about a third of the free height
  (`src/domain/rows.ts:8`, `:13`), so after most scroll stops only one or two rows are whole. That is
  the expected behaviour, not a bug.

## Q2. Where the bottom edge comes from

- **Decision**: add `viewBottom` to `StagesLayout`, set from the scroller box height already read in
  the measure pass (`origin.height`), and compare it in `sameLayout`.
- **Rationale**:
  - `measureGrid` reads the scroller box once (`measure.ts:46`) and already stops at
    `origin.height` (`measure.ts:56`), but does not return it. `StagesLayout` has only `viewTop`
    (`useStages.ts:31-35`).
  - The canvas covers the scroller box (`measure.ts:1-2`), so the bottom of the drawn area is the
    scroller height. The renderer clips with the same height (`engine/renderer.ts:505-507`).
  - `sameLayout` returns early on `viewTop` and stage changes (`useStages.ts:107-108`); a height-only
    change is already published because the ResizeObserver sets `resized`
    (`useStages.ts:173`, `:182`, `:189-192`), but comparing `viewBottom` keeps the rule explicit.
- **Alternatives**: read `scroller.clientHeight` at pick time: works, but a second source of the
  same number; the measure pass already owns all layout reads (`useStages.ts:174`).
- **Risks**: none found. The month label is outside the scroller (`MonthLabel.tsx:12`), so it never
  overlaps the scroller box.

## Q3. The pure function and its hysteresis

- **Decision**: add to `src/domain/stage-layout.ts` (pure rect rules, `stage-layout.ts:1-2`):

  ```ts
  export interface ViewBand { top: number; bottom: number }
  /** Topmost fully visible stage (then leftmost); the current one keeps its place within KEEP_SLACK. */
  export function pickBoostedStage(
    stages: readonly StageBox[],
    view: ViewBand,
    covered: Box | null,
    current: Pick<StageBox, 'festivalId' | 'segment'> | null,
  ): StageBox | null
  ```

  Rules, in order:
  1. Candidate if `top >= view.top - ENTER_SLACK`, `bottom <= view.bottom + ENTER_SLACK` and no
     overlap with `covered` (strict overlap, so a box that only touches the card edge still counts).
  2. The current stage stays a candidate with the looser `KEEP_SLACK` on top and bottom.
  3. Among candidates, the smallest `top`; on a tie (two festivals in one row), the smallest `left`.
  4. No candidate: `null` (FR-002).

  `ENTER_SLACK = 1` (as the markers), `KEEP_SLACK = 6` px. Export `Box` (today private,
  `stage-layout.ts:6-11`).
- **Rationale**:
  - The domain holds no React and no DOM (constitution "Engineering Constraints",
    `.specify/memory/constitution.md:163`), so Vitest drives every edge case directly.
  - Stages of one row share their top (`stage-layout.ts:97`), so a left tie-break is needed to keep
    the pick stable; left-first is reading order.
  - The pick runs only after the scroll settles (Q4), so hysteresis only has to absorb sub-pixel
    rounding and a few pixels of rubber-band or nudge at an edge. A small keep slack does that
    without breaking "topmost fully visible" in any position a test would choose.
  - Returning the box (not a key) keeps `stageKeyOf` in the feature layer where it lives
    (`useStages.ts:73`); the overlay turns it into a key.
- **Alternatives**:
  - Hysteresis in time (keep the old stage N ms more): already covered by the settle delay.
  - Prefer the current stage whenever it is still fully visible, even if a new one appears above it:
    rejected, it breaks SC-001 after an upward scroll.
  - Pick the stage nearest the middle: the owner rejected it (spec.md:13).
- **Risks**: a KEEP_SLACK that is too large would keep a stage whose top is visibly under the header.
  6 px is under the header's shadow height on phone; check it on the screenshots.

## Q4. When the pick runs: the 300 ms settle (FR-004)

- **Decision**: one `schedulePick()` in `SceneOverlay`: `clearTimeout` then `setTimeout(pick, 300)`.
  It is called from `onLayout` (every published layout), from the card watcher (Q6) and when the
  input mode changes (Q7). `pick()` reads `latest.current`, calls `pickBoostedStage`, stores the
  key in a `boosted` ref and state, and applies it (Q8). Constant `BOOST_SETTLE_MS = 300`.
- **Rationale**:
  - Every scroll frame that moves a box publishes a new layout through `onLayout` from the measure
    frame (`useStages.ts:175-187`, `SceneOverlay.tsx:151-160`); a resize, a rotation, range growth
    and drag start or stop do too (`useStages.ts:189-203`). Resetting one timer there covers scroll,
    resize and rotation with no new listener.
  - A layout that did not change is not published (`useStages.ts:182`), so a still page does not
    keep resetting the timer.
  - During a fling the boost stays on the old stage; if that stage scrolls away the engine just
    stops drawing it (off-screen pause, `scene-engine.ts:249-256`). That is the spec's edge case
    (spec.md:76).
  - The 300 ms is longer than the sheet slide (`duration-200`, `components/ui/sheet.tsx:65`), so a
    pick after a card opens or closes sees the final sheet box.
  - Tests can step the timer with Playwright's installed clock, as other scene specs do
    (`tests/e2e/screenshots.spec.ts:773`).
- **Alternatives**:
  - The `scrollend` event: does not fire for resize, rotation or range growth, and its support on
    iOS Safari is recent; a timer after the last layout covers every case.
  - Debounce in `useStages`: would delay the engine's own layout, which must stay in the scroll frame
    (`useStages.ts:58-61`).
- **Risks**: iOS momentum scrolling fires scroll events until it stops, so the timer waits for the
  real end; but a very slow drag with pauses over 300 ms will re-pick mid-gesture. That is "settled"
  by the spec's definition.

## Q5. A festival over two week rows, empty and decor-only stages

- **Decision**: the pick works on stage boxes, one per festival per week row
  (`stage-layout.ts:84-113`, key `festivalId:segment`, `useStages.ts:73`). Only the chosen segment is
  boosted, wherever the cast is. The pick never skips a stage because it is empty or decor-only.
- **Rationale**:
  - The spec says only the topmost fully visible stage counts, wherever the cast is (spec.md:77) and
    that an empty topmost scene stays still (spec.md:57).
  - The engine already refuses to speed up a stage that does not move: `hover()` seeds an easing only
    for a moving item (`engine/scene-engine.ts:528-535`), and `moving` needs a live stage with a cast
    or a farewell (`scene-engine.ts:248`, `engine/living-stage.ts:287-288`).
  - A decor-only segment never builds a cast (`living-stage.ts:421`), so `this.stage` stays null and
    it is never animated: boosting it is a no-op, like an empty festival.
- **Alternatives**: skip to the next fully visible stage with friends. Nicer for the eye, but it is
  not what the owner chose; raise it with the owner if the phone check shows "nothing smooth" too
  often.
- **Risks**: with a long festival, the topmost whole row may often be its decor-only row, so no scene
  is smooth. Owner question to ask after the first phone check.

## Q6. The open card covers the calendar (FR-009)

- **Decision**: at pick time, read the box of the open dialog content (`[role=dialog]`, the same
  test `CalendarApp.tsx:37-45` uses) and pass it, in scroller coordinates, as `covered`. Re-run the
  pick when a dialog mounts or unmounts: one `MutationObserver` on `document.body` with
  `childList: true` only (Radix portals mount there), calling `schedulePick()`.
- **Rationale**:
  - The card is a Radix `Sheet`: bottom sheet below 640 px, at most 85svh, right sheet at 640 px and
    wider (`src/features/festival/FestivalPanel.tsx:23-39`). It is portalled to the body with a
    full-screen dimming overlay (`components/ui/sheet.tsx:32-45`, `:60`). The overlay never sees
    it today (the sheet is outside the scroller, so no `STAGES_DIRTY` and no mutation in the scroller).
  - A generic box keeps the pure function honest for both sides: on a phone the bottom sheet leaves
    at most 15svh above it, less than one row, so nothing is boosted; on a touch tablet the right
    sheet leaves the left columns, where a whole stage may stay boosted.
  - The modal sheet locks the page scroll (`react-remove-scroll-bar`, `data-scroll-locked` on the
    body), so the covered box does not move while open.
  - One extra `getBoundingClientRect` per settled pick, never in a scroll frame.
- **Alternatives**:
  - No boost at all while any dialog is open. Simpler (no geometry) and saves power while the card's
    own stage runs (`features/festival/card-engine.ts:4`). It contradicts the spec's "above any open
    card" (spec.md:115) only on wide touch screens. Good fallback if the geometry proves fragile.
  - A `panelOpen` prop from `CalendarApp` to `RollingCalendar` to `SceneOverlay`: adds a prop to the
    FullCalendar host, whose re-renders are costly (`RollingCalendar.tsx:71`); the DOM watch avoids it.
- **Risks**:
  - FullCalendar's "+N" popover is also body-level (`RollingCalendar.tsx:387-389`); if it carries
    `role=dialog` it will count as covering too, which is fine.
  - A closing sheet stays in the DOM until its slide ends (`CalendarApp.tsx:36`); the 300 ms timer
    after the unmount handles it.

## Q7. Touch detection, and a laptop with both a touch screen and a mouse

- **Decision**: an input mode ref, `'touch' | 'mouse'`. Start from `matchMedia('(pointer: coarse)')`.
  Then the last `pointerdown` or `pointermove` on the scroller sets it: `touch` or `pen` presses give
  `touch`, `mouse` gives `mouse`. A mode change calls `schedulePick()`. Do not use `TOUCH_QUERY`.
- **Rationale**:
  - `TOUCH_QUERY` is `(pointer: coarse), (max-width: 639px)` (`src/lib/use-media-query.ts:22`): a
    narrow desktop window would match it and get a scroll boost, which breaks FR-005.
  - `(pointer: coarse)` describes the primary pointer only. A touch laptop reports `fine`, so a media
    query alone would never boost there, while the spec wants the touch rule when no mouse hovers
    (spec.md:80). The last real pointer type follows what the person is using.
  - `(any-pointer: coarse)` alone would turn the boost on for a touch laptop used only with its
    trackpad; the last pointer type avoids that.
  - The hover code already tells pointer types apart (`SceneOverlay.tsx:229-231`); touch never
    sets `pointer.current`, so a touch never counts as hover.
  - The phone e2e project emulates touch (`isMobile`, `hasTouch`, `playwright.config.ts:41-46`), so
    `(pointer: coarse)` should match there from load.
- **Alternatives**: a `touchstart` listener (no pen, no mouse signal); `navigator.maxTouchPoints`
  (says the hardware can touch, not that it is used).
- **Risks**:
  - Wheel and trackpad scrolls fire no pointer event; a touch laptop that was last touched keeps the
    touch mode while the person scrolls with the trackpad. Acceptable: hover still wins as soon as
    the pointer moves (Q8).
  - Check in the phone project that Chromium's emulation really reports `(pointer: coarse)`; if not,
    the first touch event still switches the mode.
  - Constitution V says "hover effects apply only to fine pointers" (`constitution.md:140`). This is a
    frame-rate rule, not a hover effect, but the plan should say so.

## Q8. Where the overlay calls it, and how hover and boost share the engine

- **Decision**: the engine keeps one `hover(key)` input (`scene-engine.ts:89-92`). The overlay sends
  it one key from a single `applyRate()`: `hovered.current ?? (mode === 'touch' ? boosted.current : null)`.
  `resolveHover` (`SceneOverlay.tsx:136-143`) and `pick()` both call `applyRate()`. The engine-creation
  effect sends the same value (`SceneOverlay.tsx:205`).
- **Rationale**:
  - Hover and boost use the same wake 0.3 s and settle 0.5 s easing (`scene-engine.ts:94-96`,
    `:284-292`), so FR-003 needs no engine change, and only one key is ever "hovered", so FR-008 holds.
  - Reduced motion, still mode and the governor already win: `refresh` clears easings when animation
    is not allowed (`scene-engine.ts:246`, `:369`); hidden pages and off-screen stages pause
    (`scene-engine.ts:249-256`). FR-006 comes for free.
  - Taps are claimed in a separate capture listener that does not read hover
    (`SceneOverlay.tsx:256-301`), so FR-007 is untouched.
  - Mouse hover wins on a hybrid laptop because `hovered.current` comes first; when the mouse leaves,
    `onLeave` (`SceneOverlay.tsx:236-241`) falls back to the boosted key.
- **Alternatives**: a second engine input `boost(key)` with its own easing map: two smooth scenes at
  once on a hybrid device, and more engine code. Rejected.
- **Risks**:
  - **Seeding gap (verify with a unit test)**: `hover(key)` returns early on the same key and seeds an
    easing only if the stage moves at that moment (`scene-engine.ts:529-534`). If the pick lands
    before the stage is built, or reduced motion or still mode was on, the boosted stage never eases
    up until the key changes. On desktop the moving mouse hides this; with a stable phone key it will
    show. Fix in the engine: on `refresh` and `setStages`, when allowed, seed `mixes` for `hovered` if
    its item moves and has no easing. Test in `tests/unit/scene-engine-loop.test.ts`.
  - The canvas loop runs at 30 while any easing exists (`scene-engine.ts:258-259`), and the per-stage
    beat copies exist only while a stage is hovered (006 performance.md:240-245). A phone with a
    boosted stage will be in that state almost all the time. This is the cost FR-010 must measure.

## Q9. Data attributes for the tests

- **Decision**:
  - `scene-overlay` root: `data-boost-mode="touch" | "mouse"` and `data-boosted="<festivalId>:<segment>"`
    (absent when none). Next to the existing `data-scene-state` (`SceneOverlay.tsx:306`, `:317`).
  - `scene-stage` marker: `data-boosted` (present on the picked stage only). Add `boosted` to the
    marker props and to `sameMarker` (`SceneOverlay.tsx:54-74`, `:77-98`).
  - Engine marks: `smooth: true` when the stage is the engine's hovered key and it moves (that is,
    it owns an easing), mirrored as `data-smooth` on the marker. Add it to `StageMarks` and
    `reportMarks` (`scene-engine.ts:260-270`). It flips only on pick or state change, not every
    easing step, so the marks signature stays quiet.
- **Rationale**:
  - `data-boosted` checks the choice (SC-001, SC-002); `data-smooth` checks the effect, and is absent
    for an empty, decor-only, reduced-motion or still-governor stage (SC-004, US2).
  - Today no attribute shows the hovered rate; e2e counts frames instead (`tests/e2e/perf-scenes.spec.ts:292`).
    A marker is cheaper and steadier for the functional specs; perf specs keep the frame count.
  - SC-002 ("no change more than once during a scroll") can be checked by a `MutationObserver` on
    `data-boosted` while the test scrolls, then one tick of the installed clock past 300 ms.
- **Alternatives**: expose the easing value (`data-mix`): changes every frame, would re-render
  markers during easing. Rejected.
- **Risks**: markers exist only for stages not under the header (`SceneOverlay.tsx:337`); the boosted
  stage always passes that test, so its marker is always there.

## Q10. Tests to write first (constitution III)

- **Vitest, `pickBoostedStage`**: three whole stages, the topmost wins; same top, the leftmost wins;
  top stage 2 px under the header, the next wins; current stage 3 px under the header keeps it
  (keep slack), a new one 3 px under does not enter; a stage taller than the band never wins
  (spec.md:79); covered by a bottom box, a right box; no stage: null; two segments of one festival,
  only the whole one wins.
- **Vitest, engine**: the seeding gap of Q8 (hover a stage before it moves, then let it move: it eases
  up); reduced motion clears and does not seed.
- **Playwright, phone project**: US1 scenarios 1 to 4 with `data-boosted` and `data-smooth`; settle with
  the installed clock; card open covers; reduced motion and hidden page; an empty festival on top.
- **Playwright, desktop project**: US2.1, `data-boost-mode="mouse"`, no `data-boosted`, existing hover
  specs unchanged (SC-003).
