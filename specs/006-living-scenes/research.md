# Research: Living scenes (feature 006)

Phase 0 of the plan. Seven read-only research agents (2026-12-11, workflow wf_3e4eb688-6a9) mapped
the current app, the prototype, the optimisation branch, data and sync, calendar input, tests and
docs, then a critic looked for gaps. Their full reports are kept in
[measurements/reports/plan-research/](./measurements/reports/plan-research/). Each decision below
says what was chosen, why, and what else was weighed. Paths are relative to the repository.

## R1. Port target: keep the app's shell, swap the engine behind it

- **Decision**: Keep the DOM-measured stage pipeline (`src/features/scenes/measure.ts`,
  `src/domain/stage-layout.ts` `stageSpans`/`coveredDays`, `useStages.ts` dirty/measure/onLayout loop,
  `after-paint.ts`, `src/features/shell/page-ready.ts`, `PageLoader.tsx`) and the overlay shell
  (`SceneOverlay.tsx`: root test id, `data-scene-state`, `data-scenes-ready`, stage markers, lazy
  `import()`). Keep the engine entry path `src/features/scenes/engine/scene-engine.ts` and its chunk name.
- **Rationale**: The pipeline already handles FullCalendar's hidden copies, "+N" and drag hiding and is
  unit-tested; about 12 e2e specs and the screenshot loop wait on the shell's attributes;
  `scripts/check-bundle.mjs:13` and `tests/e2e/helpers.ts:240-245` pin the entry path (also on branch 005).
- **Alternatives**: Port the prototype's own layout (duplicates FullCalendar stacking, rejected by
  ADR-0006); a new entry name (breaks the bundle check and 005 merge).

## R2. What the "old engine" removal deletes and what it keeps

- **Decision**: Delete `src/domain/scene-spec.ts` (keep `isPsyStyle` inside the new picker),
  `engine/activities/{dancefloor,circus,river,gags,jump}.ts`, `gag-mirror.ts`, `jump-request.ts` (its
  `addedAttendees` moves into the new cast diff), the governor's character cap and the 2.5 s intro.
  Keep and move the building blocks the prototype imports: chibi bodies and materials
  (`engine/characters.ts`, `shaders.ts`), props (`engine/props.ts`), sky/ground/water/sun extracted
  from `build-scene.ts` into `engine/background.ts`, single-surface renderer (`engine/renderer.ts`:
  scissor per stage, `loseLater`/`claim`, `__fftSceneInfo` test hook). `engine/instancing.ts` is
  replaced by the measured batching (R7).
- **Rationale**: FR-041 removes the 003 behaviour; the prototype's look depends on the 003 blocks
  (spike `shared/character.ts:3-6`, `stage.ts:11-13`, ten scenario imports of `engine/props`).
- **Alternatives**: Delete everything and redraw characters and props (changes the approved look).

## R3. Prototype engine → app files

- **Decision** (from spike `shared/**`, about 2,900 lines, and 7 scenarios, about 10,800 lines):
  - `shared/types.ts` → `engine/scenario.ts`. Identity becomes the **person id**
    (`people: {id, colour, name}[]`, clicks and changes keyed by id). `Bounds.days: 1|3|7` becomes a
    width class from the stage width. Contexts gain `ambiance` and `castHere`. The `farewell` and
    `keepClicks` opt-ins become always-on behaviour.
  - `shared/stage.ts` → `engine/bounds.ts` (pure), `engine/still-picture.ts` (colour + depth target,
    multisampled paint, blit with origin offset), `engine/living-stage.ts` (rebuild, change, farewell,
    kept clicks), `engine/picking.ts` (projection pick). Drop readouts, URL params, freeze/warm,
    `bake=0`, fallback palette, `DAY_PX`, error UI.
  - `shared/character.ts` → merged into `engine/characters.ts`; looks seeded by person id.
  - `shared/kit.ts` → pure parts (`peopleChange`, `peopleDiff`, `sinceChange`, `timeline`,
    `FAREWELL_S`) to `src/domain/scene-people.ts`; three.js parts to `engine/kit.ts`,
    `engine/hand-props.ts`, `engine/marks.ts`.
  - `shared/motion.ts` → `src/domain/motion.ts`, with the duplicated `yawTo` (×4), `seg` (×2),
    spot mix (×2) and `lerpAngle`/`wrapAngle` merged.
  - `shared/scenery.ts` → `engine/scenery.ts`, `engine/flowers.ts`, `engine/animals.ts`.
  - `shared/accents.ts` → `engine/accents.ts`.
  - `scenarios/<key>.ts` → `src/features/scenes/scenarios/<key>/{index,layout,acts,reactions,decor}.ts`
    next to its `SCENE.md`, closures in `build` hoisted to module functions, `days` checks replaced by
    width checks, packing beyond 12 people.
