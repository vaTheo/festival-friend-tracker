# Scene Overlay

Spec 003 Story 2 put a small WebGL scene behind each festival's day cells on desktop;
feature 006 replaced those scenes with living scenes: one character per
friend who comes, playing together, walking in and out as attendance changes. This page records how
the overlay is wired today; the decisions behind it are in
`specs/003-golden-hour-design/research.md` (R5 to R11, R19) and `specs/006-living-scenes/research.md`
(R1 to R9, R12, R20).

The code lives under `src/features/scenes/` in three folders: `overlay/` (the React side: `SceneOverlay.tsx`,
`StageMarker.tsx`, `overlay-geometry.ts`, `use-stages.ts`, `NameBubbles.tsx`, `measure.ts`, `ambiance-store.ts`, `after-open.ts`, `after-paint.ts` and the
warm card engine `card-engine.ts`), `engine/` (drawing, no React; it owns the `SceneStage` type) and
`scenarios/` (one folder per scene). The overlay takes engine types statically and engine values only by
dynamic import, except the three-free `engine/governor.ts`; the festival card and the outfit preview reach
the engine through `overlay/card-engine.ts` only (`loadSceneEngine`).

## Layering

`RollingCalendar.tsx` wraps the scroller in `relative isolate flex min-h-0 flex-1 flex-col`:

| Layer | Element | Paints |
|---|---|---|
| bottom | calendar `section` (`bg-background`) | the sand |
| `z-0` | `scene-overlay` (`absolute inset-0`, `overflow-hidden`, `pointer-events: none`, `aria-hidden`) | the `scene-canvas` and the invisible `scene-stage` markers |
| `z-10` | the scroller (`relative`, transparent) and FullCalendar with `viewClass="bg-transparent!"` | bars, day chips, weekday header, "+N" |

- The overlay covers exactly the scroller's border box, so the scroller-relative boxes of
  `measure.ts` map 1:1 onto the canvas.
- `isolate` keeps the scroller's `z-10` inside the wrapper. Without it the scroller rose above
  FullCalendar's popover (portalled to `body`) and "+N" lists could no longer be clicked.
- The theme's `--fc-classic-background` is left alone, so the popover and other theme surfaces
  keep their fill. Day cells that a festival covers are `scene-cell bg-transparent!` at every
  width, so nothing paints between the section's sand and the canvas;
  `bg-transparent!` rather than no class, or the theme's unlayered today rule would repaint today's
  cell over the scene. `scene-cell` turns the day chip into a sand pill readable on the sky (research R8).

## Pipeline

1. `useStages(scrollerRef, { festivals, people, attendance, onLayout })` marks the grid dirty on
   scroll (passive), a `ResizeObserver` on the scroller and the FullCalendar root, a
   `MutationObserver` on the scroller subtree (children, `style` and `class`, which catches
   `--row-height`) and data changes. One `requestAnimationFrame` then runs `measureGrid` →
   `stageSpans` → `castSegmentOf` per festival.
   `RollingCalendar.tsx` adds explicit signals through the scroller element (a DOM event and a
   data attribute, not React state, so no FullCalendar option changes identity, ADR-0004):
   `markStagesDirty(scroller)` dispatches `fft:stages-dirty`, which the hook treats like a scroll;
   the calendar sends it on `eventDrop` / `eventResize` and after `widenRange`'s anchor restore
   (new rows shift the visible ones without a scroll event). `hideStagesOf(scroller, id)` sets
   `data-stages-hidden` on `eventDragStart` / `eventResizeStart` and clears it on
   `eventDragStop` / `eventResizeStop` (a refused or reverted drop included); `layoutStages`
   skips that festival after `stageSpans`, so its preview still owns its cells and no other
   festival's scene slides under it. A moved festival keeps its scene because every stage is
   seeded by the festival id.
