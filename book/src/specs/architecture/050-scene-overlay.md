# Scene Overlay

Spec 003 Story 2 draws a small WebGL scene behind each festival's day cells on desktop
(≥ 768 px, `SCENES_QUERY`). This page records how the overlay is wired today; the decisions
behind it are in `specs/003-golden-hour-design/research.md` (R5 to R11, R19).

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
  keep their fill. Day cells that a festival covers are `scene-cell bg-transparent!` while scenes
  are on (`SCENES_QUERY`), so nothing paints between the section's sand and the canvas;
  `bg-transparent!` rather than no class, or the theme's unlayered today rule would repaint today's
  cell over the scene. `scene-cell` turns the day chip into a sand pill readable on the sky. Below
  that width covered cells keep the sand (research R8).

## Pipeline

1. `useStages(scrollerRef, { festivals, people, attendance }, scenesOn)` marks the grid dirty on
   scroll (passive), a `ResizeObserver` on the scroller and the FullCalendar root, a
   `MutationObserver` on the scroller subtree (children, `style` and `class`, which catches
   `--row-height`) and data changes. One `requestAnimationFrame` then runs `measureGrid` →
   `stageSpans` → `sceneSpec` per stage.
   `RollingCalendar.tsx` adds explicit signals through the scroller element (a DOM event and a
   data attribute, not React state, so no FullCalendar option changes identity, ADR-0004):
   `markStagesDirty(scroller)` dispatches `fft:stages-dirty`, which the hook treats like a scroll;
   the calendar sends it on `eventDrop` / `eventResize` and after `widenRange`'s anchor restore
   (new rows shift the visible ones without a scroll event). `hideStagesOf(scroller, id)` sets
   `data-stages-hidden` on `eventDragStart` / `eventResizeStart` and clears it on
   `eventDragStop` / `eventResizeStop` (a refused or reverted drop included); `layoutStages`
   skips that festival after `stageSpans`, so its preview still owns its cells and no other
   festival's scene slides under it. Kind changes (camping, music style), locally or from
   another tab, go through the data change and `specKey`; a moved festival keeps its scene
   because `sceneSpec` is seeded by the festival id.
2. It returns `{ stages: { box, freeHeight, spec }[], viewTop } | null`. `viewTop` is the bottom
   of the weekday header in scroller coordinates; `null` until the first measure, which is the
   "calendar's first layout" signal. `freeHeight` = stage bottom − lowest bar bottom of the row.
   `attendeeColors` follow people order (the order of the bar dots); specs are cached by
   festival id, segment, days, camping, music style and attendee colours, and the cache is
   pruned to the stages on screen.
3. Publishing (Three.js optimisation pass): a pass whose result equals the last published one
   (`sameLayout`: same stage keys, days and first date in order, same spec objects, boxes and free
   heights within 0.5 px, same `viewTop`) publishes nothing, so neither React nor the engine does
   any work; a pass started by the `ResizeObserver` always publishes (a still canvas resized with
   unchanged boxes must redraw). A new layout goes first to the `onLayout` sink, called from the
   measure rAF itself, which `SceneOverlay` wires to `engine.setStages`: the canvas draws in the
   frame the cells moved. React state then only feeds the memoised `StageMarker` mirrors.
   After an attendance-only change ("Je viens"), the new attendance is applied after the next
   paint (`afterPaint`: rAF then `setTimeout(0)`), so the toggled label paints before the scene
   re-seed (T083).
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

- `SceneOverlay.tsx` starts `import('./engine/scene-engine')` at the first idle period once
  scenes are on (`requestIdleCallback` with a 1500 ms timeout, fallback 200 ms), without waiting
  for the first measure; the canvas and the engine are created only after that measure. Below
  `SCENES_QUERY` the root says `off` / ready and nothing is requested.
- The overlay owns `off`, `loading` and `unsupported`; the engine owns `running`, `still`,
  `paused` and `lost` (data-model.md "Runtime state"). A failed import or a thrown
  `createSceneEngine` gives `unsupported` with ready `true`, final for the page load.
- The canvas exists only once the chunk is loaded and mirrors the root's state and readiness.

Engine API (kept by the real engine of T045):

```ts
createSceneEngine(canvas, { mode: 'running' | 'still', onState(state, ready), onDetail?(level), prewarm?, hover?, onActive?(keys), antialias?, losses?, onLoss?(step) })
  → { setStages(stages, viewTop), redraw(), setMode(mode), dispose(), hover(key), play(id, ms), calm() }
```

- `prewarm` defaults to `true`; the card stage passes `false` (see "Card stage").
- `hover` defaults to `false` (every stage animates: the card stage); the calendar passes `true`
  (see "Hover to animate"). `onActive` gets the keys of the stages animating now on every change.
- `antialias` (default `true`), `losses` (a `LossHistory` from `governor.ts`, kept by the overlay
  across engines) and `onLoss(step)`: see "Graphics loss" below (006 T105).

