# Research note: engine rate (how a stage gets the smooth rate)

Topic owner: feature 010 research, `engine-rate`. Code read on branch `010-phone-top-scene` (main at `ed344c8`).
Paths are relative to the repository root.

## How it works today

- The overlay finds the stage under a mouse and calls `engine.hover(key)`
  (`src/features/scenes/SceneOverlay.tsx:136-143`). Touch pointers never set it (`SceneOverlay.tsx:230`).
  The new engine also gets the current key right after it is created (`SceneOverlay.tsx:205`).
- `hover(key)` records `hovered`. It creates a mix entry only when that stage is moving now
  (`src/features/scenes/engine/scene-engine.ts:528-536`). The mix is 0 for ambient and 1 for hovered.
- Each loop tick, `step()` moves every existing mix towards 1 for the hovered key (over `WAKE_S` 0.3 s)
  or towards 0 for the others (over `SETTLE_S` 0.5 s). It deletes a mix once it reaches 0
  (`scene-engine.ts:94-96`, `285-293`).
- The rate of a stage is `rateOf(mix)`: a smooth curve from 12 to 30 (`scene-engine.ts:105-108`). `timeOf`
  puts the stage's scene time on that beat. A rate that is easing down holds the last time drawn, so time
  never goes backwards (`scene-engine.ts:299-306`).
- The canvas loop runs at 30 while any mix exists or a fade is running, and at 12 otherwise
  (`scene-engine.ts:259`). `createFrameLoop` reads that rate on every rAF (`renderer.ts:536-556`).
- Held beat pictures (006 R8 option b): when the period is shorter than the ambient one, `hold` is true
  (`renderer.ts:456-457`). An ambient stage drawn on a 12 fps beat is copied after the frame
  (`renderer.ts:375-383`, `434`). On the 30 fps frames in between, the copy is drawn back if the beat and
  the device rectangle have not changed (`renderer.ts:415-421`, `beat-picture.ts:83-85`). At 12, every
  copy is dropped (`renderer.ts:394`).
- Governor: there are only two levels now, 0 (animated) and 2 (still); level 1 was removed
  (`src/features/scenes/governor.ts:6`, `37-40`). It records only frames that drew something live, as a
  share of the period in force (`renderer.ts:459-464`). The budget is 0.4 of the period, which is
  about 13 ms at 30 and 33 ms at 12 (`governor.ts:30-31`). After 2 s over budget it goes to still mode,
  and it never goes back up (`governor.ts:56-58`). `Detail.hoverFps` exists but no code reads it outside a
  unit test (`governor.ts:16`; the engine uses `HOVER_FPS` directly, `scene-engine.ts:108`, `259`).
- Gates already on the hover path:
  - Reduced motion and still mode: `allowed()` is false (`scene-engine.ts:246`), `refresh()` clears every
    mix (`scene-engine.ts:369`), and `hover()` arms nothing (`scene-engine.ts:534` through `moving()`,
    `248`).
  - Governor still level: the renderer ignores `timeOf` (`renderer.ts:454`).
  - Hidden page or no visible stage: state `paused`, so the loop stops (`scene-engine.ts:255`, `373`).
  - Off-screen stage: not drawn (`renderer.ts:402`).
  - Empty stage: `moving()` is false, so no mix is created (`scene-engine.ts:534`; unit test
    `tests/unit/scene-engine-loop.test.ts:416`).
- Taps: `click()` and `pick()` do not depend on hover (`scene-engine.ts:390-401`, `517-523`).

## Q1. Reuse `hover(key)` or add `boost(key)`?

- **Decision**: keep `hover(key)` as the engine's only input for "the fast stage". The overlay works out
  one focus key, `mouseKey ?? boostKey`, and sends it through the existing `hover()`. That covers both
  `resolveHover` (`SceneOverlay.tsx:136-143`) and the first call after the engine is created
  (`SceneOverlay.tsx:205`). The engine gets no `boost()` method.
- **Rationale**:
  - The engine already treats one key as fast and eases every other key down
    (`scene-engine.ts:240`, `285-293`). FR-003 (wake and settle like hover) and FR-008 (one stage) come
    with it for free.
  - Every gate in FR-006 already sits on the hover path (see "How it works today"). A second input would
    have to copy each of them.
  - Hover is already tested in `tests/unit/scene-engine-loop.test.ts:416-490`. The 010 tests can reuse
    that harness.
  - The card engine (`src/features/festival/card-engine.ts:108-148`) also calls `hover()` and stays
    unchanged.
