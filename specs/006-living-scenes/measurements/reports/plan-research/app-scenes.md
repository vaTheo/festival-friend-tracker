# Current app (feature 003) scene system in /home/tvincent/code/festival-friend-tracker-006/src: what feature 006 approach A removes or replaces, and the signals the new engine must keep

All paths are relative to `/home/tvincent/code/festival-friend-tracker-006`. Nothing was edited or run. I only used git ls-files, grep and read.

## 1. File map (approach A)

### `src/features/scenes/` (React side, in the main chunk)

**`SceneOverlay.tsx`** (312 lines). Overlay root, lazy engine load, hover detection, test markers, ready signal for the page loader.
- Imported by `src/features/calendar/RollingCalendar.tsx:24` and mounted at `:388-394`.
- **REPLACE, keeping the same shell**: root testid, `data-scene-state` / `data-scenes-ready` mirror, `StageMarker`, lazy `import()`, passive scroller listeners.

**`useStages.ts`** (283 lines). One rAF measure pass after scroll, ResizeObserver, MutationObserver or `fft:stages-dirty` (`:214-241`). Pairs each stage box with a cached `sceneSpec` (`:147-187`). `sameLayout` skips identical passes (`:126`). Calls `onLayout` before React renders (`:225`). Exports `markStagesDirty` / `hideStagesOf` (`:32-41`) and `stageKeyOf` (`:71`).
- Imported by `SceneOverlay.tsx`, `RollingCalendar.tsx:25`, `card-engine.ts:6`, `scene-engine.ts:8`.
- **KEEP the measure / dirty / hide machinery. REPLACE the `sceneSpec` pairing and the jump hand-off.** Under FR-006/007 the input becomes the cast diff (walk-in and walk-off) instead of a jump.

**`measure.ts`** (74 lines). DOM read pass: cells, bar segments, lowest bar bottom per row, `viewTop`. It skips hidden FullCalendar copies and bars collapsed behind "+N" (`:376-382`, `:423`).
- **KEEP as is.** FR-013 needs the bar band, and `barBottoms` / `freeHeight` already gives it.

**`governor.ts`** (74 lines). Detail levels 0/1/2. Level 1 caps characters at 3 and 20 fps (`:321-325`); level 2 is still mode. It only ever steps down.
- Imported by `SceneOverlay.tsx:11`, `CardStage.tsx:9`, `card-engine.ts:4`, `engine/scene-engine.ts:7` and the renderer.
- **DELETE or REPLACE.** The level-1 cap breaks FR-001 (exactly one character per attendee) and FR-004 (no upper limit). ADR-0009 moves power to draw rate instead: 12 fps ambient, 30 fps on hover, nothing off screen or empty.

**`jump-request.ts`** (70 lines). Pure attendance diff `addedAttendees` plus a per-spec jump request with a 1.5 s window.
- **REPLACE** with a walk-in / walk-off diff (FR-006/007/008). `addedAttendees` (ignores attendees of a festival created in the same change) is reusable.

**`gag-mirror.ts`** (19 lines). Renderer to overlay channel for `data-gag`.
- **DELETE** (003 gags), or keep the pattern for click reactions.

