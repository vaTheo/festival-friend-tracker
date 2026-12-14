# Data model: Phone top scene runs smooth (feature 010)

Nothing is stored. `fft:data` stays version 4, `fft:me` and `fft:sync` are untouched, and nothing is
synced. This page lists the derived state that decides which stage runs at the smooth rate. All of it
lives in page memory and is rebuilt from the layout and the pointer.

## Derived state

| Name | Where | Type | Rule |
|---|---|---|---|
| Input mode | `SceneOverlay` ref | `'touch' \| 'mouse'` | `touch` when `(any-pointer: coarse)` matches at start or once a touch or pen `pointerdown` reaches the calendar scroller; otherwise `mouse`. Never goes back to `mouse` in the session (research R8). Shown as `data-boost-mode` |
| View band | `StagesLayout` | `{ top: viewTop, bottom: viewBottom }`, scroller pixels | `viewTop`: bottom of the weekday header (exists). `viewBottom`: scroller height (new, R3) |
| Covered box | read at pick time | `Box \| null`, scroller pixels | Box of the open `[role=dialog]` (several: the box bounding them all), else null (R7) |
| Boosted stage | `SceneOverlay` ref and state | stage key `festivalId:segment` \| null | `pickBoostedStage(stages, band, covered)` in touch mode, null in mouse mode. Changes only in `pick()`, 300 ms after the last layout, dialog or mode change (R4, R5); in mouse mode no pick is scheduled. Shown as `data-boosted` |
| Mouse key | `SceneOverlay` ref (exists) | stage key \| null | Stage under a mouse pointer (`resolveHover`). Touch never sets it |
| Focus key | sent to `engine.hover()` | stage key \| null | `mouseKey ?? (mode === 'touch' ? boostedKey : null)`, computed in one `applyRate()` (R1) |
| Mix | engine `mixes` map (exists) | number 0..1 per stage key | 0 ambient (12 fps), 1 smooth (30 fps). The focus eases up in 0.3 s while it moves; every other key, and a focus that stopped moving, eases down in 0.5 s and is deleted at 0 (R2) |
| Smooth mark | engine `StageMarks.smooth` (new) | boolean per stage | True when the stage is the focus key, moves, and the engine state is `running`. Shown as `data-smooth` |

## Invariants

1. At most one focus key at a time, so at most one stage eases towards 30 (FR-008). During a switch the
   old stage eases down while the new one eases up; that is easing, not a second boosted stage.
2. In mouse mode, `boostedKey` is null: a mouse-only device never gets a scroll boost (FR-005, SC-003).
3. A mouse key, when set, always wins over the boosted key. On a device with touch and a mouse, the
   boost comes back when the mouse leaves the scenes (spec edge case).
4. The boosted stage is fully inside the view band and does not overlap the covered box, with 1 px
   slack. Among candidates it has the smallest `top`, then the smallest `left`. No candidate gives null
   (FR-001, FR-002, FR-009).
5. The boosted stage changes at most once per settled page: never during a continuous scroll (FR-004,
   SC-002).
6. A mix exists only for a stage that moves, with animation allowed. Reduced motion, governor still
   mode, a hidden page and an empty or decor-only stage never get one (FR-006, SC-004). An off-screen
   stage is never drawn; a focus that scrolls off during a fling keeps its mix until the next pick
   moves the focus (research R2), as a mouse hover does today.
7. A stage's rate never exceeds `HOVER_FPS` (30), the hover cap (FR-006).
8. A boosted empty stage keeps `data-boosted` and has no `data-smooth`; the pick does not skip it
   (research R6).

## Pure function

```ts
// src/domain/stage-layout.ts
export interface ViewBand { top: number; bottom: number }
export function pickBoostedStage(stages: readonly StageBox[], view: ViewBand, covered: Box | null): StageBox | null
```

Candidate: `top >= view.top - 1`, `bottom <= view.bottom + 1`, and no strict overlap with `covered`.
Order: smallest `top`, then smallest `left`. `Box` becomes exported.

## Constants

| Name | Value | Where |
|---|---|---|
| `BOOST_SETTLE_MS` | 300 | `src/features/scenes/SceneOverlay.tsx` |
| `ENTER_SLACK` | 1 px | `src/domain/stage-layout.ts` (same slack as the markers' header test) |
| `WAKE_S`, `SETTLE_S`, `AMBIENT_FPS`, `HOVER_FPS` | 0.3 s, 0.5 s, 12, 30 | `src/features/scenes/engine/scene-engine.ts` (unchanged) |
