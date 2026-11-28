# Design System

Feature 003 ("Golden Hour", Direction C) gives the app its look: a warm sunset palette, two
bundled fonts, wristband bars, short micro-animations and small 3D festival scenes behind the
calendar on desktop. This page is the overview; the detail pages are
[Golden Hour Tokens](040-golden-hour-tokens.md) (every value, rule and guard test) and
[Scene Overlay](050-scene-overlay.md) (how the scenes are wired). The decisions are recorded in
[ADR-0005](700-adr/ADR-0005-golden-hour-design-tokens.md) (tokens) and
[ADR-0006](700-adr/ADR-0006-webgl-scene-overlay.md) (WebGL overlay).

Visual target: `specs/003-golden-hour-design/reference/mockup-golden-hour.html` with its captures
`mockup-1280.png` and `mockup-1920.png`. Product rules: [003 spec.md](../../../../specs/003-golden-hour-design/spec.md);
values and the mock-up port map: [research.md](../../../../specs/003-golden-hour-design/research.md) R19.

## Tokens

- One light palette whatever the system theme (no dark variant). Named colours: sand, ink, dusk,
  tangerine, sun, coral, magenta, blush, terracotta (and terracotta deep), lagoon, mango, berry.
- They live in `src/index.css` (`:root` and `@theme inline`, mapped onto the shadcn names:
  background sand, foreground ink, primary tangerine with ink text, ring magenta) and are mirrored
  in `src/domain/golden-hour.ts` for the code that cannot read CSS variables (bar gradients,
  WebGL). `tests/unit/tokens.test.ts` keeps both in step.
- No colour literal in `src/features/` or `src/App.tsx` (`tests/unit/no-color-literals.test.ts`,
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
  mandala (`src/features/shell/Mandala.tsx`, decorative, hidden below 700 px), "Ajouter un festival"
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
- Attendee dots keep the exact person colour inside a 2 px sand ring. Person colours appear only on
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
- `@media print` hides the scenes, the mandala and the card stage.

## Scenes

- Desktop only (≥ 768 px, `SCENES_QUERY`): one WebGL canvas behind the scroller draws, through
  per-stage viewport and scissor, a small scene behind the day cells of each visible festival row.
  Below 768 px the overlay root stays with `data-scene-state="off"` and the engine chunk is never
  requested.
- Three kinds, picked from the festival alone: `river` for camping festivals, `dancefloor` for
  psytrance-style music, otherwise a roll seeded on the festival id among the three (`sceneKind`
  in `src/domain/scene-spec.ts`); every row and the card stage of a festival share it.
  Sky, crowd, props and rare gags are seeded from the festival id and row, so a scene looks the same
  on every load. Characters wearing a person's colour are that festival's attendees; the others wear
  scene outfits.
- Imagery stays respectful (FR-020): the mandala is an abstract string-art web, with no devotional
  figure, script or drug imagery.
- `three` loads in a lazy `scene-engine` chunk after the first screen (SC-011). A frame-time
  governor lowers detail (fewer characters, 20 fps, then still) when frames stay expensive; the loop
  stops when no stage is visible or the tab is hidden; a lost context recovers on restore; no WebGL
  leaves the calendar unchanged (FR-024 to FR-026).
- Scenes are decorative: `aria-hidden`, no pointer events, all information stays in the bars, dots
  and labels. Tests wait for `data-scenes-ready="true"` on the overlay root (FR-029).
- On desktop the festival card opens with a 160 px `card-stage` that draws the festival's larger
  scene with a second, short-lived engine; phone and no-WebGL keep the sunset gradient.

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
| `26-scene-dancefloor`, `26b-scene-circus`, `26c-scene-river` | one stage of each kind |
| `27-scenes-no-webgl` | the calendar without WebGL |
| `30-toast-undo` | the dusk toast and the undo icon |
| `22-filled-calendar`, `22b-festival-card` | the 1920×1080 layout |

Compare them with `mockup-1280.png` and `mockup-1920.png`; the review list is in
[003 quickstart.md](../../../../specs/003-golden-hour-design/quickstart.md). Procedure:
[Tests et captures](../dev-guide/003-testing.md).
