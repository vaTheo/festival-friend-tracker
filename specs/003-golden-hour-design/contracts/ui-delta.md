# Contract delta: User interface (vs 001 contracts/ui.md and 002 contracts/ui-delta.md)

Apply these changes to [../../001-festival-calendar-ui/contracts/ui.md](../../001-festival-calendar-ui/contracts/ui.md)
in the same change set (FR-010).

## Unchanged (non-regression, FR-010 / FR-034)

- **No label, role, accessible name or existing `data-testid` changes.** In particular: "Festivals
  entre copaines", "Aujourd'hui", "Ajouter un festival", "Personnes", "Je suis : <nom>" / "Qui es-tu ?",
  "Je viens" / "Je ne viens plus", "Qui vient", "Choisir", "Modifier", "Supprimer", "Annuler",
  "Enregistrer", "Choisis le dernier jour", "Viennent : …", the move toasts, "Dates impossibles",
  "Impossible d'annuler"; test ids `calendar`, `calendar-month-label`, `festival-bar`,
  `attendee-dot`, `attendee-more`, `attendee-picker`, `festival-notes`, and the attribute
  `data-calendar-scroller`.
- The mock-up's "c'est moi" and "La bande" legend are **not** adopted (spec assumptions).
- Layout from 002 (full height, row heights 72/64–160 px) is unchanged.

## Visual identity (no new visible text)

- Tokens: [ADR-0005](../../../book/src/specs/architecture/700-adr/ADR-0005-golden-hour-design-tokens.md)
  and `src/index.css`. One light palette whatever the system theme.