- **Alternatives**:
  - Add `boost(key)` and have the engine compute `focus = hovered ?? boosted`. This keeps the two
    sources apart inside the engine, which is a little clearer in logs. But it adds a second method, a
    priority rule and tests. The overlay already knows both inputs, so it was rejected.
  - Allow several fast keys (`hover` + `boost` each with its own mix). This breaks FR-008 and the cost
    target in SC-005, so it was rejected.
- **Risks**:
  - The name `hover` becomes slightly wrong. A one-line doc comment on `HoverEngine.hover`
    (`scene-engine.ts:89-92`) is enough: "the stage at the smooth rate (mouse hover or touch focus)".

## Q2. How do mouse hover and the scroll boost combine (FR-005, FR-008)?

- **Decision**:
  - The focus is `mouseKey ?? boostKey`, computed in one overlay function next to `resolveHover`.
  - `boostKey` is null when the device has no touch input, so on a mouse-only desktop nothing changes
    (FR-005, SC-003). How to detect touch, for example `(any-pointer: coarse)`, belongs to the overlay
    topic.
  - While a mouse is over a stage, `mouseKey` wins. When the mouse leaves (`pointerleave`,
    `SceneOverlay.tsx:236-241`), the focus falls back to `boostKey` (the hybrid edge case in the spec).
- **Rationale**: the engine only ever sees one key, so only one stage is ever the target (FR-008).
  A focus switch from A to B is the same as a mouse moving from A to B today. A eases down over 0.5 s
  while B wakes over 0.3 s, so for up to 0.5 s two stages are above 12. That is the easing FR-003 asks
  for, not a second boosted stage.
- **Alternatives**:
  - Let the scroll boost apply on desktops too, whenever the mouse is outside the calendar. This
    breaks "nothing changes on a desktop" (US2, SC-003), so it was rejected.
- **Risks**:
  - Touch `pointerleave` is not filtered (`SceneOverlay.tsx:236`). On a hybrid device, a touch leaving
    the scroller clears the mouse key. The result is harmless: the focus falls back to the boost.
  - SC-002 says no scene may change rate more than once during a scroll. The overlay must therefore
    update `boostKey` only after the scroll settles (FR-004). The engine itself has no debounce.

## Q3. Gaps in `hover(key)` that a long-lived focus exposes

The mouse hover is short-lived. On a phone, the boost stays on for the whole session, so two existing
gaps matter more:

- **Gap A, no re-arm**: `hover()` returns early when the key has not changed (`scene-engine.ts:529`).
  A mix is created only inside `hover()` (`scene-engine.ts:534`). So a focused stage that was empty, then
  gets friends, never wakes. The same is true after reduced motion turns off again (`refresh` cleared the
  mixes, `scene-engine.ts:369`). The card engine already works around this by calling `hover(null)` and
  then `hover(key)` (`card-engine.ts:144-147`).
- **Gap B, stale fast loop**: once the focused stage stops moving (its last farewell ended), its mix
  stays at 1 (`scene-engine.ts:289`). The canvas then keeps running at 30 (`scene-engine.ts:259`) while
  only ambient stages move. That pays for 30 fps with nothing on screen to show for it.
- **Decision**: make one small engine change in `step()`. The target is `hovered` only while its item is
  moving. Create the mix when it is missing, and ease every other key down. `hover()` keeps its immediate
  `mixes.set` so the loop goes to 30 at once.
- **Rationale**: this fixes both gaps in one place, for the mouse and the touch boost alike. US2.5 and
  SC-004 (an empty stage is never animated) still hold, because the target is taken only from moving
  stages.
- **Alternatives**:
  - Have the overlay call `hover(null)` then `hover(key)` on every settle, like the card engine. That
    fixes gap A only on a scroll and never fixes gap B.
  - Leave both gaps. Then a boosted stage could stay at 12 after friends arrive, and on phones there
    would be idle 30 fps loops.
- **Risks**: `step()` runs only while the loop runs. While the loop is at 12, arming waits at most one
  ambient beat (83 ms), which is invisible. This needs new unit tests: a focused empty stage that gains a
  friend, reduced motion turned off again, and a farewell that ends while focused.

## Q4. Reduced motion, still, off-screen, hidden page, empty stage and governor priority (FR-006)

