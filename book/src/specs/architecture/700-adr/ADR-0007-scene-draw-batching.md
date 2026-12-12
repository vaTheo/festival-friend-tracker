# ADR-0007 — Scene Draw Batching

Status: Accepted

## Context

After feature 003 the calendar scenes (ADR-0006) cost about 1,300 draw calls and 180k triangles per
frame with 50 festivals on screen. Each stage had its own `THREE.Scene` and lights, so three
re-resolved every shared material's program once per stage and frame. Under software GL (e2e, and
machines without a GPU) the frame took about 110 ms, almost all of it rasterising in the GPU
process. The owner asked for a full Three.js optimisation pass with one rule: the scenes must look
the same (same crowds, moves, props, colours, gags and still pictures); only how they are drawn
may change.

## Decision

- **One shared scene for the lights.** The renderer owns one `THREE.Scene` with `sceneLights()`.
  `BuiltScene.scene` is a per-stage `Group`, attached to the shared scene for its render only.
- **Character instancing.** Opaque chibi parts with a plain rim toon or ink material are drawn as
  `InstancedMesh` batches by (geometry, class), with per-instance colours, from
  `engine/instancing.ts`. The source meshes stay in the stage graph on layer 1 (never drawn), so
  the hierarchy, the animations and the unit tests keep working on them; each render copies their
  world matrices. The instanced rim material uses the exact normal matrix (three's default is
  wrong for sheared matrices). Transparent parts are not instanced.
- **Feature 006 update (research R7).** `engine/instancing.ts` became `engine/batching.ts`. Where
  the browser has `WEBGL_multi_draw`, a living stage draws every plain opaque part of its cast
  root in one `BatchedMesh` (exact normal for the batching matrix, ink marked unlit per instance)
  and its transparent character parts as instances sorted back to front; without the extension
  it keeps the character instancing above, with the same picture (FR-039).
- **Baked rigid props.** Prop parts marked `rigid()` are merged per prop group into one
  vertex-colour toon mesh and one vertex-colour flat mesh, keeping their add order. The `rigid()`
  contract: never mark a part an update or gag moves, scales or hides, nor its ancestors.
  Feature 006 (T108) removed `rigid()` and `bakeStatic` with the 003 kinds: a scenario's backdrop
  is merged whole by `mergeStatic` and painted once into the stage's still picture.
- **Pixel-diff gate.** Every change of this kind is checked against captures taken before it at
  1280×800 and 1920×1080 (scenes, card stage, loader, 50 festivals). A change that moves an
  outline or a toon band visibly is reverted (the head, hair and bush tessellation were).

## Consequences

- Draw calls per frame drop by about two thirds and program switches stop scaling with the
  number of stages; the main-thread frame cost drops by about 70 % (perf-baseline "Three.js
  optimisation pass").
- More live GL objects per stage (each `InstancedMesh` has its own buffers and VAO), all freed on
  dispose, and about 38 KB of instance matrices uploaded per frame on the 50-festival view.
- New program variants (`rim-vc`, `rim-instanced`, vertex-colour flat, instanced halos) must be
  compiled by the prewarm samples; `tests/unit/scene-prewarm.test.ts` guards it.
- The instanced and batched normal patches depend on three's `defaultnormal_vertex`,
  `color_vertex` and `opaque_fragment` text and throw if it changes on a three upgrade;
  `tests/unit/scene-batching.test.ts` fails first.
- Feature 006 (T108): the in-place recolour (`retint`, `OUTFIT_GEAR`) is gone with the 003
  scenes; a cast change rebuilds only the cast drawer of the living stage. The prewarm samples are
  living stages (`sampleStages`), checked with and without multi-draw.
