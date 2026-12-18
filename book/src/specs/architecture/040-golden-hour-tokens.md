# Golden Hour Tokens

Feature 003 (Direction C, "Golden Hour") gives the app one light palette. Every colour, font,
radius, shadow and duration comes from the tokens of `src/index.css` and their TypeScript mirror
`src/domain/golden-hour.ts` (constitution V). No colour literal is allowed in `src/features/`, `src/App.tsx`,
`src/lib/` or `src/components/` (outside the generated `ui/`). Decisions and values: `specs/003-golden-hour-design/research.md` R1, R2, R12 and R19;
constants: `data-model.md` "Golden hour palette".

## Where the values live

| Place | Holds | Read by |
|---|---|---|
| `src/index.css` `:root` | shadcn names (`--background`, `--primary`, …) and named tokens (`--sand`, `--ink`, `--dusk`, `--tangerine`, `--sun`, `--coral`, `--magenta`, `--blush`, `--terracotta`, `--terracotta-deep`, `--lagoon`, `--mango`, `--berry`, `--olive`, `--olive-deep`), uppercase hex | every component through Tailwind classes |
| `src/index.css` `@theme inline` | `--color-<name>` (including `--color-sand`, `--color-ink`, `--color-muted-ink`), `--shadow-glow`, `--shadow-glow-strong`, `--shadow-bar`, `--ease-spring`, `--radius-bar`, `--radius-card`, `--font-sans`, `--font-display` | Tailwind: `bg-dusk`, `ring-sand`, `text-magenta`, `shadow-glow`, `shadow-bar`, `ease-spring`, `rounded-bar`, `rounded-card`, `font-display` |
| `src/index.css` `[data-testid="calendar"]` | FullCalendar classic palette overrides (`--fc-classic-*`), see "Calendar surface" | FullCalendar's classic theme CSS |
| `src/domain/golden-hour.ts` | the same hex as constants, `CSS_TOKENS` (token → constant), and the canvas-only palettes (skies, water, outfits, skin, hair, pants) | bar gradients (inline styles) and scenes (WebGL), which cannot read CSS variables cheaply |
| `src/domain/contrast.ts` | `luminance`, `contrast`, `pickText`, `rgbOf` | bar text colour, scene textures' hex bytes, contrast tests |
| `src/domain/bar-colors.ts` | `BAR_PAIRS` (10 wristband gradient pairs built from the named constants, never terracotta nor a person colour) and `barColors(festivalId)` (pair `fnv1a(id) % 10`) | `FestivalBar` inline gradient and `data-bar-*` attributes |

The shadcn mapping: `--background` sand, `--foreground` ink, `--card`/`--popover` white,
`--primary` tangerine with ink text, `--secondary` blush, `--muted` `#FBE3C4`,
`--muted-foreground` `#7A4A6E`, `--accent` sun, `--destructive` `#B3261E`,
`--border`/`--input` ink at 10 % (`#2B0F2E1A`), `--ring` magenta. Generated shadcn components
(Button, Sheet, Dialog, Popover, Checkbox, Input, Sonner) follow the mapping; the few class edits
the tokens cannot do are listed under "Generated components" below.

Composite tokens are built with `color-mix()` on the colour tokens: `--sunset-gradient` (the strip
under the header), `--glow`, `--glow-strong`, `--shadow-bar`, `--shadow-toast`. Radii:
`--radius: 0.875rem`, `--radius-bar: 14px`, `--radius-card: 24px`. Motion: `--ease-spring`,
`--dur-fast` 180ms, `--dur-rise` 450ms, `--dur-pulse` 500ms, `--dur-glow` 700ms (sun rays, toast
rise, undo icon spin), `--dur-sweep` 400ms (bar hover sweep), `--dur-mandala: 120s`.

### Micro-animations (003 R14, T065)

- `@theme inline` declares `--animate-sunrise` (clip-path disc from the bar's start edge,
  `--dur-rise`, spring), `--animate-sun-ray` (one ray: shoots outward and fades, `--dur-glow`; each
  ray span sets its own `--ray-angle` inline), `--animate-toast-rise` and `--animate-spin-once`
  (`--dur-glow`, spring), so Tailwind builds the `animate-*` classes.
- `animate-dot-pulse` is an `@utility`: a sun ring on `::after` (scale 1 → 2.8, fading, `--dur-pulse`),
  so the dot keeps its size; it sets `position: relative` on the dot. The dot row clips its
  overflow, so the component must widen the clip margin while a dot pulses or the ring is hidden.
