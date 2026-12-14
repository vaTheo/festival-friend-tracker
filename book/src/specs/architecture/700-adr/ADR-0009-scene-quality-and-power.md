# ADR-0009 — Scene Quality Floor and Power Settings

Status: Accepted, amended by feature 010 (30 fps also on a touch screen, for the topmost fully visible stage: see `050-scene-overlay.md` "Touch focus" and `specs/010-phone-top-scene/performance.md`) (feature 006 "living scenes" built it; measured in the app by T132, see `performance.md` "In the app")

## Context

Feature 006 replaces the calendar scenes with seven living scenes (one character per person who
comes, characters playing together). Before building them, seven families of optimisation were
tried on throwaway prototypes and measured on the owner's laptop with its real graphics card
(Intel Iris Xe, 2x screen). Full study, numbers and rejected ideas:
`specs/006-living-scenes/performance.md`; raw reports: `specs/006-living-scenes/measurements/`.

One finding changed the rules: drawing scenes the mouse is not over at lower resolution saved
work, but the owner saw the pixels on a 2x screen and rejected it (2026-12-11). The current app
also draws without edge smoothing and caps the pixel ratio at 1.5, so a 2x screen gets a
stretched, stepped picture.

## Decision

- **Quality floor.** Scenes draw at the screen's full density up to 2x (`MAX_PIXEL_RATIO` 2),
  hovered or not. No optimisation may lower the resolution. Edges are smoothed: the still
  background once, with multisampling, when it is painted; the live layer with multisampling
  (or a cheaper edge pass if the memory cost is refused).
- **Power comes from drawing less often, not less well.** Ambient scenes (mouse not over) draw at
  one shared beat (`alignticks`) at a low rate (12, 8 or 6 pictures a second, owner's choice);
  the hovered scene draws at 30 with a soft slow-down when the mouse leaves; scenes off screen
  and empty festivals draw nothing; reduced motion shows one still picture.
- **Fewer draw calls.** Characters and props are batched (`batchall` + `fxinst`) where the
  browser has `WEBGL_multi_draw`, with today's path as the fallback (Firefox gets worse without it).
- **One drawing surface** for every scene stays (ADR-0006): browsers allow about 16 per page.
- **Gate.** Any later optimisation is measured off/on on the real graphics card, interleaved, and
  checked against reference pictures opened by eye at 2x. Techniques already rejected in
  `performance.md` are not retried without a new reason.

## Consequences

- A page of 16 scenes costs about the same as today (about 11 % of one core on the laptop) while
  drawing 12 % more pictures, with 3 times fewer draw calls and smooth edges.
- Smooth character edges cost about 91 MB of graphics memory on 16 surfaces (estimate, not a
  browser reading); about 130 MB estimated for the app's single surface, which is the one the app uses.
- Battery, real phones, Safari and 120 Hz screens are not measured.

## Measured in the app (T132)

Ambient stages hold their last beat while another is hovered (R8 option b, `engine/beat-picture.ts`):
hovering costs 21.8 % main thread and 25.2 % graphics process (16 festivals, one hovered) instead of
29.1 % and 33.0 % when every stage is redrawn at 30. Nothing moving, or reduced motion, draws no
picture. The main thread is about 14 % above the prototype baseline and the graphics process 35 %
below it: about the same processor, much less graphics.

## Amended by 010

The 30 fps stage is no longer only the mouse-hovered one: on a touch screen the topmost fully visible stage gets it too (at most one stage fast, same ease, same governor and reduced-motion priority). No new mechanism and no lower resolution. Cost and verdicts: `specs/010-phone-top-scene/performance.md`.
