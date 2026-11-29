## Three.js on the calendar: feasibility and recommended architecture

Short answer: it can be done. Use **one fixed, transparent WebGL canvas on top of the calendar scroller**. Inside it, give each visible festival its own scissor/viewport rectangle. Build the characters in code from primitives, drawn with InstancedMesh and toon shading. Load `three` lazily. Animate only the visible scenes, and when motion is reduced or the page is in a test, draw one still frame. I read the repo but changed nothing. The only files I wrote are a bundle-size probe in `/tmp/claude-1000/-home-tvincent-code-festival-friend-tracker/ba080120-a0c3-4ead-b3d5-fb0ce54bc634/scratchpad/sz/`.

### What the repo looks like now (this shapes the design)
- `src/features/calendar/RollingCalendar.tsx`: FullCalendar 7 dayGrid inside `[data-calendar-scroller]` (`overflow-y-auto`). The range grows at both ends while scrolling (`widenRange`), and the scroll position is restored by hand (`restorePosition`). Bars use the neutral `eventColor="#e5e7eb"` with the comment "final colours: design PR". `dayMaxEventRows` is on, so overlapping festivals stack and then show "+N".
- `src/domain/rows.ts`: week row height is `clamp(64 phone / 72 desktop, available/5, 160)`. The bar takes about 28px (14px name plus a 10px dot row plus padding; see `FestivalBar.tsx`). That leaves **about 40–130px of empty day-cell space under each bar**, which is the real stage area.
- `src/index.css`: default shadcn palette, all grey oklch. Font is Geist, self-hosted through @fontsource. The design PR is meant to replace these tokens.
- `tests/e2e/perf.spec.ts` (SC-004): 50 festivals, 10 people, wheel steps of 96px. Each step and the card opening must take under 1s. It runs against a production build with one worker. SC-005: 375px wide, no horizontal scroll.
- `tests/e2e/fixtures.ts` freezes the date with `page.clock.setFixedTime(SEED_NOW)`. That pins `Date` only, not `requestAnimationFrame` or `performance.now`. `screenshots.spec.ts` only saves PNGs for a person to review (no `toHaveScreenshot` baselines), so we need a stable picture, not pixel-exact matching.
- The `Festival` type has `camping: boolean` and `musicStyle: string`, which can decide the scene: camping → camping scene, a "psy/trance" style → dance floor, otherwise random by seed.

### (a) Rendering strategy
| Option | Verdict |
|---|---|
| One canvas per bar | No. Chrome and WebKit cap active WebGL contexts at 16 and silently lose the oldest; Firefox mobile was historically 8/16. With 50 festivals, contexts get lost and memory leaks. |
| **One fixed canvas over the scroller, a scissor/viewport per visible festival rectangle** (the drei `<View>` model) | **Recommended.** One context, one render loop. Each scene's rectangle is read from the DOM, and only rectangles that intersect the viewport are drawn. drei's `View` does exactly this with `gl.scissor`, following its tracked element through scroll and resize. Doing it by hand in plain three takes about 60 lines: `renderer.setScissorTest(true)`, then `setViewport`/`setScissor`/`render` for each visible scene. |
| One canvas per visible week row | Works (5–8 contexts), but the canvases are destroyed and recreated as rows scroll and when `widenRange` adds rows, which costs context churn and shader recompiles. Worse than one overlay. |
| 2D sprite sheets pre-baked from 3D | Cheapest at runtime (CSS `steps()` animation, no WebGL, perfectly deterministic). But variety per festival is limited to combinations of baked layers, and building it needs an offline Blender or Three-to-PNG pipeline. **Good fallback** when there is no WebGL, motion is reduced, or the phone is low-end. |

Notes on the overlay: set `pointer-events: none` on the canvas so FullCalendar dragging, selection and clicks still work. Clip the canvas to the scroller box so it never draws over the sticky weekday header. Read rectangles with `getBoundingClientRect` in a single rAF pass after layout, with no forced reflow per bar. When `range` changes or the position is restored, mark rectangles dirty and re-measure on the next frame (the code already restores twice for that reason).