- **Rationale**: The project bans functions inside functions where a module function fits, long files
  and duplicated helpers; the spike has no `any` or TODO but has `!` at swim.ts:311 and stage.ts:657 and
  a ground found by child index (stage.ts:379).
- **Not ported**: `spike/main.ts`, `index.html`, `shot.mjs`, `diff.mjs`, `board/**`, `bench/**`,
  `tests/**` (ideas only), `sheet.mjs`, `swim/check.ts`, `_example.ts`, opt `opt.ts`, `pixels.ts`,
  `lod.ts`, `blend-instances.ts`.

## R4. Person identity and repeated colours

- **Decision**: Every lookup keyed by shirt colour in the prototype (kit.ts:52-86, stage.ts:169-180,
  436, 589, character.ts:20-23, spin-jam.ts:43-46) is keyed by person id.
- **Rationale**: The app palette has 12 colours with no uniqueness rule (`src/domain/schema.ts:168`) and
  FR-004 allows more than 12 attendees, so colours repeat.
- **Alternatives**: Forbid duplicate colours (changes the data model, contradicts FR-004).

## R5. Colours (constitution V, FR-002, FR-042)

- **Decision**: About 29 new named constants in `src/domain/golden-hour.ts` (flowers ×5, stem, hearts,
  animals ×8, beak, eye, stones, wood…; 31 distinct hex values in the ported files, two already exist).
  Extend `tests/unit/no-color-literals.test.ts` to catch numeric `0x` colours. A unit test checks that
  no decor constant is within the existing person-colour distance (60 RGB) of a `PERSON_COLORS` entry;
  the 7 decor colours that fail today (for example `#FF5A1F`, 28 from `#EA580C`) are shifted.
  Delete `SKY_DANCEFLOOR/CIRCUS/RIVER`; keep `WATER_*`, `SUN_*`, `SCENE_*` where the moved blocks use them.
- **Rationale**: `src/features/` must hold no colour literal; a decor colour close to a person colour
  would read as a person.

## R6. Quality floor (FR-034, ADR-0009)

- **Decision**: Fixed code paths, no switches: `MAX_PIXEL_RATIO = 2`, renderer `antialias: true`, still
  picture painted once into a throw-away multisampled target and copied (opt `stillmsaa`, memory freed
  after the paint). The card stage uses the same settings. On a second graphics loss within a minute,
  the renderer restarts with `antialias: false`; on a third, scenes go `unsupported` (retry cap that
  `scene-engine.ts:438-444` lacks today).
- **Rationale**: Owner rejected lower resolution (D63) and accepted about 100 MB for smooth character
  edges (D69); about 130 MB is estimated for the single surface, never measured; phones may refuse it.
- **Alternatives**: FXAA pass (saves about 91 MB, not built; kept as the next lever in performance.md).

## R7. Draw batching (FR-039)

- **Decision**: Port opt `batchall` + `fxinst` as plain behaviour, chosen at run time by
  `renderer.extensions.has('WEBGL_multi_draw')`; without it, draw parts one by one through the existing
  instanced path. Guard the unlit shader-chunk patch with a test that fails if three renames the chunk.
  On a people change, rebuild only the cast batch (opt `keepdecor`).
