# The measured optimisations to carry from opt/combined ("hover" and "ambient" presets) into the 006 app's single-canvas renderer

## Where the presets live
- The presets are in `/home/tvincent/code/festival-friend-tracker-opt-combined/src/features/scenes/engine/opt.ts:16-22` (commit 63bb49f). That is not under spike/shared.
  - `SMOOTH = ['dpr2','stillmsaa','msaa']`
  - `hover = batchall, fxinst, keepdecor, asyncbuild, freedecor, offscreenio, ...SMOOTH`
  - `ambient = alignticks, ...SMOOTH`
  - `on` = both lists.
- The hover/ambient split only describes intent. Every switch is a page-wide constant: `OPT` at opt.ts:32, and `BATCH_ALL`/`FX_INST`/`ASYNC_BUILD`/`OFFSCREEN` at stage.ts:58-116. So a switch in the "hover" list also runs on ambient stages. The presets contain no hover-only and no ambient-only code path.
- The combined report (`specs/006-living-scenes/measurements/reports/zz-combined.md:42-49`) measured a 16-stage wall with 1 stage hovered at 30 fps, 2x screen, real GPU:
  - pictures per second ×1.12 (each stage really gets 12);
  - draw calls ×3 fewer;
  - main-thread CPU about the same as today.
  - Smooth edges cost about +91 MB for the characters (`msaa`) and about +15 MB for the 2x picture (zz-combined.md:86). The single canvas is estimated at about 130 MB; this was not measured (:123).

