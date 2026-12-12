# Calendar layout and input: where scenes sit, and how to catch a click on a character without breaking the calendar (006 FR-019..FR-021, FR-025, FR-031..FR-033)

## 1. Row heights (`src/domain/rows.ts`)
- `MIN_ROW = 72`, `MIN_ROW_PHONE = 64`, `MAX_ROW = 160`, `TARGET_WEEKS = 5` (rows.ts:4-7). `computeRowHeight` clamps `available / 5` (rows.ts:10-13).
- The calendar uses it in a ResizeObserver and writes `--row-height` on the scroller. "Phone" here means `!WIDE_QUERY` (RollingCalendar.tsx:285-312, esp. :292). Rows use `dayRowClass="min-h-(--row-height)"` (:414).
- FR-031 asks for 4 rows on a laptop and 3 on a phone. Laptop: about 600 px / 4 = 150 px, which fits under MAX_ROW. Phone: 375x812 leaves roughly 650 px, so 3 rows would be about 215 px. `MAX_ROW = 160` would cap that, giving about 4 rows. So the phone needs its own target **and** its own max.
- Tests and docs that pin "5 weeks", 72/64/160:
  - tests/unit/rows.test.ts:6, :9-13, :32-33, :38
  - tests/e2e/f2-fullpage.spec.ts:42, :51-54, :88, :104, :106
  - tests/e2e/us1-scroll.spec.ts:44 ("about 5 weeks visible")
  - specs/001-festival-calendar-ui/contracts/ui.md:21 ("72 px (64 px on phone) to 160 px tall, about 5 visible")
  - book/src/specs/architecture/700-adr/ADR-0001-fullcalendar-rolling-day-grid.md:18 ("sized to about 5 week rows")

## 2. Bars, segments, the 55 px band, "+N"
- FullCalendar draws one event segment per week row. `FestivalBar` is the content: line 1 is the name, line 2 the dots and "+N" (FestivalBar.tsx:77-153). It is about 28 px tall (:95).
- `dayMaxEventRows={true}` turns overflow into FullCalendar's "+N" link and body-level popover (RollingCalendar.tsx:420-421, :441-442).
- `measureGrid` reads cell and bar boxes relative to the scroller. It skips hidden measuring copies and bars collapsed behind "+N" (measure.ts:45-73, :64-67). It keeps the lowest bar bottom per row in `barBottoms` (:69).
- `stageSpans` builds one stage per festival per visible row: the widest run of cells where its bar is on top. It drops stages under 72x56 px (stage-layout.ts:29-31, :83-111).
- The "55 px band" is not in the app. It is the prototype's `BAR_ZONE_PX = 55` (spike/shared/stage.ts:23 in festival-friend-tracker-spike), written in specs/006-living-scenes/scenes.md:70-72. The app measures the real `barBottoms` instead, which is better: it follows how many bars are stacked.
- Day cells covered by a festival get `scene-cell bg-transparent!` when scenes are on, so the scene shows through (RollingCalendar.tsx:270-279).

## 3. How each input is handled today
- FullCalendar 7.1.5 listens to **`mousedown` and `touchstart` (passive), bubbling, on its own container** (node_modules/@fullcalendar/react/chunks/614d83de.js:127-128). It does not use pointer events.
- Event click: delegated bubbling `click` on `.internalEvent` (chunks/fead9d6f.js:1853-1854). The handler is `handleEventClick`, which opens the panel (RollingCalendar.tsx:243-246). FullCalendar also gives event harnesses `role=button` plus keyboard attributes (chunks/05217201.js:4116-4127).
- Day click: `DateClicking` fires when down and up land on the same hit and the touch did not scroll (614d83de.js:1219-1248).
  - The app only acts on it when `touch` is true: that is the phone two-tap range selection (RollingCalendar.tsx:228-241).
  - `TOUCH_QUERY = '(pointer: coarse), (max-width: 639px)'` (use-media-query.ts:22).
  - Between the two taps: the `range-start` cell class (:274) and the "Choisis le dernier jour" bar (:372-383). `cancelRangeSelection` clears it (:199).