- **Rationale**: 35 → 9 draw calls per scene, 3× fewer per page, same picture
  (measurements/reports/zz-combined.md); Firefox rose 35 → 101 without multi-draw (batching-judge.md).

## R8. Frame scheduling on one surface (FR-035, FR-036)

- **Decision**:
  - One frame loop (`createFrameLoop`, renderer.ts) with **aligned ticks**: an ambient stage draws when
    `floor(now / 83.33 ms)` changes (opt `alignticks`), not on a `now - last` threshold (which gave
    10.7 fps instead of 12).
  - While a stage is hovered, the canvas runs at 30; ambient stages keep their held beat. Option "a"
    (re-render them at the held beat time on every frame) cost +13 points of main thread on a 16-stage
    page, so T132 switched to option "b": per-stage last-beat copies of the canvas
    (`engine/beat-picture.ts`), copied back between beats (performance.md, "In the app").
  - Hover wake and settle reuse the app's `smooth(mix)` with `WAKE_S 0.3`, `SETTLE_S 0.5`.
  - Empty stages, reduced motion and stages without change copy their cached still and are never
    re-rendered; off-screen stages are not drawn (the app's stage-rectangle visibility; opt
    `offscreenio` not ported). Tab hidden: loop stopped.
  - The governor keeps only its still-mode level for slow devices (detail `0` or `2`), re-tuned to
    the 12/30 budget; level 1 (3 characters, 20 fps) is removed.
  - Parallel shader compile at build (opt `asyncbuild`) with the app's 3 s cap as fallback; decor
    buffers freed after the still paint (opt `freedecor`).
- **Rationale**: Measured gains and limits in performance.md; the governor's character cap breaks
  FR-001/FR-004; the rejected switches (nap, rr, scissor, lean, flip, lod, gov) are not retried.

## R9. Scenario clock and determinism (FR-014)

- **Decision**: Scene time = `performance.now()` seconds quantised to the stage's beat (1/12 s ambient,
  1/30 s hovered), shared by all stages; each stage keeps `changeTime` and kept clicks on that clock.
  Tests drive time with Playwright `page.clock` and unit tests call scenario `update(t)` directly.
- **Rationale**: Same inputs → same picture; a per-stage clock that pauses (spike stage.ts:229, 542)
  would replay walk-ins after a pause.

## R10. Click and tap on a character (FR-019 to FR-021)

- **Decision**: Capture-phase listeners on the calendar scroller (`[data-calendar-scroller]`):
  `pointerdown` hit-tests the point with a new `engine.pick(x, y) → {festivalId, personId} | null`
  using the last drawn frame's projections, only in stages whose box holds the point, ignoring targets
  inside `[data-testid=festival-bar]`, buttons and links and points above the row's bar band. On a
  hit, stop propagation of the following `mousedown`/`touchstart`/`click` (never `preventDefault`, so
  native scroll stays), play the reaction and show the bubble; the claim ends on `pointercancel` (the bubble stays, a
  tap turned pan keeps the name) and the next `pointerdown` replaces or clears the bubble. Hit area = head + torso box in the calendar; the prototype's 34 px radius only in the
  card stage. The handler calls the overlay's `calm` itself.
- **Rationale**: FullCalendar listens to bubbling `mousedown`, `touchstart`, `click` on its container;
  a capture listener on an ancestor runs first; misses reach it untouched.
- **Alternatives**: Canvas with pointer events and re-dispatch (breaks drags and native scroll);
  invisible DOM hit boxes per character (style writes every frame, accessibility clutter); cancel on
  `click` only (FullCalendar `select` fires on mouseup first).

## R11. Name bubbles (FR-020, FR-022)

- **Decision**: A React layer `NameBubbles.tsx`, `aria-hidden`, `pointer-events: none`, at z-20 inside
  the calendar's isolate wrapper (above bars), positioned from the engine's projected head point,
  French text from the person's name; added to the print-hide rule (`src/index.css:262-268`).