## Switch table
| Switch | What it does | Code (opt-combined) | Size | Depends on | Browser feature / fallback | In the APP (one canvas, viewport + scissor per stage) |
|---|---|---|---|---|---|---|
| batchall | Puts every plain opaque mesh under the stage root (characters, props, merged decor, rim/unlit InstancedMeshes) into ONE `THREE.BatchedMesh` with one toon program (vertex colours, unlit flag as negative alpha). Sources move to layer 1; `sync` copies the matrices every frame. | spike/shared/batching.ts:311-481 (`createStageBatch` :383); helpers :123-221 (kindOf, normal fix :144-148, unlit patch :150-153); hook at stage.ts:556 | ~170 lines + ~60 shared | fxinst (judge: "only together", batching-judge.md:9); reuses the inkmerge shader trick | **WEBGL_multi_draw.** Without it, three r187 loops one drawElements per instance (node_modules/three/src/renderers/WebGLRenderer.js:1321-1333). In Firefox, calls went UP: 35→101, 42→162 (batching-judge.md:12). Needed fallback: today's `createCharacterInstances` path (FR-039) | Plain behaviour, chosen at run time with `renderer.extensions.has('WEBGL_multi_draw')`. It replaces `createCharacterInstances` (app `src/features/scenes/engine/instancing.ts:85`, ADR-0007), with one batch per BuiltScene. No conflict with the single canvas: one batch per stage, drawn inside that stage's viewport. Add a guard on the unlit chunk patch (batching-judge.md:19). |
| fxinst | Draws transparent character parts (ground shadow, blush) as one InstancedMesh per (geometry, material), sorted back to front every frame | batching.ts:51-121 (`createFxInstances` :71); stage.ts:559-561 | ~70 lines | Gives a measurable gain only with batchall; `instblend` is the same idea (stage.ts:562) | Uses only WebGL2 instancing, which three's floor already requires. No fallback needed | Plain behaviour, same place as batchall. No single-canvas issue. |
| keepdecor | A change of people rebuilds only the cast (`recast`) and keeps the background, decor and still picture | stage.ts:785-800 (`cast`/`buildCast` split), :1368-1378 (`recast`), :1413-1415 | ~30 lines | none | none | Plain behaviour. Split `build-scene.ts` into decor and cast, and stop setting `stale` / `scheduleRebuild` (scene-engine.ts:254) for a people-only change. Build time 141–168 ms → 10–12 ms (materials-judge.md:19). |
| asyncbuild | Before its first picture, a stage compiles its programs with `compileAsync` (still target, blit, scene, accents), then draws | stage.ts:60-64, `precompile` :598-621, start :1393-1400 (a failure marks the stage failed, no fallback draw) | ~30 lines | none (`asynccompile` is a duplicate) | **KHR_parallel_shader_compile.** Without it, three's compileAsync still resolves after a blocking compile | **Mostly already in the app**: `prewarm` uses compileAsync when `parallel` (renderer.ts:187, :369, :400), capped at 3 s (:137, :415), and still fills are spread across frames (`STILL_FILLS_PER_DRAW` :129). Remaining work: prewarm the sample specs of the 7 new scenes × 3 ambiances, and keep the cap as the error fallback. |
| freedecor | After the still is painted, disposes the merged backdrop's GPU buffers (24.2 MB on 16 stages, materials-judge.md:20). They are re-uploaded if the still is redrawn | stage.ts:687-697 | ~11 lines | Assumes the "bake" design: backdrop only in the still, characters live over it with depth (blit writes `gl_FragDepth`, stage.ts:274-283) | none | Plain behaviour, **but only after the app adopts the bake design**. Today the app's live draw renders the whole `built.scene` every frame (renderer.ts:279-285, :343-346), and its still is the whole scene composited without depth (`MeshBasicMaterial` blit :175). freeing the backdrop now would force a re-upload on every live frame. |
| offscreenio | IntersectionObserver per canvas: a canvas out of the viewport stops its loop and its clock pauses | stage.ts:1086-1090, :1334-1345 | ~15 lines | Duplicate of scheduling's `offscreen`; `farfree` implies it | **IntersectionObserver**; with the switch off, nothing pauses | **Already done by the app**: one canvas sized to the window, `clip()` / `visible()` / `visibleCount()` per stage rectangle (renderer.ts:330, scene-engine.ts:203-206). Do not port an observer (runtime-judge.md:59, scheduling-judge.md:69). Only the card stage (own context) could use one. |
| dpr2 | Raises the pixel-ratio cap from 1.5 to 2 | pixels.ts:30; stage.ts:99-100, :339, :416 | 1 constant | none | none | Plain behaviour: app `MAX_PIXEL_RATIO = 1.5` → 2 (renderer.ts:92). The canvas has one ratio for all stages, which is fine because FR-034 forbids lowering the ratio per stage (dpr1/dpr125 are excluded, opt.ts:10-11). |
| stillmsaa | Paints the still into a throw-away 4x multisampled target, resolves it, then copies colour + depth into the kept still. The sample buffers are freed at once (still memory 114 → 23 MB) | pixels.ts:31; stage.ts:645-662 | ~18 lines | Needs the depth-carrying blit (stage.ts:274-283) | WebGL2 multisampled renderbuffer and depth resolve (three `samples>0`); WebGL2 is already the floor | Plain behaviour in the app's `still()` (renderer.ts:262-288). It needs the depth-texture still from the bake design. No canvas-level conflict: it is offscreen. |
| msaa | `antialias: true` on the WebGLRenderer (smooths characters and moving parts every frame) | pixels.ts:29; stage.ts:338 | 1 flag | none | Context-creation flag. No fallback needed: the browser may silently give 0 samples | Plain behaviour: renderer.ts:159 `antialias: false` → true. The single canvas cannot smooth per stage, which is fine because FR-034 wants every stage smooth. The cost is memory for the whole window-sized buffer (~130 MB estimated at 2x). It reverses the old R19 note (renderer.ts:156-158). |
| alignticks | Draws when the time grid of period 1000/fps ticks over (`slot = floor(now/(1000/fps))`), so every stage at one fps draws in the SAME browser frame | stage.ts:137-140 (option), :1108-1113 (tick); wired in spike/main.ts:135 and bench/wall.ts:56 | ~8 lines | Different from scheduling's `align` (scheduler.ts:196, dropped) | none | In the app, one loop already draws every stage in one frame (renderer.ts:465-499), so "one beat" comes free. **What must be ported is the grid test.** `createFrameLoop` skips when `now - last < frameMs()` (renderer.ts:476). At 60 Hz with 83.3 ms that waits for the 6th vsync, which gives 10 fps, not 12. The spike without align (stage.ts:1113, with −2 ms slack) gave about 10.7. Replace it with a slot-index check. |

