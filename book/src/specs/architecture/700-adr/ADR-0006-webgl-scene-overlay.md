# ADR-0006 — WebGL Scene Overlay

Status: Accepted

## Context

Feature 003 Story 2 draws a small animated scene (dancefloor, circus or river) behind each
festival's day cells, and Story 5 a larger one at the top of the festival card. Constraints:

- The calendar can hold about 50 festivals, and browsers cap live WebGL contexts (around 16).
- FullCalendar owns the grid: it re-renders cells, stacks bars and collapses them behind "+N".
  Whatever draws the scenes must follow its layout, never fight it.
- A scene must be the same on every reload and in every tab without storing anything
  (FR-033, constitution I).
- Scenes are decorative: the first paint, scrolling and drag editing (ADR-0004) must not get
  slower, `three` must not weigh on the entry bundle (SC-004), reduced motion must be honoured
  and weak devices must degrade, not stutter (FR-026).
- Tests and screenshots need a deterministic "scenes are drawn" signal.

## Decision

- **One canvas for the whole calendar, scissor per stage.** `SceneOverlay.tsx` puts one
  `scene-canvas` in an `aria-hidden`, `pointer-events: none` layer under the transparent
  scroller (`z-0` under `z-10`, wrapper `isolate`), covering exactly the scroller's border box.
  One `WebGLRenderer` draws every stage with `setViewport` over the stage box and `setScissor`
  over its visible part below the sticky weekday header. The card stage is the only second
  context.
- **Stages measured from the DOM.** `useStages` reads the rendered grid (`measureGrid` →
  `stageSpans`): cells, bar segments and the lowest bar bottom per row. It re-measures in one
  `requestAnimationFrame` after scroll, resize, subtree mutation, data change and the explicit
  `fft:stages-dirty` signal, and hides a festival's stages during its drag. FullCalendar stays the
  only authority on lanes and rows.
- **Seeded `sceneSpec`.** A pure function in `src/domain/` turns festival id, segment, days,
  camping, music style, attendee colours and the character cap into a `SceneSpec` (kind,
  sky, props, characters, still time, gags), from an `fnv1a` + `mulberry32` stream seeded on the
  festival id. Nothing is stored; a moved festival keeps its scene. The renderer adds looks and
  props from separate seeded streams, so the spec stream stays closed.
- **Lazy `scene-engine` chunk.** `three` is imported only by `src/features/scenes/engine/**`,
  reached through one `import()` of `scene-engine.ts` after the first measure and an idle period,
  at every width since 006 T129. `scripts/check-bundle.mjs` fails the build check when
  `three` enters the entry's static graph. `vite.config.ts` sets `optimizeDeps: { include: ['three'] }`
  so the dev server never re-optimises `three` mid-session (a reload that broke e2e runs).
- **Still mode.** Under `prefers-reduced-motion: reduce` the engine draws each stage once at its
  `spec.stillTime` and caches the picture in a render target; scrolling only blits it. Gags never
  play still.
- **Frame-time governor.** `governor.ts` (pure, unit-tested) watches the animated frame cost and
  steps down once per sustained overrun: fewer characters and 20 fps, then still mode. It never
  steps back up. Feature 006 (T105) keeps only still mode (levels 0 and 2), judged on the 12/30 fps
  budget, and caps graphics losses (2nd: no antialiasing, 3rd: unsupported).
- **Context loss.** `webglcontextlost` gives state `lost` (not ready); `webglcontextrestored`
  rebuilds every scene from its spec. A failed import or `createSceneEngine` gives `unsupported`,
  final for the page load, with the plain sand calendar.
- **Readiness mirrored on the overlay root.** The overlay root always carries
  `data-scene-state` (`off` *(superseded: gone since 006 T129, see the update below)*, `loading`, `unsupported`, `running`, `still`, `paused`, `lost`) and
  `data-scenes-ready`, which turns `true` only after a complete draw of the current stage set.
  The canvas mirrors both once it exists, and invisible `scene-stage` markers expose each drawn
  stage. Tests and screenshots wait on these, never on time.

## Consequences

- Context count stays at two whatever the number of festivals; the scenes cost one draw call
  set per visible stage.
- The bars, chips and "+N" keep their DOM, roles and clicks; the scenes cannot hide text or
  steal pointer events.
- A FullCalendar layout change is followed automatically, at the price of a measure pass per
  dirty frame; the measure code must skip FullCalendar's hidden measuring copies.
- The entry bundle carries no `three`; the first scene appears after an idle period, not on the
  first paint. *Superseded (006 T129, see the update below):* phone widths used to skip the engine; phones now download it and draw the same scenes.
- Every dependency change needs the dev server stopped and `node_modules/.vite` deleted
  (testing guide), because of the pre-bundled `three`.
- e2e runs need WebGL in headless Chromium (SwiftShader flag) and a paused page clock for the
  motion tests; `disableWebGL` / `loseContext` helpers cover the fallbacks.

## Alternatives considered

- One canvas per festival: context loss beyond about 16 festivals.
- One canvas per week row: context churn when `widenRange` adds rows.
- A canvas over the bars: covers text and dots.
- A `position: fixed` full-window canvas as in the mock-up: draws outside the calendar, while a
  scroller-sized canvas plus scissor is enough.
- Computing lanes from the data: duplicates FullCalendar's stacking and would disagree with it.
- A stage element inside `eventContent`: only the bar's box, not the free cell height under it.
- React Three Fiber: +58 KB and one fiber tree per stage re-rendered on each data change.
- CC0 glTF characters with skinning, or 2D sprite sheets: heavy and poorly readable at stage
  size, or little variety; glTF stays a later option for the card stage.
- Storing a scene seed: changes the stored document (FR-033).

## Update: feature 006 living scenes (T108)

- **Seeded `sceneSpec` superseded.** `src/domain/scene-spec.ts` is deleted. A stage now carries its
  festival's cast (by person id, attendance order), its scene key, its ambiance and whether it is
  the festival's cast segment (`useStages`, `castSegmentOf`); the engine keeps one living stage per
  stage key, seeded by the festival id (`mulberry32(fnv1a(scene:festival:label))` per decor stream,
  looks by person id). Nothing is stored beyond the optional `Festival.scene`; a moved festival
  keeps its scene.
- **Still mode.** Unchanged in principle: frozen stages are one blit of their still picture. A
  stage with friends now moves on a 12 fps beat without hover; the 2.5 s intro, the sunrise and
  jump plays and the gags are gone.
- **Context loss.** A restore builds every living stage again (no spec to rebuild from).
- Phones (006 T129, research R17): the 768 px gate is gone; phones download the engine and draw
  the same scenes, a tap acting as a click, kept light by the narrow-stage rules (decor only under
  90 px, cast in the card when no segment can hold it, R12).

Details: [research.md R5–R11, R15, R19](../../../../../specs/003-golden-hour-design/research.md),
[data-model.md "SceneSpec" and "Runtime state"](../../../../../specs/003-golden-hour-design/data-model.md),
[006 research.md R1–R9, R12, R20](../../../../../specs/006-living-scenes/research.md),
the [Scene Overlay page](../050-scene-overlay.md), [ADR-0005](ADR-0005-golden-hour-design-tokens.md)
for the scene palettes.
