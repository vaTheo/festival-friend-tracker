# Design System

Feature 003 ("Golden Hour", Direction C) gives the app its look: a warm sunset palette, two
bundled fonts, wristband bars, short micro-animations and small 3D festival scenes behind the
calendar at every width. This page is the overview; the detail pages are
[Golden Hour Tokens](040-golden-hour-tokens.md) (every value, rule and guard test) and
[Scene Overlay](050-scene-overlay.md) (how the scenes are wired). The decisions are recorded in
[ADR-0005](700-adr/ADR-0005-golden-hour-design-tokens.md) (tokens) and
[ADR-0006](700-adr/ADR-0006-webgl-scene-overlay.md) (WebGL overlay).

Visual target: `specs/003-golden-hour-design/reference/mockup-golden-hour.html` with its captures
`mockup-1280.png` and `mockup-1920.png`. Product rules: [003 spec.md](../../../../specs/003-golden-hour-design/spec.md);
values and the mock-up port map: [research.md](../../../../specs/003-golden-hour-design/research.md) R19.

## Tokens

- One light palette whatever the system theme (no dark variant). Named colours: sand, ink, dusk,
  tangerine, sun, coral, magenta, blush, terracotta (and terracotta deep), lagoon, mango, berry,
  and two scene greens, olive `#8A9A3B` and olive deep `#6B7A2E` (river meadow, bushes and tree
  crowns; yellow-leaning so they stay warm against the sunset sky and the lagoon, T089).
- They live in `src/index.css` (`:root` and `@theme inline`, mapped onto the shadcn names:
  background sand, foreground ink, primary tangerine with ink text, ring magenta) and are mirrored
  in `src/domain/golden-hour.ts` for the code that cannot read CSS variables (bar gradients,
  WebGL). `tests/unit/tokens.test.ts` keeps both in step.
- No colour literal in `src/features/`, `src/App.tsx`, `src/lib/` or `src/components/` outside `ui/` (`tests/unit/no-color-literals.test.ts`,
  constitution V). Radii (`rounded-bar` 14 px, `rounded-card` 24 px), glows (`shadow-glow`,
  `shadow-bar`), easing (`ease-spring`) and durations (`--dur-*`) are tokens too.
- Text pairs reach WCAG AA (4.5:1). Tangerine and terracotta are fills only, never text on sand;
  weekend labels use terracotta deep. The unit tests hold the allowed and banned pairs.

## Fonts

- Shrikhand for display (app title, month label, card and panel titles), Bricolage Grotesque
  (variable, `opsz`) for everything else.
- Latin files only, bundled by Vite from `@fontsource`; the body font is preloaded from
  `index.html`. No request leaves the origin (FR-028, `tests/e2e/f3-offline.spec.ts`).
- The calendar refits its rows when a font lands, so the top week does not move.

## Shell and calendar surface

- Header: dusk with sand text, a 6 px sunset strip at its bottom edge, the abstract string-art
  mandala (`src/components/Mandala.tsx`, decorative, hidden below 700 px), "Ajouter un festival"
  as a sun → tangerine → coral pill.
- Month label in Shrikhand with a magenta → terracotta deep gradient (the mock-up's tangerine end
  fails AA on sand).
- Sand day cells, a blush tint on weekends that no festival covers, day numbers in chips, today as
  a sun disc. FullCalendar is themed through its `--fc-classic-*` variables and class hooks, since
  its class names are hashed.
- Panels, dialogs and popovers: white or sand surfaces, 24 px radius, warm glow; toasts on dusk
  with sand text and an undo icon before "Annuler". Focus is a 2 px magenta ring with a sand offset
  everywhere, festival bars included.

## Wristband bars

- Each festival bar is a rounded gradient wristband. `src/domain/bar-colors.ts` holds `BAR_PAIRS`
  (10 pairs built from the named colours, never terracotta nor a person colour) and picks
  `fnv1a(festivalId) % 10`, so a festival keeps its colours on every load and in every tab.
- Each pair stores its text colour (ink, or white on the two darkest pairs), unit-tested against
  `pickText` so the table and the contrast rule cannot drift.
- Attendee dots show the person colour (white while topless, feature 009) inside a 2 px sand ring;
  a dot under 3:1 on white adds a 1 px ink border (`DOT_EDGE`). Person colours appear only on
  dots and on the attendee characters of the scenes.
- `data-bar-from`, `data-bar-to` and `data-bar-text` expose the colours to contrast tests.

## Motion

- Micro-animations (spec Story 3): a sunrise on the bar of a festival just added (disc + three
  rays), a sun ring pulse on a dot when a person becomes an attendee, a rise for toasts and one spin
  of the undo icon, a gradient sweep on bar hover and a lift on button hover (fine pointer only),
  a press scale on every pointer. Each ends within 700 ms and leaves the final state unchanged.
