# Source Layout

One frontend project at the repository root. Domain logic and storage stay free of
React so unit tests run fast; the UI is grouped by feature.

## `src/`

- `main.tsx`: mounts `App` and loads `index.css`: Tailwind, the Golden Hour tokens (mirrored in `domain/golden-hour.ts`, see [Golden Hour Tokens](040-golden-hour-tokens.md)), the bundled latin Shrikhand and Bricolage Grotesque fonts.
- `App.tsx`: layout (header, calendar, panels; exactly the window height), opens and closes panels, returns focus to the control that opened them, shows the move toasts and runs "Annuler".
- `domain/`: pure TypeScript.
  - `types.ts`: `Festival`, `Person`, `Attendance`, `AppData`, `DATA_VERSION`.
  - `schema.ts`: zod schemas shared by the forms and the stored document.
  - `dates.ts`: `YYYY-MM-DD` arithmetic through UTC midnight, French formatting.
  - `rows.ts`: week row height from the space left under the header (72 px, 64 px on phone, to 160 px).
  - `palette.ts`: the 12 person colours. `id.ts`: UUIDs, also outside secure contexts.
  - `golden-hour.ts`: the Golden Hour colour constants, `CSS_TOKENS` (CSS token → hex, drift-tested against `index.css`) and the canvas-only palettes (skies, water, outfits, skin, hair, pants).
  - `contrast.ts`: WCAG `luminance`, `contrast` and `pickText` (ink, white or none on given stops).
  - `bar-colors.ts`: `BAR_PAIRS` (10 wristband gradient pairs from the Golden Hour constants) and `barColors(festivalId)` (pair `fnv1a(id) % 10`, text ink or white).
  - `seed.ts`: seeded randomness (`fnv1a`, `mulberry32`, `pick`, `range`, `shuffle`) for bars, scenes and gags; never `Math.random` for visuals, so a festival looks the same on every load.
  - `stage-layout.ts`: where scenes go, from measured boxes. `coveredDays` (days inside a festival, also used to drop the weekend tint), `weekIndex` (segment number of a week row for a festival), `stageSpans` (per row, the widest run of cells a festival's bars own, dropped under 72 × 56 px).
  - `scene-spec.ts`: `sceneSpec(input)`, the pure seeded description of one stage (kind, sky, characters, props, gags). The kind is drawn from `fnv1a(festivalId)` alone, so every row and the card stage of a festival share it; the rest from `fnv1a(id + ':' + segment)` in a fixed order (data-model.md "SceneSpec"). `isPsyStyle` and `sceneKind` hold the camping / psytrance rules.
  - `document.ts`: whole-document helpers shared by the store and the sync merge: `cleanAttendance`, `sameRecord` and `shareUnchanged` (T092 structural sharing).
- `sync/` (feature 004, pure: no React, no `localStorage`; see [Sync Client](065-sync-client.md)):
  - `types.ts`: wire types of the sync endpoint (`Change`, pulled rows, `PulledRows`, `PullPayload`, `PushResult`, `CheckResult`, `TransportResult`, `Transport`), `SyncState` and `SyncConfig`; server side in [Sync Server](060-sync-server.md).
  - `config.ts` (`readSyncConfig`), `diff.ts` (`diffChanges`), `queue.ts` (`enqueue`, `settle`, `batches`), `merge.ts` (`mergePulled`), `schema.ts` (zod for `fft:sync` and the server answers), `transport.ts` (`createRpcTransport`, the only network code).
  - `join.ts` (`firstJoin`, `rejoin`, `acceptToken`, `refuse`, `lockMinutes`, `CodeResult`) and `engine.ts` (`createSyncEngine`: cycle push → pull → merge, triggers, one cycle per tab, one syncing tab through `navigator.locks`, `submitCode`, `syncView`). Overview: [Multi-device Sync](060-multi-device-sync.md).
- `storage/store.ts`: the only module that touches `localStorage`.
  - Pure transforms `(data: AppData) => AppData`: `addFestival` and `updateFestival` (with the ticked people, in one write), `deleteFestival`, `toggleAttendance`, `markComing`, `setAttendees`, `moveFestivalDates`, `addPerson`, `updatePerson`, `deletePerson`.
  - `createAppStore(storage, now, { sync })`: a small external store; `update()` re-reads the stored document, applies the change, writes it whole, and rolls back if the write fails. With `sync: true` it also reads `fft:sync`, queues each save's diff, and offers `applySync` for sync results ([Sync Client](065-sync-client.md)).
  - `useAppData()`: React hook over `useSyncExternalStore`.
- `features/calendar/`
  - `RollingCalendar.tsx`: FullCalendar day grid over a long `visibleRange` inside a scroll container; rows refit when the scroller or the weekday header resizes (a web font landing after the first layout), keeping the last scrolled week in place; widens the range near either end; desktop drag selection and phone two-tap selection; desktop drag and stretch of bars ([ADR-0004](700-adr/ADR-0004-desktop-drag-editing.md)). Its FullCalendar options are kept stable, since a changed option re-renders every rendered week.
  - `grid-dom.ts`: DOM reads on the day grid (`visibleTop` below the sticky weekday header, `topWeek` = Monday of the first visible row), shared by the calendar's scroll position and the scene overlay's measure pass.
  - `range.ts`: initial range (26 weeks back, 79 ahead), `widenRange` (+26 weeks), month label of a week.
  - `FestivalBar.tsx` + `dots.ts`: bar content, name then dots and "+N" fitted to the bar width.
  - `MonthLabel.tsx`, `useDragAutoScroll.ts`: sticky month label, auto-scroll while dragging a selection or a bar near an edge.
- `features/scenes/`: the Golden Hour scene overlay (spec 003 Story 2, see [Scene Overlay](050-scene-overlay.md)).
  - `measure.ts`: `measureGrid(scroller)`, the one DOM read pass per layout. From `topWeek` it walks the visible week rows (stops at the first row starting below the scroller), and returns the 7 cell boxes of each row (`rowMonday` from the first cell), the box of every `festival-bar` with its festival id, and the lowest bar bottom per row. Boxes are relative to the scroller; empty bars (collapsed behind "+N") and bars hidden by `visibility` (FullCalendar's measuring copies) are skipped; it never writes to the DOM.
  - `useStages.ts`: dirty flags (scroll, resize, grid mutations, data, and the calendar's explicit `markStagesDirty` signal on drop, stretch and range growth) → one animation frame of `measureGrid` → `stageSpans` → cached `sceneSpec`; returns `{ stages, viewTop } | null`. `hideStagesOf(scroller, id)` hides a moving festival's stage during a drag or stretch.
  - `governor.ts`: the frame-time governor (pure, no `three`): an average of frame cost, as a share of the frame period in force (`AMBIENT_FPS` 12, `HOVER_FPS` 30), turns the scenes still (level 0 → 2); also the graphics-loss retry cap `createLossHistory` (see [Scene Overlay](050-scene-overlay.md#frame-loop-and-governor)).
  - `gag-mirror.ts`: `reportGag` / `watchGags`, the gag each stage plays now, from the renderer to the overlay's `data-gag` (no React, no `three`, imported by both chunks).
  - `jump-request.ts`: the attendee jump hand-off (003 R14), without React or DOM so the lazy engine may import it: `addedAttendees` (pure attendance diff), `jumpingCharacters`, and `requestJump` / `takeJump` (a `JumpRequest` held per `SceneSpec` in a `WeakMap`).
  - `SceneOverlay.tsx`: the `scene-overlay` root (state and readiness on every width), the lazy engine import and state machine, the `scene-canvas` and the invisible `scene-stage` markers. Mounted by `RollingCalendar.tsx` behind the scroller (overlay `z-0`, scroller `z-10` and transparent, wrapper `isolate`, sand on the section, `viewClass="bg-transparent!"`).
  - `engine/`: the lazy chunk, the only code importing `three` (see [Scene Overlay](050-scene-overlay.md#renderer)).
    - `scene-engine.ts`: `createSceneEngine(canvas, opts)`, the `running` / `still` / `paused` / `lost` state machine and readiness, scene cache, frame scheduling (12 fps beat, hovered stage eased to 30), context restore and its retry cap.
    - `renderer.ts`: one `WebGLRenderer` (antialias, pixel ratio ≤ 2), per-stage viewport and scissor below the weekday header, the `StageView` draw model (still picture blitted, live part posed over it), the aligned rAF loop (`createFrameLoop`, `beatTime`).
    - `legacy-stage.ts`: a 003 `BuiltScene` as a `StageView` until T108 (feature 006 T105).
    - `background.ts`: a stage's background (feature 006 T102): `fitCamera` (tilted orthographic camera over the free height), `stageFrame` (the ground window), `createBackground` (sky with its sun, ground), `riverWater` and the dancefloor `dust` (no renderer, unit-testable).
    - `build-scene.ts`: `buildScene(spec, size?)`, a stage's scene on its background, prop groups and characters (no renderer, unit-testable).
    - `characters.ts`: procedural chibis, shared geometries and cached toon materials, `CHARACTER_SCALE`, and `createCharacter(person, index, options?)`, the 006 scene character (looks seeded by person id, absolute pose helpers).
    - `scenario.ts`: the 006 scenario API (feature 006 T103): `Scenario`, `Stage`, `Character`, `Bounds`, the decor and scenario contexts (cast by person id, `ambiance`, `castHere`), `STILL_TIME`, `MAX_ACCENTS`; types only.
    - `bounds.ts`: `makeBounds(camera, near, size)`, a stage's `Bounds` (width class, rows, bars band, `ceiling`, `project`) from the fitted background camera (no renderer).
    - `still-picture.ts`: a stage's still picture (feature 006 T104): painted once through a throw-away multisampled target into a colour + depth target, blitted with its depth at the stage's viewport origin.
    - `batching.ts`: how a cast is drawn (feature 006 T106): one `BatchedMesh` for every plain opaque part plus instanced transparent character parts where `WEBGL_multi_draw` exists, the 003 character instancing otherwise (replaces `instancing.ts`).
    - `living-stage.ts`: one living stage (feature 006 T104): still part and live part of the graph, cast-only rebuild on a people change, the last leaver's farewell, clicks kept by person id, decor buffers freed after the still paint, capped async compile (no renderer).
    - `kit.ts`, `hand-props.ts`, `marks.ts`: the 006 scene kit: `walkTo`, a leaver's `goodbye` inside `FAREWELL_S`, `swarm`; one-draw hand props; comic marks drawn over everything.
    - `scenery.ts`, `flowers.ts`, `animals.ts`, `accents.ts`: the 006 decor kit: still-picture pieces and `mergeStatic`, flowers, small animals, and the moving accents (water, flag, bunting, smoke, flame, beam, swaying flower, animal), pure in time.
    - `props.ts`: `Piece` / `KindStage` interfaces and shared background props (lycra canopy and sails, speaker, flags, string-art mandala).
    - `activities/dancefloor.ts`: dancefloor moves (stomper, arms up, spinner, totem, DJ), the DJ `booth`, prop layout and crowd placement, the `confetti` gag.
    - `activities/circus.ts`: circus acts (juggler, poi, hoop, stilts, slackline, drums, lyra), each holding its apparatus, around the ring and big top; the `jugglerDrop` and `slacklineFall` gags.
    - `activities/river.ts`: river and camping kind (tipis on a meadow, campers on the bank, swimmers and a paddler on the lagoon); the `cannonballSplash` gag.
    - `activities/gags.ts`: the rare-gag schedule read on engine time (`playingGag`, `GAG_S`) and the hand-off from the renderer to the kinds.
    - `activities/jump.ts`: `createJumps`, the joyful jump of a just-added attendee's character, applied over the activity's pose and undone before its next update.
    - `shaders.ts`: the sky shader (gradient, retro sun, dunes, rounded window) and the river's water material.
  - `scenarios/<key>/`: the seven 006 scenes, one folder each with its `SCENE.md` (plain-words description, kept up to date with the code). They import `three`, so only the lazy engine may import them. Ported so far: `dance-circle/` (Le cercle, feature 006 T107): `index.ts` (the `danceCircle` scenario and its stage), `layout.ts` (landmarks from the bounds, ring, conga path, group photo rows), `acts.ts` (the act of each group size as pure per-frame data), `reactions.ts` (people-change walk and click solo), `pose.ts` (posing a character), `decor.ts` (backdrop and accents).
- `features/festival/`: `FestivalPanel` (Sheet, right on ≥ 640 px, bottom below; header slot for "Modifier"), `FestivalCard` (read mode, "Qui vient", "Je viens"), `CardStage` (the 160 px `card-stage` at the top of the card: sunset gradient, and on desktop with WebGL a second, short-lived scene engine drawing the festival's larger stage; see [Scene Overlay](050-scene-overlay.md#card-stage)), `FestivalForm`, `AttendeePicker` (tick boxes, shared by the card and the form).
- `features/people/`: `PeopleScreen`, `IdentityPicker`, `PersonDot`.
- `features/sync/` (feature 004, configured build only): `useSync` (one engine per app, the code screen gate), `CodeScreen` ("Code du groupe", "Entrer", errors and the "code changé" notice), `SyncStatus` (header indicator `synced` / `syncing` / `offline`).
- `features/shell/`: `Mandala` (decorative header SVG, two counter-turning string-art webs driven by `--dur-mandala` with Tailwind's `spin` keyframe; needs a `relative overflow-hidden` parent, hidden below 700 px; its web is also exported as `MandalaWeb` for the loader), `PageLoader.tsx` (`usePageLoader` + `PageLoader`: the desktop festive loader of T082, shown until the first scenes-ready, the first pointer down or key press, or 5 s) and `page-ready.ts` (latched first-scenes-ready signal, `markScenesReady` called by `SceneOverlay`, `onScenesReady` read by the loader).
- `components/ui/`: shadcn/ui components (generated, Checkbox and Sonner included; `form.tsx` written by hand).
- `lib/`: `cn()`, `useMediaQuery` with `WIDE_QUERY` (≥ 640 px), `TOUCH_QUERY` (coarse pointer or narrower), `SCENES_QUERY` (≥ 768 px, scenes on), `REDUCED_MOTION_QUERY` (still scenes) and `FINE_POINTER_QUERY` (hover-only effects), `whenIdle` (`when-idle.ts`: bounded idle callback shared by the overlay's lazy engine load and the engine's deferred rebuilds, kept out of the three chunk).

## `tests/`

- `tests/unit/`: Vitest + jsdom. `tests/e2e/`: Playwright, one spec per user story plus shell, cross-tab, accessibility, polish, screenshots and perf; feature 003 adds the `f3-*` specs (identity, scenes and scene input, WebGL smoke, motion, robustness, offline, gags and card stage), feature 004 the `f4-*` specs (code screen, sync, offline, code changed, local-only) over `tests/e2e/supabase-mock.ts` (`enableSync`, `mockSupabase`, `newDevice`). Rules: `tests/AGENTS.md`.
- `tests/sql/`: SQL integration tests of the Supabase migration on a throwaway `postgres:17` container (`npm run test:sql`). `tests/support/`: `fake-supabase.ts` (in-memory sync server), `sync-scenarios.ts` (scenarios shared by the SQL and the fake), `fake-transport.ts` (a `Transport` over the fake), `fake-browser.ts` (fake page events, `navigator.locks`, a `device()` builder) and `big-data.ts` (`bigData()`, shared by unit tests and Playwright).

## `supabase/`

- `migrations/20261129000000_fft_sync.sql`: the sync server (tables, `fft_*` functions, grants), see [Sync Server](060-sync-server.md).

## `scripts/`

- `check-bundle.mjs`: run by `npm run perf` after the production build; reads the Vite manifest and fails if `three` is in the entry's static graph or if `scene-engine.ts` is reached other than through a dynamic import ([ADR-0006](700-adr/ADR-0006-webgl-scene-overlay.md)).

## Data flow

1. A component calls an action from `useAppData()` (for example `toggleAttendance(festivalId)`).
2. The store re-reads `fft:data` (another tab may have saved) and applies the pure transform; a transform that throws (for example a name another tab just took) saves nothing.
3. With sync on, the diff of the save is queued in `fft:sync`, written first. Then the whole document is written back. If a write fails, `fft:sync` is restored, the UI keeps the stored state, and the banner shows.
4. Subscribers re-render; other tabs reload through the `storage` event ([ADR-0002](700-adr/ADR-0002-localstorage-and-cross-tab-sync.md)).
