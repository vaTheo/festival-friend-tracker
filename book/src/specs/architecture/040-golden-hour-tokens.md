# Golden Hour Tokens

Feature 003 (Direction C, "Golden Hour") gives the app one light palette. Every colour, font,
radius, shadow and duration comes from the tokens of `src/index.css` and their TypeScript mirror
`src/domain/golden-hour.ts` (constitution V). No colour literal is allowed in `src/features/` or
`src/App.tsx`. Decisions and values: `specs/003-golden-hour-design/research.md` R1, R2, R12 and R19;
constants: `data-model.md` "Golden hour palette".

## Where the values live

| Place | Holds | Read by |
|---|---|---|
| `src/index.css` `:root` | shadcn names (`--background`, `--primary`, …) and named tokens (`--sand`, `--ink`, `--dusk`, `--tangerine`, `--sun`, `--coral`, `--magenta`, `--blush`, `--terracotta`, `--terracotta-deep`, `--lagoon`, `--mango`, `--berry`), uppercase hex | every component through Tailwind classes |
| `src/index.css` `@theme inline` | `--color-<name>`, `--shadow-glow`, `--shadow-glow-strong`, `--ease-spring`, `--radius-bar`, `--radius-card`, `--font-sans`, `--font-display` | Tailwind: `bg-dusk`, `text-magenta`, `shadow-glow`, `ease-spring`, `rounded-bar`, `rounded-card`, `font-display` |
| `src/domain/golden-hour.ts` | the same hex as constants, `CSS_TOKENS` (token → constant), and the canvas-only palettes (skies, water, outfits, skin, hair, pants) | bar gradients (inline styles) and scenes (WebGL), which cannot read CSS variables cheaply |
| `src/domain/contrast.ts` | `luminance`, `contrast`, `pickText` | bar text colour, contrast tests |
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
`--dur-fast`, `--dur-rise`, `--dur-pulse`, `--dur-mandala: 120s`.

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

## Header mandala

`src/features/shell/Mandala.tsx` draws two abstract string-art webs (24 lines skip 9 and 12 lines
skip 4, built once at module level), stroked with `stroke-sun`, `stroke-tangerine` and
`stroke-magenta`. The large one (260 px, opacity .42, `data-testid="header-mandala"`) turns once per
`--dur-mandala`; the small one (180 px, opacity .25, no test id) turns in reverse in
`calc(var(--dur-mandala) * 0.75)` (90 s). Both reuse Tailwind's built-in `spin` keyframe through
`animate-[spin_…]` utilities, so `index.css` has no `mandala` keyframe; the reduced-motion block
stops them. Both are `aria-hidden`, place themselves absolutely and hide below 700 px: the parent
header must be `relative overflow-hidden`.

## Generated components

Feature 003 edits `src/components/ui/` only where the tokens cannot reach (T030): Sheet, Dialog and
Popover use `rounded-card` and `shadow-glow` (the Sheet rounds only the edge facing the page);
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

Fonts arrive after the first layout and can change line heights. The calendar refits its rows
when the weekday header resizes, from the last scrolled position, so the top week stays aligned.

## Motion and print

- One `@media (prefers-reduced-motion: reduce)` block: the `--dur-*` tokens become `0.01ms` and every
  animation and transition is cut to `0.01ms` with a single iteration. Playwright runs with reduced
  motion by default, so Sheet and Dialog animations finish at once in e2e.
- `@media print` hides `scene-overlay`, `header-mandala` and `card-stage`.

## Guard tests

- `tests/unit/tokens.test.ts`: reads `@/index.css?raw`, checks every `CSS_TOKENS` entry against the
  `:root` block, the absence of a `.dark {` block and the radius and mandala tokens. Vitest blanks
  CSS by default, so `vite.config.ts` lists `src/index.css?raw` in `test.css.include`.
- `tests/unit/no-color-literals.test.ts`: scans `src/features/**/*.{ts,tsx}` and `src/App.tsx` for
  `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb(`, `rgba(`, `hsl(`, `hsla(` and reports file and line. A
  temporary allow-list holds the two FullCalendar event colours of `RollingCalendar.tsx` until T027.
- `tests/unit/contrast.test.ts`: the allowed pairs and the bans above, and scene outfits kept away
  from person colours.
- `tests/unit/bar-colors.test.ts`: `BAR_PAIRS` equals the data-model table, text equals `pickText`,
  stops are tokens (never terracotta nor a person colour), pair `fnv1a(id) % 10`, fixtures spread.
- `tests/unit/festival-bar.test.tsx`: `data-bar-*` attributes, inline gradient, name colour, sand
  ring on dots, "+N" unchanged.
- `tests/e2e/f3-offline.spec.ts`: both fonts declared and loaded, every request same-origin.
- `tests/e2e/f3-identity.spec.ts`: the visible identity (dusk header, Shrikhand, mandala, sun today
  chip, bar colours, dot ring, weekend tint and labels, opaque sticky header and popover, magenta
  focus, labels unchanged, no horizontal scroll at 375 px) on desktop, phone and 1920×1080.