### (b) Where scenes can physically live
1. **The empty day-cell area under the bar (main choice).** A festival spanning N days owns a stage of N×cellWidth × (rowHeight − bar − day number). On desktop that is about 180×100px per day at 1280px; on a phone it is about 50×36px per day. Add the stage as a custom DOM element through FullCalendar's `eventContent`/`dayCellContent`, or compute it from the event's `.fc-event` segment rectangle plus the row's bottom edge. A festival that crosses a week boundary has one segment per week row, so one scene per segment, each with its own seed (`id + segmentIndex`).
2. **Taller bars**: these fight `dayMaxEventRows` and the 64px phone minimum, and they hide the "+N" overflow. Better to keep bars at 28px and use the space below them.
3. **Hover / expanded "stage" view**: a desktop-only hover lift that makes one scene bigger. Nice to have, but it does nothing on touch.
4. **The festival card (`FestivalPanel` dialog)**: the best place for one large, richer scene (a single viewport, more characters, more detail). It must not slow the card opening (SC-004 < 1s). Draw the card first, then fade the scene in.
- When festivals overlap (stacked bars), draw only the top festival's scene in that cell, or split the space. Never draw two scenes in one area.
- Phone (375px): stages are tiny, so use 2–4 characters at most, an orthographic camera and silhouettes that read at small size. The canvas is `position: fixed; inset` inside the scroller box, so it adds no width and no horizontal scroll (SC-005).

### (c) Keeping characters cheap
- **Procedural chibi from primitives (recommended)**: capsule body, sphere head, cylinder or capsule limbs, plus accessories (hat, dreadlocks, juggling balls, poi, hula hoop, tent cone, river plane). Animation is code: sine bob, arm swing, juggling arcs, jumps. No skinning, no glTF loader, no asset network or bundling cost, and seeding variety is trivial (colours, sizes, accessory, phase, speed).
  - Draw every primitive type with **one InstancedMesh** across all visible scenes, with colour per instance (`setColorAt`). One shared `MeshToonMaterial` with a 3–4 step `DataTexture` gradient map in warm tones. Roughly 10–20 draw calls per scene, or fewer with instancing and a scissor pass per scene. Instances can't be shared across scissor passes unless each scene filters its own, so it is simpler to keep one small `Scene` per festival built from shared geometry and material references. That is still cheap.
  - Lights: one hemisphere and one directional light, no shadows (use a fake blob shadow, a flat circle). `antialias: false` plus `setPixelRatio(min(devicePixelRatio, 1.5))` on phones.
- **Tiny bundled glTF with skinned animation**: Quaternius Universal Base Characters and the Universal Animation Library are **CC0**, with GLB available and 120+ clips on one humanoid rig. Kenney Mini Characters is also **CC0**. Costs: GLTFLoader plus SkinnedMesh adds JS; a single rigged character with a few clips is typically a few hundred KB of GLB (Quaternius packs ship as zips of 10–20 MB, so you must pull and Draco/meshopt-compress a subset); and each scene needs its own AnimationMixer. Skinned meshes don't instance easily. Their realistic proportions also read worse at 36–100px than chibi primitives. **Keep this as a step-2 experiment for the card scene only.**
- Palette: warm toon ramp (marigold, tangerine, coral, magenta, terracotta, sun yellow), with teal or turquoise accents for water or contrast. Read person colours from `Person.color` so the characters can stand for real attendees: one character per attendee dot, capped.

### (d) Seeded randomness
- `seed = fnv1a32(festival.id + ':' + segmentIndex)`, then a `mulberry32(seed)` PRNG (about 10 lines in `src/domain/`, pure and unit-tested). Draw everything in a fixed order: scene type (if not decided by `camping`/`musicStyle`), number of characters, palette rotation, accessories, positions, animation phase and speed.
- Never use `Math.random()` in scenes. Same id gives the same scene across renders, reloads and screenshots. Ids come from `src/domain/id.ts` and are stable in storage, and the seeded e2e data has fixed ids (`f0`…).

