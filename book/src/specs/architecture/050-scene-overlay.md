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
  keep their fill. The only fill left under a staged cell is the day cell's own `bg-background!`,
  dropped on covered days by T044.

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
- Until T045 the engine is a stub: it creates the context, draws nothing and is ready in every
  state but `lost`.

## Markers

Markers (`scene-stage`, contract in `contracts/ui-delta.md`) exist only while the engine is
`running`, `still` or `paused`, one per drawn stage. A stage whose top is above `viewTop` (a top
row partly scrolled under the sticky header) gets no marker, since a marker box is the whole stage
and must stay below the header; the engine still receives it and clips it.