- **Decision**: add no new gate. The focus key goes through `hover()`, so every existing gate applies
  in the same order. An empty topmost fully visible stage takes the focus but is never armed, so no stage
  is boosted (US2.5). Whether the focus should skip it and go to the next stage with friends is a spec
  question. As written, the spec says the empty stage "stays still" and nothing else is boosted.
- **Rationale** (see "How it works today"):
  - Reduced motion and still mode: `scene-engine.ts:246`, `369`, `534`.
  - Governor still level: `renderer.ts:454`.
  - Hidden page and no visible stage: `scene-engine.ts:255`.
  - Off-screen stage: `renderer.ts:402`.
  - "Never above what the governor allows for hover": the rate is capped at `HOVER_FPS`
    (`scene-engine.ts:108`). Level 2 stops everything.
- **Alternatives**: make `rateOf` read `renderer.detail.hoverFps` instead of `HOVER_FPS`, so that a future
  governor level that lowers the hover rate also caps the boost. Today this changes nothing, because
  level 0 hovers at 30 and level 2 is still. Do it only if a step-down level comes back.
- **Risks**:
  - **The governor budget while scrolling with a boost.** A scroll draws from `refresh()` on every layout
    frame (`scene-engine.ts:376-380`, `503`). That draw is recorded with the period in force,
    `1000 / loopFps()` (`scene-engine.ts:351`). With a boost on, that period is 33 ms, so the budget is
    about 13 ms instead of 33 ms.
  - During a scroll, the rectangles move, so no held picture matches (`beat-picture.ts:84`) and every
    visible stage is rendered live.
  - On a phone the boost is almost always on. A long scroll on a slow phone could therefore push the
    governor into still mode, and that mode is permanent (`governor.ts:57-58`). That outcome would be
    worse than today's.
  - Measure first (FR-010). If it trips, record layout draws against the ambient period. That needs a
    separate "governor period" argument in `renderer.draw`, because today `periodMs` also decides `hold`
    (`renderer.ts:457`).

## Q5. The held-picture saving while a boosted stage and ambient stages coexist

- **Decision**: keep option b as it is. On a phone with a focus, the canvas now runs at 30 almost all the
  time instead of 12. On the frames between beats, ambient stages are drawn back from their copies
  (`renderer.ts:415-421`), and only the boosted stage is rendered live. This is the same steady state as
  a hovered laptop, which 006 measured at 21.8 % main thread against 15.8 % with no hover, so about +6
  points (`specs/006-living-scenes/performance.md:234-236`). That is the SC-005 reference.
- **Rationale**:
  - Every ambient stage is still rendered once per 12 fps beat (`timeOf` puts its time on the ambient
    beat, `scene-engine.ts:301`). The beat is captured once per frame for all stages together
    (`renderer.ts:375-383`).
  - The governor's average cost per period goes from H/83 ms to about (H + 1.5 L)/83 ms. Here H is a
    beat frame and L is a held frame (blits plus one live stage). There are 2.5 frames at 30 per ambient
    beat, so 1.5 of them are held frames. The rise is modest because L is small.
- **Alternatives**:
  - Option a, re-rendering every ambient stage at 30, was already rejected by 006 (+13 points,
    `performance.md:240-244`).
  - Draw only the boosted stage on in-between frames, without clearing the canvas. Not possible: the
    canvas has `preserveDrawingBuffer: false` (`renderer.ts:186`) and is cleared every frame
    (`renderer.ts:390`).
- **Risks**:
  - The copies stay alive the whole time on a phone, instead of only while a mouse hovers. Because
    stages do not overlap, they take at most one canvas-sized area: 375 × 812 CSS px at 2x is
    750 × 1624 × 4 B, about 4.9 MB. That is acceptable.
  - `copyFramebufferToTexture` reads back the canvas, and with antialias on, a multisampled one
    (`renderer.ts:183`). On tiled mobile GPUs this read-back can cost more than on the laptop that 006
    measured. This has not been measured on a real phone (`performance.md:206`, `280`).
  - When a stage's visible height changes, its copy texture is allocated again (`beat-picture.ts:75-78`).
    Partly clipped stages change height on every scroll frame, so scrolling with a boost on allocates
    textures constantly. Measure this. If it matters, skip captures while the layout is moving.
  - Two stages above 12 during a 0.5 s focus switch: the outgoing one is rendered live until its mix
    reaches 0. This is short and matches today's mouse behaviour.