**`after-paint.ts`** (14 lines). Runs a callback once the next frame has painted (T083: a click's label paints before the scene rebuild).
- Used by `useStages.ts:278` and `CardStage.tsx:138`.
- **KEEP.**

**`scenarios/*/SCENE.md`** (7 files: camp, dance-circle, games, living-festival, parade, spin-jam, swim).
- **KEEP and update.** FR-010 / FR-043 make them part of the spec, with an "As built" part.

### `src/features/scenes/engine/**` (lazy chunk, the only importer of `three`)

**`scene-engine.ts`** (500 lines). Entry of the chunk.
- States `running | still | paused | lost` and readiness (`:15`, `:210-236`).
- Intro of 2.5 s (`:76`); wake and settle fades (`:78`).
- `hover` / `play` / `calm` API (`:51-57`, `:474-488`).
- Visibility and loss listeners (`:431-449`).
- `prewarm` (`:126`, `:160`).
- **REPLACE** with the prototype engine. Keep the state machine, the loss / restore behaviour and the `HoverEngine` API shape.

**`renderer.ts`** (499 lines). One WebGL2 renderer, scissor per stage, frame loop, governor.
- `MAX_PIXEL_RATIO` cap (`:160`), `antialias: false` (`:159`). Both break FR-034 / ADR-0009, which require full density up to 2x and smoothed edges.
- `__fftSceneInfo` test hook under webdriver (`:165-169`), read by `tests/e2e/perf-scenes.spec.ts`.
- **REPLACE.** Keep the one-surface + scissor model (FR-038, ADR-0006), `loseLater` / `claim` (StrictMode-safe loss, `:95-110`) and the `__fftSceneInfo` hook.

**`build-scene.ts`, `characters.ts`, `props.ts`, `instancing.ts`, `shaders.ts`, `activities/{dancefloor,circus,river,gags,jump}.ts`** (about 4,000 lines in total). The 003 three-backdrop scenes.
- **DELETE all** (FR-041). `instancing.ts` is superseded by the prototype batching (`spike/shared/batching.ts`, `blend-instances.ts`).

### Domain

**`src/domain/scene-spec.ts`** (267 lines). Seeded `SceneSpec` with kinds `dancefloor | circus | river` (`:11`). Kind rule: camping gives river, psy gives dancefloor (`:132-141`). Character count from days, gags.
- Imported by `useStages.ts:6`, `CardStage.tsx:6`, `SceneOverlay.tsx:6`, `gag-mirror.ts`, `jump-request.ts`, the engine and 9 unit tests.
- **DELETE.** It is replaced by a 7-scene picker (FR-027/028) and a cast of one character per attendee.
- `isPsyStyle` (`:122`) is reusable for the FR-028 rule.
- `sameRecord` (`:250`) duplicates `src/domain/document.ts:23`.

**`src/domain/stage-layout.ts`** (112 lines).
- `coveredDays` is also used by `RollingCalendar.tsx:22`: **KEEP**.
- `stageSpans`: one stage per festival per visible row, ownership at the cell centre (`:47-57`), `segment` counted from the start week (`:101`). **KEEP.**
- `MIN_STAGE_WIDTH` 72 / `MIN_STAGE_HEIGHT` 56 (`:30-31`): **revisit.** A phone one-day stage is about 50 px and must show its decor only (spec Edge Cases).
- **ADD** the FR-005 cast-segment rule: the segment holding today, else the longest, first on a tie.

**`src/domain/seed.ts`.** **KEEP.** `bar-colors.ts:17` uses `fnv1a`.

**`src/domain/golden-hour.ts`** (canvas-only palettes `:65-141`):
- `SKY_DANCEFLOOR`, `SKY_CIRCUS`, `SKY_RIVER` (used only by `scene-spec.ts`): **DELETE.**
- `WATER_*`, `SUN_DISC_*`, `SUN_GLOW` (used by `shaders.ts`, `props.ts`, activities): **DELETE or replace.**
- `SCENE_OUTFITS`, `SCENE_SKIN`, `SCENE_HAIR`, `SCENE_PANTS` (engine plus `tests/unit/contrast.test.ts`, `build-scene.test.ts`): **REPLACE** with the new scene constants. FR-042 requires named colour constants.
- `LAGOON`, `OLIVE`, `MANGO`, `TERRACOTTA_DEEP`, `CSS_TOKENS`: **KEEP** (used by CSS tokens and bars).

**`src/domain/rows.ts`** (`TARGET_WEEKS = 5`, `:7`). Not a scene file, but **MODIFY** it for FR-031: 4 week rows on laptop, 3 on phone.

**`src/domain/types.ts`** `Festival`: **ADD** an optional scene field and bump `DATA_VERSION` (FR-029/030).

### Card stage (`src/features/festival/`)

**`CardStage.tsx`** (155 lines). 160 px sunset box (`:22`), free height 104 (`:26`), `segment: -1`, `days: 7` (`:28-29`).
- Lazy import after the sheet's open animation plus one frame (`:71-83`). Leases the warm engine (`:86-107`). `data-scenes-ready` (`:143-150`).
- Gated by `SCENES_QUERY` (`:41`).
- Imported by `FestivalCard.tsx:14,96`.
- **REPLACE the inside, keep the box.** It needs the full cast, the "Avant / Pendant / Après" switch (FR-025/033) and must also work on phones (FR-032).

**`card-engine.ts`** (134 lines). One warm second context.
- Parked stage (`:250-253`). Freed 30 s after the last card closes (`:189`), on a hidden tab or a lost context (`:197-205`). Never reused after a governor step-down (`:262`).
- **KEEP the pattern.** Drop the governor coupling. Typed on `SceneEngine` and `SceneStage`.

### Shell

**`src/features/shell/PageLoader.tsx`**. "Le festival se prépare…". `wanted()` needs `SCENES_QUERY`, motion allowed and `WebGL2RenderingContext` (`:17-24`). 5 s cap (`:12`). It leaves on the first scenes-ready, a pointer down or a key press (`:35-49`).
- Used by `App.tsx:15,88,226` (`aria-busy`) and `:366`.
- **KEEP.** Update the gate once phones get scenes.

**`src/features/shell/page-ready.ts`** (latched first ready). **KEEP.** It is fed by the overlay (`SceneOverlay.tsx:277-279`).

**`src/features/shell/Mandala.tsx`**. Header svg `header-mandala`, plus `MandalaWeb` reused by `PageLoader` and `CodeScreen.tsx:8,70`. Not a scene. **KEEP untouched.**

### Library

**`src/lib/use-media-query.ts`**. `SCENES_QUERY = '(min-width: 768px)'` (`:23-24`) and `REDUCED_MOTION_QUERY` (`:25-26`).
- **MODIFY.** FR-032 puts scenes on phones, so the 768 px gate goes or changes meaning.
- `SCENES_QUERY` is also read by `RollingCalendar.tsx:267-278` (`scene-cell bg-transparent!` cells), `CardStage`, `PageLoader` and `SceneOverlay`.

**`src/lib/when-idle.ts`**. **KEEP.**

### Calendar wiring (`RollingCalendar.tsx`)

- Wrapper `relative isolate`; overlay at z-0 under the scroller at `relative z-10` (`:384-399`).
- `hideStagesOf` on drag / stretch start and stop (`:254-264`).
- `markStagesDirty` (`:225`, `:328`).
- `freshFestivalId` sunrise prop (`:393`).
- **KEEP.**

### Other files

- `src/features/calendar/grid-dom.ts` (`DAY_CELLS`, `visibleTop`, `topWeekIndex`): **KEEP**.
- `src/index.css`: print rule hides the overlay, `header-mandala`, `card-stage` and `page-loader` (`:262-268`); the reduced-motion block (`:153-170`). **KEEP.**
- `scripts/check-bundle.mjs:13`: hard-codes `ENGINE = 'src/features/scenes/engine/scene-engine.ts'` and fails if `three` enters the entry graph. **Keep the path, or update it with the new entry.**
- `vite.config.ts:15`: `optimizeDeps.include ['three']`. **KEEP.**

## 2. How the current overlay works

**Segments to stages**
1. `measureGrid` reads the boxes (`measure.ts:402-431`).
2. `stageSpans` gives one box per festival per visible row: the widest run of cells where its bar is on top, 72x56 minimum (`stage-layout.ts:83-112`).
3. `freeHeight` = box bottom minus the lowest bar bottom of the row (`useStages.ts:180-181`).
4. Stage key = `festivalId:segment` (`useStages.ts:71`).

**Markers**
- One invisible `div[data-testid=scene-stage]` per stage, sized to the stage box (`SceneOverlay.tsx:81-98`).
- Attributes: `data-festival-id`, `data-segment`, `data-scene-kind`, `data-characters`, `data-attendee-characters`, `data-gag-at`, `data-gag`, `data-jump`, `data-stage-active`.
- Rendered only while the engine state is `running`, `still` or `paused`, and only for stages whose top is at or below `viewTop` (`:301-309`).

**Root attributes**
- `data-testid=scene-overlay aria-hidden pointer-events-none absolute inset-0 z-0` with `data-scene-state` and `data-scenes-ready` (`:275-287`).
- The canvas mirrors both and adds `data-scene-detail` (`:288-297`).
- State `off` / ready `true` below the gate (`:272`). `unsupported` / ready `true` on a failed import or create (`:34`, `:179`, `:203`).

**Hover**
- The overlay never takes the pointer. Passive `pointermove` / `pointerleave` listeners sit on the scroller; touch is ignored (`:229-265`).
- `stageAt` does box math against the latest layout, nothing below `viewTop` (`:45-49`). It is re-run on each layout so scrolling under a still pointer updates the hovered stage (`:154-162`).
- A press, wheel or key on the scroller calls `calm()` and ends the 2.5 s intro (`:246-249`).
- `play()` runs a stage for 3 s on a new festival's sunrise (`:268-270`) and 2 s on a jump (`:163`).

**Visibility and pause**
- `paused` when the tab is hidden or no stage is visible (`scene-engine.ts:197`, `:211`). `visibilitychange` calls `refresh` (`:446-449`).
- The loop stops by itself once the last stage has settled (`:325-330`).

**Reduced motion**
- `REDUCED_MOTION_QUERY` gives mode `still` at creation; changes go through `setMode` without a new context (`SceneOverlay.tsx:167`, `:196`, `:222-225`).
- Still draws use `spec.stillTime`, are cached in a render target, and gags never play (ADR-0006 "Still mode").
- The page loader is not shown under reduced motion.

**WebGL loss**
- `webglcontextlost` gives `lost`, not ready. `webglcontextrestored` rebuilds every scene from its spec and prewarms again (`scene-engine.ts:431-445`).
- The card engine disposes or flags itself on loss (`card-engine.ts:201-205`).

**Lazy chunk**
- `import('./engine/scene-engine')` waits for an idle period: `whenIdle`, 1500 ms timeout, 200 ms fallback (`SceneOverlay.tsx:172-188`).
- The canvas is created only once the chunk has loaded and the first measure is done (`:274`).
- The e2e helper `isSceneEngineRequest` expects either `/src/features/scenes/engine/` (dev) or `/assets/scene-engine-<hash>.js` (preview) (`tests/e2e/helpers.ts:240-245`).

**768 px gate**
- `SCENES_QUERY` (`use-media-query.ts:24`). Below it: state `off`, no canvas, no markers, chunk never requested. This is a contract line (ui.md:40) and is asserted in `tests/e2e/perf.spec.ts:105` and `screenshots.spec.ts:156-163`.

**Card stage engine**
- The second context at most (calendar plus card).
- Created on first open, after the sheet animation and one frame. The canvas is moved between cards and faded in with `opacity-100` after its first draw.
- Parked off-view when released, freed after 30 s idle or on a hidden tab.

## 3. Contract and book lines describing this

**`specs/001-festival-calendar-ui/contracts/ui.md`**
- `:12`: `header-mandala`.
- `:30-41`: "Festival scenes" section. Root, canvas, states, ready, `scene-stage` attributes, hover, below 768, paint order.
- `:45`: page loader.
- `:50`: `data-jump`.
- `:104`: card stage.

**`specs/003-golden-hour-design/contracts/ui-delta.md`**
- `:24`: mandala.
- `:48-76`: scenes table.
- `:79-88`: page loader.
- `:99`: jump.
- `:106-114`: card stage.

**Runtime state**: `specs/003-golden-hour-design/data-model.md`, section "Runtime state".

**Book**
- `book/src/specs/architecture/050-scene-overlay.md` (535 lines). Sections: Layering `:7`, Pipeline `:28`, Engine loading and state `:75`, Hover `:102`, Renderer `:138`, Drawing cost `:225`, Governor `:275`, Characters `:337`, Props and kinds `:369`, Markers `:436`, Gags `:444`, Card stage `:479`, Attendee jump `:503`.
- ADR-0006 (`700-adr/ADR-0006-webgl-scene-overlay.md`): one canvas plus scissor, DOM-measured stages, seeded `sceneSpec`, lazy chunk at ≥ 768 px, still mode, governor, context loss, ready mirror.
- ADR-0007 (`ADR-0007-scene-draw-batching.md`): shared lights scene, instancing, baked props, pixel-diff gate.
- ADR-0009 (Proposed): quality floor and power.
- Other pages that also need updating: `030-ui-contract.md:48-49`, `010-source-layout.md:19-20` (20 hits), `040-design-system.md` (41 hits), `040-golden-hour-tokens.md:106`, `800-limits-roadmap.md:22-23` (says "desktop only"), `001-overview.md:23,31`, `ADR-0005:17,35`, `dev-guide/003-testing.md:110`, `tests/AGENTS.md:14`.

## 4. Tests that rely on these signals

**e2e**
- `scene-overlay` / `data-scene-state` / `data-scenes-ready`: f3-scenes, f3-scenes-input, f3-robust, f3-motion, f3-hover, f3-gags-card, perf, perf-scenes, screenshots, helpers.
- `scene-stage` markers: f3-scenes, f3-robust, cross-tab, screenshots, helpers (`sceneStages`, `hoverStage`, `hoverUntilActive`).
- `data-stage-active`: f3-hover, helpers.
- `data-scene-detail`: f3-robust, perf, perf-scenes.
- `data-scene-kind`: f3-scenes only.
- `data-gag`: f3-gags-card. `data-jump`: f3-motion.
- `card-stage`: f3-gags-card, f3-robust, perf-scenes, screenshots.
- `page-loader`: f3-robust, screenshots.
- `header-mandala`: f3-identity, f3-robust.
- `disableWebGL`, `loseContext`, `restoreContext`: helpers `:196-230`.
- `__fftSceneInfo`: perf-scenes.
- Screenshot readiness: `screenshots.spec.ts:18-30` waits on the overlay ready, the card-stage ready and the loader gone.

**Unit tests to delete or replace**: `build-scene`, `scene-spec`, `scene-instancing`, `scene-prewarm`, `scene-engine-loop`, `stage-renderer`, `governor`, `jump`, `card-engine`, `use-stages-layout`. Plus `measure` and `stage-layout`, which stay.

## 5. Constraints the new engine must keep

- `data-testid="scene-overlay"`, `aria-hidden`, always present at every width, always carrying `data-scene-state` and `data-scenes-ready`. Keep the state vocabulary `off | loading | running | still | paused | lost | unsupported`.
- `data-scenes-ready="true"` only after a complete draw of the current stage set, and also `true` in `off`, `unsupported` and `paused`. Tests and screenshots wait on this attribute, never on time (ADR-0006).
- `scene-canvas` with `aria-hidden`, `role=presentation`, `pointer-events: none`, mirroring the root attributes. One surface for every scene (FR-038); a card canvas as the only second context.
- Invisible `scene-stage` markers, sized to the stage box, with `data-festival-id`, `data-segment` and `data-stage-active`, and none above `viewTop`. Values to change: `data-scene-kind` becomes the 7 scene ids; `data-characters` must equal the attendee count (SC-001).
- The overlay stays under the scroller (z-0 under z-10, `isolate` wrapper). Bars, "+N", drag handles and popover keep the pointer. Character hits must come from passive scroller listeners plus box math, as `stageAt` does now, so a miss reaches FullCalendar untouched (FR-021). Never focusable (FR-022).
- Re-measure through `useStages`: rAF, ResizeObserver, MutationObserver, `fft:stages-dirty`, and `hideStagesOf` while dragging. The layout reaches the engine in the same frame (`onLayout`). No DOM writes in the measure pass.
- `three` only behind a dynamic `import()` of one engine entry. `check-bundle.mjs` and `isSceneEngineRequest` pin the path and chunk name, so a new entry name must update both.
- Reduced motion: mode `still` (one calm picture, FR-037), switchable live with no new context.
- Hidden tab or no visible stage: `paused`, loop stopped (FR-036). Context loss: `lost`, then rebuild on restore (FR-040). A failed import or create: `unsupported`, calendar intact.
- `markScenesReady` must fire on the first ready so the page loader leaves. The loader cap of 5 s and its pointer / key exits stay.
- `__fftSceneInfo` stays on the canvas under webdriver for perf-scenes.
- `card-stage` box stays `aria-hidden` and sets `data-scenes-ready`. The date pill stays outside it (`FestivalCard.tsx:93-99`).
- Print still hides the overlay, card stage and loader (`index.css:262-268`).
- Stage keys stay `festivalId:segment`, and segment is counted from the festival's start week so it is stable when earlier rows appear.

## Decisions
- Keep the DOM-measured stage pipeline (measure.ts, stage-layout.stageSpans, the useStages dirty, measure and onLayout loop, grid-dom) and plug the new engine in behind it — It is independent of what the scenes look like, already handles FullCalendar's hidden copies, '+N' and drag hiding, and is covered by its own unit tests. ADR-0006 keeps one surface measured from the DOM. (alt: Port the prototype's own layout code (spike/shared/stage.ts, surface.ts). That would duplicate FullCalendar's stacking, which ADR-0006 rejected.)
- Delete scene-spec.ts, the engine (build-scene, characters, props, instancing, shaders, activities), gag-mirror and the 003 golden-hour skies, water and sun colours — FR-041 asks for the 003 engine to be removed with no dead code. None of these files is imported outside the scene system and its tests. (alt: Keep isPsyStyle by moving it into the new FR-028 picker module.)
- Remove the governor's character cap (level 1) — FR-001 and FR-004 require exactly one character per attendee with no upper limit. ADR-0009 saves power through draw rate (12 fps ambient, 30 fps hovered, nothing off screen), not through fewer characters. (alt: Keep a still-mode fallback (old level 2) for very slow devices only, reported through data-scene-detail.)
- Keep the overlay test contract (root attributes, ready, states, markers) and change only the marker values — About 12 e2e specs and the screenshot loop wait on these attributes. Keeping the shell lets the f3 specs be rewritten one at a time instead of all at once. (alt: A new contract. All of tests/e2e/helpers.ts scene helpers and screenshots.spec would have to change in the same batch.)

## Risks
- FR-032 (scenes on phones) contradicts the current 768 px gate. The contract line ui.md:40 and tests perf.spec.ts:105 and screenshots.spec.ts:156-163 assert that phones are off and the chunk is never requested. SCENES_QUERY is used in 4 places, including the RollingCalendar transparent cells. PageLoader.wanted() also depends on it.
- FR-019/020/021 (click and hover on characters) need hit-testing at character level while the overlay stays pointer-events: none. Today hover uses touch-ignored pointermove only. Taps on phones would need pointerdown or click listeners on the scroller that never call preventDefault, or FullCalendar range selection and drag could break.
- The renderer's pixel ratio cap of 1.5 and antialias: false (renderer.ts:159-160) fall below the ADR-0009 quality floor. About 130 MB of estimated graphics memory for multisampling on the app surface is not yet accepted by the owner.
- stage-layout's 72x56 minimum drops narrow phone stages entirely. The spec wants decor-only stages there, and a cast segment chosen by the FR-005 rule (today's segment, else the longest).
- The card engine drops its warm engine after a governor step-down (card-engine.ts:262). Removing the governor changes that path and its unit test.
- scripts/check-bundle.mjs:13 and tests/e2e/helpers.ts:240-245 pin the engine entry path and the chunk name 'scene-engine'. Renaming the entry silently breaks the bundle check and the lazy-load tests.
- rows.ts TARGET_WEEKS=5 must become 4 on laptop and 3 on phone (FR-031). This changes the stage heights that every screenshot and perf baseline was taken at.

## Open
- Does phone support (FR-032) remove SCENES_QUERY entirely, or keep a narrower gate? Is the scene-engine chunk then allowed on phones, which reverses a contract line and ADR-0006's 'Phone widths never download the engine'?
- Should data-scene-detail and the governor survive at all, for example as a still-only fallback for software GL in e2e, which today relies on the governor reaching level 2 under SwiftShader?
- Do the 003 attendee jump (data-jump) and the sunrise play (freshFestivalId and play(3000 ms)) stay, or are they replaced by the FR-006 walk-in?
- Should the 2.5 s intro and calm() survive, given ADR-0009's 12 fps ambient for every visible scene, which makes 'still unless hovered' obsolete?
- Are data-characters and data-attendee-characters kept as the SC-001 check (characters equal to attendees), with a new marker for the cast segment versus decor-only segments?
- plan.md in specs/006-living-scenes is still the empty template, so no file-level plan exists yet to confirm this keep / replace map.