2. It returns `{ stages: SceneStage[], viewTop } | null`, a stage being `{ box, freeHeight, scene,
   cast, castHere, ambiance }`. `viewTop` is the bottom of the weekday header in scroller
   coordinates; `null` until the first measure, which is the "calendar's first layout" signal.
   `freeHeight` = stage bottom − lowest bar bottom of the row. `cast` is the festival's whole cast
   (`castOf`, attendance order, `{ personId, colour, name }`), the same array object while its
   members are unchanged (an unrelated edit re-derives the lookups but reuses the published
   array); `castHere` is true on the one segment `castSegmentOf(festival, dayWidth, today)` picks among
   all the festival's week rows, in view or not (R12: at least `MIN_CAST_WIDTH` 90 px, the one
   holding today, else the one with the most days; from the dates, so scrolling a row out of view
   never moves the cast, T136); `ambiance` is `ambianceOf(festival, today)` (the viewer's card override from `ambiance-store.ts`, else `ambianceFor`; the store notifies `useStages`, which re-measures); `scene` is `effectiveScene(festival)` from
   `src/domain/scene-pick.ts` (the festival's own choice, else the automatic pick; all seven scenes are wired). `today` is read on every pass, and a timer
   re-measures at each local midnight, so a calendar left open overnight takes the new day's
   ambiance and cast segment without any edit.
3. Publishing (Three.js optimisation pass): a pass whose result equals the last published one
   (`sameLayout`: same stage keys, days and first date in order, same cast arrays, scene, cast flag
   and ambiance, boxes and free heights within 0.5 px, same `viewTop`) publishes nothing, so neither React nor the engine does
   any work; a pass started by the `ResizeObserver` always publishes (a still canvas resized with
   unchanged boxes must redraw). A new layout goes first to the `onLayout` sink, called from the
   measure rAF itself, which `SceneOverlay` wires to `engine.setStages`: the canvas draws in the
   frame the cells moved. React state then only feeds the memoised `StageMarker` mirrors.
   After an attendance-only change ("Je viens"), the new attendance is applied after the next
   paint (`afterPaint`: rAF then `setTimeout(0)`), so the toggled label paints before the walk-in
   starts (T083).
4. One measure pass reads the scroller box once, queries the day cells and the bars once each
   (bars bucketed by cell with `closest`, no layout read), starts the row scan at the binary-search
   index `topWeekIndex` and returns `viewTop`. The id map, start dates and attendee lookups are
   rebuilt only when the identity of `festivals`, `people` or `attendance` changes. The store keeps
   those identities across saves (`shareUnchanged` in `store.ts`, T092): a "Je viens" renews the
   `attendance` array only, so `festivals` and `people` stay the same objects. On the calendar side
   the bar dots read an attendee board (`features/calendar/attendee-board.ts`) instead of
   FullCalendar's `events`, and `FullCalendar` is memoised: a toggle re-renders the toggled
   festival's bars, not every week (research R22).
5. `measureGrid` skips bars without a box (collapsed behind "+N") and bars hidden by
   `visibility` (FullCalendar's measuring copies, which have a real box and would otherwise
   steal days from the visible top bar).

## Engine loading and state

- `SceneOverlay.tsx` starts the engine import (`loadSceneEngine()` of `card-engine.ts`) at the first idle period at
  every width (`requestIdleCallback` with a 1500 ms timeout, fallback 200 ms), without waiting
  for the first measure; the canvas and the engine are created only after that measure. The
  768 px gate (`SCENES_QUERY`) and the `off` state were removed by 006 T129 (FR-032): phones run
  the same overlay, tap path included (R10), the narrow-stage rules keeping them light (R12).
- The overlay owns `loading` and `unsupported`; the engine owns `running`, `still`,
  `paused` and `lost` (data-model.md "Runtime state"). A failed import or a thrown
  `createSceneEngine` gives `unsupported` with ready `true`, final for the page load.
- The canvas exists only once the chunk is loaded and mirrors the root's state and readiness.

Engine API (kept by the real engine of T045):

```ts
createSceneEngine(canvas, { mode: 'running' | 'still', onState(state, ready), onDetail?(level), prewarm?, onStatus?(statuses), antialias?, losses?, onLoss?(step) })
  → { setStages(stages, viewTop), redraw(), setMode(mode), dispose(), hover(key) }
```

- `prewarm` defaults to `true`; the card stage passes `false` (see "Card stage").
- `onStatus` gets, on every change, a `Map` from stage key to `{ active, leavers, walking,
  reaction }` (see "Markers").
- `antialias` (default `true`), `losses` (a `LossHistory` from `governor.ts`, kept by the overlay
  across engines) and `onLoss(step)`: see "Graphics loss" below (006 T105).

- It throws when WebGL is unavailable.
- `setStages` with a changed stage set reports `ready = false` synchronously, then `true` after
  a complete draw. "Ready" means two things: in still mode, every visible still painted (the
  final picture; see the still-painting bullet under "Renderer" below); in running
  mode, the first complete draw, frozen stages still drawn directly being completed by the loop's
  beats. A running-mode pixel test must not take readiness as the final picture.
- `SceneStage` is imported with `import type`, so no static edge points into the lazy chunk.

## Motion and hover (006 R8)

A stage moves whenever its living stage is `animated`: friends on it, or the last leaver's
farewell. Empty festivals and decor-only segments are frozen pictures. There is no intro, no
sunrise play and no jump play any more (006 R2): a stage with friends is always alive.

- **Hit test.** `SceneOverlay` listens on the scroller itself (`pointermove`, `pointerleave`, all
  passive, touch ignored): the canvas keeps `pointer-events: none` and nothing prevents a default,
  so FullCalendar's clicks, range selection and drags are untouched. The client point minus the
  scroller origin is matched against the last layout's stage boxes (`stageAt`, below `viewTop`).
  The origin is read once per pointer entry or window resize, never on a scroll: each measure pass
  re-matches the still pointer against the new boxes (box math only), so the stage under a
  wheel-scrolled pointer takes over. The key goes to `engine.hover(key)`.
- **Touch focus (010).** A phone has no hover, so on a touch screen the overlay gives the smooth rate
  (30 pictures a second, same wake and settle) to the topmost fully visible stage. `data-boost-mode` is
  `touch` when `(any-pointer: coarse)` matches or after a finger or pen presses the calendar (never back
  to `mouse` in a session). 300 ms after the last scroll, resize, card open or close or mode change
  (never during a continuous scroll) a pure picker takes the stage boxes and chooses the topmost one whose
  whole box is under the weekday header, above the scroller bottom and outside any open `[role=dialog]`
  (box read once per pick, a `MutationObserver` on `document.body` re-picks when one opens or closes);
  leftmost on a tie. It never skips an empty or decor-only stage: that one is boosted but stays still.
  One key only: `mouseKey ?? (touch ? boostedKey : null)` goes through the existing `engine.hover(key)`,
  so a mouse over another stage wins and at most one stage is ever fast. In `step()` the hovered key is
  the target only while its stage moves (it arms when the stage starts to move and drops when it stops),
  which also applies to a desktop hover. Reduced motion, a hidden page and governor still mode keep
  priority (no `data-smooth`). Markers: `data-boosted`, `data-smooth`. Spec: `specs/010-phone-top-scene/`.
- **Click on a character (006 T120, research R10).** Capture listeners on the scroller run before
  FullCalendar's and React's. On `pointerdown` (primary pointer, target not inside a bar, button or
  link) `engine.pick(x, y)` hit-tests the scroller point against the stage holding it, below its bar
  band and `viewTop`, with the characters' last pose (`picking.ts`). A hit calls `engine.click(hit)`
  (reaction stamped on `beatTime(now, 12)`, none under reduced motion or still mode, FR-037) and
  stops the press's `pointerdown`, `mousedown`, `touchstart` and pointer `click` (never
  `preventDefault`, so native scroll stays); the claim ends on that click, `pointercancel` or the
  next press; a `pointercancel` (a tap turned native pan) keeps the clicked bubble for its 3 s. A miss reaches the calendar untouched (FR-021).
- **Name bubble (006 T121, research R11).** `NameBubbles.tsx` is a sibling layer of the overlay root,
  at z-20 in the calendar's isolate wrapper (above the bars), `aria-hidden`, `pointer-events: none`,
  hidden in print. The overlay holds two targets, the hovered character (fine pointer, picked on
  `pointermove`, re-picked when a scroll moves the stages) and the clicked one (3 s, or until the next
  press); hover wins. The bubble's position is written to the element every animation frame from
  `engine.head(key, personId)` (top of the head, scroller px; null when not drawn or under `viewTop`),
  never through React state.
- **Rates (006 T105, research R8).** A moving stage draws on the shared 12 fps beat (its scene time
  is `beatTime(now, 12)`, the start of the beat `floor(now / 83.33 ms)`); the hovered one eases its
  rate up to 30 over 0.3 s (wake) and back down over 0.5 s (settle), with `smoothstep` of a per-key
  `mix` stepped by the loop ticks in rAF time (at most 0.1 s per tick). While a `mix` is above 0 the
  canvas runs at 30 and the other moving stages keep their held 12 fps beat: each one's part of the
  canvas is copied once per beat (`engine/beat-picture.ts`, R8 option b, T132) and copied back on
  the frames in between, never posed nor rendered again; a stage that moved, a dirty still, a fade
  or a resize draws live, and the copies are freed once the canvas is back at 12. A rate
  easing down never draws a stage back in time (held up to 0.1 s). Hovering a frozen stage starts
  no easing: the canvas stays on the ambient beat. A cast change is stamped on the same clock,
  `beatTime(now, 12)` (R9), never between two beats.
- **State.** `running` while a visible stage moves, else `still` (or `paused`); the loop stops on
  the tick where the last farewell ends (SC-010). Reduced motion and governor level 2 drop every
  motion at once, and a cast change then swaps the characters with no walk. Only frames with a
  live stage feed the governor. Markers carry `data-stage-active` for the moving stages.

## Renderer

The files under `engine/` are the only importers of `three`, all inside the lazy chunk:

| File | Role |
|---|---|
| `scene-engine.ts` | `createSceneEngine`: state machine, readiness, scene cache, frame scheduling (beats, hover rate easing), context loss with its retry cap and visibility listeners |
| `renderer.ts` | the one `WebGLRenderer` (antialias, pixel ratio ≤ 2), per-stage viewport and scissor, still part painted once and blitted, live part posed over it, and the governor fed by its draws |
| `renderer-types.ts` | the `StageView` draw model and the shapes the renderer and the engine share (`DrawItem`, `StageRenderer`, `StageRendererOptions`) |
| `frame-loop.ts` | the aligned frame loop (`createFrameLoop`, `beatTime`) |
| `context-claims.ts` | `claim` and `loseLater`: the context of a disposed renderer is lost one microtask later unless a new engine claims the canvas first |
| `background.ts` | a stage's background (feature 006 T102): `fitCamera` (tilted orthographic camera, research R19 scaling rule, horizon and sun in the sky), `stageFrame`, `createBackground(root, kind, sky)` (sky quad then ground, `fit(size)`; sun x and lift from the scene's `SceneSky`, feature 014), `riverWater` and the dancefloor `dust` |
| `batching.ts` | how a cast is drawn (T106, research R7, FR-039; replaces 003 `instancing.ts`): `createCastDraw(root, multiDraw)` picks, with `hasMultiDraw(renderer)` (`WEBGL_multi_draw`), `createStageBatch` (every plain opaque part under the root, characters, props, vertex-colour and swarm instances included, in ONE `BatchedMesh`: one toon program in white with vertex colours, an unlit part marked by a negative batch alpha) plus `createFxInstances` (transparent character parts, one `InstancedMesh` per geometry and material, written back to front); without the extension, `createCharacterInstances` (the 003 instancing). Same picture on both paths; the shader patches throw if three renames the replaced chunk text (see "Drawing cost"). `createStageBatch` and `createFxInstances` live in `stage-batch.ts`, `createCharacterInstances` in `character-instancing.ts`, and what both share (source layer, mesh lookups, shader patches, the white materials and prepared geometries, one copy each) in `draw-helpers.ts` |
| `materials.ts` | the shared geometry table `G`, the cached toon materials (`toon`, `toonVertexColors`, `tinted`), `mesh`, `stretch`, `bakeParts` and the face segment counts |
| `characters.ts` | procedural chibis (`chibi(looks, rng)`, looks = shirt colour or topless, plus the outfit item) built from `materials.ts`, scene lights; `CHARACTER_SCALE`, `CHIBI_HEIGHT` and, for 006, `createCharacter(person, index, options?)`: a `Character` keyed by person id with absolute pose helpers (`rest`, `place`, `face`, `walk`, `wave`, `hop`, `hold`…), looks (skin, hair, pants) seeded by `person:<id>` so a friend looks the same in every scene and two friends in one shirt colour differ; the shirt, the item, a chosen skin (feature 012) and a chosen hair colour (feature 019) come from the person's outfit (`CharacterOptions.outfit` overrides it for harnesses), see "Outfits" |
| `outfits.ts`, `dress.ts` | feature 007 (ADR-0010): the 18 outfit items as merged vertex-colour geometries on body anchors, and the per-frame `dress` pass (see "Outfits") |
| `portrait.ts` | the outfit picker preview's engine-only scenario (`scene: 'portrait'`) |
| `scenario.ts` | the 006 scenario API (types only, T103): `Scenario` (`key`, `background`, `backdrop`, `accents`, `build`), `Stage`, `Character`, `Bounds` (width class instead of the spike's `days`), `DecorContext` and `ScenarioContext` with the stage seed, `ambiance`, `castHere`, the cast by person id, its leavers and the running `PeopleChange`; the farewell and clicks kept across a cast change are stage behaviour, not opt-ins |
| `picking.ts` | hit areas (T120, R10): `characterTarget(character, bounds)` projects the head and the hips (body origin) of the last pose into a head + torso box in stage px, none while the scene hides the character; `pick(targets, x, y, radius?)` keeps the front-most hit (feet z), then the nearest head; the card stage (segment -1) uses `CARD_PICK_RADIUS` (34 px) around the head instead of the box |
| `bounds.ts` | `makeBounds(camera, near, size)`: the stage's `Bounds` from the fitted background camera and `StageFrame.near` (front and back rows `Z_FRONT` / `Z_BACK`, side margin, bars band, `ceiling(z)`, `project`) |
| `still-picture.ts` | a stage's still picture (T104, research R6): `createStillPicture()` paints once into a throw-away 4× multisampled colour + depth target, copies it (no blending) into the kept colour + depth target and frees the samples; `blit(renderer, origin)` copies the kept picture WITH its depth into the stage's viewport, `uOrigin` being the viewport's device-pixel origin on the single surface; one shared `blitMaterial()` and `blitScene()` |
| `living-stage.ts` | one living stage (T104, research R3, R7-R9): `createLivingStage({scenario, seed, ambiance, castHere, cast})` splits the graph into `still` (background with water or dust, merged backdrop, accents while frozen) and `live` (cast, its `cast-draw` batch or instances, moving accents; `multiDraw` input from `hasMultiDraw`, default the instanced fallback); `layout(size)` rebuilds all and keeps the running change (a resize mid walk-in or farewell replays the same instant, FR-014); `setCast(cast, time, instant?)` rebuilds only the cast (leavers from the previous cast, a change during a running one chains it); the last leaver keeps the stage `animated` for `FAREWELL_S`, then the accents freeze back into the still; `click(personId, time)` keeps clicks by person id for `CLICK_KEEP_S` (9 s), dropped when the person leaves; `paintStill(draw)` frees the merged decor buffers after the paint; `compile(renderer, lights)` asks for the still, live and blit programs, capped at `COMPILE_CAP_MS` (3 s); `status(time)` gives the markers its leavers still drawn, `walking` (`out` during a farewell, `in` during a join alone) and `reaction` (the latest kept click) |
| `farewells.ts` | chained farewells (T110, FR-008): a change still saying goodbye when a newer one comes is built again on a `farewell` root of its own, as it was right after it; `runningChained(change, time)` picks those still running, `poseFarewells` poses them on their own clocks with only their leavers shown and drops an ended one from the graph; the copy's own cast is never attached (not drawn, not in the cast batch) |
| `kit.ts` | `walkTo`, `goodbye` (wave, then walk off the nearest side, hidden before `FAREWELL_S`), `swarm` (one instanced draw of small things); pure timing helpers stay in `src/domain` (`timeline` in `motion.ts`, `changeProgress` in `scene-people.ts`) |
| `hand-props.ts`, `marks.ts` | one-draw hand props in chibi units (`HAND`, `handProp`, `club`, `cup`, `drum`, `frisbee`, `backpack`); comic marks (`z`, `!`, `?`, heart) drawn last without depth test |
| `scenery.ts`, `treeline.ts`, `static-merge.ts`, `flowers.ts`, `animals.ts` | still-picture kit for a scene's backdrop (trees, tents, stalls, bunting, engine props posed at `STILL_TIME`); `treeline`, `addOutside` and `sunGap` (`treeline.ts`); `mergeStatic` (`static-merge.ts`: plain opaque meshes folded into one toon and one flat draw); flowers and flower patches; small toon animals; colours only from `golden-hour.ts` |
| `accent-water.ts`, `accent-cloth.ts`, `accent-fire.ts`, `accent-living.ts` | moving accents, one draw each and pure in time: `riverStrip`, `waterfall`; `flag`, `swayingBunting`; `smoke`, `flame`; `swayingFlower`, `animalAccent`; built on `accent-helpers.ts` (painted texture, vertex colours, bake to one draw) |
| `ambiances.ts`, `ambiance-layout.ts`, `ambiance-acts.ts` | the shared before/after acts: `ambianceStage`; the tent pairs and the sleep pile (`ambiance-layout.ts`, pure, no Three.js); the campers' and sleepers' poses, click reactions and cast change (`ambiance-acts.ts`) |
| `../scenarios/<key>/` | the 006 scenes (a `Scenario` each, next to its `SCENE.md`), split in `index.ts` (scenario and stage), `layout.ts`, `acts.ts`, `reactions.ts`, `pose.ts` and `decor.ts`; every pose a pure function of time, cast (by person id), cast change and clicks, laid out by width class. Ported: `dance-circle` (T107; layouts: ring and conga from medium up, two-row group photo on narrow stages from 7 people or when the ring has no room; packed tighter beyond 12; the walk back after a click scales with its distance); the six others are `spin-jam`, `camp`, `games`, `living-festival`, `swim` and `parade` (see "Scenes") |
| `props.ts` | the `Piece` interface and the 003 background props the scenery reuses (`speaker`, `flagBanner`, string-art `mandala`, `hippieTent`, `festoon`, `campfire`, `tipi`, `bush`, `starGeometry`) and the `WOOD`, `PINK`, `VIOLET`, `GOLD` aliases; their cached materials (`flat(color, glow)`, the painted fabrics, lycra) live in `prop-materials.ts` |
| `shaders.ts` | the sky shader: gradient, the scene's disc (`uDisc`: 0 the retro sun with rays and cuts, unchanged for le cercle and the portrait; 1 a plain disc with its glow; 2 a crescent moon, a same-size disc offset up right bites it, half glow, both inside `uSunR`), optional stars (`uStars`: at most one per 14 CSS px cell, hashed, high in the sky and clear of the moon, twinkle fixed at `STILL_TIME`), dunes, rounded window; one quad, no texture or extra draw (014) |

- One `WebGLRenderer` (`alpha`, `antialias: true`, pixel ratio ≤ `MAX_PIXEL_RATIO` 2, transparent
  clear colour, `autoClear` off; 006 R6, FR-034: no switch lowers the resolution). The ratio follows
  the screen after creation too (T136): a browser zoom re-reads it with the new canvas size, and a
  `(resolution: Ndppx)` media query catches a window moved to another screen. Each draw clears
  the whole canvas once, then for every stage sets `setViewport` over the whole stage box and
  `setScissor` over the part of it inside the canvas and below `viewTop` (WebGL counts y from the
  bottom). Stages with nothing visible are skipped: not laid out, posed nor drawn.
- **Stage model (006 T105).** The renderer draws `StageView`s (`camera`, `still`, `live`,
  `stillDirty`, `layout(size)`, `pose(time, still?)`, `paintStill(draw)`); a `LivingStage` is one
  as is. A `layout` that throws (a scenario error) is logged and the other stages still draw. Each view gets its `createStillPicture(min(4, maxSamples))`. `draw(items, viewTop,
  timeOf, periodMs?, gapMs?)` asks every item its scene time (`null`: frozen):
  - moving: the still part is painted when missing or stale, the picture is blitted with its depth
    at the viewport's device origin, then the live part is posed at the time and rendered over it;
  - frozen (still mode, reduced motion, not moving): the live part is posed at the item's
    `stillTime` and painted into the still with it, so every later draw (scroll, drag) is one blit;
  - a still is painted again when `stillDirty`, when the stage switches between moving and frozen,
    or when its device size or still time changes. A moving view with an empty still part paints
    and blits nothing.
  Stills of views that leave the item list are freed on the next draw. Without the cached frozen
  picture each scroll frame drew every character mesh again (003: p90 scroll frame 25 → 63 ms under
  SwiftShader, and the 002 drag e2e timed out).
- States: `running` loops on `requestAnimationFrame` on the aligned beat (see "Frame loop"), with
  time taken from the rAF timestamp (never `Date.now()`, frozen in e2e); `still` draws each stage
  frozen on `setStages`, `redraw` and `setMode`, skipping a `setStages` whose canvas size,
  `viewTop`, boxes and free heights equal the last still draw (measure passes after unrelated DOM
  mutations); `paused` (no visible stage or
  hidden tab) stops the loop and is ready; with no visible stage it still runs one bare draw (a
  clear, skipped when nothing moved), otherwise the canvas kept the last scenes over the empty weeks
  and they showed through the weekend cells (T078); a hidden tab draws nothing; `lost` stops it and
  is not ready.
- The loop stops itself (SC-010, T059): its frame callback first checks `state()` and, when it is
  not `running`, calls `refresh()`, which cancels rAF within one frame even if no event announced
  the pause. A stopped loop resumes only through `setStages`, `visibilitychange`, `setMode`,
  `hover`, `webglcontextrestored` or a governor step.
- A draw paints at most 2 stills and draws the other stale stages directly (still part, then the
  live part, on the canvas). A switch to still mode with ~10 stages used to fill every picture in
  one frame, ~0.9 s under SwiftShader (T061). A direct draw is not the finished picture: the still
  accents of a decor-only stage (smoke, waterfall, dog) are posed only by the paint, and its edges
  go through the canvas antialiasing. So the renderer reports how many visible stages the last draw
  left unpainted (`unpainted`); while a still draw leaves any, the engine is not ready and asks one
  more frame, which draws again (past the "nothing moved" skip) and paints 2 more, until none is
  left; only then is it ready (2026-12 item 3: until then nothing drew again before a scroll, and
  readiness came with up to 3 stages of 5 drawn directly on a phone). That paint frame draws only
  after a whole frame without another still draw: a measure pass (scroll, resize) can run after it
  in the same frame, and a frame keeps one draw and at most 2 paints; during a gesture the measure
  draws do the painting. A switch to running cancels it. A running loop completes them on its own
  beats.
- A still painted in a draw is blitted with the viewport and scissor the stage was placed at:
  three floors both when the paint switches back to the canvas, while `setViewport` and
  `setScissor` round them, so the paint sets them back (`still-picture.ts`). Otherwise the frame
  that paints a still lost its fractional right edge column, which every later blit shows.
- Prewarm (T061, 006 T108): at creation, and again after a context restore, the engine lays out
  two sample living stages (`sampleStages(multiDraw)`: Le cercle with five friends, one wide and
  one narrow, so both layouts' decor, accents and the cast batch or instances are in) and
  `renderer.compile` compiles every program they draw at once: still and live parts for a still target (sRGB, linear output),
  the live part for the canvas and the blit quad for both. With parallel linking
  (`KHR_parallel_shader_compile`) everything goes through `compileAsync`, capped at 3 s, and the
  engine holds its draws, not ready, until it settles. The samples are kept, never drawn, until
  `dispose`: disposing them would release the cached programs. A stage first scrolled into view, or
  a switch to still mode, then compiles nothing mid-scroll; `tests/unit/scene-prewarm.test.ts`
  checks that the samples draw every program variant 24 varied stages draw (cast of 0 to 15, decor
  only, 60 to 1200 px, every ambiance), with and without multi-draw.
- `setStages` draws synchronously, so the canvas matches the DOM measured in the same frame. Each
  stage key (`festivalId:segment`) keeps one `LivingStage` (scenario from `scene`, seed = festival
  id, `multiDraw` from the renderer), laid out at its real box size when created, so the renderer's
  first layout is a no-op. A new `castHere` builds a new living stage; a new `scene` or `ambiance`
  builds one too and cross-fades (FR-026a, T124): the old stage stays as `DrawItem.fade.from`, drawn
  live, while the new one's frozen picture is blitted over it at `mix` 0 to 1 (`FADE_S` 0.3 s,
  eased, the loop at 30 fps while it lasts); then the old stage is disposed. A second change
  mid-fade drops the oldest picture; reduced motion and still mode swap at once. A new cast array
  goes to the same stage with `setCast(cast, performance.now() / 1000, !allowed())` (a walk-in or a
  farewell on the shared clock, an instant swap under reduced motion or still mode). Any of these
  flips readiness to `false`, then `true` after the draw of every visible stage; boxes moving on
  scroll only redraw. Scenario errors thrown by `layout` or `setCast` are logged and the stage
  keeps its decor: the engine never stops.
- A frame drawn by `setStages` counts for the beat of the latest rAF frame (`FrameLoop.touch`, in
  rAF time), so a scroll frame is never drawn twice; a `setStages` that changes nothing (same items,
  `viewTop`) within an already drawn beat leaves the draw to the loop. Layout draws report no gap to the governor: its
  lateness comes only from the loop's own frames (research R11, perf pass note). In still mode the
  "same picture" check compares items identity, `viewTop` and the canvas size, no string key.
- The canvas size is read at creation and then from a `ResizeObserver` (which asks for a redraw),
  never per frame; a size of 0 is read again at the next draw (the card canvas is created detached
  and appended later). Without `ResizeObserver` it is read per draw.
- `webglcontextlost` → `lost`; `webglcontextrestored` builds every living stage again (programs
  and buffers died with the context) and resumes (FR-024).
- **Graphics loss (006 R6, data-model "State transitions").** Every loss is recorded in the page's
  `LossHistory` (`createLossHistory()` in `governor.ts`, kept by `SceneOverlay` in a ref across
  engines): the 1st within 60 s waits for the restore as above; the 2nd calls
  `onLoss('no-antialias')`, and the overlay mounts a new canvas (React `key`) whose engine is created
  with `antialias: false` (a context's antialiasing is fixed at its creation); the 3rd calls
  `onLoss('unsupported')` and the overlay gives the scenes up for the page load. The card engine
  passes no `onLoss`: it waits for the restore, and `card-engine.ts` replaces a lost engine once
  its card closes.
- `dispose` stops the loop, disposes every scene and the renderer, then calls `forceContextLoss`
  one microtask later unless a new engine claims the same canvas first: React StrictMode and HMR
  dispose and recreate on the same element, and a context lost by force cannot be reused there.
- The sky quad's geometry is shared by every stage; each stage owns its material. Outside the
  rounded window (16 px radius, 4 px inset) the shader discards, so the sand shows through the
  transparent canvas. The window edge stays a hard `discard`: the T047 screenshots at 1280×800
  and 1920×1080 show no visible stair-stepping at 1×.

## Drawing cost (Three.js optimisation pass)

The pass changed how the scenes are drawn, never what is drawn (owner rule, beauty first): same
crowds, moves, props, colours, gags and still pictures, checked by pixel diffs against captures
taken before it (`specs/003-golden-hour-design/perf-baseline.md` "Three.js optimisation pass").

- **One shared scene.** The renderer owns one `THREE.Scene` holding `sceneLights()`; each stage's
  `still` or `live` group is attached for its render and removed after it. With one lights state per stage, three re-resolved every shared material's
  program once per stage and frame.
- **Cast batching (006 T106).** A living stage draws its cast root through `createCastDraw`. With
  `WEBGL_multi_draw`, one `BatchedMesh` holds every plain opaque part under the root (rim toon,
  `rim-vc` or ink; a swarm `InstancedMesh` gives one batch instance per instance, a zero-scale one
  hidden), and the transparent character parts (shadow, blush) are one `InstancedMesh` per
  (geometry, material), re-sorted back to front each sync like three's transparent sort: about 35 →
  9 draw calls per scene. The batch material is the rim toon in white with vertex colours; its
  shader takes the exact normal `transpose(inverse(mat3(batchingMatrix)))` and outputs the plain
  colour for an instance whose batch alpha is negative (ink). Without the extension three would
  draw a batch one instance at a time (Firefox: 35 → 101 calls), so the stage falls back to the
  003 instancing below. Sources move to layer 1; a hidden source or one whose material the batch
  cannot draw goes out of the batch (the latter back to its own draw). A cast change rebuilds
  only this drawer; decor stays in the still picture. On the fallback path (instances grouped by
  geometry and material, `character-instancing.ts`), a cast can hold up to 11 distinct hair materials instead
  of 7 (feature 019), so up to about 4 more draws; the multi-draw path is unchanged.
- **Character instancing.** `createCharacterInstances(root)` collects every mesh under a
  `character` group whose material is a plain opaque rim
  toon or ink `MeshBasicMaterial`, and groups them by (geometry, class) into `InstancedMesh`
  batches with a per-instance colour; the sources move to layer 1 (kept for their colours and the
  unit tests, never drawn). Each render `sync()` copies every source's `matrixWorld`; a source
  hidden through any ancestor gets a zero-scale matrix, and a swapped material is re-read. The
  instanced rim material patches the normal to `transpose(inverse(mat3(instanceMatrix)))`:
  three's default is wrong for sheared matrices (a head turning in a squashed body) and moved the
  toon bands; the patch throws if three's chunk changes. Transparent parts (cheeks, shadows) stay
  ordinary meshes so the transparent sort does not change. The group lives outside the cast root.
- **Face.** The eyes and smile are one shared module-level geometry (`FACE_INK`), the two cheeks
  another (`FACE_BLUSH`), with each part's transform baked in: two meshes per face instead of five.
- **Merged backdrop.** A scenario's backdrop is folded by `mergeStatic` (`static-merge.ts`) into one toon
  and one flat vertex-colour mesh, painted once into the still picture; its GPU buffers are freed
  after the paint (opt `freedecor`). The tent finial (disc and rays) is one shared baked mesh; the
  festoon halos are one `InstancedMesh` (same additive material and order).
- **Sky.** The sky is drawn last among opaque objects (`renderOrder` 1e6, depth test, no depth
  write) and its quad is cropped in the vertex shader to the band above the horizon (minus 2 px)
  plus the two bottom corner squares where the ground's rounded corners leave slivers, so pixels
  the ground covers are never shaded. `vUv` keeps the same linear map.
- **Lycra.** Translucent double-sided lycra is planar, so it draws in one pass
  (`forceSinglePass`) instead of back then front.
- **Tessellation.** Features a few pixels wide use fewer segments (named constants in
  `materials.ts`: eye and cheek 6×4, hand 8×5, smile 4×8, ball 8×6); heads (18×14), hair
  (18×10) and bush or tree blobs (18×14) keep their outline (research R19 note on the pass).
- **Caches and allocations.** Big-top fabrics are an LRU capped at `RAINBOW_CAP` (64, above what
  a screen shows); hot update paths use indexed loops and scratch objects (`stretch`), the renderer reuses its clip rect and size objects and caches
  the visible count per items, `viewTop` and size.
- **Bench hook.** One `drawAll` is one frame for `renderer.info` (`autoReset` off, reset at the
  start of each draw). Only under automation (`navigator.webdriver`) the canvas gets
  `__fftSceneInfo()`, read by `tests/e2e/perf-scenes.spec.ts` (`npm run bench`); the engine adds
  `__fftSceneInfo.pick(x, y)` and `.heads()` in client px (T120), used by `tests/e2e/f6-click.spec.ts`.

## Frame loop and governor

`src/features/scenes/engine/governor.ts` is pure (no `three`, no DOM, unit-tested in
`tests/unit/governor.test.ts`); the frame loop lives in `frame-loop.ts` (`tests/unit/frame-loop.test.ts`).

- **Aligned beat (006 R8, opt `alignticks`).** `createFrameLoop(frame, fps)` draws when
  `floor(now × fps / 1000)` changes, `fps()` read every rAF frame (`AMBIENT_FPS` 12, `HOVER_FPS` 30
  while a stage is hovered or easing). A `now − last` threshold gave 10.7 pictures a second instead
  of 12; the aligned beat gives exactly 12, and every stage of the page lands on the same frames.
  A rate switch draws at once. `beatTime(now, fps)` is the scene time of that beat in seconds.
- `createFrameLoop` passes `gapMs` to its callback (undefined on the first frame after `start()`;
  `stop()` resets it, so a resumed loop never reports the pause as one late frame). A gap over
  1000 ms (tab resumed, `page.clock.fastForward`) is also passed as undefined (T071): one clock
  jump would otherwise count as dozens of late frames and drop the scenes to still mode.

| Level | Rates | Mode |
|---|---|---|
| 0 | 12 ambient, 30 hovered | as asked |
| 2 | none | `still` |

- Level 1 (3 characters at 20 fps) is gone (006 R8): it broke one character per friend (FR-001,
  FR-004). `useStages` and the card no longer pass a character cap.
- `record(drawMs, periodMs, gapMs?)` keeps an exponential moving average (alpha 0.1, seeded at 0,
  so one shader-compile spike fades within a few frames) of the frame cost as a share of the frame
  period in force: about 33 ms of an 83 ms ambient frame, 13 ms of a 33 ms hovered one (budget
  0.4). Frame cost is `max(drawMs, gapMs − periodMs)` (T061: under SwiftShader the raster runs
  outside the timed draw). When the average stays over budget for 2 s of page time in a row (each
  frame counts for its gap), the governor goes to level 2; a frame that brings the average under
  the budget resets the count. It never steps back up (no oscillation).
- The renderer owns one governor per canvas, because it holds the draw: it times every draw that
  rendered at least one stage live with `performance.now()` (frozen draws are cached blits, not
  timed), exposes `renderer.detail` and calls `onDetail(level)` on the step. At level 2 it serves
  the frozen pictures even to a caller still looping.
- The engine's `state()` returns `still` whenever `renderer.detail.still` (whatever the mode
  `setMode` asked), and `onDetail` calls `refresh()`, which stops the loop and draws the frozen
  pictures. It forwards the level to the overlay through `SceneEngineOptions.onDetail`;
  `SceneOverlay` renders it as the canvas `data-scene-detail` (`0` | `2`). Disposing the engine
  resets the level to 0, since a new canvas brings a new governor.
- e2e (`f3-robust`, motion-allowed block): the page clock is installed and paused from the start
  (`seed(page, { clock: 'install' })`), and the tests advance it by 100 ms steps while polling a
  state (`driveUntil` in `tests/e2e/helpers.ts`, budget counted in page time, not wall time), so
  frames come exactly 16 ms apart and the governor never steps down because six SwiftShader workers
  load the machine. "Slow frames" wraps `performance.now` to jump 20 ms per call: every hovered
  draw costs over its 13 ms budget, the scenes stay at level 0 after 1 s and go still within 4 s,
  every character kept. Reduced-motion tests stay on the default `seed()` (still mode has no loop).

## Characters

`materials.ts` and `characters.ts` port the mock-up's `gradientMap`, `toon`, `mesh`, `stretch` and
geometry table (the first) and `chibi` (the second) (research R19, implementation note T049); 006 T103 added `createCharacter`.

- **Shared GPU resources.** The geometry table `G` and the materials are module-level and shared
  by every stage: `toon(color)` returns one cached `MeshToonMaterial` per colour (3-step
  `NearestFilter` gradient map, warm rim injected by `onBeforeCompile`, one program for all).
  Prop geometries are unit-sized and scaled per mesh, and lycra and beam materials are cached
  per colour too. A stage therefore owns only its sky material, its ground geometry, its water or
  dust, its merged backdrop and its cast drawer; `LivingStage.dispose` frees those.
- **Looks.** The shirt and sleeves are strictly the person's colour (FR-002), which is also the colour of their dots (feature 009). The skin is the tone the person
  chose (feature 012, one of the eight `SCENE_SKIN`), else drawn from `SCENE_SKIN_DRAW`; the hair is
  the colour the person chose (feature 019, one of the eleven `SCENE_HAIR_CHOICES`), else drawn from
  `SCENE_HAIR`; pants come from `SCENE_PANTS`. All three draws come from a stream seeded
  `person:<id>:looks` (`looksRng`), skin and hair drawn even when chosen so the pants keep their
  draw: a friend looks the same in every scene, and two friends in one shirt colour still differ
  (R4). One face for every skin (owner decision 2026-12-14, 012 T4b): eyes and smile in ink, a
  small white catchlight up and to the right in each eye, all in one vertex-coloured geometry
  (`FACE_INK`) under one shared unlit material, so every face stays one draw (`ink-vc` on the fallback).
  Asleep (owner 2026-12-15), `eyesClosed()` swaps it for a second face of the same material
  (`FACE_ASLEEP`: each eye a thin ink arc curving down, no catchlight, the same smile), hidden while
  awake so the batching keeps one draw; `rest()` opens the eyes each frame. Since 007 nothing is drawn from a seed any more: the accessory stream is gone, and
  a person who never chose an outfit is plain (own shirt colour, no item). Every colour is a
  `golden-hour.ts` constant (`no-color-literals` guards it).
- **Names.** Each chibi's root group is named `character`; the batching finds characters by it.
- **Placement.** `createCharacter` scales each root by `CHARACTER_SCALE = 1.55` (about 46 % of the
  free height, a readability deviation from R19's 40 %); the scenario places it inside its
  `Bounds` (`bounds.ts`: rows `Z_FRONT` 0.8 to `Z_BACK` −1.0, side margin, below the bar band).
- **Ground.** Every background gets a ground plane in its sky's `ground` colour. Since the camera
  only tilts about x, the plane projects to an axis-aligned rectangle; it is a per-size
  `ShapeGeometry` whose bottom corners are ellipses (rz = r / sin(tilt)) landing exactly on the sky
  window's rounded corners, inset and radius read from the sky uniforms.
- **Skies.** `SCENE_SKIES` (`golden-hour.ts`, feature 014) holds one sky per scene: gradient, sun or
  moon colour, hill and ground, disc style (`retro` / `plain` / `moon`), stars, sun place (`sunX`,
  `sunLift`) and the tree line's hill mix. A scenario declares it in `background.sky` next to its
  framing `kind` (`dancefloor`, `circus`, `river`, which only places the camera); the picker's
  portrait uses `PORTRAIT_SKY` (003's circus sky). Le cercle keeps 003's dancefloor sky. A scene's
  tall back decor (tree line, back tents, extra camp) keeps out of `sunGap(bounds, sky)`
  (`treeline.ts`), the world x range in front of the disc, so the sun or moon shows on every
  festival seed (014 T3); the clearing is capped at 40 % of the stage width (`SUN_GAP_MAX_SHARE`).

## Outfits

Feature 007, decision in [ADR-0010](700-adr/ADR-0010-outfit-items-in-scene-engine.md). A person's
saved outfit (`resolveOutfit`, `src/domain/outfit.ts`) becomes the cast member's look key
(`castMember(person)`, `src/domain/scene-people.ts`); a changed key rebuilds the cast, so a saved outfit
shows on every stage within a second. `createCharacter` reads it back with `outfitOfLook`.

- **Items.** `outfits.ts` builds each of the 18 items as one merged vertex-colour geometry in fixed
  `OUTFIT_ITEM_COLOURS`, hung on the body anchor of its place (head, face, hand, hands, back, waist,
  wrists), so every pose moves it. Hand items get a held copy per grip plus a socket copy on the body;
  `dress` shows one. All wearers share the geometry, so items cost no draw call per wearer
  (`rim-vc` / `ink-vc` kinds on the no-multi-draw fallback). A topless torso is the skin colour.
- **`dress`.** Runs after each scene update, once world matrices are current, and sets every
  transform it touches each frame (poses stay pure in time, 006 FR-014). It decides: hand item in the
  left hand, else the right, else its socket; two-hand item only when both hands are free; posture
  rules (lying, face up, scene backpacks); the flamingo ring stays level and floats on water; the
  ceiling fit tilts or sets aside tall items so nothing rises into the festival bars (SC-005), and a
  tilt or a slung long item never crosses a stage side (it leans or is slung the other way); the star
  beanie's long points shrink first, under the bars and inside the stage sides (015); item
  motion and glow ("after" only).
- **What a scene says.** `busyHands(side)` marks a hand busy this frame (reset by `rest()`);
  `itemMoment('music' | 'solo' | 'lead' | 'quiet')` lets an item play its move. Each scene lists its
  busy-hand acts in its `SCENE.md` "Outfit items" paragraph; a unit test compares the exported act
  lists with that text. The shared rule is in `specs/006-living-scenes/scenes.md`.
- **Preview.** The picker leases the warm card engine as a second owner (`CardOwner.hovered`, 30 fps)
  with the `portrait` scenario: one character, three-quarter view, zoom 1.6 (1.18 with the star beanie,
  `Scenario.zoomFor`, so its points show whole), turning its back for 1.2 s
  when a back item lands. Reduced motion draws one frozen picture.

## Props

The 003 kinds and their activities are gone (006 R2); their background props stay in `props.ts`
for the scenes' still pictures (`scenery.ts` places them). Props are `Piece { obj, update }`,
posed at `STILL_TIME` before the still paint.

- **Shared helpers** (`prop-materials.ts`, used by `props.ts`). `flat(color, glow)` cached unlit / additive material;
  `stripedToon` and `rainbowToon` paint sRGB `DataTexture`s pixel by pixel (jsdom has
  no 2D canvas), cached per colour key; `hippieTent`, `festoon`, `campfire`, `tipi`, `bush`,
  `speaker`, `flagBanner`, `mandala`, `starGeometry` and the aliases `WOOD`, `PINK`,
  `VIOLET`, `GOLD` stay in `props.ts`. The festoon rope is one `THREE.Line` whose geometry is not shared: the
  festoon's `dispose()` frees it.
- **Water and dust.** A scenario with `background.water` gets `riverWater()` (`background.ts`,
  `waterMaterial()` in `shaders.ts`: `WATER_A` / `WATER_B` / `WATER_SUN`, ripples, foam at the bank,
  the sun's glint) from z −0.3 to the window bottom, so the lagoon never paints over the window's
  rounded corners; a dancefloor background gets its drifting `dust()`.
- **Lights.** A warm hemisphere (`MUTED` sky, `MAGENTA` ground) and a low `SUN_GLOW` key light
  from the front left.

## Markers

Markers (`scene-stage`, contract in `specs/001-festival-calendar-ui/contracts/ui.md` "Festival
scenes") exist only while the engine is `running`, `still` or `paused`, one per drawn stage:

- from the layout: `data-festival-id`, `data-segment`, `data-scene` (the scene key),
  `data-cast="true"` on the cast segment, `data-ambiance`, `data-attendee-characters` (the cast
  size on the cast segment, 0 elsewhere);
- from the engine's `onStatus`: `data-characters` (attendee characters plus the leavers still
  drawn), `data-walking` (`in` / `out` while a join or a leave plays), `data-reaction` (the person
  id of the latest click a scene still sees) and `data-stage-active="true"` while the stage moves.

A stage whose top is above `viewTop` (a top row partly scrolled under the sticky header) gets no
marker, since a marker box is the whole stage and must stay below the header; the engine still
receives it and clips it.

## Card stage

`src/features/festival/CardStage.tsx` (Story 5, 006 FR-033, research R18 "As built"): a 220 px
`card-stage` box (`aria-hidden`, `--sunset-gradient`) at the top of `FestivalCard`; the date range
sits over it in a `bg-dusk/85` pill, outside the hidden box.

- Every width (006 T129): after the sheet content's open animation (`getAnimations().finished`)
  and one rAF, it imports `scene-engine` (`loadSceneEngine`) and borrows the page's one warm engine
  (`overlay/card-engine.ts`, `acquireWarmEngine`, renamed in 007: the outfit picker's preview is its second
  owner, with the engine-only `portrait` scene): a module-level canvas and engine created on first use
  with `prewarm: false`, its canvas appended into the card box. It draws the festival's living
  stage (segment −1, a week wide, `castHere` true) with the whole cast, in the card's people
  order, camera fit `freeHeight` 164 px (ground under the dates pill);
  `data-characters` mirrors the cast size. The canvas fades in over
  `--dur-glow`; `data-scenes-ready` mirrors the engine's readiness.
- Two contexts at most: the calendar overlay and the card. When the card unmounts (sheet closed,
  other festival) its lease is released: the canvas is detached and the stage parked off view, so
  the engine is `paused` (loop stopped, SC-010) but keeps its programs for the next card. The
  engine is freed after 30 s idle (a new open cancels it), on a hidden tab while idle, and on a lost
  context; the lease ignores the governor (R18), so a card keeps its whole cast. A newer
  owner takes the engine over; a stale release does nothing. The card follows reduced motion with
  `setMode`, and the sheet width through a `ResizeObserver`. A "Je viens" toggle (same lease and
  width, new cast) calls `setStages` after the next paint, so the label paints first (T083); the
  friend then walks in or says goodbye.
- Click, tap and names (T136, FR-019, FR-020, R10): the card box's own `pointerdown` asks the lease
  for `pick` (stage px, `CARD_PICK_RADIUS`), plays `click` and shows the name in a `NameBubbles`
  layer inside the box (`headOf` = the lease's `head`); a fine pointer's `pointermove` shows the
  hovered name; a press on no character clears it; a clicked name leaves after `CLICK_BUBBLE_MS`.
  `data-reaction` mirrors the reaction from the engine's `onStatus`. No claim is needed: nothing
  under the card stage listens to the press.
- Without WebGL: the import or
  `createSceneEngine` fails, the canvas is removed and ready turns `true` then (no probe context).

## Cast changes

The 003 attendee jump is gone (006 R2): a cast change is played by the living stage itself.

1. A "Je viens", a cancel or an edit from another tab changes `attendance`; after the next paint
   (T083) `useStages` publishes the festival's new cast array.
2. The engine hands it to the stage's `LivingStage.setCast(cast, time)`: `peopleChange` (by person
   id, `src/domain/scene-people.ts`) records who joined and who left at that scene time, chained to
   a change still running; only the cast is rebuilt, the decor and the still picture stay.
3. The scenario walks newcomers in and plays each leaver's goodbye (`kit.ts`: wave, then walk off
   the nearest side within `FAREWELL_S`, 2 s). The leavers are built from the previous cast and
   hidden once the farewell is over; the last leaver keeps the stage moving until then. A leave
   during an earlier change's farewell never cuts it (T110): the stage builds each chained change
   still saying goodbye again on its own root, poses it on its own clock and shows only its leavers,
   so the marker counts every leaver still on stage.
4. Reduced motion or still mode swap the cast at once (no change recorded, no walk).

## Scenes

Seven scenarios, one folder each under `src/features/scenes/scenarios/<key>/` with its code and a
`SCENE.md` (plain words: decor, acts by group size, click, arrivals, "As built", change log). The
rules every scene shares are in `specs/006-living-scenes/scenes.md`.

| Key | Name | Automatique picks it when (first match wins, FR-028) |
|---|---|---|
| `parade` | La parade | "parade", "carnaval", "fanfare", "arts de rue" in the name or notes |
| `swim` | La baignade | "lac", "riviere", "plage", "baignade" in the name or notes |
| `spin-jam` | Le spin jam | "cirque", "jonglage", "flow", "acro", "atelier" in the name, style or notes |
| `living-festival` | Le festival vivant | four days or more |
| `camp` | Le camp | camping on |
| `dance-circle` | Le cercle | psytrance, trance, techno or electro style; also the final fallback |
| `games` | La récré | no music style written |

The pick is the pure `pickScene` / `effectiveScene` in `src/domain/scene-pick.ts`, shared by the
form, the calendar (`useStages`) and the card, so all three show the same scene. A festival's own
choice (`scene`, FR-027) always wins; the scene switches with a 0.3 s cross-fade when it changes.
Each scene reads a width class (narrow, medium, wide), never a number of days.

## Quality and power (ADR-0009)

The rule: **power comes from drawing less often, never from drawing worse.** The pixel ratio is
never lowered (`MAX_PIXEL_RATIO` 2), edges stay smoothed (multisampled still pictures, multisampled
canvas), and the economies are the 12 fps shared beat for ambient stages, 30 fps only for the
hovered one, nothing drawn for off-screen, empty or reduced-motion stages, batched draws where
`WEBGL_multi_draw` exists, and one drawing surface for the whole page. A new optimisation is
measured off and on, interleaved, on a real graphics card and checked by eye at 2x before it ships
(`specs/006-living-scenes/performance.md`).

What the app costs, measured by T132 (production build, 16 festivals with 1 to 8 friends, 1280 x 800
at 2x, Intel Iris Xe reached headless, mean of 2 interleaved repeats; main thread / graphics
process, % of one core):

| Case | Main thread | Graphics process |
|---|---|---|
| Old engine (003), pointer away (nothing moves) | 7.4 % | 9.1 % |
| Old engine, one stage hovered | 13.1 % | 17.5 % |
| New engine, pointer away (16 stages at 12 fps) | 15.8 % | 18.0 % |
| New engine, one hovered, every stage redrawn (R8 option a) | 29.1 % | 33.0 % |
| **New engine, one hovered, held beat pictures (R8 option b, shipped)** | **21.8 %** | **25.2 %** |

Option b is `engine/beat-picture.ts`: while a stage is hovered the canvas runs at 30 fps, and each
ambient stage's part of it is copied once per 12 fps beat and copied back on the frames in between.
Nobody coming, or reduced motion, hovered or not: 0 WebGL pictures and at most 0.21 % main thread.
No animation frame over 50 ms in any case. Against the prototype baseline (19.1 % / 39 %) the main
thread is about 14 % higher (a little above the 10 % noise rule) and the graphics process 35 % lower.
If the owner wants the main thread lower, the next step is the ambient rate (8 instead of 12, about
-13 %). Battery, real phones, Safari and 120 Hz screens are not measured. Production-build timings
(`npm run perf`, SC-004): phone load median 707 ms, scroll slowest step 742 ms, open card 415 ms,
toggle 302 ms.