- **Rationale**: A bubble in the z-0 overlay would hide under bars (RollingCalendar.tsx:384-401);
  WebGL text would lose French typography.

## R12. Cast segment and narrow stages (FR-005, edge cases)

- **Decision**: New pure function `castSegment(spans, today)` in `src/domain/stage-layout.ts`: among the
  festival's segments at least `MIN_CAST_WIDTH` (90 px) wide, the one holding today during the
  festival, else the widest, first on a tie; none → cast only in the card. `MIN_DECOR_WIDTH` (40 px)
  replaces `MIN_STAGE_WIDTH` 72 for decor-only stages. Width classes for scenes: narrow (< 260 px),
  medium (< 700 px), wide.
- **Rationale**: A phone one-day cell is about 49 px; today's 72 px minimum drops it.
- **Amended (T136)**: chosen from the festival's dates over all its week rows (`castSegmentOf(festival,
  dayWidth, today)`), not among the rows in view: otherwise scrolling the wide row away made the
  cast pop in on the narrow one (FR-008).

## R13. Ambiance (FR-023 to FR-026a)

- **Decision**: Pure `ambianceFor(festival, today)` in `src/domain/ambiance.ts`; viewer overrides in a
  memory-only module store `src/features/scenes/ambiance-store.ts` (`useSyncExternalStore`), read by
  the overlay and the card; not in `App.tsx` (keeps clear of branch 005, which moves App wiring). The
  switch is a radio group of three toggle buttons under the card stage. Changing ambiance or scene
  cross-fades with the existing wake/settle mix (about 0.3 s). "Before" and "after" acts are shared
  helpers `engine/ambiances.ts`, placed in each scene's decor through a per-scenario spot list.
- **Rationale**: Memory-only by FR-026; shared acts by session call; no prototype exists for them, so
  they are new design work (SC-002 review includes them).

## R14. Scene choice data (FR-027 to FR-030)

- **Decision**: Optional `scene?: SceneKey` on `Festival`, absent = Automatique, never `null`.
  `DATA_VERSION` 2 → 3; the v2 reader accepts the document and only rewrites the version on the next
  save. zod field tolerant: `z.enum(SCENE_KEYS).optional().catch(undefined)`, so an unknown key from a
  future version reads as Automatique instead of invalidating the festival. Writers strip an explicit
  `scene: undefined` (zod 4 keeps it) so `sameRecord` keeps sharing. Version-3 "newer document"
  fixtures in `store.test.ts` and `store-v2.test.ts` move to version 4. **No SQL change**:
  `festivals.data` is opaque jsonb with only an object and 32 KB check (migration sql:54, 309-311).
- **Rationale**: FR-030 and constitution I; a strict enum would make festivals vanish
  (`merge.ts:108-109`) or back up the document (`store.ts:223`).
- **Accepted risk**: a stale tab of the old version that saves a festival drops `scene` for the group.

## R15. Scene picker (FR-027, FR-028)

- **Decision**: Pure `pickScene(festival)` in `src/domain/scene-pick.ts` with the FR-028 rule order,
  accent- and case-insensitive word matching (reusing `isPsyStyle`). The form gets a native `<select>`
  "Scène" with "Automatique (…current pick…)" and the seven French names; the card read mode shows the
  scene name next to the dates.
- **Rationale**: A native select is accessible and fits 375 px; shadcn has no select installed yet.

## R16. Rows and layout (FR-031)

- **Decision**: `TARGET_WEEKS = 4` desktop, `TARGET_WEEKS_PHONE = 3`, phone row max raised to 240
  (`MAX_ROW` 160 caps 375×812 at about 4 rows). Update `tests/unit/rows.test.ts`,
  `tests/e2e/f2-fullpage.spec.ts:47-55`, `us1-scroll.spec.ts:44, :57`, `contracts/ui.md:21`, ADR-0001:18.

## R17. Phones (FR-032)

- **Decision**: Remove the 768 px gate (`SCENES_QUERY`, used in 4 places and by `PageLoader.wanted()`);
  scenes, card stage and loader also on phones. Update the contract line (ui.md:40), ADR-0006's
  "phone widths never download the engine", `perf.spec.ts:105`, `screenshots.spec.ts:156-163`,
  `f3-scenes.spec.ts:422` and the specs that skip non-desktop projects.

## R18. Card stage (FR-033)

- **Decision**: Keep `CardStage.tsx` and the warm second context of `card-engine.ts` (dropping its
  governor coupling at :262). Stage height 160 → 220 px with the whole cast, the larger pick radius and
  the ambiance switch right under it (between FestivalCard.tsx:100 and :102). On phones the bottom
  sheet keeps its 85svh limit.

## R19. Tests (constitution III, IV)

- **Decision**:
  - Port the 16 prototype checks as **Vitest** tests on the scene graph per scene (cast count and
    colours, no teleport, inside the stage, below the bar band, determinism, click changes the pose,
    walk-in/out timing, more than 12, segment, ambiance), in jsdom without WebGL, like the existing
    build-scene tests; plus a 60 Hz pose sampler per scene (from swim/check.ts).
  - **e2e**: WebGL off by default in `seed()`; scene specs opt in. Rewrite the overlay, hover, card and
    phone specs; new specs for click pass-through (FR-021), ambiance switch and reload, scene choice and
    sync (`page.route`), rows. Delete the 003 gag, jump, intro and kind specs.
  - A small opt-in `@scenes` pixel suite (shirt pixels, bar band with the msaa allowance) outside
    `npm run e2e`.
  - Screenshots: `npm run screenshots` keeps one capture per scene plus key states (empty, 1, 5,
    before, after, card, phone); a separate `@gallery` tag captures 7 scenes × 4 group sizes × 3
    ambiances for SC-002.
  - Perf: `npm run perf` (SC-004) stays; SC-005 is measured with the prototype bench method on the
    owner's laptop (quickstart).
- **Rationale**: The spike pixel suite takes 10-15 min on software GL; scenes blocked the tab 3-4.6 s
  under software GL (commit beb9d5e).

## R20. Stage markers for tests (contracts)

- **Decision**: Keep `data-festival-id`, `data-segment`, `data-characters`, `data-attendee-characters`,
  `data-stage-active`; replace `data-scene-kind` values with the seven keys; add `data-cast`
  (`"true"` on the cast segment), `data-ambiance` (`before|during|after`), `data-reaction` (person id
  while a click reaction plays), `data-walking` (`in|out` while a join or leave plays); remove
  `data-gag-at`, `data-gag`, `data-jump`.

## R21. Documentation

- **Decision**: Rewrite `book/src/specs/architecture/050-scene-overlay.md`; amend ADR-0006 (phones,
  quality) and ADR-0007 (batching superseded by multi-draw with fallback); ADR-0009 → Accepted; update
  `800-limits-roadmap.md`, `040-golden-hour-tokens.md`, `contracts/ui.md`, `AGENTS.md` (SCENE.md rule
  stays); each `SCENE.md` "As built". All in the batch that changes the code they describe.

## R22. Merge with branch 005-lazy-calendar

- **Decision**: 006 stays based on `main`; it does not touch `App.tsx` (R13) and keeps the engine entry
  path (R1). Expected conflicts at merge time: `AGENTS.md`, `040-golden-hour-tokens.md`,
  `check-bundle.mjs`. Whichever merges second resolves them.

## R23. Power baseline (SC-005)

- **Decision**: Baseline = prototype "before" wall of performance.md (16 scenes, one hovered, real
  graphics card): main thread about 11 % of one core. Idle = tab hidden, no visible stage with
  attendees, or reduced motion → no frame drawn.
- **Rationale**: The 003 app is still unless hovered, so FR-035's 12 fps ambient can never match it.