### (e) Runtime discipline
- **Lazy load**: `const mod = await import('@/features/scenes/engine')` after first paint (`requestIdleCallback` or after the calendar's first layout), so `three` lands in a separate Vite chunk and the first bar still paints quickly. The calendar must stay fully usable when the chunk hasn't loaded or fails (WebGL missing → CSS fallback).
- **Visibility**: an IntersectionObserver with `root` = the scroller on each stage element keeps a `visible` set, and only those scenes render. Stop the rAF loop completely when the set is empty, when `document.hidden` is true (`visibilitychange`), and while a dialog covers the calendar on a phone.
- **prefers-reduced-motion**: draw one static frame per scene (a pose at a seeded t) with no loop. Also offer the CSS sprite fallback.
- **Frame budget**: target 30fps on phone (skip every other rAF) and 60 on desktop. Measure `renderer.info.render.calls` and frame time, and if the moving average is over ~12ms, reduce characters per scene or drop to 30fps. During active scrolling, keep the canvas aligned on every frame (rectangles read in rAF), or hide it briefly while scrolling and fade it back in. A scene drifting one frame behind its bar looks broken.
- Context loss: handle `webglcontextlost`/`restored` and rebuild. Release contexts on unmount (`renderer.dispose()` plus `forceContextLoss()`) for Vite HMR.
- SC-004: the perf test runs a production build with wheel steps, so it will catch regressions. Add a perf variant with scenes enabled and keep the < 1s assertions unchanged.

### (f) Deterministic Playwright screenshots
- WebGL works in Playwright's headless Chromium on Linux x86 through SwiftShader (software). Chromium 139+ makes the SwiftShader fallback opt-in, so if WebGL is missing, add `launchOptions.args: ['--enable-unsafe-swiftshader']` (or `--use-gl=angle --use-angle=swiftshader-webgl`) to the config. ARM Macs have had headless WebGL gaps (not a concern on this Linux laptop).
- The deterministic path is an app-level still mode: when `prefers-reduced-motion: reduce` holds (Playwright `use: { reducedMotion: 'reduce' }` or `page.emulateMedia`) or a test flag is set, render **one frame at t = seeded value** and set `data-scenes-ready="true"` on the canvas. The test waits for that attribute (an observable condition, no sleep, as `tests/AGENTS.md` requires). For an animated capture, use `page.clock.install()` plus `runFor(ms)`, which also controls rAF and `performance.now`; `setFixedTime` alone does not.
- Use `preserveDrawingBuffer: false` (default) and capture with `page.screenshot` after the ready flag. Because the screenshot loop is reviewed by a person, small SwiftShader antialiasing differences don't matter. For pixel diffs later, use `antialias: false` and the same Chromium build.
- Unit tests (jsdom) have no WebGL: put the engine behind an interface, test the PRNG and scene-composition data (pure `seed → SceneSpec`) in Vitest, and leave the rendering to e2e.

### (g) Bundle size (measured / bundlephobia, minified + gzipped)
| Package | min | gzip |
|---|---|---|
| `three@0.187.0`, full namespace import | 752 KB | **192 KB** |
| `three`, tree-shaken to WebGLRenderer + InstancedMesh + Capsule/Sphere + MeshToonMaterial + lights (esbuild, measured) | 544 KB | **136 KB** |
| `@react-three/fiber@9.8.2` (on top of three; includes its reconciler) | 183 KB | **58 KB** |
| `@react-three/drei@10.7.9`, whole package (tree-shakes; `View` alone is a small part) | 1.68 MB | 521 KB |
- three's renderer core can't be tree-shaken much below ~130 KB gzip. R3F adds ~58 KB plus a second React reconciler. R3F 9 needs React `>=19 <19.4` (the repo has `^19.3.1`, fine for now, but it could block a React 19.4 upgrade).
- **Plain three in a lazy chunk, about 136–140 KB gzip, no React in the render loop**, fits better: about 50 scenes would otherwise mean 50 fiber trees reconciling on every data change, the animation is imperative anyway, and it avoids R3F's React version lock.

### Recommended architecture
1. A `src/domain/scene-seed.ts` module (pure): `fnv1a`, `mulberry32`, and `sceneSpec(festival, segment, attendees) → { kind: 'dancefloor'|'circus'|'river'|'camping', characters: [...], palette, props }`. Unit-tested.
2. A `src/features/scenes/` module:
   - `SceneOverlay.tsx`: a fixed canvas clipped to the scroller, `pointer-events-none`, `aria-hidden`.
   - `engine.ts`: lazy plain three, one `WebGLRenderer`, a scissor loop over visible stages, shared geometries and toon material.
   - `characters.ts`: procedural chibi builders.
   - `fallback.css`: CSS or sprite animation for no WebGL or reduced motion.
3. Stage elements rendered under the bar inside each event segment (or measured from the segment plus the row bottom), registered with the IntersectionObserver.
4. The card scene reuses the same engine with one large viewport after the dialog opens.
5. Tests: a seed and scene-spec unit test, an e2e check that the canvas never makes `scrollWidth > clientWidth` at 375px, that clicks and drags still reach bars through the overlay, that `data-scenes-ready` is set, and that perf with scenes still holds SC-004; new screenshot states for each scene type at desktop and phone.

### Risks
- **Scroll sync**: the overlay can lag a frame behind native scroll, worst on iOS momentum scrolling. Mitigate by measuring in rAF and hiding during fast scroll. Fallback: put the canvas *inside* the scroller (`position: sticky`, viewport-sized) so it scrolls with the content, and offset the camera by `scrollTop`.
- **FullCalendar DOM churn**: `widenRange`, drag/resize and `dayMaxEventRows` "+N" recreate segments, so stage registration must key on festival id plus segment and tolerate remounts.
- **Phone readability**: 50×36px per day is very small, so scenes must be designed as tiny silhouettes, or turned off below a width and shown in the card only.
- **Battery and heat**: a continuous rAF loop on phone needs the 30fps cap, pausing and reduced-motion handling, or users will notice.
- **Accessibility**: the canvas is decorative (`aria-hidden`). Information must stay in the DOM: bars, dots and the existing `aria-label` "Viennent : …".
- **SwiftShader in CI or newer Chromium** may need the explicit flag. Check WebGL availability in a first e2e smoke test.
- **The skinned glTF route** (if chosen later) adds ~0.3–1 MB of assets and a loader, and the compression pipeline must keep assets bundled, with no runtime network calls.

Sources: [drei View docs](https://drei.docs.pmnd.rs/portals/view), [bundlephobia API (three, @react-three/fiber, @react-three/drei)](https://bundlephobia.com), [Chromium SwiftShader docs](https://chromium.googlesource.com/chromium/src.git/+/lkgr-ios-internal/docs/gpu/swiftshader.md), [Intent to Remove: SwiftShader Fallback](https://groups.google.com/a/chromium.org/g/blink-dev/c/yhFguWS_3pM), [WebKit context recycling](https://webkit.googlesource.com/WebKit/+/70e10861eb2fbd9d0862fd8702874c25ae5d8bfd%5E%21), [Mozilla bug 1421481 (mobile context limit)](https://bugzilla.mozilla.org/show_bug.cgi?id=1421481), [Plotly: too many WebGL contexts](https://community.plotly.com/t/too-many-active-webgl-contexts/16379), [Quaternius Universal Animation Library (CC0, GLB)](https://quaternius.com/packs/universalanimationlibrary.html), [Quaternius Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html), [Quaternius Ultimate Platformer Pack (CC0, 17 MB zip)](https://quaternius.itch.io/ultimate-platformer-pack), [Kenney Mini Characters (CC0)](https://kenney.nl/assets/mini-characters).