- Header: `background-color` dusk (`rgb(61, 26, 58)`), with the sunset gradient painted by a separate
  6 px `aria-hidden` strip at its bottom edge (so the header's own computed background stays dusk), title "Festivals entre copaines" in
  Shrikhand, a decorative mandala `<svg data-testid="header-mandala" aria-hidden="true">` (turns one
  revolution per 120 s; still under reduced motion). Buttons keep their labels; "Ajouter un festival"
  is the tangerine primary with ink text.
- Month label: Shrikhand; same text and test id. The month word is a magenta → terracotta deep
  gradient (AA on sand; the mock-up's tangerine end is 2.6:1).
- Day cells: sand; weekend cells tinted blush when no festival covers them; day number in a rounded
  chip; today's chip is a sun disc (`data-today="true"` on the chip element). The chip is a `<span>`
  rendered by `dayCellTopContent` from FullCalendar's `info.text` (same text as today, including
  the month-start label such as "1 juillet" / "1 juil."), inside FullCalendar's own `aria-hidden`
  wrapper, which stays the first `aria-hidden` element of the cell. The `range-start` class of the
  phone two-tap selection is kept on the cell.
- Weekday header: sticky, opaque sand; uppercase labels in muted ink, weekend labels in terracotta
  deep (`#A94430`, 5.31:1 on sand). "+N" popover: solid white surface.
- Festival bar (`data-testid="festival-bar"`, unchanged content): new attributes
  `data-bar-from`, `data-bar-to`, `data-bar-text` (hex values from `barColors`, for contrast tests);
  rounded 14 px wristband, gradient, inset highlight. Attendee dots keep the exact `Person.color`
  inline and get a 2 px sand ring.
- Panels, dialogs, popovers, toasts: white or sand surfaces, 24 px radius, warm glow shadow; toasts
  use the dusk surface with sand text; the "Annuler" toast action shows an undo icon before the label
  (the accessible name stays "Annuler").
- Focus: 2 px magenta ring with a sand offset on every focusable element (computed `outline-color` or
  `box-shadow` contains `rgb(181, 23, 158)` when focused by keyboard). This includes the FullCalendar
  event element around a festival bar (outline, through `--fc-classic-primary`).

## Festival scenes (desktop, `min-width: 768px`)

Overlay inside `[data-testid="calendar"]`, behind the scroller content:

| Element | Attributes | Meaning |
|---|---|---|
| `<div data-testid="scene-overlay">` | `aria-hidden="true"`, `data-scene-state`, `data-scenes-ready` | overlay root, **always present** on the calendar at every width; **always** mirrors the state and readiness, whether a canvas exists or not |
| `<canvas data-testid="scene-canvas">` | `aria-hidden="true"`, `role="presentation"`, `pointer-events: none`, `data-scene-state`, `data-scenes-ready`, `data-scene-detail` | the one WebGL overlay; absent before load, below 768 px and when WebGL is unsupported; when present it carries the same state and readiness as the root |
| `data-scene-state` | `off` \| `loading` \| `running` \| `still` \| `paused` \| `lost` \| `unsupported` | runtime state ([data-model.md](../data-model.md) "Runtime state"); since T090 `running` means at least one visible stage animates (hovered, played, intro or easing back), else `still` |
| `data-scenes-ready` | `"true"` \| `"false"` | `"true"` once every visible stage has drawn its first frame since the last stage change; also `"true"` in `off`, `unsupported` and `paused` (nothing to draw) (FR-029) |
| `data-scene-detail` (canvas) | `0` \| `1` \| `2` | governor level (FR-026) |
| `<div data-testid="scene-stage">` (inside the overlay, empty, invisible) | `data-festival-id`, `data-segment`, `data-scene-kind` = `dancefloor` \| `circus` \| `river`, `data-characters` (count), `data-attendee-characters` (count), `data-gag-at` (seconds of the first scheduled gag, `SceneSpec.gags[0].at`), `data-gag` (gag kind while one plays, absent otherwise), `data-jump` (`"true"` while an attendee character's jump plays, absent otherwise), `data-stage-active` (`"true"` while the stage animates: hovered, played, intro or easing back; absent while it shows its still picture, T090) | one per drawn stage; its box equals the stage's day-cell area (test hook for SC-003, SC-006, FR-015, FR-016, FR-031, Story 3 scenario 2) |

Rules:
- Pointer input (click, range selection, drag, stretch, "+N") always reaches the calendar (FR-017).
- Hover to animate (T090, owner idea for performance; desktop, motion allowed): a stage animates only
  while a mouse or pen pointer is over its day cells (bars included), found from the scroller's own
  passive pointer events, never from the canvas. It wakes over ~0.3 s and, when the pointer leaves,
  slows down and fades back to its still picture over ~0.5 s. Every other stage shows its still
  picture. Exceptions that animate without hover: every visible stage for ~2.5 s after the first
  `data-scenes-ready="true"` (intro; a press, wheel or key on the calendar ends it early), a newly
  added festival's stages with its sunrise (~3 s), the stage of a festival whose attendee jumps
  (~2 s), and the card stage while the card is open. Gags play only on an animated stage. Reduced
  motion, phone and no-WebGL are unchanged.
- Nothing is drawn above the weekday header or outside the scroller box (FR-017).
- No scene element is in the accessibility tree (FR-027).
- Below 768 px: overlay root present with `data-scene-state="off"` and `data-scenes-ready="true"`, no
  canvas, no stage marker, the `scene-engine` chunk (and `three`) not requested.
- Paint order: the calendar view, cells of staged days and the scroller are transparent so the canvas
  behind them shows; the sticky weekday header and the "+N" popover stay opaque.

## Page loader (T082, owner decision 2026-11-28, desktop with motion allowed)

- One new visible text: "Le festival se prépare…" in `<div data-testid="page-loader" role="status">`,
  a full-page dusk layer above the app (sun rising over the mandala, `aria-hidden` art, Golden Hour
  tokens only). While it shows, the app root carries `aria-busy="true"`; the loader sits outside
  that root so its status is still read.
- Shown from the first render only when the page is at least 768 px wide (`SCENES_QUERY`), motion is
  allowed and `WebGL2RenderingContext` exists. Leaves (700 ms fade, `data-state="leaving"`) on the
  first `data-scenes-ready="true"` of the scene overlay, on the first pointer down or key press, or
  5 s after navigation start, whichever comes first. Removed at once, without fade, when the scenes
  report `unsupported`, when reduced motion turns on or when the page narrows below 768 px.
- `pointer-events: none` from its first frame: every click, drag or tap reaches the calendar. No
  001/002 label, role or test id changes; tests running under reduced motion (the config default)
  or on phone never see it. Hidden in print.

## Micro-animations (no new text)

| Trigger | Element and class | Duration |
|---|---|---|
| a festival was just added | once the add panel has closed (no `role=dialog` left), its first bar segment gets `data-fresh="true"` and `animate-sunrise`, plus three ray spans (`aria-hidden`); cleared when the rays end, at the latest 1.5 s later | ≤ 700 ms |
| a person became an attendee | that `attendee-dot` gets `data-pulse="true"` and `animate-dot-pulse`; on desktop with scenes running, the stage marker of that festival gets `data-jump="true"` while the matching character jumps (absent in still mode, and not for the attendees of a festival created in the same change, which gets the sunrise instead) | 500 ms / jump ≤ 1 s |
| a toast appears | toast root `animate-toast-rise`; "Annuler" icon `animate-spin-once` | ≤ 700 ms |
| hover (fine pointer only) | bar gradient sweep; button lift | 180–400 ms |
| press (touch and pointer) | button `:active` `scale: 0.97` (the `scale` property, so the box shrinks; `transform` stays untouched) | instant |

Under `prefers-reduced-motion: reduce` none of these move (the attributes may still be set).

## Festival card stage (P3, desktop)

- `<div data-testid="card-stage" aria-hidden="true">` at the top of the festival card body, 160 px
  tall, sunset gradient; on desktop with WebGL a second canvas fades in after the card content and
  sets `data-scenes-ready="true"` on the card stage. Phone or no WebGL: gradient only, no canvas, and
  `data-scenes-ready="true"` on the card stage at once. Removable without other contract change.
- As built (T072): the date range text (same string as before) sits over the card stage, top left,
  in a dusk pill outside the `aria-hidden` box; the separate dusk band is gone. No label or testid
  changed. Desktop without WebGL: `data-scenes-ready="true"` once the engine attempt has failed
  (after the open animation), not at the first render, because no extra context is opened to probe
  support (two contexts at most). Tests wait for the attribute rather than read it once.