- The mandala turns once per 120 s (`--dur-mandala`).
- Under `prefers-reduced-motion: reduce` one CSS block cuts every `animate-*` class and every
  transition, and the scenes switch to one still picture each (FR-023). Playwright runs with
  reduced motion by default.
- `@media print` hides the scenes, the mandala, the card stage and the page loader.

## Page loader

Owner decision 2026-11-28 (T082, shown at every width since 006 T129): with motion allowed, a festive full-page loader
covers the first load while the scenes get ready, up to about 5 s.

- Look: a dusk layer with a magenta radial glow, the header mandala web (`MandalaWeb`, turning
  slowly) clipped above a tangerine horizon, a sun disc with twelve turning rays rising from under
  the horizon (`animate-loader-sunrise`, `--dur-loader` 2.4 s, spring easing), three reflection
  strokes on the water, the Shrikhand label "Le festival se prépare…" and the sunset band at the
  bottom. Tokens only (`src/features/shell/PageLoader.tsx`, keyframes in `src/index.css`).
- Lifecycle (`usePageLoader`): shown from the first render at every width (006 T129), motion
  allowed and WebGL2 present. It fades out (`--dur-glow`) on the first scenes-ready signal
  (`src/lib/page-ready.ts`, latched by `SceneOverlay`), the first pointer down or key
  press, or 5 s after navigation start; it disappears without fade when scenes are `unsupported`
  or reduced motion turns on.
- It never blocks: `pointer-events: none` from its first frame, so the calendar under it is already
  usable; the app root is `aria-busy` while it shows and the loader itself is a `role="status"`
  outside that root. The calendar and bars render underneath at the same time, so the SC-011 "load
  to first bar" measure is unchanged; a missed `@perf` budget is reported, not blocking.
- Tests: `f3-robust` "festive page loader" (engine requests held on the paused clock, 5 s bound,
  click through, no WebGL, never under reduced motion; both projects); capture `33-page-loader`
  (desktop and phone, animations paused at 1.1 s). Captures taken through `shoot()`/`shootDriven()` wait for
  the loader to be gone.

## Scenes

- Every width (006 T129, FR-032): one WebGL canvas behind the scroller draws, through per-stage
  viewport and scissor, a small scene behind the day cells of each visible festival row. On a phone
  a one-day stage (about 53 px) shows the decor only; the cast goes to a segment of at least 90 px,
  otherwise only to the card (R12). A tap acts as a click on a character.
- Living scenes (feature 006): one character per friend who comes, in their exact colour, playing
  together; a friend who joins walks in, one who leaves waves and walks off. The cast stands on one
  segment of the festival (the one holding today, else the widest); the other rows show the decor
  alone. A festival shows its own scene (its choice, else the automatic pick of `src/domain/scene-pick.ts`; all seven scenes are wired). Decor is seeded
  from the scene and the festival id, looks from the person id, so a scene looks the same on every
  load.
- Imagery stays respectful (FR-020): the mandala is an abstract string-art web, with no devotional
  figure, script or drug imagery.
- `three` loads in a lazy `scene-engine` chunk after the first screen (SC-011). A frame-time
  governor turns the scenes still when frames stay expensive (006: no fewer characters); the loop
  stops when no stage is visible or the tab is hidden; a lost context recovers on restore; no WebGL
  leaves the calendar unchanged (FR-024 to FR-026).
- Scenes are decorative: `aria-hidden`, no pointer events, all information stays in the bars, dots
  and labels. Tests wait for `data-scenes-ready="true"` on the overlay root (FR-029).
- The festival card opens, at every width, with a 220 px `card-stage` (`STAGE_HEIGHT` in `src/features/festival/CardStage.tsx`) that draws the festival's living
  stage with its whole cast through a second, warm engine; no-WebGL keeps the sunset gradient.

Details: [Scene Overlay](050-scene-overlay.md); test hooks: [UI Contract](030-ui-contract.md).

## Screenshot reference

`npm run screenshots` writes the reference set to `test-results/screenshots/`
(`<name>-desktop.png` at 1280×800, `<name>-desktop-1920.png` at 1920×1080, `<name>-phone.png` at
375×812). The images that show the design best:

| Capture | Shows |
|---|---|
| `02-filled-calendar` | header, mandala, month label, wristband bars, scenes |
| `07-festival-card` | panel surface and the card stage |
| `24-scenes-june`, `25-scenes-crossing-week` | several stages, a festival crossing a week |
| `26-scene-dancefloor`, `26-scene-<key>` (seven keys, desktop) | one stage of each scene |
| `33-page-loader` | the festive page loader, sun mid-rise (desktop only) |
| `27-scenes-no-webgl` | the calendar without WebGL |
| `30-toast-undo` | the dusk toast and the undo icon |
| `22-filled-calendar`, `22b-festival-card` | the 1920×1080 layout |

Compare them with `mockup-1280.png` and `mockup-1920.png`; the review list is in
[003 quickstart.md](../../../../specs/003-golden-hour-design/quickstart.md). Procedure:
[Tests et captures](../dev-guide/003-testing.md).