## Summary by category
- **Plain behaviour in the app, with no switch:** batchall+fxinst (behind a WEBGL_multi_draw check, which is a capability test, not a user switch), keepdecor, freedecor (after the bake design), dpr2, stillmsaa, msaa, alignticks (as the loop's grid test).
- **Already done by the app:** offscreenio (stage-rectangle visibility), and most of asyncbuild (prewarm + compileAsync + cap).
- **Conflict with the single canvas:**
  - None of the 10 preset switches.
  - The excluded ones do conflict:
    - per-stage ratio `dpr1` / `dpr125` (`ambientDpr`, stage.ts:414-425, which resizes a canvas buffer on hover);
    - `scissor` (`preserveDrawingBuffer`, stage.ts:337-338): the app redraws everything on scroll and clears every frame (renderer.ts:319-321), and it gave no gain (zz-combined.md:29);
    - per-canvas `flip` / `xfade` / pixel options, which the spike itself drops on the shared surface (stage.ts:327-328; surface.ts:60 runs `antialias:false, preserveDrawingBuffer:true`).
  - `msaa` is context-wide: no per-stage choice exists, and none is needed.

## The 12 fps ambient beat and the 30 fps hover with easing
- **In the presets:** the ambient beat is only `alignticks` (stage.ts:1108-1113), one rAF loop per canvas.
  - The hovered stage simply gets `fps = 30` (bench/wall.ts:110, :180). There is **no easing** in the preset path.
- **Easing exists only as scheduling's `ramp`** (scheduler.ts:186-192). The rate approaches its target exponentially: `rate += (target-rate)*(1-exp(-gap/(ramp/3)))`, with ramp up 250 ms and down 900 ms (scheduler.ts:300-301).
  - It runs only inside the shared scheduler (`sched`), which was rejected as too costly: 10.49 % against 6.51 % (zz-combined.md:27).
  - The scheduling judge accepted ramp + hover 30 as "one constant and a small easing in createFrameLoop" (scheduling-judge.md:52, :70).
- **The app today:** ambient stages are stills, and the hovered stage wakes through a still→live fade. That fade has `mix`, `WAKE_S` 0.3, `SETTLE_S` 0.5 and a `smooth` lag that slows scene time (scene-engine.ts:76-82, :254-268). The governor runs at 30 fps / 32 ms at level 0 (governor.ts:39).
- **Porting to one canvas** (scheduling-judge.md:74 names the structural problem: one canvas means either redrawing everything at the hover rate or redrawing regions):
  1. One loop. With nothing hovered, it ticks on the 12 fps grid (`floor(now/83.33)` changes) and draws every visible stage live at the beat time `t = slot/12`.
  2. With a stage hovered or easing, the loop ticks at that stage's rate. Use `rate = 12 + 18*smooth(mix)`, reusing the existing `mix` / WAKE / SETTLE, or the spike's ramp constants. The hovered stage advances on its own `next += 1000/rate` cadence (scheduler.ts:193-198).
  3. Ambient stages keep a quantised time `floor(now*12)/12`, so their picture only changes on the shared beat (FR-014 stays true, and scroll redraws stay identical). On canvas frames between beats, show them in one of two ways:
     - **(a)** re-render them at the held time: simplest, but ambient cost ×2.5 while hovering;
     - **(b)** blit a per-stage "last beat" render target refreshed on each beat. This is cheap: a ~400×180 px target is about 0.3 MB per stage. It reuses the existing blit path (renderer.ts:347-352) but needs the depth-aware blit.
  4. Rejected alternative: `preserveDrawingBuffer` + scissor partial redraws. Scrolling moves every stage, it gave no gain, and keeping the buffer is costly, especially with msaa.
  5. The governor thresholds must be re-based from 32 ms to the new rates (governor.ts:39-58).

## Decisions
- Port batchall+fxinst as plain behaviour, chosen at run time by renderer.extensions.has('WEBGL_multi_draw'); the fallback is today's createCharacterInstances path — 3x fewer draw calls measured (zz-combined.md:45, :99-101). Without multi_draw, three r187 loops one draw per instance and calls rose 35->101 in Firefox (batching-judge.md:12); FR-039 requires the same picture with one-by-one drawing (alt: Always batchall (worse in Firefox); keep ADR-0007 instancing only (lose the 3x))
- Implement alignticks as a time-grid slot test in createFrameLoop instead of the 'now - last < frameMs' threshold — The threshold at 83.3 ms fires every 6th vsync at 60 Hz (10 fps). The grid gave the full 12 (zz-combined.md:4, :44). The single loop already draws every stage in one frame (alt: Lower the threshold by a slack (the spike's -2 ms still gave ~10.7))
- Do not port offscreenio; keep the app's stage-rectangle visibility — The app already draws only visible stages on its window-sized canvas (runtime-judge.md:59, scheduling-judge.md:69) (alt: IntersectionObserver for the card stage only)
- Smooth edges as constants: MAX_PIXEL_RATIO 2, antialias true, a multisampled throw-away still target — FR-034 and the owner's request. Time cost is not measurable; the cost is memory (zz-combined.md:75-87) (alt: An FXAA pass instead of msaa (would save ~91 MB, not built))
- Adopt the spike's bake design (backdrop in a depth-carrying still, characters live over it) before freedecor and stillmsaa — freedecor disposes buffers that the app's current live draw of the whole scene would re-upload every frame (renderer.ts:279-285). The spike's blit writes gl_FragDepth (stage.ts:274-283) (alt: Skip freedecor (lose 24 MB))
- Mixed 12/30 rates on one canvas: ambient stages on quantised beat time, blitted from a per-stage last-beat target between beats; hovered stage eased with smooth(mix) — Avoids re-rendering every stage at 30 while hovering and avoids preserveDrawingBuffer/scissor, which conflict with scroll and gave no gain (alt: Re-render ambient stages at the held time every canvas frame (simpler, ×2.5 ambient cost during hover); preserveDrawingBuffer + scissor regions (rejected))

## Risks
- msaa on the window-sized single canvas at 2x: ~130 MB estimated, not measured (zz-combined.md:123); phones may refuse or run out of memory. The FXAA alternative is not built.
- batchall regression where WEBGL_multi_draw is missing (Firefox, maybe Safari or phones, not verified). It must fall back, or draw calls triple.
- batchall does not see in-place material.color changes, and rebuilds the whole stage batch on any people change (batching-judge.md:12 hidden costs 2 and 5). This interacts with keepdecor: recast must rebuild only the cast part.
- The unlit shader-chunk patch fails silently if three renames the chunk; it needs a guard (batching-judge.md:19).
- freedecor re-uploads ~1.5 MB per stage each time the still is redrawn (resize, drag, ambiance switch, accents frozen<->live; materials-judge.md:20, :33).
- The app's still is currently colour-only without depth. Porting the bake design with the gl_FragDepth blit inside a viewport needs an origin offset (the spike's shared variant uses uOrigin, stage.ts:274).
- Mixed rates on one canvas were never measured: the spike measured them only with one canvas per stage. Option (a) costs ×2.5 ambient while hovering; option (b) adds per-stage targets and blit passes.
- Easing (ramp) was measured only inside the rejected shared scheduler; the combined presets switch hover rate instantly (wall.ts:180). The app port is new and unmeasured.
- The app governor (governor.ts:39-58) is tuned to 32 ms frames; with a 12 fps grid it may misread planned gaps as late frames and drop to still mode.
- asyncbuild failure marks the stage failed with no fallback draw (stage.ts:1393-1399); keep the app's 3 s cap as the fallback.
- Scene tests needed edge allowances under msaa (spike/tests/scenes.spec.ts:49; zz-combined.md:105-109). The ported e2e and pixel tests will need the same, and the full suite was not re-run after that change.
- Phones, 120 Hz screens, Safari and battery are not measured (ADR-0009 line 41; zz-combined.md:124). On a 120 Hz screen the grid test is fine, but frame-count thresholds are not.

## Open
- Ambient rate: 12 (FR-035), or 8 or 6 (−13 % / −27 %, zz-combined.md:89-94)? FR-035 says 12, while ADR-0009:25 still lists the choice.
- Is the ~130 MB msaa memory on the single canvas acceptable, or should an FXAA pass be built?
- For mixed rates on one canvas: re-render ambient stages at the held time (a), or keep a per-stage last-beat target (b)?
- Easing curve: reuse the app's smooth(mix) with WAKE_S 0.3 / SETTLE_S 0.5, or the spike's ramp of 250 ms up / 900 ms down?
- Does the card stage (its own context) take the same switches, including msaa and dpr2?
- Should the app governor be kept and re-based to the 12/30 rates? The spike's gov was rejected.