# ADR-0005 — Golden Hour Design Tokens

Status: Accepted (supersedes the "Keep styling neutral until the design feature"
consequence of [ADR-0003](ADR-0003-shadcn-ui.md))

## Context

Feature 001 shipped a neutral shadcn/ui look on purpose: the visual design was a later
feature. Feature 003 is that feature; the owner chose Direction C, "Golden Hour
Dancefloor" (warm sand, plum ink, sunset accents, playful display type). Three constraints
shape how the look is stored:

- Colour carries information: a person's colour must keep meaning "this person"
  (constitution V).
- Every text must stay AA readable (SC-002), including on gradient bars.
- Two consumers cannot read CSS variables cheaply: festival bars paint an inline
  gradient picked per festival, and the WebGL scenes ([ADR-0006](ADR-0006-webgl-scene-overlay.md))
  need plain colour values in shaders and materials.

## Decision

- **Tokens on the shadcn names.** `src/index.css` `:root` maps the palette onto the
  existing shadcn tokens, so generated components follow without edits: `--background`
  sand `#FFF1DC`, `--foreground` ink `#2B0F2E`, `--card`/`--popover` white, `--primary`
  tangerine with ink text, `--secondary` blush, `--accent` sun, `--muted` / `--muted-foreground`,
  `--destructive` `#B3261E`, `--border`/`--input` ink at 10 %, `--ring` magenta. Named tokens
  (`--sand`, `--ink`, `--dusk`, `--tangerine`, `--sun`, `--coral`, `--magenta`, `--blush`,
  `--terracotta`, `--terracotta-deep`, `--lagoon`, `--mango`, `--berry`) plus radii, shadows,
  easing and durations are exposed to Tailwind through `@theme inline` (`bg-dusk`,
  `rounded-card`, `shadow-glow`, `font-display`, …). One light palette: the `.dark` block is gone.
- **Token source (constitution 2.0.1).** The token set is `src/index.css` **and** its
  TypeScript mirror `src/domain/golden-hour.ts` (uppercase hex constants and `CSS_TOKENS`,
  token → constant). `tests/unit/tokens.test.ts` reads `@/index.css?raw` and fails when the
  two drift or a `.dark` block comes back.
- **Canvas-only palettes are named constants**, without a CSS token: scene skies
  (`SCENE_SKIES` per scene since feature 014, `STAGE_SKIES` per kind in feature 006, the former `SKY_DANCEFLOOR`, `SKY_CIRCUS`, `SKY_RIVER`), water, sun disc, outfits, skin, hair and pants
  all live in `src/domain/golden-hour.ts`.
- **No colour literal in UI code.** `tests/unit/no-color-literals.test.ts` scans
  `src/features/**` and `src/App.tsx` and fails on any `#rgb`, `#rrggbb(aa)`, `rgb(`, `rgba(`
  or `hsl(`. The only colour that reaches UI code from outside the tokens is a `Person.color`
  passed through as data, which involves no literal.
  *Update:* the scan now also covers `src/lib/` and `src/components/` (outside the generated
  `src/components/ui/`); see `tests/unit/no-color-literals.test.ts`.
- **Fonts bundled with `@fontsource`.** `@fontsource/shrikhand` (display: title, month label,
  card header, empty states) and `@fontsource-variable/bricolage-grotesque` (body, `opsz` axis),
  latin only, `font-display: swap`. Bricolage ships no latin-only stylesheet, so `src/index.css`
  declares its `@font-face` on the latin woff2 file itself. Vite emits both as same-origin
  assets: no network call (FR-028).
- **Wristband bars: `BAR_PAIRS` and the text rule.** `src/domain/bar-colors.ts` holds ten
  gradient pairs built from the named constants, eight light pairs (sun, tangerine, coral,
  blush, mango) with ink text and two dark pairs (magenta → berry, berry → terracotta deep) with
  white text. `barColors(festivalId)` picks `fnv1a(id) % 10`, so a festival keeps its look
  everywhere (SC-006). The text colour is fixed per pair, and `tests/unit/bar-colors.test.ts`
  pins it to `pickText` (`src/domain/contrast.ts`): the text must reach 4.5:1 on **every** stop.