- It throws when WebGL is unavailable.
- `setStages` with a changed stage set reports `ready = false` synchronously, then `true` after
  a complete draw.
- `SceneStage` is imported with `import type`, so no static edge points into the lazy chunk.

## Hover to animate (T090)

Owner idea for performance: on desktop with motion allowed, a calendar stage animates only while
the pointer is over it; every other stage shows its still picture (research R11 "Decision (T090)").

- **Hit test.** `SceneOverlay` listens on the scroller itself (`pointermove`, `pointerleave`, all
  passive, touch ignored): the canvas keeps `pointer-events: none` and nothing prevents a default,
  so FullCalendar's clicks, range selection and drags are untouched. The client point minus the
  scroller origin is matched against the last layout's stage boxes (`stageAt`, below `viewTop`).
  The origin is read once per pointer entry or window resize, never on a scroll: each measure pass
  re-matches the still pointer against the new boxes (box math only), so the stage under a
  wheel-scrolled pointer takes over. The key goes to `engine.hover(key)`.
- **Rates (006 T105, research R8).** A moving stage draws on the shared 12 fps beat (its scene time
  is `beatTime(now, 12)`, the start of the beat `floor(now / 83.33 ms)`); the hovered one eases its
  rate up to 30 over 0.3 s (wake) and back down over 0.5 s (settle), with `smoothstep` of a per-key
  `mix` stepped by the loop ticks in rAF time (at most 0.1 s per tick). While a `mix` is above 0 the
  canvas runs at 30 and the other moving stages are drawn again at their held 12 fps beat. A rate
  easing down never draws a stage back in time (held up to 0.1 s). A stage that stops moving is
  frozen at once: one blit of its frozen picture (no cross-fade any more).
- **Exceptions.** The intro: every stage moves from the first complete draw for 2.5 s (the boot
  frame is fully live), then settles; a press, wheel or key on the scroller calls `calm()` and ends
  it at once, also when it comes before the engine exists. `play(festivalId, ms)` animates every
  stage of a festival without hover: 3 s with the sunrise of a just-added festival
  (`freshFestivalId`, passed by `RollingCalendar`), 2 s when `useStages` registers an attendee's
  jump (`onPlay`, called before the new spec reaches the engine; a played stage is live from its
  first frame). The card engine has no `hover`: always animated, at 12 fps.
- **State.** `running` while a visible stage wants motion or has `mix > 0`, else `still` (or
  `paused`); the loop stops on the tick where the last stage freezes (SC-010). Reduced motion and
  governor level 2 drop every motion at once. Only frames with a live stage feed the governor; gags
  play on live stages only, on the frame time. Markers carry `data-stage-active` (`onActive`).
- Until T108 these rules apply to the 003 scenes, wrapped as stage views by `legacy-stage.ts`; the
  006 living stages move whenever they have a cast (`LivingStage.animated`).

## Renderer

The files under `engine/` are the only importers of `three`, all inside the lazy chunk:

| File | Role |
|---|---|
| `scene-engine.ts` | `createSceneEngine`: state machine, readiness, scene cache, frame scheduling (beats, hover rate easing), context loss with its retry cap and visibility listeners |
| `renderer.ts` | the one `WebGLRenderer` (antialias, pixel ratio ≤ 2), per-stage viewport and scissor, the `StageView` model (still part painted once and blitted, live part posed over it), the aligned frame loop (`createFrameLoop`, `beatTime`) and the governor fed by its draws |
| `legacy-stage.ts` | a 003 `BuiltScene` as a `StageView` until T108 (empty still part, whole scene live, frozen at `spec.stillTime`); plays its gags |
| `background.ts` | a stage's background, shared by the 003 builder and the 006 stages (feature 006 T102): `fitCamera` (tilted orthographic camera, research R19 scaling rule, horizon and sun in the sky), `stageFrame`, `createBackground` (sky quad then ground, `fit(size)`, `setSunX`), `riverWater` and the dancefloor `dust` |
| `build-scene.ts` | `buildScene(spec, size?)`: the stage root (a `Group` named `stage`) of one stage on its `createBackground`, one group per prop, one chibi per `CharacterSpec`, its character instances and `retint`; the kind's layout comes from a `KindStage` |
| `batching.ts` | how a cast is drawn (T106, research R7, FR-039; replaces 003 `instancing.ts`): `createCastDraw(root, multiDraw)` picks, with `hasMultiDraw(renderer)` (`WEBGL_multi_draw`), `createStageBatch` (every plain opaque part under the root, characters, props, vertex-colour and swarm instances included, in ONE `BatchedMesh`: one toon program in white with vertex colours, an unlit part marked by a negative batch alpha) plus `createFxInstances` (transparent character parts, one `InstancedMesh` per geometry and material, written back to front); without the extension, `createCharacterInstances` (the 003 instancing, also used by `build-scene.ts`). Same picture on both paths; the shader patches throw if three renames the replaced chunk text (see "Drawing cost") |
| `characters.ts` | procedural chibis: shared geometry table, cached toon materials, accessories, idle bounce, scene lights; `CHARACTER_SCALE`, `CHIBI_HEIGHT` and, for 006, `createCharacter(person, index, options?)`: a `Character` keyed by person id with absolute pose helpers (`rest`, `place`, `face`, `walk`, `wave`, `hop`, `hold`…), looks (skin, hair, pants, accessory) seeded by `person:<id>` so a friend looks the same in every scene and two friends in one shirt colour differ |
| `scenario.ts` | the 006 scenario API (types only, T103): `Scenario` (`key`, `background`, `backdrop`, `accents`, `build`), `Stage`, `Character`, `Bounds` (width class instead of the spike's `days`), `DecorContext` and `ScenarioContext` with the stage seed, `ambiance`, `castHere`, the cast by person id, its leavers and the running `PeopleChange`; the farewell and clicks kept across a cast change are stage behaviour, not opt-ins |
| `bounds.ts` | `makeBounds(camera, near, size)`: the stage's `Bounds` from the fitted background camera and `StageFrame.near` (front and back rows `Z_FRONT` / `Z_BACK`, side margin, bars band, `ceiling(z)`, `project`) |
| `still-picture.ts` | a stage's still picture (T104, research R6): `createStillPicture()` paints once into a throw-away 4× multisampled colour + depth target, copies it (no blending) into the kept colour + depth target and frees the samples; `blit(renderer, origin)` copies the kept picture WITH its depth into the stage's viewport, `uOrigin` being the viewport's device-pixel origin on the single surface; one shared `blitMaterial()` and `blitScene()` |
| `living-stage.ts` | one living stage (T104, research R3, R7-R9): `createLivingStage({scenario, seed, ambiance, castHere, cast})` splits the graph into `still` (background with water or dust, merged backdrop, accents while frozen) and `live` (cast, its `cast-draw` batch or instances, moving accents; `multiDraw` input from `hasMultiDraw`, default the instanced fallback); `layout(size)` rebuilds all and forgets the change; `setCast(cast, time, instant?)` rebuilds only the cast (leavers from the previous cast, a change during a running one chains it); the last leaver keeps the stage `animated` for `FAREWELL_S`, then the accents freeze back into the still; `click(personId, time)` keeps clicks by person id for `CLICK_KEEP_S` (9 s), dropped when the person leaves; `paintStill(draw)` frees the merged decor buffers after the paint; `compile(renderer, lights)` asks for the still, live and blit programs, capped at `COMPILE_CAP_MS` (3 s). Not wired before T105/T108 |
| `kit.ts` | `walkTo`, `goodbye` (wave, then walk off the nearest side, hidden before `FAREWELL_S`), `swarm` (one instanced draw of small things); pure timing helpers stay in `src/domain` (`timeline` in `motion.ts`, `changeProgress` in `scene-people.ts`) |
| `hand-props.ts`, `marks.ts` | one-draw hand props in chibi units (`HAND`, `handProp`, `ball`, `club`, `poi`, `hoop`, `cup`, `drum`, `frisbee`, `backpack`); comic marks (`z`, `!`, `?`, heart) drawn last without depth test |
| `scenery.ts`, `flowers.ts`, `animals.ts` | still-picture kit for a scene's backdrop (trees, tents, stalls, bunting, `treeline`, engine props posed at `STILL_TIME`) and `mergeStatic` (plain opaque meshes folded into one toon and one flat draw); flower patches and borders; small toon animals; colours only from `golden-hour.ts` |
| `accents.ts` | moving accents, one draw each and pure in time: `riverStrip`, `waterfall`, `flag`, `swayingBunting`, `smoke`, `flame`, `lightBeam`, `swayingFlower`, `animalAccent` |
| `../scenarios/<key>/` | the 006 scenes (a `Scenario` each, next to its `SCENE.md`), split in `index.ts` (scenario and stage), `layout.ts`, `acts.ts`, `reactions.ts`, `pose.ts` and `decor.ts`; every pose a pure function of time, cast (by person id), cast change and clicks, laid out by width class. Ported: `dance-circle` (T107; layouts: ring and conga from medium up, two-row group photo on narrow stages from 7 people or when the ring has no room; packed tighter beyond 12; the walk back after a click scales with its distance). Not shown before T108 |
| `props.ts` | the `Piece` and `KindStage` interfaces and the shared background props (`lycraFlower`, `lycraSail`, `speaker`, `flagBanner`, string-art `mandala`, `hippieTent`, `circusRing`, `festoon`, `campfire`, `tipi`, `bush`, `jetty`) |
| `activities/dancefloor.ts` | the dancefloor kind: `A_stomper`, `A_armsUp`, `A_spinner`, `A_totem`, `A_dj`, T081's `waver` / `clapper` / `shuffler`, the DJ `booth`, prop layout, crowd placement, dust, the shared drop and the `confetti` gag |
| `activities/circus.ts`, `activities/river.ts` | the circus and river kinds, with the `jugglerDrop` / `slacklineFall` and `cannonballSplash` gags |
| `activities/gags.ts` | gag schedule (`playingGag`, `GAG_S`), the `GagPlayer` registry and the per-performer gag state (no runtime `three` import) |
| `shaders.ts` | the sky shader: gradient, retro sun, dunes, rounded window |

- One `WebGLRenderer` (`alpha`, `antialias: true`, pixel ratio ≤ `MAX_PIXEL_RATIO` 2, transparent
  clear colour, `autoClear` off; 006 R6, FR-034: no switch lowers the resolution). Each draw clears
  the whole canvas once, then for every stage sets `setViewport` over the whole stage box and
  `setScissor` over the part of it inside the canvas and below `viewTop` (WebGL counts y from the
  bottom). Stages with nothing visible are skipped: not laid out, posed nor drawn.
- **Stage model (006 T105).** The renderer draws `StageView`s (`camera`, `still`, `live`,
  `stillDirty`, `layout(size)`, `pose(time, still?)`, `paintStill(draw)`); the 006 `LivingStage`
  is one as is. Each view gets its `createStillPicture(min(4, maxSamples))`. `draw(items, viewTop,
  timeOf, periodMs?, gapMs?)` asks every item its scene time (`null`: frozen):
  - moving: the still part is painted when missing or stale, the picture is blitted with its depth
    at the viewport's device origin, then the live part is posed at the time and rendered over it;
  - frozen (still mode, reduced motion, not moving): the live part is posed at the item's
    `stillTime` and painted into the still with it, so every later draw (scroll, drag) is one blit;
  - a still is painted again when `stillDirty`, when the stage switches between moving and frozen,
    or when its device size or still time changes. A moving view with an empty still part (a 003
    stage, whole picture live) paints and blits nothing.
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
  `hover`, `play`, `webglcontextrestored` or a governor step.
- A draw paints at most 2 stills and draws the other stale stages directly (still part, then the
  live part, on the canvas: same picture); later draws complete them. A switch to still mode with
  ~10 stages used to fill every picture in one frame, ~0.9 s under SwiftShader (T061).
- Prewarm (T061): at creation, and again after a context restore, the engine builds one sample
  stage per kind (`sampleSpecs`: for each kind the first seeded id with the most props, so the
  festoon rope and halos, the mandala chords and the bushes are in) and `renderer.compile` compiles
  every program they draw at once: still and live parts for a still target (sRGB, linear output),
  the live part for the canvas and the blit quad for both. With parallel linking
  (`KHR_parallel_shader_compile`) everything goes through `compileAsync`, capped at 3 s, and the
  engine holds its draws, not ready, until it settles. The samples are kept, never drawn, until
  `dispose`: disposing them would release the cached programs. A kind first scrolled into view, or
  a switch to still mode, then compiles nothing mid-scroll; `tests/unit/scene-prewarm.test.ts`
  checks that the samples draw every program variant 120 varied festivals draw.
- `setStages` draws synchronously, so the canvas matches the DOM measured in the same frame.
  A stage-set change (the `festivalId:segment` keys, or a spec object, which `useStages` caches)
  rebuilds only the changed scenes and flips readiness to `false`, then `true` after the draw of
  every visible stage; boxes moving on scroll only redraw. A new scene is built at its real box
  size, so it is laid out once. A spec that differs only by outfits and attendees
  (`sameSceneButOutfits`, an attendance change) is recoloured in place by `BuiltScene.retint`
  (outfit materials swapped, jumps re-attached, its still marked `stillDirty`)
  instead of rebuilt; retint refuses when a changed outfit also paints gear (`OUTFIT_GEAR`:
  the circus stilts), and the stage is then rebuilt.
- A frame drawn by `setStages` counts for the beat of the latest rAF frame (`FrameLoop.touch`, in
  rAF time), so a scroll frame is never drawn twice; a `setStages` that changes nothing (same items,
  `viewTop`) within an already drawn beat leaves the draw to the loop. Layout draws report no gap to the governor: its
  lateness comes only from the loop's own frames (research R11, perf pass note). In still mode the
  "same picture" check compares items identity, `viewTop` and the canvas size, no string key.
- The canvas size is read at creation and then from a `ResizeObserver` (which asks for a redraw),
  never per frame; a size of 0 is read again at the next draw (the card canvas is created detached
  and appended later). Without `ResizeObserver` it is read per draw.
- `webglcontextlost` → `lost`; `webglcontextrestored` rebuilds every scene from its spec (programs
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

- **One shared scene.** The renderer owns one `THREE.Scene` holding `sceneLights()`; each stage
  root (`BuiltScene.scene`, a `Group`) and its instance group are attached for their render and
  removed after it. With one lights state per stage, three re-resolved every shared material's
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
  only this drawer; decor stays in the still picture.
- **Character instancing.** `createCharacterInstances(root)` collects every mesh under a
  `character` group (drummers, dj and gag guests included) whose material is a plain opaque rim
  toon or ink `MeshBasicMaterial`, and groups them by (geometry, class) into `InstancedMesh`
  batches with a per-instance colour; the sources move to layer 1 (kept for their colours and the
  unit tests, never drawn). Each render `sync()` copies every source's `matrixWorld`; a source
  hidden through any ancestor gets a zero-scale matrix, and a swapped material is re-read. The
  instanced rim material patches the normal to `transpose(inverse(mat3(instanceMatrix)))`:
  three's default is wrong for sheared matrices (a head turning in a squashed body) and moved the
  toon bands; the patch throws if three's chunk changes. Transparent parts (cheeks, shadows) stay
  ordinary meshes so the transparent sort does not change. The group lives outside
  `BuiltScene.scene`.
- **Face.** The eyes and smile are one shared module-level geometry (`FACE_INK`), the two cheeks
  another (`FACE_BLUSH`), with each part's transform baked in: two meshes per face instead of five.
- **Baked static props.** Parts that never move after `layout()` are marked `rigid()`, and
  `bakeStatic(root)` merges them per prop group into at most one vertex-colour rim toon mesh
  (`toonVertexColors`, key `rim-vc`) and one vertex-colour flat mesh, in their original add order
  (coplanar overlaps win as before; mirrored parts get their winding flipped). Only plain cached
  looks are baked (toon or basic, front side, opaque, no map); lycra, glows, gloss, mapped
  fabrics and anything an update or gag moves are not. Contract: never mark `rigid()` a part an
  update or gag animates, nor its ancestors. The originals stay as layer-1 proxies with
  `matrixAutoUpdate` off. The stage owns the baked geometries and frees them on the next layout
  and in `KindStage.dispose()`. The tent finial (disc and rays) is one shared baked mesh; the
  festoon halos are one `InstancedMesh` (same additive material and order).
- **Sky.** The sky is drawn last among opaque objects (`renderOrder` 1e6, depth test, no depth
  write) and its quad is cropped in the vertex shader to the band above the horizon (minus 2 px)
  plus the two bottom corner squares where the ground's rounded corners leave slivers, so pixels
  the ground covers are never shaded. `vUv` keeps the same linear map.
- **Lycra.** Translucent double-sided lycra is planar, so it draws in one pass
  (`forceSinglePass`) instead of back then front.
- **Tessellation.** Features a few pixels wide use fewer segments (named constants in
  `characters.ts`: eye and cheek 6×4, hand 8×5, smile 4×8, ball 8×6); heads (18×14), hair
  (18×10) and bush or tree blobs (18×14) keep their outline (research R19 note on the pass).
- **Caches and allocations.** Big-top fabrics are an LRU capped at `RAINBOW_CAP` (64, above what
  a screen shows); hot update paths use indexed loops and scratch objects (`stretch`,
  `playingGag(gags, time, out)`), the renderer reuses its clip rect and size objects and caches
  the visible count per items, `viewTop` and size.
- **Bench hook.** One `drawAll` is one frame for `renderer.info` (`autoReset` off, reset at the
  start of each draw). Only under automation (`navigator.webdriver`) the canvas gets
  `__fftSceneInfo()`, read by `tests/e2e/perf-scenes.spec.ts` (`npm run bench`).

## Frame loop and governor

`src/features/scenes/governor.ts` is pure (no `three`, no DOM, unit-tested in
`tests/unit/governor.test.ts`); the frame loop lives in `renderer.ts` (`tests/unit/frame-loop.test.ts`).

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

`characters.ts` ports the mock-up's `gradientMap`, `toon`, `mesh`, `stretch`, `chibi` and
geometry table (research R19, implementation note T049).

- **Shared GPU resources.** The geometry table `G` and the materials are module-level and shared
  by every stage: `toon(color)` returns one cached `MeshToonMaterial` per colour (3-step
  `NearestFilter` gradient map, warm rim injected by `onBeforeCompile`, one program for all).
  Prop geometries are unit-sized and scaled per mesh, and lycra and beam materials are cached
  per colour too. A stage therefore owns only its sky material, its ground geometry and, on
  dancefloor, its dust `Points` geometry; `BuiltScene.dispose` frees those (the ground is also
  rebuilt and freed on resize).
- **Looks.** The shirt and sleeves are strictly `CharacterSpec.outfit` (an attendee's exact colour
  or a `SCENE_OUTFITS` colour, FR-019). Skin, hair and pants come from `SCENE_SKIN`,
  `SCENE_HAIR`, `SCENE_PANTS`, then accessory colours, from a looks stream seeded
  `fnv1a(sunX:stillTime:looks)`, so the closed spec stream (R9) is untouched. Every colour is a
  `golden-hour.ts` constant (`no-color-literals` guards it).
- **Names.** Each chibi's root group is named `character` (with `userData.activity`); the dj
  wears a headphones group named `dj` on its head. Each `spec.props` entry gets a group named
  after the prop, which the kind fills with meshes (dancefloor since T050, circus since T051,
  river since T052).
- **Placement.** `build-scene.ts` scales each root by `CHARACTER_SCALE = 1.55` (defined in `characters.ts` since 006 T103) (about 46 % of the
  free height, a readability deviation from R19's 40 %), maps `CharacterSpec.depth` 0 → 1 to world
  z 0.8 → −1.0 (the front row's feet stay above the stage bottom) and places characters inside
  the camera width minus a side margin of 0.4 × `CHARACTER_SCALE` (hands stayed past the edge at
  72 px with less), recomputed in `setSize`. `update(time)` drives the idle bounce or the kind's
  activity from `CharacterSpec.phase` and `CharacterSpec.speed`.
- **Ground.** Every kind gets a ground plane in `spec.sky.ground` (the mock-up's ground). Since
  the camera only tilts about x, the plane projects to an axis-aligned rectangle; it is a
  per-size `ShapeGeometry` whose bottom corners are ellipses (rz = r / sin(tilt)) landing exactly
  on the sky window's rounded corners, inset and radius read from the sky uniforms.

## Props and kinds

`build-scene.ts` stays generic (background, prop groups, characters). Each kind adds a
`KindStage` (`props.ts`): `sunX`, `layout(width, usable, frame)` which refills the prop groups,
`characterX`, `update(time)` and `dispose()`. Props and activities are `Piece { obj, update }`.
`frame` is a `StageFrame` (built by `stageFrame()` in `background.ts`, which also draws the
ground): the side inset, the ground z of the window bottom (`near`) and `ground(far)`, the
window-shaped ground geometry from z `far` to the bottom with its rounded corners (the caller
owns it); dancefloor and circus ignore it. Pieces are scaled `CHARACTER_SCALE × (piece.scale ?? 1)`:
an act may shrink its performer (stilts 0.78, lyra 0.8) so it stays under the bars; an optional
`piece.z` replaces the z mapped from `CharacterSpec.depth` (river acts sit on the bank or in the
water). A stage's `dispose()` frees what it owns beyond the shared caches.

- **Seeds.** Props are rebuilt in `setSize` when the width changes, from the stream
  `fnv1a(sunX:stillTime:props)` (+1 for the drop timing, +2 for activity extras: spinner skirt,
  totem topper and ribbon); the R9 spec stream stays closed. Same spec and size → same props.
- **Dancefloor.** The DJ `booth` group (stage, decks, tangerine front, 5 blinking LEDs, 4 additive
  sweeping beams) holds the dj character, at `djX = clamp((sunX − .5) × W, ±0.2 W)`; the sky's
  sun follows it so the sun stays behind the booth. Behind it: the lycra canopy (`flowers`),
  speakers on both sides, sails (`round(W / (2.6 × scale))`, at least 3, skip zone near the canopy
  ≤ W / 6), flags and the mandala (ring, inner ring and straight chords only, FR-020). T081 (owner:
  "add more dancers"): the crowd is up to 28 strong (data-model "Counts") on three depth rows, drawn
  ×1.12 in front and ×0.84 at the back, rows cycling along the x order so neighbours stand
  staggered. Dancers surround the booth on both sides (spec x < .5 left): the back row keeps 1.25 ×
  scale from the booth centre so decks and DJ stay in view, the front row may come within 0.4 ×
  scale, before the booth; the cluster reaches the largest of 5.4, 1.25 + 0.36 per dancer (× scale)
  and 72 % of the room on that side, so a wide 1920 px week is filled too. Seven moves mix (stomper,
  armsUp, spinner, waver, clapper, shuffler, one totem); stompers also pump their fists in turn,
  readable from the front at ~26 px.
  Drifting dust points and a shared "drop" every 9–13 s complete it. Colours are `golden-hour.ts`
  constants (substitutions in research R19 note i).
- **Circus.** `activities/circus.ts`. Each performer holds an apparatus named after its activity
  (`juggler`, `poi`, `hoop`, `stilts`, `slackline`, `drums`, `lyra`): a group inside the
  character, or a wrapper around it (slackline posts, drums tripod, lyra frame); tests and the
  screenshot review find acts by that name. The troupe stands on the ring in `CharacterSpec.x`
  order, each slot `2 × REACH × scale` (the half-width the act sweeps), spread up to
  `min(0.8 W, 1.8 × tight width)` and squeezed, never past the stage, when narrow. Ring centre is
  seeded within ±W/4, `rx = min(0.32 W, 2.6 × scale)`, `rz = 1.1`; the big top (`hippieTent`,
  0.95 × scale) sits in a seeded free gap between acts; the festoon hangs at 1.22 × scale with
  lanterns 0.45 × scale apart. The drums act seats a second chibi named `drummer` (not
  `character`, so the count still follows the spec) in a decorative outfit by the campfire: one
  chibi beyond `SceneSpec.characters` that the governor does not cap. Colour substitutions in
  research R19 note (j).
- **River.** `activities/river.ts`, camera aimed lower than the mock-up (`LOOK_OFFSET.river` 0.3
  against 0.2) so the lagoon stays about 20 px tall at our 40–70 px free heights. From back to
  front: tipis (0.6–0.8 × scale) on a meadow, bushes, the sand bank whose edge sits at ground
  z `BANK_Z = −0.3`, then the `water` prop: `riverWater()` (`background.ts`) with `waterMaterial()` (`shaders.ts`, port of `waterFS`:
  `WATER_A` / `WATER_B` / `WATER_SUN`, ripples, foam at the bank, the sun's glint at the stage's
  `sunX`) on `frame.ground(BANK_Z)`, so the lagoon never paints over the window's rounded corners
  or its 4 px inset. Campers (`guitar`, `hammock` with its trees, `tent`) stand on the bank at
  z = −0.65 − 1.2 × (depth − 0.45) (tent 0.45 further back, scale 1.15 with its camper at 0.65);
  `swimmer` and `paddle` float at z = 0.9 − 1.5 × depth; the `cannonball` jumps from the bank at
  `BANK_Z − 0.25`. Each act's gear is a group named after its activity. Shared props: the first
  cannonball jumps from the spec's `jetty` and the first guitarist plays by the spec's `campfire`;
  without that prop the act brings its own, and a lone jetty or campfire goes to the most free x
  among 6 seeded candidates. The cannonballer hides while upside down and deep under water and
  wades with no legs, so no part pokes out under the stage bottom on small stages. Colour
  substitutions and unported details (z sprites, note points, sparks) in research R19 note (k).
- **Shared helpers** (`props.ts`). `flat(color, glow)` cached unlit / additive material;
  `stripedToon` and the private `rainbowToon` paint sRGB `DataTexture`s pixel by pixel (jsdom has
  no 2D canvas), cached per colour key; `hippieTent`, `circusRing`, `festoon`, `campfire` (circus
  and river), `tipi`, `bush`, `jetty` (river); aliases `WOOD`, `PINK`, `VIOLET`, `LIME`, `GOLD`. The festoon rope is one
  `THREE.Line` whose geometry is not shared: the festoon's `dispose()` frees it, called by the
  circus stage on each re-layout and on dispose.
- **Lights.** A warm hemisphere (`MUTED` sky, `MAGENTA` ground) and a low `SUN_GLOW` key light
  from the front left.

## Markers

Markers (`scene-stage`, contract in `contracts/ui-delta.md`) exist only while the engine is
`running`, `still` or `paused`, one per drawn stage. `data-stage-active="true"` marks a stage that
animates now (hovered, played, intro or settling; T090). A stage whose top is above `viewTop` (a top
row partly scrolled under the sticky header) gets no marker, since a marker box is the whole stage
and must stay below the header; the engine still receives it and clips it.

## Rare gags

Each `SceneSpec` carries seeded `gags` (`at` seconds, kind from the scene kind; data-model
"Gags", FR-031). T071 plays them (research R11 "As built (T071)").

- **Clock.** Engine time is the raw rAF timestamp / 1000, modulo 600 s, not counted from the
  engine's start: f3-gags-card jumps the page clock to `data-gag-at` and expects the gag.
  `playingGag(gags, time)` returns `{ kind, u }` while `at ≤ t < at + GAG_S` (2.8 s, the same for
  every kind), else null.
- **Hand-off.** `build-scene.ts` and `scene-engine.ts` know nothing of gags. Each kind's stage
  registers a `GagPlayer { spec, set(now) }` in a `WeakMap` keyed by its prop groups (every spec
  has at least one prop, and the groups are the scene's children); the renderer finds it with
  `gagPlayerOf(built.scene.children)` and caches it per `BuiltScene`. Before each draw of a stage
  it calls `player.set(playingGag(spec.gags, time))`, and `set(null)` on every still draw (still
  mode, governor level 2, cached still targets): no gag ever plays still. The troupe's juggler and
  slackliner read their own gag through `setActGag` / `actGag` (a `WeakMap<CharacterSpec, GagNow>`).
- **Gags.** Dancefloor `confetti`: a cannon on each speaker fires two volleys of tumbling confetti
  and the crowd jumps on the bang. River `cannonballSplash`: a guest sprints along the bank, leaps
  in a tucked flip, makes an oversized splash (column, crown of drops, ring), surfaces and waves.
  Circus `jugglerDrop`: the juggler throws too high, a ball bonks its head, it stands dazed under
  stars, the balls fly back. Circus `slacklineFall`: the slackliner wobbles, falls on its bottom,
  sits seeing stars, climbs back. When the troupe lacks that performer, a guest act pops in at the
  front of the ring. Guests are decorative (outfit from `SCENE_OUTFITS`, never a person colour,
  FR-019), rooted in a group named `gag-guest` (apparatus `gag-juggler` / `gag-slackline`), so
  character counts and act lookups do not change; their looks come from separate streams (seed+5
  confetti, +9 river, +11 circus), so no existing draw moved. Sweat drops and dizzy stars sit in
  groups named `gag-<kind>`. Every visible gag mesh stays inside the stage width and above its
  bottom from 72 px to 1300 px (unit test).
- **Mirror.** The renderer calls `reportGag(spec, kind | null)` (`src/features/scenes/gag-mirror.ts`,
  no React, no `three`) when a stage's gag starts or ends, ends a stage's gag when the stage is
  pruned, and ends all of them on `dispose`. `SceneOverlay` subscribes with `watchGags`, keeps a
  `Map<SceneSpec, Gag>` and renders `data-gag` on the matching `scene-stage` marker only while its
  state is `running` (a loop paused mid-gag keeps the last value it reported). The card stage's
  renderer reports too; those specs never match a marker.

## Card stage

`src/features/festival/CardStage.tsx` (Story 5, FR-032, research R15 "As built"): a 160 px
`card-stage` box (`aria-hidden`, `--sunset-gradient`) at the top of `FestivalCard`; the date range
sits over it in a `bg-dusk/85` pill, outside the hidden box.

- Desktop (`SCENES_QUERY`): after the sheet content's open animation (`getAnimations().finished`)
  and one rAF, it imports `scene-engine` and borrows the page's one warm card engine
  (`card-engine.ts`, `acquireCardEngine`): a module-level canvas and engine created on first use
  with `prewarm: false`, its canvas appended into the card box. It draws `sceneSpec({ segment: -1, days: 7 })` with the kind's card cap (16
  dancers, 8 acts or 9 campers), camera fit `freeHeight` 104 px (ground under the dates pill). The canvas fades in
  over `--dur-glow`; `data-scenes-ready` mirrors the engine's readiness.
- Two contexts at most: the calendar overlay and the card. When the card unmounts (sheet closed,
  other festival) its lease is released: the canvas is detached and the stage parked off view, so
  the engine is `paused` (loop stopped, SC-010) but keeps its programs for the next card. The
  engine is freed after 30 s idle (a new open cancels it), on a hidden tab while idle, on a lost
  context, and after its governor went still (the next card then starts animated). A newer
  owner takes the engine over; a stale release does nothing. The card follows reduced motion with
  `setMode`, and the sheet width through
  a `ResizeObserver`. A "Je viens" toggle (same lease and width, new spec) calls `setStages` after
  the next paint, so the label paints first (T083).
- Phone: gradient only, no canvas, ready at once. Desktop without WebGL: the import or
  `createSceneEngine` fails, the canvas is removed and ready turns `true` then (no probe context).

## Attendee jump

When a person becomes an attendee of a festival that already existed, the characters wearing
that person's colour jump once (003 Story 3, research R14 implementation note T066–T068).
`scene-engine.ts` knows nothing of it: the request rides on the spec.

1. `useStages` compares the attendance before and after each data change with
   `addedAttendees` (`jump-request.ts`, pure, unit-tested in `tests/unit/jump.test.ts`). A
   festival created in the same change is skipped: it gets the sunrise instead. The result waits
   for the next measure pass.
2. That pass meets a new `SceneSpec` for the festival (attendee colours are in the spec cache key)
   and, through `requestJump`, attaches a `JumpRequest` to it in a module `WeakMap`:
   `{ characters, before, onStart, onEnd }`. `characters` are the indexes of
   `spec.characters` whose `attendee` points at an added person (`jumpingCharacters`, people
   order as `attendeeColors`); `before` is `performance.now() + 1500`. Just before, it calls
   `onPlay(festivalId)`: the overlay plays that festival's stages for 2 s (`engine.play`), so the
   jump starts on a calendar where nothing is hovered (T090); a played stage is posed live from its
   first frame, as a still frame would drop the request.
3. `setStages` hands the spec to the engine as usual. `buildScene` calls `takeJump(spec)`, which
   removes the request, so a rebuild (context restore, governor step) never replays it, and
   builds `createJumps(request, chibis)` (`activities/jump.ts`).
4. `BuiltScene.update(time, still?)`: the renderer passes `still = true` for still and cached
   still-target draws. Each update first restores the values the last jump pose overrode, lets
   the pieces animate, then poses the jumpers: crouch, a hop of 0.32 local units (about 9–11 px
   at 1280) with both arms up and waving, a squashed landing, 0.8 s once. A still frame ends a
   jump in flight; a jump not started before `before` is dropped.
5. `onStart` and `onEnd` (also on `dispose` mid-jump) call `SceneOverlay`'s `onJump(key, playing)`,
   which keeps the playing stage keys (`stageKeyOf(box)` = `festivalId:segment`) in React state
   and renders `data-jump="true"` on the matching marker.

`jump-request.ts` imports no React and no DOM module: the engine chunk depends on it, never on
the `useStages` hook (`scripts/check-bundle.mjs` still passes).

