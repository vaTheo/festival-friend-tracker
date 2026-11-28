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
2. It returns `{ stages: { box, freeHeight, spec }[], viewTop } | null`. `viewTop` is the bottom
   of the weekday header in scroller coordinates; `null` until the first measure, which is the
   "calendar's first layout" signal. `freeHeight` = stage bottom − lowest bar bottom of the row.
   `attendeeColors` follow people order (the order of the bar dots); specs are cached by
   festival id, segment, days, camping, music style and attendee colours, and the cache is
   pruned to the stages on screen.
3. `measureGrid` skips bars without a box (collapsed behind "+N") and bars hidden by
   `visibility` (FullCalendar's measuring copies, which have a real box and would otherwise
   steal days from the visible top bar).

## Engine loading and state

- `SceneOverlay.tsx` imports `./engine/scene-engine` with `import()` only when scenes are on,
  after the first measure and an idle period (`requestIdleCallback`, fallback 200 ms). Below
  `SCENES_QUERY` the root says `off` / ready and nothing is requested.
- The overlay owns `off`, `loading` and `unsupported`; the engine owns `running`, `still`,
  `paused` and `lost` (data-model.md "Runtime state"). A failed import or a thrown
  `createSceneEngine` gives `unsupported` with ready `true`, final for the page load.
- The canvas exists only once the chunk is loaded and mirrors the root's state and readiness.

Engine API (kept by the real engine of T045):

```ts
createSceneEngine(canvas, { mode: 'running' | 'still', onState(state, ready) })
  → { setStages(stages, viewTop), redraw(), setMode(mode), dispose() }
```

- It throws when WebGL is unavailable.
- `setStages` with a changed stage set reports `ready = false` synchronously, then `true` after
  a complete draw.
- `SceneStage` is imported with `import type`, so no static edge points into the lazy chunk.

## Renderer

Five files under `engine/` are the only importers of `three`, all inside the lazy chunk:

| File | Role |
|---|---|
| `scene-engine.ts` | `createSceneEngine`: state machine, readiness, scene cache, context loss and visibility listeners |
| `renderer.ts` | the one `WebGLRenderer`, per-stage viewport and scissor, the 30 fps frame loop |
| `build-scene.ts` | `buildScene(spec, size?)`: scene and tilted orthographic camera of one stage (research R19 scaling rule), lights, one chibi per `CharacterSpec`, named prop anchors |
| `characters.ts` | procedural chibis: shared geometry table, cached toon materials, accessories, idle bounce, scene lights |
| `shaders.ts` | the sky shader: gradient, retro sun, dunes, rounded window |

- One `WebGLRenderer` (`alpha`, pixel ratio ≤ 1.5, transparent clear colour, `autoClear` off).
  No MSAA: it cost about 40 % per draw under SwiftShader (headless e2e), and at the stage scale
  (characters about 25 px tall at 1280×800) the stepped edges only show when zoomed (T049
  screenshot review). Each draw clears the whole canvas once, then for every stage sets
  `setViewport` over the whole stage box and `setScissor` over the part of it inside the canvas
  and below `viewTop` (WebGL counts y from the bottom). Stages with nothing visible are skipped.
- Still mode caches each stage's picture: the stage is rendered once at `spec.stillTime` into its
  own `WebGLRenderTarget` (sRGB, device-pixel size), keyed by size, free height and still time,
  and every later draw (scroll, drag) blits that texture with one quad. Without it, each scroll
  frame drew every character mesh again, which tripled the p90 scroll frame under SwiftShader
  (25 → 63 ms) and timed out the 002 drag e2e. Targets of stages that leave the item list are
  freed on the next draw. `running` renders the scenes directly, since they move every frame.
- States: `running` loops on `requestAnimationFrame` capped at 30 fps, with time taken from the
  rAF timestamp (never `Date.now()`, frozen in e2e); `still` draws each stage once at
  `spec.stillTime` on `setStages`, `redraw` and `setMode`, skipping a `setStages` whose canvas size,
  `viewTop`, boxes and free heights equal the last still draw (measure passes after unrelated DOM
  mutations); `paused` (no visible stage or
  hidden tab) stops the loop and is ready; `lost` stops it and is not ready.
- `setStages` draws synchronously, so the canvas matches the DOM measured in the same frame.
  A stage-set change (the `festivalId:segment` keys, or a spec object, which `useStages` caches)
  rebuilds only the changed scenes and flips readiness to `false`, then `true` after the draw of
  every visible stage; boxes moving on scroll only redraw.
- `webglcontextlost` → `lost`; `webglcontextrestored` rebuilds every scene from its spec (programs
  and buffers died with the context) and resumes (FR-024).
- `dispose` stops the loop, disposes every scene and the renderer, then calls `forceContextLoss`
  one microtask later unless a new engine claims the same canvas first: React StrictMode and HMR
  dispose and recreate on the same element, and a context lost by force cannot be reused there.
- The sky quad's geometry is shared by every stage; each stage owns its material. Outside the
  rounded window (16 px radius, 4 px inset) the shader discards, so the sand shows through the
  transparent canvas. The window edge stays a hard `discard`: the T047 screenshots at 1280×800
  and 1920×1080 show no visible stair-stepping at 1×.

## Characters

`characters.ts` ports the mock-up's `gradientMap`, `toon`, `mesh`, `stretch`, `chibi` and
geometry table (research R19, implementation note T049).

- **Shared GPU resources.** The geometry table `G` and the materials are module-level and shared
  by every stage: `toon(color)` returns one cached `MeshToonMaterial` per colour (3-step
  `NearestFilter` gradient map, warm rim injected by `onBeforeCompile`, one program for all).
  A stage therefore owns only its sky material, and `BuiltScene.dispose` frees only that.
- **Looks.** The shirt and sleeves are strictly `CharacterSpec.outfit` (an attendee's exact colour
  or a `SCENE_OUTFITS` colour, FR-019). Skin, hair and pants come from `SCENE_SKIN`,
  `SCENE_HAIR`, `SCENE_PANTS`, then accessory colours, from a looks stream seeded
  `fnv1a(sunX:stillTime:looks)`, so the closed spec stream (R9) is untouched. Every colour is a
  `golden-hour.ts` constant (`no-color-literals` guards it).
- **Names.** Each chibi's root group is named `character` (with `userData.activity`); the dj
  wears a headphones group named `dj` on its head. Each `spec.props` entry gets an empty group
  named after the prop: an anchor that the kind ports (T050–T052) fill with meshes.
- **Placement.** `build-scene.ts` scales each root by `CHARACTER_SCALE = 1.35` (about 40 % of the
  free height, R19), maps `CharacterSpec.depth` 0 → 1 to world z 0.8 → −1.0 (the front row's feet
  stay above the stage bottom) and `CharacterSpec.x` across the camera width minus a 0.35 side
  margin, recomputed in `setSize`. `update(time)` drives the idle bounce from
  `CharacterSpec.phase` and `CharacterSpec.speed`.
- **Lights.** A warm hemisphere (`MUTED` sky, `MAGENTA` ground) and a low `SUN_GLOW` key light
  from the front left.

## Markers

Markers (`scene-stage`, contract in `contracts/ui-delta.md`) exist only while the engine is
`running`, `still` or `paused`, one per drawn stage. A stage whose top is above `viewTop` (a top
row partly scrolled under the sticky header) gets no marker, since a marker box is the whole stage
and must stay below the header; the engine still receives it and clips it.