- **Terracotta ban.** Terracotta `#C8553D` is decoration only: never a bar stop, never a
  text background, never text on sand (white 4.35:1, ink 3.98:1, on sand 3.91:1). Weekend
  labels and the dark bar stop use terracotta deep `#A94430`. Tangerine is a fill only (as
  text it fails AA), so links are ink with a tangerine underline. All banned pairs are listed
  in `tests/unit/contrast.test.ts`.
- **FullCalendar through its classic palette variables.** FullCalendar 7 hashes its class
  names, so the calendar is styled only through its class and content hooks and its documented
  `--fc-classic-*` variables, overridden on `[data-testid="calendar"]` in `src/index.css`
  (background sand, ink 10 % borders, transparent today, tangerine 20 % highlight, ink and muted
  ink text, `--fc-classic-primary` magenta with sand foreground for focus outlines). Never a
  `.fc-*` selector. The theme CSS is unlayered, so hook classes that fight it carry Tailwind's
  `!` suffix.
- **Person colours only where they stand for a person.** Attendee dots show the dot colour
  (`Person.color`, white while topless, [ADR-0011](ADR-0011-shirt-colour-is-dot-colour.md)); the only other place a person colour appears is the scene character of an
  attendee. Bar pairs and decorative outfits come from separate palettes, and every
  `SCENE_OUTFITS` entry stays at least 60 RGB apart from every person colour (FR-019, `tests/unit/contrast.test.ts`).
- **Generated components edited only where tokens cannot reach.** The edits to
  `src/components/ui/` (T030, T068, T031):

  | File | Edit | Why |
  |------|------|-----|
  | `sheet.tsx` | `shadow-glow`, `rounded-*-card` on the edge facing the page; overlay `bg-dusk/25` | the generated shadow, square edge and black scrim do not come from tokens (black turned the sand grey) |
  | `dialog.tsx` | `rounded-card` + `shadow-glow` on the content, `rounded-b-card` footer; overlay `bg-dusk/25` | same as sheet; the footer must follow the card corner |
  | `popover.tsx` | `rounded-card` + `shadow-glow` | the generated `rounded-lg shadow-md ring-1` is hard-coded |
  | `button.tsx` | one 2 px magenta focus ring with sand offset on every variant (destructive included); `link` variant in ink with a tangerine underline; `hover-lift` (fine pointers only) and `press-scale` replace `active:translate-y-px` | visible focus everywhere; tangerine text fails AA; two press effects would stack |
  | `sonner.tsx` | dusk surface and sand text through `--normal-*`, `--radius-card`, inline `--shadow-toast`; `toastOptions.classNames` for the readable description, the sun action button and `animate-toast-rise` | Sonner's CSS sits outside Tailwind layers; an `!important` shadow would beat the rise keyframe, and an `!important` animation would beat Sonner's swipe-out |

## Consequences

- Restyling the palette is a change in two files kept honest by a test, and every
  generated component follows the shadcn mapping.
- Bars and scenes read the same values as the CSS without parsing styles at run time.
- A new colour in a feature is rejected by a unit test; it must become a token or a named
  constant first, and pass the contrast tests if it carries text.
- Upgrading FullCalendar can only break the documented variables and hooks, not hashed
  selectors.
- Regenerating a component with the shadcn CLI drops the edits above: reapply them from this
  table.

## Alternatives considered

- A parallel token set with per-component classes: twice the work, generated components
  would stay grey.
- One CSS token per outfit and sky stop (about 50 tokens nobody styles with) and reading
  them with `getComputedStyle`: noise in the CSS and a style read on the scene path.
- Computing the bar text colour at render: drifts silently when a pair changes; the fixed
  table plus the `pickText` test catches it.
- Global CSS on FullCalendar classes: breaks on every update because the names are hashed.
- Google Fonts: a network call, forbidden by constitution I.
- A dark variant: out of scope (spec assumption).

Details: [research.md R1–R4, R19](../../../../../specs/003-golden-hour-design/research.md),
[data-model.md "Golden hour palette" and "BarColors"](../../../../../specs/003-golden-hour-design/data-model.md),
the [Golden Hour tokens page](../040-golden-hour-tokens.md), constitution principle V.