- Desktop range: `selectable={!touch}` + `select` → `handleSelect` (RollingCalendar.tsx:248-251, :433-434). A plain single click on a day already opens the add form with one day. So a character click that leaks through on desktop would open "Ajouter un festival".
- Drag and stretch (D14, desktop only): `editable={!touch}`, `eventResizableFromStart`, drop and resize go to `handleEventChange` (:222-226, :425-432). `startMove`/`stopMove` hide the moving festival's stages (:255-264).
- Auto-scroll during a drag uses a React `onMouseDown` on the scroller, desktop only (:399).
- Scenes today:
  - `SceneOverlay` is a sibling **behind** the scroller: overlay `pointer-events-none absolute inset-0 z-0` (SceneOverlay.tsx:282-287), canvas also pointer-events none (:289-297), scroller `relative z-10` (RollingCalendar.tsx:395-401). The comment at RollingCalendar.tsx:384-386 explains why.
  - Hover is already found without taking the pointer. Passive `pointermove`/`pointerleave` listeners on the scroller feed `stageAt()`, which only does box math (SceneOverlay.tsx:44-49, :146-153, :227-265). `pointerdown`/`wheel`/`keydown` "calm" the intro (:246-254).
- The 768 px gate: `SCENES_QUERY = '(min-width: 768px)'` (use-media-query.ts:24).
  - Used by the overlay (SceneOverlay.tsx:101, :173), the day-cell class (RollingCalendar.tsx:267) and the card (CardStage.tsx:41, :73).
  - Tests that rely on it: tests/e2e/f3-scenes.spec.ts:131, :405, :422 ("phone: scenes stay off and the engine is never requested"), cross-tab.spec.ts:59, f3-gags-card.spec.ts:65/102/184, f3-hover.spec.ts:31, f3-motion.spec.ts:155.

## 4. How the prototype picks a character
- Listeners sit directly on each stage canvas: `pointermove`/`pointerenter`/`pointerleave`/`click` (opt-combined spike/shared/stage.ts:1360-1364).
- `pick` projects each character's chest point (`CHIBI_HEIGHT*0.45`) to the screen and takes the nearest one within `PICK_RADIUS_PX = 34` (stage.ts:1276-1297; spike stage.ts:31).
- A click pushes `{index, time, colour}` and shows the name bubble (1500 ms, stage.ts:1317-1330).
- In the app the canvas is under the scroller and never gets events, so this wiring cannot be copied as it is.

## 5. Festival card
- `FestivalPanel` is a Radix Sheet: from the right at ≥640 px with `sm:max-w-md` (448 px), or a bottom sheet `max-h-[85svh]` below that. The body has `px-4` (FestivalPanel.tsx:22-46).
- `CardStage`:
  - The box is **160 px tall**: `STAGE_HEIGHT = 160`, `FREE_HEIGHT = 104`, `CARD_DAYS = 7`, `CARD_SEGMENT = -1` (CardStage.tsx:22-29).
  - Its width is the panel width: about 416 px on desktop, about 343 px at 375. It follows a ResizeObserver (:120-127).
  - It is gated by `SCENES_QUERY` and uses the borrowed second WebGL context (`acquireCardEngine`, :86-107).
  - It is `aria-hidden` (:146-153).
- In `FestivalCard`, the stage sits in a `relative` wrapper with the dates pill top-left (FestivalCard.tsx:95-100). The next block is the Camping/Style `<dl>` (:102).
  - **The "Avant / Pendant / Après" switch fits right under that wrapper**, between :100 and :102: a 3-button segmented group (`role="group"`, `aria-pressed`), outside the aria-hidden box so it stays reachable.
  - At 160 px the card stage is barely taller than the new ~150 px calendar row. FR-033 asks for "larger", so raise `STAGE_HEIGHT` (about 200-220 px) and `FREE_HEIGHT` with it.