- `hover-sweep` (bar gradient `background-position` 0 → 100 %, `--dur-sweep`) and `hover-lift`
  (2 px up + `--glow-strong`, `--dur-fast`, spring) apply only under
  `@media (hover: hover) and (pointer: fine)`: on touch a tap would leave them stuck on.
  `press-scale` (`scale: 0.97` on `:active`) applies to every pointer.
- Fill modes leave nothing behind: `backwards` for sunrise, toast rise and spin once (no stray
  clip-path that would cut the bar's glow, no rotation), `both` for the rays, which end invisible.
- No delays (the mock-up staggers rays and the icon spin): each animation stays within the
  contract's ≤ 700 ms and reduced motion needs no extra rule.
- Toast rise and spin once animate the individual `translate` / `rotate` properties, never
  `transform`: Sonner owns the toast's `transform` (stacking, swipe). Likewise `press-scale` and
  `hover-lift` use `scale` / `translate`, which tests measure through the element's box.

## Rules of use

- Text pairs must reach 4.5:1. Allowed: ink on sand, tangerine, sun or white; muted ink on sand and
  on muted; destructive on sand; sand on dusk; white on magenta; terracotta deep on sand (weekend
  labels).
- Banned (unit-tested so the ban stays justified): white on tangerine, white or ink on terracotta,
  terracotta text on sand, tangerine text on sand or white. Tangerine and terracotta are fills or
  decoration only. Links are ink with a tangerine underline (`FestivalCard` external links and the
  shadcn `link` button variant).
- There is no dark palette: the `.dark` block is gone. `@custom-variant dark` stays so the `dark:`
  classes of generated components compile; they never apply.

## Wristband bars

Each pair in `BAR_PAIRS` stores its text colour (ink for pairs 0 to 7, white for 8 and 9) instead of
calling `pickText` at render time; `tests/unit/bar-colors.test.ts` checks that it always equals
`pickText([from, to])`, so the table and the rule cannot drift apart.

`--shadow-bar` and `--radius-bar` keep the same name in `:root` and in `@theme inline`
(`--shadow-bar: var(--shadow-bar)`): Tailwind inlines the `var()` into the utility, which then reads
the `:root` value. The pattern is the one T015 set for `--ease-spring` and `--radius-*`.

## App shell and month label

`src/features/shell/CalendarApp.tsx`: the header is `bg-dusk` with sand text; the sunset gradient is its own `aria-hidden`
6 px strip at the bottom edge, so the header's computed background stays dusk. The mandala sits in
an `aria-hidden` absolute `-z-10` layer clipped by the header (`relative isolate overflow-hidden`).
"Ajouter un festival" is a 38 px pill with the sun → tangerine → coral gradient, ink text and
`shadow-glow`; the header's action group centres its buttons vertically. The storage error banner is
blush with ink text and a terracotta deep border.

`MonthLabel.tsx` renders the label in Shrikhand (30 px, 22 px on phone), stretched 125 % vertically
as in the mock-up, at a fixed height (`h-14`, `h-11` on phone) so a font swap cannot move the grid.
The month word is a magenta → **terracotta deep** gradient, not magenta → tangerine as in the
mock-up: tangerine on sand is about 2.6:1, below AA even for large text (SC-002). Its text content
stays the plain label (test id contract).

## Calendar surface

FullCalendar hashes its class names, so the look goes through its theme variables and class hooks
(research R4); every hook is module-level or memoised (ADR-0004).

- `src/index.css` overrides the classic palette on `[data-testid="calendar"]`:
  `--fc-classic-background` sand, `--fc-classic-border` ink 10 %, `--fc-classic-today` transparent
  (no yellow today), `--fc-classic-highlight` tangerine 20 % (selection), foreground and muted
  foreground, and `--fc-classic-primary` magenta (`var(--ring)`) with sand foreground: the theme
  uses primary for the outline of focused or selected bars, "+N" and nav links, cyan by default.
- The theme CSS is **unlayered**, so it beats Tailwind's layered utilities. Classes that fight it
  carry Tailwind's `!` suffix: the event harness (`rounded-bar! p-0! border-0! bg-transparent!`),
  the cell backgrounds of `dayCellClass`, the weekday type scale in `dayHeaderInnerClass` (the theme
  sizes the inner element) and the popover surface.
- `dayCellClass`: sand cells (`bg-background!`), `blush/20` on weekend days that no festival
  covers, `scene-cell bg-transparent!` on covered days (every width since 006 T129,
  research R8) so the scene shows through, and still `range-start` for the phone two-tap start, checked
  first. Covered days come from `coveredDays` in `src/domain/stage-layout.ts`; the callback is
  memoised on the range start, and the covered days (memoised on the festivals); no flag gates the scenes any more (006 T129).
- `dayCellTopContent` renders the day chip (`info.text`, so the month start keeps "1 juillet" /
  "1 juil."); `dayCellTopClass` puts it top-left as in the mock-up. Inside a `scene-cell` the chip
  is a sand pill (`bg-background/90`, `0 1px 4px` dusk 20 %, Tailwind's `in-[.scene-cell]:` variant)
  so the number stays readable on the sky (R19). Today is a sun disc with a
  tangerine ring and glow (`data-today`).
- `dayHeaderClass`: opaque `bg-background` (sticky row), terracotta deep on weekends.
- `moreLinkClass` is a white "+N" chip; `popoverClass` a solid card surface with `rounded-card` and
  `shadow-glow`.
- Bars: `eventColor="transparent"`; `FestivalBar` paints the gradient inline (see "Wristband bars").
  Person dots (`FestivalBar` and `PersonDot`) show `dotColour(person)` inside a sand ring (`BARE_DOT = WHITE` while topless; `DOT_EDGE = INK` border when `needsDotEdge`).

## Scene sky

The WebGL canvas cannot read CSS variables, so the sky shader (`engine/shaders.ts`) takes its
colours from `src/domain/golden-hour.ts`:

- gradient, sun halo and dunes from the scene's sky, `SCENE_SKIES[scene]` (feature 014, one per
  scene, declared in the scenario's `background.sky`; `PORTRAIT_SKY` for the picker's portrait)
  mixed toward the bar colours;
- the retro sun disc from `SUN_DISC_LOW` → `SUN_DISC_HIGH` and its inner glow from `SUN_GLOW`, read
  as **linear** values (`LinearSRGBColorSpace`), as the mock-up writes them as raw shader `vec3`;
  that keeps the disc's light, washed-out look;
- the rounded window (16 px radius, 4 px inset from the stage box, CSS pixels), constants local to
  `shaders.ts`.

Scene greens (T089): `OLIVE` `#8A9A3B` and `OLIVE_DEEP` `#6B7A2E` (`--olive`, `--olive-deep`,
`bg-olive` if the UI ever needs it) replace the lime, mint and hair-colour stand-ins of the river
scene. The meadow is `OLIVE` at 0.55 opacity over the sand ground, bushes pick one of the two
shades, tree crowns pick from olive, olive deep, olive and mango (an occasional warm crown, the
mock-up's autumn trees). Both lean yellow (hue about 67°) so the toon shading never turns them grey
or muddy beside the magenta sky and the turquoise water.

Other canvas-only palettes in `golden-hour.ts` (006), all constants because the shaders and
materials cannot read CSS: `FLOWER_COLOURS` and `FLOWER_STEM`, `ANIMAL_COLOURS` per `AnimalKind` with
the small animal parts (`BEAK`, `EYE`, `DOG_EAR`, `OWL_BELLY`, `FROG_MOUTH`, `BUTTERFLY_SPOT`,
`PARROT`, `DOG_CREAM`), `HEART` and `HEART_DARK` (comic marks), and the scene decor shades (`WOOD`,
`STONES`, `ALLEY`, `BUNTING_B`, `SPIN_BLOCK`, `SMOKE`, `SPIN_TRAIL`). `SCENE_DECOR_COLORS` lists the
decor shades that `tests/unit/scene-colors.test.ts` keeps at least 60 RGB away from every person colour, and `SCENE_CLEAR` (the transparent canvas clear colour, never visible) is outside that list, so Noir can be a person colour (feature 009, 20 colours; `EYE` moved to `#28162C`). Chartreuse `#7FFF00`, added after 009 as the 21st colour, passes as is: its nearest constant is the lime item and outfit colour `#A7E22E`, 67.5 away.
`OUTFIT_ITEM_COLOURS` (feature 007) holds the fixed colours of the 18 outfit items, painted per vertex so every wearer shares one geometry; each is kept at least 60 RGB away from every person colour by `tests/unit/scene-colors.test.ts`, so an item never reads as a person. A person's shirt colour is a person colour, or "Torse nu" (constitution V, 3.2.0).
The scenarios import them and hold no colour literal (`no-color-literals`).

## Header mandala

`src/components/Mandala.tsx` draws two abstract string-art webs (24 lines skip 9 and 12 lines
skip 4, built once at module level), stroked with `stroke-sun`, `stroke-tangerine` and
`stroke-magenta`. The large one (260 px, opacity .42, `data-testid="header-mandala"`) turns once per
`--dur-mandala`; the small one (180 px, opacity .25, no test id) turns in reverse in
`calc(var(--dur-mandala) * 0.75)` (90 s). Both reuse Tailwind's built-in `spin` keyframe through
`animate-[spin_…]` utilities, so `index.css` has no `mandala` keyframe; the reduced-motion block
stops them. Both are `aria-hidden`, place themselves absolutely and hide below 700 px: the parent
header must be `relative overflow-hidden`.

## Generated components

Feature 003 edits `src/components/ui/` only where the tokens cannot reach (T030): Sheet, Dialog and
Popover use `rounded-card` and `shadow-glow` (the Sheet rounds only the edge facing the page), and
the Sheet and Dialog overlays are a dusk scrim (`bg-dusk/25`) instead of `bg-black/10`, which turned
the sand grey (T031);
Button has a 2 px magenta focus ring with a sand offset on every variant; Sonner reads dusk and sand
through its `--normal-*` variables, and its shadow, action button and description colour go through
`toastOptions.classNames` with Tailwind's `!` suffix, because Sonner injects its CSS outside
Tailwind's layers. The side panel title (`SheetTitle`) uses `font-display`, so form titles such as
"Ajouter un festival" are in Shrikhand too.

## Fonts

Shrikhand (display: title, month label, card title) and Bricolage Grotesque (body, `opsz` axis),
latin files only, bundled by Vite: no request leaves the origin (FR-028). Shrikhand comes from
`@fontsource/shrikhand/latin-400.css`. The Bricolage variable package has no latin-only stylesheet,
so `src/index.css` declares one `@font-face` on its latin opsz `woff2` (weights 200 to 800,
`font-display: swap`). Shrikhand has one weight: never pair `font-display` with a bold class
(the browser would fake the bold).

`index.html` preloads the Bricolage `woff2` (`<link rel="preload" as="font" crossorigin>`, same
`node_modules` path, which Vite rewrites to the hashed asset that the `@font-face` uses). The body
font then arrives with the HTML, not after the first render, which saves the relayout of the whole
calendar on font swap: ~35 ms of "load to first bar" with 50 festivals (T061, SC-011).

Fonts arrive after the first layout and can change line heights. The calendar refits its rows
when the weekday header resizes, from the last scrolled position, so the top week stays aligned.

## Motion and print

- One `@media (prefers-reduced-motion: reduce)` block: the `--dur-*` tokens become `0.01ms`, every
  animation is cut to `0.01ms` with a single iteration, and every transition to **`0s`**. The
  animation override targets `[class*='animate-']` and its `::after` (the dot pulse ring) only (every CSS animation here is an
  `animate-*` class: tw-animate, the mandala): declaring `animation-*` on `*` made Chrome set up
  animation style for all ~8,700 nodes, +55 ms of style recalc at load with 50 festivals (T061,
  SC-011). Transitions stay on `*` (cheap). Not
  `0.01ms`: `transition-property` defaults to `all`, so a non-zero duration on `*` starts a
  transition on every style change of every element; under Playwright's fixed clock those never
  finished and left the calendar rows at a stale height (`f2-fullpage.spec.ts`). Playwright runs
  with reduced motion by default, so Sheet and Dialog animations finish at once in e2e.
- `@media print` hides `scene-overlay`, `header-mandala` and `card-stage`.

## Guard tests

- `tests/unit/tokens.test.ts`: reads `@/index.css?raw`, checks every `CSS_TOKENS` entry against the
  `:root` block, the absence of a `.dark {` block, the radius and mandala tokens and the two olive
  scene greens. Vitest blanks
  CSS by default, so `vite.config.ts` lists `src/index.css?raw` in `test.css.include`.
- `tests/unit/no-color-literals.test.ts`: scans `src/features/**/*.{ts,tsx}`, `src/App.tsx`, `src/lib/**` and `src/components/**` (not `src/components/ui/**`) for
  `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb(`, `rgba(`, `hsl(`, `hsla(` and reports file and line, with
  no allow-list (the FullCalendar event colours left with T027).
- `tests/unit/contrast.test.ts`: the allowed pairs and the bans above, and scene outfits kept away
  from person colours.
- `tests/unit/bar-colors.test.ts`: `BAR_PAIRS` equals the data-model table, text equals `pickText`,
  stops are tokens (never terracotta nor a person colour), pair `fnv1a(id) % 10`, fixtures spread.
- `tests/unit/festival-bar.test.tsx`: `data-bar-*` attributes, inline gradient, name colour, sand
  ring on dots, "+N" unchanged.
- `tests/e2e/f3-offline.spec.ts`: both fonts declared and loaded, every request from `goto` until
  scenes are ready (engine chunk included on desktop) same-origin.
- `tests/e2e/f3-identity.spec.ts`: the visible identity (dusk header, Shrikhand, mandala, sun today
  chip, bar colours, dot ring, weekend tint and labels, opaque sticky header and popover, magenta
  focus on buttons and on bars, labels unchanged, no horizontal scroll at 375 px) on desktop, phone and 1920×1080.
