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
  - `rows.ts`: week row height from the space left under the header: 4 weeks (3 on phone), at least 72 px (64 px on phone), no upper limit.
  - `palette.ts`: the 12 person colours. `id.ts`: UUIDs, also outside secure contexts.
  - `golden-hour.ts`: the Golden Hour colour constants, `CSS_TOKENS` (CSS token → hex, drift-tested against `index.css`) and the canvas-only palettes (`SCENE_SKIES` per scene and `PORTRAIT_SKY`, water, outfits, skin, hair, pants, scene decor).
  - `contrast.ts`: WCAG `luminance`, `contrast` and `pickText` (ink, white or none on given stops); `rgbOf` (bytes of `#rgb` or `#rrggbb`), also the scene textures' hex parser.
  - `bar-colors.ts`: `BAR_PAIRS` (10 wristband gradient pairs from the Golden Hour constants) and `barColors(festivalId)` (pair `fnv1a(id) % 10`, text ink or white).
  - `seed.ts`: seeded randomness (`fnv1a`, `mulberry32`, `pick`, `range`, `shuffle`) for bars, scenes and clicks; never `Math.random` for visuals, so a festival looks the same on every load.
  - `stage-layout.ts`: where scenes go, from measured boxes. `coveredDays` (days inside a festival, also used to drop the weekend tint), `weekIndex` (segment number of a week row for a festival), `stageSpans` (per row, the widest run of cells a festival's bars own, dropped under 40 × 56 px, `MIN_DECOR_WIDTH`), `widthClass` and `castSegmentOf` (the one week row that carries the cast, at least `MIN_CAST_WIDTH` 90 px, from the dates so scrolling never moves it).
  - `document.ts`: whole-document helpers shared by the store and the sync merge: `cleanAttendance`, `sameRecord` and `shareUnchanged` (T092 structural sharing).
- `sync/` (feature 004, pure: no React, no `localStorage`; see [Sync Client](065-sync-client.md)):
  - `types.ts`: wire types of the sync endpoint (`Change`, pulled rows, `PulledRows`, `PullPayload`, `PushResult`, `CheckResult`, `TransportResult`, `Transport`), `SyncState` and `SyncConfig`; server side in [Sync Server](060-sync-server.md).
  - `config.ts` (`readSyncConfig`), `diff.ts` (`diffChanges`), `queue.ts` (`enqueue`, `settle`, `batches`), `merge.ts` (`mergePulled`), `schema.ts` (zod for `fft:sync` and the server answers), `transport.ts` (`createRpcTransport`, the only network code).
  - `join.ts` (`firstJoin`, `rejoin`, `acceptToken`, `refuse`, `lockMinutes`, `CodeResult`) and `engine.ts` (`createSyncEngine`: cycle push → pull → merge, triggers, one cycle per tab, one syncing tab through `navigator.locks`, `submitCode`, `syncView`). Overview: [Multi-device Sync](060-multi-device-sync.md).
- `domain/edits.ts`: the pure edits `(data, …) => AppData` of the stored document: `emptyData`, `addFestival` and `updateFestival` (with the ticked people, in one write), `deleteFestival`, `toggleAttendance`, `markComing`, `setAttendees`, `moveFestivalDates`, `addPerson`, `updatePerson`, `setOutfit`, `deletePerson`.
- `storage/`: the only folder that knows the stored document.
  - `keys.ts`: the key names (`DATA_KEY`, `ME_KEY`, `SYNC_KEY`, the backup prefixes), the banner texts `storageMessages`, and the `StorageLike`, `AppState` and `AppStore` types; screens read it without pulling in the reader or the store.
  - `read.ts`: reading, migrating and backing up over an injected `StorageLike` (`readData`, `loadState`, `validMe`, `readSync`, `latestBackup`, `restore`, `keepQueuedMeanwhile`): loading never writes a valid document, and an unreadable value is kept under a backup key.
  - `store.ts`: the live store, the only module that names `window.localStorage`. `createAppStore(storage, now, { sync })` is a small external store; `update()` re-reads the stored document, applies an edit from `domain/edits.ts`, writes it whole, and rolls back if the write fails. With `sync: true` it also reads `fft:sync`, queues each save's diff, and offers `applySync` for sync results ([Sync Client](065-sync-client.md)). `getAppStore()` is the app's one store, with the cross-tab listener.
- `features/calendar/`
  - `RollingCalendar.tsx`: FullCalendar day grid over a long `visibleRange` inside a scroll container; rows refit when the scroller or the weekday header resizes (a web font landing after the first layout), keeping the last scrolled week in place; widens the range near either end; desktop drag selection and phone two-tap selection; desktop drag and stretch of bars ([ADR-0004](700-adr/ADR-0004-desktop-drag-editing.md)). Its FullCalendar options are kept stable, since a changed option re-renders every rendered week.
  - `calendar-surface.tsx`: the Golden Hour look of the FullCalendar grid through its hooks (event content, day top, day header, the class constants), module-level so the FullCalendar options keep their identity ([ADR-0004](700-adr/ADR-0004-desktop-drag-editing.md)).
  - `range.ts`: initial range (26 weeks back, 79 ahead), `widenRange` (+26 weeks), month label of a week.
  - `FestivalBar.tsx` + `dots.ts`: bar content, name then dots and "+N" fitted to the bar width.
  - `MonthLabel.tsx`, `use-drag-auto-scroll.ts`: sticky month label, auto-scroll while dragging a selection or a bar near an edge.
- `features/scenes/`: the Golden Hour scene overlay (spec 003 Story 2, see [Scene Overlay](050-scene-overlay.md)). Three folders: `overlay/` (React), `engine/` and `scenarios/` (drawing, no React); a feature above the overlay imports neither of the last two.
  - `overlay/`: the React side, in the calendar chunk.
    - `measure.ts`: `measureGrid(scroller)`, the one DOM read pass per layout. From `topWeek` it walks the visible week rows (stops at the first row starting below the scroller), and returns the 7 cell boxes of each row (`rowMonday` from the first cell), the box of every `festival-bar` with its festival id, and the lowest bar bottom per row. Boxes are relative to the scroller; empty bars (collapsed behind "+N") and bars hidden by `visibility` (FullCalendar's measuring copies) are skipped; it never writes to the DOM.
    - `use-stages.ts`: dirty flags (scroll, resize, grid mutations, data, and the calendar's explicit `markStagesDirty` signal on drop, stretch and range growth) → one animation frame of `measureGrid` → `stageSpans` → `castSegmentOf`; returns `{ stages, viewTop } | null`, each stage with its festival's cast (by person id, attendance order), scene, ambiance and cast flag. `hideStagesOf(scroller, id)` hides a moving festival's stage during a drag or stretch.
    - `ambiance-store.ts` (T124): the viewer's per-festival ambiance overrides, page memory only (`useSyncExternalStore`): `ambianceOf(festival, today)` = override or `ambianceFor`, `useAmbiance`, `setAmbianceOverride`; read by `useStages` and `CardStage`, written by `features/festival/AmbianceSwitch.tsx`.
    - `SceneOverlay.tsx`: the `scene-overlay` root (state and readiness on every width), the lazy engine import and state machine, the `scene-canvas`, the hover and press handling. Mounted by `RollingCalendar.tsx` behind the scroller (overlay `z-0`, scroller `z-10` and transparent, wrapper `isolate`, sand on the section, `viewClass="bg-transparent!"`).
    - `StageMarker.tsx`: the invisible `scene-stage` marker of one stage (scene, cast segment, ambiance, walk, reaction), memoised so a change re-renders one marker.
    - `overlay-geometry.ts`: `coveredBox` (the box the open dialogs cover, for the touch boost) and `stageAt` (the stage under a scroller point, for hover).
    - `NameBubbles.tsx`, `after-open.ts`, `after-paint.ts`: the name bubbles over a hovered or clicked character, and the waits for a sheet's open animation and for the next paint, shared by the calendar, the card stage and the outfit preview.
    - `card-engine.ts`: the one warm engine of the card stage and the outfit preview (`acquireWarmEngine`), and their only way to the engine: `loadSceneEngine` (dynamic import), the `EngineModule`, `SceneHit` and `SceneStage` types.
  - `engine/`: the lazy chunk, the only code importing `three` (see [Scene Overlay](050-scene-overlay.md#renderer)).
    - `scene-engine.ts`: `createSceneEngine(canvas, opts)` and the `SceneStage` type the overlay hands it, the `running` / `still` / `paused` / `lost` state machine and readiness, one living stage per stage key (cast changes played, not rebuilt), the prewarm samples, frame scheduling (12 fps beat, hovered stage eased to 30), the markers' status, context restore and its retry cap.
    - `governor.ts`: the frame-time governor (pure, no `three`): an average of frame cost, as a share of the frame period in force (`AMBIENT_FPS` 12, `HOVER_FPS` 30), turns the scenes still (level 0 → 2); also the graphics-loss retry cap `createLossHistory` (see [Scene Overlay](050-scene-overlay.md#frame-loop-and-governor)).
    - `renderer.ts`: one `WebGLRenderer` (antialias, pixel ratio ≤ 2), per-stage viewport and scissor below the weekday header, still picture blitted and live part posed over it.
    - `renderer-types.ts`: the draw model shared by the renderer and the engine (`StageView`, `DrawItem`, `StageRenderer` and its options).
    - `frame-loop.ts`: the aligned rAF loop (`createFrameLoop`, `beatTime`).
    - `context-claims.ts`: `claim` and `loseLater`, so a renderer disposed and recreated on the same canvas (StrictMode, HMR) keeps its WebGL context.
    - `background.ts`: a stage's background (feature 006 T102): `fitCamera` (tilted orthographic camera over the free height), `stageFrame` (the ground window), `createBackground` (sky with its sun, ground), `riverWater` and the dancefloor `dust` (no renderer, unit-testable).
    - `materials.ts`: the shared toon materials (one cached per colour, `toon`, `toonVertexColors`, `tinted`), the geometry table `G`, `mesh`, `stretch` and `bakeParts`.
    - `characters.ts`: procedural chibis built from `materials.ts`, `CHARACTER_SCALE`, `sceneLights`, and `createCharacter(person, index, options?)`, the 006 scene character (looks seeded by person id, absolute pose helpers).
    - `scenario.ts`: the 006 scenario API (feature 006 T103): `Scenario`, `Stage`, `Character`, `Bounds`, the decor and scenario contexts (cast by person id, `ambiance`, `castHere`), `STILL_TIME`, `MAX_ACCENTS`; types only.
    - `bounds.ts`: `makeBounds(camera, near, size)`, a stage's `Bounds` (width class, rows, bars band, `ceiling`, `project`) from the fitted background camera (no renderer).
    - `still-picture.ts`: a stage's still picture (feature 006 T104): painted once through a throw-away multisampled target into a colour + depth target, blitted with its depth at the stage's viewport origin.
    - `batching.ts`: how a cast is drawn (feature 006 T106): `createCastDraw` picks one `BatchedMesh` for every plain opaque part plus instanced transparent character parts where `WEBGL_multi_draw` exists (`stage-batch.ts`), the 003 character instancing otherwise (`character-instancing.ts`); `hasMultiDraw`.
    - `draw-helpers.ts`: what both drawers share: the source layer, mesh lookups, the guarded shader patches, and the single module state (white instance and batch materials, prepared batch geometries).
    - `living-stage.ts`: one living stage (feature 006 T104): still part and live part of the graph, cast-only rebuild on a people change, the last leaver's farewell, clicks kept by person id, decor buffers freed after the still paint, capped async compile (no renderer).
    - `farewells.ts`: chained farewells (feature 006 T110): an earlier change's leavers keep walking off in a build of their own, dropped when their farewell ends.
    - `kit.ts`, `hand-props.ts`, `marks.ts`: the 006 scene kit: `walkTo`, a leaver's `goodbye` inside `FAREWELL_S`, `swarm`; one-draw hand props; comic marks drawn over everything.
    - `scenery.ts`, `treeline.ts`, `static-merge.ts`, `flowers.ts`, `animals.ts`: the 006 decor kit: still-picture pieces, the sun clearing and treeline (`sunGap`, `addOutside`, `treeline`), `mergeStatic`, flowers, small animals.
    - `accent-water.ts`, `accent-cloth.ts`, `accent-fire.ts`, `accent-living.ts` on `accent-helpers.ts`: the moving accents, pure in time and one draw each (river and waterfall; flag and bunting; smoke and flame; swaying flower and animal).
    - `props.ts`: the `Piece` interface, the colour aliases (`WOOD`, `PINK`, `VIOLET`, `GOLD`) and the 003 background props the scenery reuses (lycra sails, speaker, flags, string-art mandala, tents, festoon, campfire, tipi, bush); their cached materials (`flat`, painted fabrics, lycra) live in `prop-materials.ts`.
    - `ambiances.ts` on `ambiance-layout.ts` and `ambiance-acts.ts`: the shared before/after acts (`ambianceStage`), the tent and sleep-pile spots, and the campers' and sleepers' poses.
    - `shaders.ts`: the sky shader (gradient, retro sun, dunes, rounded window) and the river's water material.
  - `scenarios/<key>/`: the seven 006 scenes, one folder each with its `SCENE.md` (plain-words description, kept up to date with the code). They import `three`, so only the lazy engine may import them. Every festival shows Le cercle until the six others are wired (T118). Ported so far: `dance-circle/` (Le cercle, feature 006 T107): `index.ts` (the `danceCircle` scenario and its stage), `layout.ts` (landmarks from the bounds, ring, conga path, group photo rows), `acts.ts` (the act of each group size as pure per-frame data), `reactions.ts` (people-change walk and click solo), `pose.ts` (posing a character), `decor.ts` (backdrop and accents).
- `features/festival/`: `FestivalPanel` (Sheet, right on ≥ 640 px, bottom below; header slot for "Modifier"), `FestivalCard` (read mode, "Qui vient", "Je viens"), `AmbianceSwitch` (the "Avant" / "Pendant" / "Après" radio group under the card stage), `CardStage` (the 160 px `card-stage` at the top of the card: sunset gradient, and on desktop with WebGL a second, warm scene engine drawing the festival's living stage with its whole cast; see [Scene Overlay](050-scene-overlay.md#card-stage)), `FestivalForm`, `AttendeePicker` (tick boxes, shared by the card and the form).
- `features/people/`: `PeopleScreen`, `IdentityPicker`, `PersonDot`, and the outfit picker of feature 007 (`OutfitPicker`, `OutfitPreview`, `OutfitInvite`).
- `features/sync/` (feature 004, configured build only): `useSync` in `use-sync.ts` (one engine per app, the code screen gate), `CodeScreen` ("Code du groupe", "Entrer", errors and the "code changé" notice), `SyncStatus` (header indicator `synced` / `syncing` / `offline`).
- `features/shell/`: `CalendarApp.tsx` (the lazy calendar screen), `use-app-data.ts` (`useAppData()`, the React hook over the store with `useSyncExternalStore`) and `PageLoader.tsx` (`usePageLoader` + `PageLoader`: the desktop festive loader of T082, shown until the first scenes-ready, the first pointer down or key press, or 5 s).
- `components/ui/`: shadcn/ui components (generated, Checkbox and Sonner included; `form.tsx` written by hand).
- `components/Mandala.tsx`: `Mandala` (decorative header SVG, two counter-turning string-art webs driven by `--dur-mandala` with Tailwind's `spin` keyframe; needs a `relative overflow-hidden` parent, hidden below 700 px) and `MandalaWeb`, its web alone, shared by the code screen and the page loader.
- `lib/`: `cn()`, `useMediaQuery` with `WIDE_QUERY` (≥ 640 px), `TOUCH_QUERY` (coarse pointer or narrower) and `REDUCED_MOTION_QUERY` (still scenes), `whenIdle` (`when-idle.ts`: bounded idle callback shared by the overlay's lazy engine load and the engine's deferred rebuilds, kept out of the three chunk), `grid-dom.ts` (DOM reads on the day grid: `visibleTop` below the sticky weekday header, `topWeek` = Monday of the first visible row, shared by the calendar's scroll position and the overlay's measure pass; `scrollToWeek`, `topPosition` and `restorePosition` with `CalendarPosition`, the calendar's scroll keeping) and `page-ready.ts` (latched first-scenes-ready signal, `markScenesReady` called by `SceneOverlay`, `onScenesReady` read by the loader). Nothing in `lib/` or `components/` imports a feature.

## `tests/`

- `tests/unit/`: Vitest + jsdom. `tests/e2e/`: Playwright, one spec per user story plus shell, cross-tab, accessibility, polish, screenshots and perf; feature 003 adds the `f3-*` specs (identity, scene input, WebGL smoke, motion, robustness, offline, card stage), feature 006 the `f6-*` specs (scenes), feature 004 the `f4-*` specs (code screen, sync, offline, code changed, local-only) over `tests/e2e/supabase-mock.ts` (`enableSync`, `mockSupabase`, `newDevice`), feature 016 `pwa-offline.spec.ts` (`@pwa`, on the production build: offline launch, install, quiet update). Rules: `tests/AGENTS.md`.
- `tests/sql/`: SQL integration tests of the Supabase migration on a throwaway `postgres:17` container (`npm run test:sql`). `tests/support/`: `fake-supabase.ts` (in-memory sync server), `sync-scenarios.ts` (scenarios shared by the SQL and the fake), `fake-transport.ts` (a `Transport` over the fake), `fake-browser.ts` (fake page events, `navigator.locks`, a `device()` builder) and `big-data.ts` (`bigData()`, shared by unit tests and Playwright).

## `supabase/`

- `migrations/20261129000000_fft_sync.sql`: the sync server (tables, `fft_*` functions, grants), see [Sync Server](060-sync-server.md).

## `scripts/`

- `check-bundle.mjs`: run by `npm run perf`, `npm run pwa` and the deploy after the production build; reads the Vite manifest and fails if `three` is in the entry's static graph or if `scene-engine.ts` is reached other than through a dynamic import ([ADR-0006](700-adr/ADR-0006-webgl-scene-overlay.md)); since feature 016 it also fails if `dist/sw.js` precaches another site's address, misses the entry, calendar or scene chunk, takes over open pages, or intercepts any request but page loads ([Offline Launch and Install](070-offline-install.md)).
- `make-icons.mjs` (feature 016): renders the PNG app icons from the SVGs in `public/` with Playwright's Chromium; re-run after editing an icon.

## Root and `public/`

- `pwa.config.ts` (feature 016): the web app description (name, colours, icons) and the service worker options used by `vite-plugin-pwa` in `vite.config.ts` ([ADR-0012](700-adr/ADR-0012-service-worker-precache.md)).
- `public/favicon.svg`, `public/icons/`: the "Copaines at sunset" icon sources and their PNGs.

## Data flow

1. A component calls an action from `useAppData()` (for example `toggleAttendance(festivalId)`).
2. The store re-reads `fft:data` (another tab may have saved) and applies the pure transform; a transform that throws (for example a name another tab just took) saves nothing.
3. With sync on, the diff of the save is queued in `fft:sync`, written first. Then the whole document is written back. If a write fails, `fft:sync` is restored, the UI keeps the stored state, and the banner shows.
4. Subscribers re-render; other tabs reload through the `storage` event ([ADR-0002](700-adr/ADR-0002-localstorage-and-cross-tab-sync.md)).