## 6. Branch 005-lazy-calendar (aaa42f2, not merged)
`git diff main...005-lazy-calendar --stat` shows 13 files.
- **src/App.tsx** loses about 375 lines. Everything moves into a new **src/features/shell/CalendarApp.tsx** (+352), including the `<RollingCalendar>` and `<FestivalCard>` usage that is at App.tsx:280-350 on main.
- **scripts/check-bundle.mjs** is rewritten into `assertLazy(key, …)`. Today it has `ENGINE = 'src/features/scenes/engine/scene-engine.ts'` (check-bundle.mjs:13).
- Also changed: src/main.tsx, src/features/shell/calendar-loader.ts (new), src/features/sync/useSync.ts, tests/unit/app.test.tsx, tests/e2e/f4-code-screen.spec.ts, and docs.
- It does **not** touch src/features/calendar/**, src/features/festival/**, src/features/scenes/**, src/domain/rows.ts or the row tests.
- Conflicts are likely only if 006 edits App.tsx (new props for ambiance or scene) or renames or moves the engine entry that check-bundle.mjs names.
- 006 today has changed only docs, specs and SCENE.md files under src/features/scenes/scenarios/ (`git diff main...HEAD --stat`), so nothing conflicts yet.

## Decisions
- Catch a click on a character with capture-phase listeners on the calendar scroller (`[data-calendar-scroller]`), placed before FullCalendar's container. On `pointerdown` (capture), hit-test the point against the characters' screen boxes. On a hit, mark the gesture as claimed and stop the `mousedown` and `touchstart` that follow from propagating. On the `click` (capture), play the reaction, show the name bubble and stop propagation. Clear the claim on `pointercancel` (touch scroll) or on the next `pointerdown`. If nothing is hit, do nothing: the event reaches FullCalendar unchanged (FR-021). — FullCalendar only listens to bubbling `mousedown`, `touchstart` and `click` on its own container (614d83de.js:127-128; fead9d6f.js:1853). A capture listener on an ancestor runs before all of them, and stopPropagation there hides the gesture from FullCalendar: no `select`, no `dateClick` (so no phone first tap), no `eventClick`, no drag. It also blocks the React `onMouseDown` auto-scroll, which is delegated at the React root. Native scrolling is untouched because nothing calls preventDefault, and FullCalendar's touchstart is passive anyway. On touch, `pointerdown.preventDefault()` would not suppress `touchstart` or `click`, so stopPropagation on each event type is required. The compatibility `mousedown` a phone sends after a tap must also be stopped: FullCalendar never saw the touchstart, so it would not know to ignore it. Hover reuses the passive `pointermove` already on the scroller (SceneOverlay.tsx:227-265). The canvas and overlay stay pointer-events none, and the bars stay on top. (alt: (a) Give the canvas pointer events above the scroller and re-dispatch misses with `elementFromPoint` plus synthetic events. Rejected: it breaks FullCalendar drags, scroll and hover classes, and native scroll cannot be re-dispatched. (b) Invisible per-character DOM hit boxes with pointer events. Rejected: one style write per character per frame, it fights the read-only measure pass (measure.ts:1-3), and it clutters the accessibility tree (FR-022). (c) Let `mousedown` through and cancel on `click`. Rejected: FullCalendar's `select` fires on mouseup, before `click`, and opens the add form.)
- Hit-test with a new engine method, `engine.pick(xScroller, yScroller) -> { festivalId, personId } | null`. It uses the projections from the last drawn frame and checks only stages whose box contains the point (reuse `stageAt`, SceneOverlay.tsx:44-49). Before testing, ignore any target inside `[data-testid=festival-bar]`, `[role=button]`, `a` or `button`, and any point above `barBottoms` for that row. Use a tight body box (head plus torso) in the calendar, not the prototype's 34 px radius. — FR-021 asks that misses be untouched. With up to 12 characters on a 170 px one-day stage, a 34 px radius would swallow almost every click on a covered day. Desktop range selection from covered cells and the phone first tap would then mostly stop working. Ignoring bars and "+N" keeps drag and stretch handles and bar clicks exactly as today (spec edge case at spec.md:166). The cost is box math only, with no layout reads during scroll, the same principle as T090. (alt: Keep the prototype's 34 px radius only in the card stage, where nothing else needs the click. Raycasting in three.js is precise but heavier than needed.)
- Keep the ambiance switch (FR-025/FR-026) in a small in-memory module store under src/features/scenes/ (useSyncExternalStore, like attendee-board.ts), read by both SceneOverlay and CardStage. Do not lift it into App.tsx. — It is memory only per page, never stored or synced, and it keeps App.tsx untouched. That avoids a textual conflict with 005-lazy-calendar, which moves App.tsx's calendar and card wiring into CalendarApp.tsx. (alt: Hold the state in App.tsx and pass it as props to RollingCalendar and FestivalCard. That conflicts with 005 at App.tsx:280-350.)
- Rows: replace the single target with `TARGET_WEEKS = 4` on desktop and `TARGET_WEEKS_PHONE = 3`, and add a phone max (about 240) or remove the max for the phone. Then update rows.test.ts, f2-fullpage.spec.ts, us1-scroll.spec.ts, contracts/ui.md:21 and ADR-0001:18 in the same batch. — `MAX_ROW = 160` caps 375x812 at about 4 rows, so FR-031's 3 rows cannot be reached otherwise. 1280x800 gives about 150 px rows, which matches scenes.md:69-72. (alt: Pass the target into computeRowHeight from the caller. That is equivalent, but the domain constant is easier to test.)
- Card: put the Avant/Pendant/Après group right under the stage wrapper (between FestivalCard.tsx:100 and :102), and raise CardStage `STAGE_HEIGHT` and `FREE_HEIGHT` for FR-033. — The switch stays outside the aria-hidden stage and readable next to the dates pill. A 160 px card stage is not "larger" than a 150 px calendar row. (alt: Overlay the switch on the stage bottom-right. That collides with the characters standing at the bottom (FestivalCard.tsx:93-94).)

## Risks
- Phone gate conflict: spec FR-032 and SC-008 want scenes on phones, but performance.md:198 says to keep the old rule (no 3D below 768 px) until the owner checks a real phone. Removing SCENES_QUERY flips many tests (f3-scenes.spec.ts:422 asserts the engine is never requested on phone; f3-scenes.spec.ts:131, f3-gags-card.spec.ts:65/102/184, cross-tab.spec.ts:59 and f3-hover.spec.ts:31 skip non-desktop projects).
- A tablet between 640 and 767 px with a coarse pointer uses two-tap selection but shows no scenes today. Wherever the gate ends up, the claim logic must run in both TOUCH_QUERY modes (two-tap and desktop select).
- On phone, a one-day cell is about 49 px wide (343/7), under MIN_STAGE_WIDTH 72 (stage-layout.ts:30). stageSpans drops the stage completely, so there is no decor at all, while spec.md:159 expects 'decor only, cast in the card'.
- Swallowing a pointerdown on a character means a desktop range drag or a phone first tap cannot start on a character pixel. That is acceptable under FR-021 only if the hit box is tight. A radius of about 34 px would make covered day cells nearly unclickable.
- Capture-phase stopPropagation also hides the press from SceneOverlay's own bubbling `pointerdown` calm listener (SceneOverlay.tsx:252). The claim handler must call calm itself.
- The hit-test must use the same frame as what is on screen. If the engine skips frames (hover/ambient presets, still mode), it has to keep the last projected boxes or project on demand.
- Merge order with 005-lazy-calendar: if 006 touches App.tsx or the engine entry path (check-bundle.mjs:13 ENGINE), expect conflicts in App.tsx/CalendarApp.tsx and check-bundle.mjs.

## Open
- Do scenes really go live below 768 px in 006, or does performance.md:198 hold until the real-phone check? This decides whether the phone tap path ships now or only gets tested in emulation.
- Which hit area for a character in the calendar: the body box, or a small radius such as 16-20 px? And should a press that becomes a drag (more than about 5 px movement) on a character be handed back to FullCalendar's range selection, or stay swallowed?
- Will 005-lazy-calendar merge before 006? If so, 006 should base on it and edit CalendarApp.tsx instead of App.tsx.
- What size should the card stage be for FR-033 (for example 200-220 px tall), and should the bottom sheet's 85svh limit change on phone?
- Should the 3-row phone layout keep MIN_ROW_PHONE 64 as a floor, and what happens on landscape phones (about 375 px tall)?