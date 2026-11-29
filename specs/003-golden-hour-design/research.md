# Research: Golden Hour Dancefloor design

Inputs: [spec.md](./spec.md), [reference/art-directions.md](./reference/art-directions.md) (Direction C),
[reference/threejs-feasibility.md](./reference/threejs-feasibility.md),
[reference/psytrance-motifs.md](./reference/psytrance-motifs.md) and the throwaway mock-up
[reference/mockup-golden-hour.html](./reference/mockup-golden-hour.html). The owner asked for no
questions, so every open point is decided here with its reason.

## R1. Design tokens and theme

- **Decision**: Replace the grey shadcn tokens in `src/index.css` with the Direction C palette,
  mapped onto the existing shadcn names so every generated component follows without edits:
  `--background` sand `#FFF1DC`, `--foreground` plum ink `#2B0F2E`, `--card`/`--popover` white,
  `--primary` tangerine `#FF6B35` with `--primary-foreground` ink (white on tangerine is 2.84:1,
  banned), `--secondary` blush `#FFB4A2`, `--muted` `#FBE3C4`, `--muted-foreground` `#7A4A6E`,
  `--accent` sun `#FFC93C`, `--destructive` `#B3261E` (coral `#FF5E5B` only as a decoration with
  ink text; red text on sand must reach 4.5:1), `--border`/`--input` `#2B0F2E1A`, `--ring` magenta
  `#B5179E`. New named tokens (the full list, one per `CSS_TOKENS` entry of
  [data-model.md](./data-model.md) "Golden hour palette", written as **uppercase hex**, not oklch, so
  the drift test can match them): `--sand`, `--ink`, `--muted-ink`, `--dusk #3D1A3A`,
  `--tangerine`, `--sun #FFC93C`, `--coral #FF5E5B`, `--magenta #B5179E`, `--blush #FFB4A2`,
  `--terracotta #C8553D` (decoration only), `--terracotta-deep #A94430` (weekend weekday labels,
  dark bar stop), `--lagoon #2EC4B6` (water only), `--mango #FF9F1C`, `--berry #8E1B7A`; plus
  `--sunset-gradient`, `--glow`, `--glow-strong`, radii (`--radius: 0.875rem`, `--radius-bar: 14px`,
  `--radius-card: 24px`), motion (`--ease-spring: cubic-bezier(.34,1.56,.64,1)`, `--dur-fast 180ms`,
  `--dur-rise 450ms`, `--dur-pulse 500ms`, `--dur-glow 700ms` and `--dur-sweep 400ms` (added by T065
  for rays/toast/icon and the hover sweep), `--dur-mandala 120s`). Tailwind 4 only creates utilities
  for `@theme` entries, so `@theme inline` declares `--color-dusk: var(--dusk)` and the same for
  sun, coral, magenta, blush, terracotta, terracotta-deep, lagoon, mango, berry, tangerine; plus
  `--shadow-glow`, `--shadow-glow-strong`, `--ease-spring`, `--radius-bar`, `--radius-card`,
  `--font-display` (classes such as `bg-dusk`, `text-magenta`, `shadow-glow`, `font-display`,
  `rounded-bar` then exist and no arbitrary value is needed). The `.dark` block is deleted (one light
  palette, spec assumption); `@custom-variant dark` may stay (harmless, used by generated
  components). The same hex values live once in TypeScript in `src/domain/golden-hour.ts`
  (bar and scene palettes need them); `tests/unit/tokens.test.ts` imports `@/index.css?raw` (no
  `node:fs`: the app tsconfig has no Node types), walks `CSS_TOKENS` and fails if the two drift, and
  matches a leftover dark block with `/^\.dark\s*\{/m` only.
- **Principle V token source (constitution v2.0.1)**: bar gradients are inline styles and scenes are
  drawn by WebGL; neither can read CSS variables at a cost worth paying. The constitution was
  clarified (PATCH 2.0.1) so the token set is `src/index.css` **plus** its drift-tested mirror
  `src/domain/golden-hour.ts`; canvas-only colours (skies, water, outfits, skin, hair, props) are
  named constants there without a CSS token. `tests/unit/no-color-literals.test.ts` scans
  `src/features/**` and `src/App.tsx` (via `import.meta.glob('/src/features/**/*.{ts,tsx}', { query:
  '?raw', eager: true })`) and fails on `#rgb`/`#rrggbb(aa)` and `rgb(`/`rgba(`/`hsl(` literals; the
  allow-list is a `Person.color` passed through (no literal involved). Alternative rejected: one CSS
  token per outfit and sky stop (about 50 tokens nobody styles with). Recorded in ADR-0005.
- **AA bans** (unit-tested in `tests/unit/contrast.test.ts`): white on tangerine 2.84:1; white on
  terracotta 4.35:1 and ink on terracotta 3.98:1 (terracotta is never a text background); terracotta
  text on sand 3.91:1 (weekend labels use terracotta deep, 5.31:1).
- *Implementation note (T013-T015, T019)*: Vitest replaces every CSS module with an empty string,
  `?raw` included, so `vite.config.ts` sets `test.css.include: [/\/src\/index\.css\?raw$/]` for the
  drift test. `CSS_TOKENS` also lists the shadcn `*-foreground` tokens (all ink) so the drift test
  covers them; `--border`/`--input` (`#2B0F2E1A`, ink at 10 %) have no TypeScript constant. The
  unused shadcn `--sidebar-*` and `--chart-*` tokens were removed. `--sunset-gradient` is the
  mock-up header's 72-100 % band rescaled to 0-100 % (dusk, magenta 43 %, tangerine 75 %, sun) for
  the 6 px strip. `--glow`/`--glow-strong`/`--shadow-bar`/`--shadow-toast` use `color-mix()` on the
  tokens. Tangerine is a fill only: as text it is 2.84:1 on white and below 4.5:1 on sand (both
  added to the banned pairs), so links (`FestivalCard` external links, the shadcn `link` button
  variant) are ink with a tangerine underline.
- **Rationale**: FR-001, FR-008, constitution V (tokens only, no ad hoc colours). Mapping onto
  shadcn names restyles Button, Sheet, Dialog, Popover, Checkbox, Input and Sonner at once.
- **Alternatives considered**: a parallel token set and per-component classes (twice the work,
  generated components would stay grey); a dark variant (out of scope).

## R2. Fonts

- **Decision**: `@fontsource/shrikhand` (display: app title, month label, empty-state words, card
  header title) and `@fontsource-variable/bricolage-grotesque` (body, `opsz` axis), imported in
  `src/index.css`; in `@theme inline`: `--font-sans: 'Bricolage Grotesque Variable', sans-serif`,
  new `--font-display: 'Shrikhand', serif` (creates the `font-display` utility) and
  `--font-heading: var(--font-sans)` kept (shadcn titles stay in the body font; sheet and card titles
  that should be display use `font-display` explicitly). Remove `@fontsource-variable/geist`. Latin
  only: import the packages' latin files (for example `@fontsource/shrikhand/latin-400.css` and the
  Bricolage variable latin file listed in its package), not their `index.css` (French needs only
  latin). `font-display: swap`. Screenshot `shoot()`
  awaits `document.fonts.ready`.
  *Implementation note (T017, T019)*: `@fontsource-variable/bricolage-grotesque` ships no latin-only
  stylesheet (each CSS file bundles vietnamese, latin-ext and latin), so `src/index.css` declares one
  `@font-face` itself on `files/bricolage-grotesque-latin-opsz-normal.woff2` (opsz axis, weights
  200-800, `swap`); Vite emits it as a hashed same-origin asset. Chromium loads a face only when
  rendered text uses it, so the header title already uses `font-display` in this wave (T025 finishes
  the header) and `f3-offline` can check that Shrikhand is declared and loaded. The web fonts land
  after the first layout and change the weekday header height, so `RollingCalendar` also observes
  that header (border box) and refits the rows from the last scrolled position (see 002 R1).
- **Rationale**: FR-002, FR-028 (no network: files are bundled by Vite). SC-011: swap keeps first
  paint at system-font speed.
- **Alternatives considered**: Google Fonts link (network call, forbidden); system fonts (loses the
  chosen identity).

## R3. Bar colours ("wristbands")

- **Decision**: Pure `barColors(festivalId)` in `src/domain/bar-colors.ts`: pair index
  `fnv1a(id) % 10` into the fixed `BAR_PAIRS` list written out in
  [data-model.md](./data-model.md) "BarColors": 8 light pairs from {sun, tangerine, coral, blush,
  mango} with ink text (worst stop: coral, 5.79:1) and 2 dark pairs, magenta→berry and
  berry→terracotta deep, with white text (worst stop: magenta, 5.86:1). Terracotta `#C8553D` is
  **not** a bar stop (white 4.35:1, ink 3.98:1). The text colour is still computed
  (`pickText(stops)` in `src/domain/contrast.ts`: ink if ink reaches 4.5:1 on every stop, else
  white if white does, else `null`) and a unit test asserts it is never `null` and matches the
  table for every pair. The mock-up's Ozora bar (magenta→terracotta, white text) is not reused.
  Gradient `linear-gradient(100deg, a, b 50%, a)` at `background-size: 200%` so hover can slide it.
  The bar keeps its current 2-line layout and height (name line + dot line, ~28 px), unlike the
  single-line mock-up bars.
- **Rationale**: FR-005, FR-006, SC-002 (checked at each stop, i.e. along the whole bar), Direction
  C "contrast picked against the worst stop". Bar hues never come from the person palette
  (constitution V).
- **Alternatives considered**: hand-picked text colour per pair (drifts when pairs change); one
  colour per bar (loses the wristband look); the 10 light combinations only (no dark wristband for
  variety).

## R4. Styling FullCalendar without its class names

- **Decision**: FullCalendar 7 hashes its class names, so all calendar styling goes through its
  class and content hooks and its documented CSS variables, never `.fc-*` selectors:
  - **Classic palette variables**: the classic theme paints the view, the sticky header and the
    popover with `--fc-classic-background` (#fff), a yellow today tint, a cyan selection highlight
    and grey borders. `src/index.css` overrides them on the calendar only:
    `[data-testid=calendar] { --fc-classic-background: var(--background); --fc-classic-border:
    color-mix(in srgb, var(--ink) 10%, transparent); --fc-classic-today: transparent;
    --fc-classic-highlight: color-mix(in srgb, var(--tangerine) 20%, transparent);
    --fc-classic-foreground: var(--foreground); --fc-classic-muted-foreground:
    var(--muted-foreground) }` (Story 1, before any scene).
  - `viewClass="bg-transparent!"` (Tailwind 4 important suffix, stable string) so the view stops
    painting over the canvas (Story 2, with the overlay); the sticky weekday header stays opaque via
    `dayHeaderClass` with `bg-background`, and `popoverClass` gives the "+N" popover a solid card
    background.
  - Events: `eventColor="transparent"`, `eventContrastColor` removed, module-level `eventClass` and
    `eventInnerClass` that remove padding and border and round the harness
    (`rounded-bar p-0 border-0 bg-transparent!`), so the gradient painted by `eventContent`
    (FestivalBar) reaches the 14 px edges. FullCalendar's resizer elements stay inside the event
    (`f2-edit-drag.spec.ts` looks for them).
  - Day cells: `dayCellClass` (sand cell, weekend blush tint, transparent on staged days, see R8)
    **keeps returning `range-start`** for the phone two-tap start (`us2-add.spec.ts`).
  - Day number: `dayCellTopContent` (module-level function) renders
    `<span data-today={info.isToday || undefined} className=…>{info.text}</span>`: it uses
    `info.text`, not `dayNumberText`, so the month-start label (`monthStartFormat`, "1 juillet" /
    "1 juil.") keeps working, and FullCalendar's `aria-hidden` wrapper stays the first `aria-hidden`
    element of the cell (`polish.spec.ts` reads it). `dayCellTopInnerClass` styles that wrapper only
    if needed. The chip is `whitespace-nowrap` with small padding on phone so "1 juil." fits at
    375 px. Today's chip is the sun disc.
  - `dayHeaderClass` (uppercase weekday, terracotta deep on weekends, `bg-background`),
    `moreLinkClass` ("+N" chip).
  Every hook callback stays referentially stable (ADR-0004 consequence: a changed option re-renders
  ~105 weeks).
  *Implementation notes (T026/T027/T031)*: the classic theme CSS is unlayered, so it beats Tailwind's
  layered utilities; the classes that fight it need the `!` suffix: `eventClass` and
  `eventInnerClass` are `rounded-bar! p-0! border-0! bg-transparent!` (the plain classes left a 1 px
  border, 1 px padding and a 4 px radius), and the `dayCellClass` backgrounds are `bg-background!` /
  `bg-blush/20!` (the theme's today rule repainted today's cell otherwise). The weekday size and
  weight go through `dayHeaderInnerClass` (the theme sizes the inner element); the colour stays on
  `dayHeaderClass` and is inherited. The weekend tint is dropped on days a festival covers (see R8 for
  the transparent covered cells under scenes). `dayCellTopClass` (`justify-start! px-1`) moves the chip top-left as in
  the mock-up. `--fc-classic-primary` is overridden with `var(--ring)` (magenta) and its foreground
  with sand: the theme uses primary for the outline of focused or selected bars, "+N" and nav links
  (cyan `#3788d8` by default); `f3-identity.spec.ts` checks the focused bar's outline.
- **Rationale**: FR-004, FR-005; stability keeps SC-004; regression checks `polish.spec.ts`,
  `us2-add.spec.ts`, `f2-edit-drag.spec.ts`.
- **Alternatives considered**: global CSS on hashed classes (breaks on every FullCalendar update);
  setting `--fc-classic-background: transparent` globally (the sticky header and the "+N" popover
  would turn see-through); a custom grid (rewrites ADR-0001).

## R5. One overlay canvas versus several

- **Decision**: One `<canvas>` per calendar, `position: absolute; inset: 0` inside the calendar's
  scroller wrapper, **behind** the scroller (`z-0`, scroller `z-10` with transparent background, the
  FullCalendar view made transparent with `viewClass`, see R4; the implementer checks in DevTools
  that no other ancestor between the calendar section and the cells paints a background), so
  the sticky weekday header, bars, dots, day chips and "+N" are painted over it by normal DOM order
  and the canvas adds no width (SC-005). Each visible stage is drawn with
  `renderer.setViewport` + `setScissor` clipped to the scroller box below the weekday header.
  `pointer-events: none`, `aria-hidden="true"`, `role="presentation"`.
- **Rationale**: FR-011, FR-017, FR-027. Browsers cap live WebGL contexts at 8 to 16 and drop the
  oldest; one context, one loop, one set of shaders.
- **Alternatives considered**: one canvas per festival (context loss at 50 festivals); one canvas per
  week row (context churn when `widenRange` adds rows); canvas over the bars (would cover text and
  steal no clicks but hide dots); `position: fixed` full-window as in the mock-up (draws outside the
  calendar; clipping by scissor is enough with the canvas sized to the scroller box).

## R6. Where a scene lives: measuring stages from the DOM

- **Decision**: A stage is "one festival, one week row, the run of days where it is the top bar".
  Pure layout in `src/domain/stage-layout.ts`:
  `stageSpans(cells: CellBox[], segments: SegmentBox[], startDates: Map<string, IsoDate>): StageBox[]`
  (signature of [data-model.md](./data-model.md)). `CellBox` = date, `rowMonday` (the date of the
  row's first cell) and rect of a day cell in a visible week row; `SegmentBox` = festival id + rect
  of a visible bar segment. A cell
  belongs to the segment that covers its centre horizontally, sits in the same row and has the
  smallest `top` (the top bar); consecutive cells with the same owner merge into one stage whose rect
  is the union of the cells (full cell height, FR-011 / spec assumption "scene area"). The
  `segmentIndex` is the number of week rows between the festival's start week and this row's Monday
  (`weekIndex(festival.startDate, rowMonday)`), so it stays stable when the rendered range grows.
  The DOM side (`src/features/scenes/measure.ts`) reads only visible rows: binary-search the first
  visible week with `topWeek()` / `visibleTop()`, moved from `RollingCalendar.tsx` to a new exported
  module `src/features/calendar/grid-dom.ts` used by both (no behaviour change), read the 7 cells of each visible row and
  the `[data-testid="festival-bar"]` elements inside them, all in one `requestAnimationFrame` read
  pass (no interleaved writes). It re-measures when marked dirty: scroll, `ResizeObserver` on the
  scroller, a `MutationObserver` on the grid (range growth, drag preview, "+N" changes) and data
  changes. As built (T040/T041): `useStages` returns `{ stages: { box, freeHeight, spec }[], viewTop } | null`,
  `viewTop` being the weekday header bottom; bars hidden by `visibility` (FullCalendar's measuring
  copies, real box) are skipped like empty ones, or they steal days at 160 % zoom.
  As built (T053): the calendar also marks the stages dirty explicitly (`markStagesDirty`, a
  `fft:stages-dirty` event on the scroller) on `eventDrop` / `eventResize` and after `widenRange`'s
  anchor restore, and hides the moving festival's stage during a drag or a stretch
  (`hideStagesOf`, `data-stages-hidden` on the scroller, set on drag/resize start, cleared on stop);
  the hidden festival still owns its cells, so its preview shows with no scene under it.
- **Rationale**: FR-015, FR-016, FR-018. Bars hidden behind "+N" are not in the DOM as visible
  segments, so they never own a stage (edge case). Testing the ownership rule on plain rects keeps
  it out of jsdom limits.
- **Alternatives considered**: computing lanes from data (duplicates FullCalendar's stacking order
  and would disagree with it); a stage element inside `eventContent` (only the bar's box, not the
  cell height below it).

- **API** (fixed by T034): `measureGrid(scroller)` returns `{ cells, segments, barBottoms }`; shapes and
  row rules in data-model.md "Stage layout".

## R7. Stages too small, phone, and the scene breakpoint

- **Decision**: Scenes run only when `SCENES_QUERY = '(min-width: 768px)'` matches (new constant in
  `src/lib/use-media-query.ts`). Below, the overlay renders only its root with
  `data-scene-state="off"` and `data-scenes-ready="true"` (no canvas, no stage markers) and the
  `scene-engine` chunk is never requested. A stage narrower than 72 px or shorter than 56 px is skipped. Character counts follow
  the rule of [data-model.md](./data-model.md) "Counts" (per kind since T081: up to 28 dancers, 11
  circus acts or 13 campers per week row, 16 / 8 / 9 in the card stage, `maxCharacters` always wins).
- **Rationale**: spec assumption "Phone: scenes off by default", edge cases "small rows", "very short
  festival", "wide screen". 768 px gives ≥ 100 px day cells.
- **Alternatives considered**: the 640 px `WIDE_QUERY` (cells ~85 px at 640, too cramped); simplified
  phone scenes (allowed later without spec change).

## R8. Painting order: sand under the scene, day numbers over it

- **Decision**: The sand comes from the calendar section background, under the canvas. Day cells are
  transparent by default; cells that are not staged keep a sand fill and weekend cells a translucent
  blush tint via `dayCellClass`. Staged days are known in React from data: pure
  `coveredDays(festivals): Set<IsoDate>` (desktop only, memoised on `festivals`), so a staged cell is
  transparent and its weekend tint is dropped; `dayCellClass` is memoised on
  `[rangeStart, festivals, scenesOn]` and keeps `range-start`. Day numbers are always chips
  (`dayCellTopContent`, R4),
  so they stay readable on a scene. Each stage is a rounded window: the sky shader discards pixels
  outside a rounded rect (radius 16 px, 4 px inset), no DOM mask.
- **Rationale**: FR-011 (scene behind the bar, day numbers on top), Direction C look.
- **Alternatives considered**: mutating FullCalendar cells from the overlay (wiped on every
  re-render); a sand box-shadow mask element per stage as in the mock-up (needs DOM per stage inside
  FullCalendar).

## R9. Seeded randomness and the scene description

- **Decision**: `src/domain/seed.ts`: `fnv1a(text): number` (32-bit) and `mulberry32(seed): () =>
  number`, plus `pick`, `range`, `shuffle` helpers taking the generator. `src/domain/scene-spec.ts`:
  `sceneSpec(input): SceneSpec`, pure, from festival id, camping, music style, attendee colours,
  segment index and day count (see [data-model.md](./data-model.md)). The kind is drawn from its own
  generator `mulberry32(fnv1a(festivalId))` (one draw, always taken), not from the per-segment scene
  stream: FR-013 ties the kind to the festival, the card stage (`segment = -1`) must show the same
  kind as the calendar, and a festival crossing weeks or being moved keeps one kind (T053). Sky hues
  come from the kind and the bar colours without a draw. The scene stream
  `fnv1a(festivalId + ':' + segment)` then draws in a fixed order: sun position, still pose time,
  character count, activities, outfit colours, attendee shuffle, accessories, 3 optional-prop draws,
  then per character position jitter, depth, phase and speed (±20 %). Since T081 the counts differ
  per kind, so activities, outfits, the attendee shuffle and accessories are drawn for a fixed
  number of slots (the largest cap) and cut to the count: a kind change still keeps the colours. Implementation details (dj
  rule, one-per-scene activities, props and accessory tables) are in data-model.md "SceneSpec". The gag stream uses its own
  generator (`fnv1a(id + ':' + segment + ':gags')`) so adding a gag type never shifts the scene.
  Kind rule: camping → `river`; else music style normalised (NFD, accents stripped, lower case,
  non-letters to spaces) matching `\b(psy|psytrance|psy trance|trance|goa|progressive trance)\b` →
  `dancefloor`; else `pick(rng, ['dancefloor','circus','river'])`. When only the kind changes (camping
  or style edited), the other draws keep their order, so colours and positions stay as stable as
  possible (edge case).
- **Rationale**: FR-013, FR-014, SC-006. `Math.random()` is forbidden in scenes.
- **Alternatives considered**: `crypto` hashes (async, overkill); storing a seed (changes stored data,
  FR-033).

## R10. Three.js, procedural characters, no React in the loop

- **Decision**: Plain `three@0.187.0` (pinned with `~`), imported only by `src/features/scenes/engine/*`
  and loaded with `import('@/features/scenes/engine/scene-engine')` so Vite emits a separate chunk
  named after the file (`scene-engine-[hash].js`, ~140 KB gzip), recognisable in tests and in
  `scripts/check-bundle.mjs` without chunking config.
  No `@react-three/fiber` / `drei`. Characters are procedural "chibi" groups (capsule body, sphere
  head, cylinder limbs, accessories) on shared geometries and one `MeshToonMaterial` per colour with
  a 3-step gradient map, warm hemisphere + low orange directional light, no shadows (blob circle).
  Sky and water are small shader materials (gradient, low sun disc with retro cuts, dunes, ripples)
  ported from the mock-up. Orthographic camera per stage, slight tilt. `antialias: true` on desktop,
  `setPixelRatio(min(devicePixelRatio, 1.5))`.
  Files: `engine/scene-engine.ts` (public API, the lazy entry), `engine/renderer.ts` (context, scissor loop, governor,
  context loss), `engine/build-scene.ts` (SceneSpec → THREE.Scene), `engine/characters.ts`,
  `engine/activities/{dancefloor,circus,river}.ts`, `engine/props.ts`, `engine/shaders.ts`.
- **Rationale**: FR-012, FR-028, research of the feasibility note (§c, §g): no asset pipeline, trivial
  seeding, imperative animation fits a plain loop, avoids R3F's React version lock.
- **Alternatives considered**: CC0 glTF characters (Quaternius, Kenney) with skinning (hundreds of KB,
  loader, poor read at 100 px; possible later for the card stage only); 2D sprite sheets (little
  variety, offline pipeline); R3F (+58 KB, 50 fiber trees on each data change).

## R11. Runtime discipline: lazy load, pause, governor, context loss

- **Decision**:
  - Load after first paint: `SceneOverlay` waits for the calendar's first layout, then
    `requestIdleCallback` (fallback `setTimeout(…, 200)`) before the dynamic import. Until then and
    on failure the canvas is absent and the overlay root's `data-scene-state` says so. As built
    (T043): "first layout" = the first non-null `useStages` result; engine API
    `createSceneEngine(canvas, { mode, onState(state, ready) }) → { setStages(stages, viewTop), redraw, setMode, dispose }`,
    throwing without WebGL (book: architecture "Scene Overlay").
  - Engine time comes from the rAF timestamp / `performance.now()`, never `Date.now()` (frozen by
    the e2e `seed()`).
  - Loop runs only while at least one stage is visible, `document.visibilityState === 'visible'`,
    and scenes are not in still mode; otherwise `cancelAnimationFrame` (SC-010: stops within one
    frame).
  - Frame cap 30 fps on desktop by default (`now - last < 32`), as the mock-up; governor keeps an
    exponential moving average of frame cost (`performance.now()` around the draw) and steps down
    detail levels when it exceeds 12 ms for 30 frames: level 0 full, level 1 caps characters at 3
    and 20 fps, level 2 still mode (one frame per layout change). It never steps back up within a
    session (no oscillation). Current level in `data-scene-detail`. As built (T058): "30 frames"
    means 30 in a row with the average strictly above 12 ms (alpha 0.1, seeded at 0); after each
    step the average and the count restart, otherwise the average left by level 0 pushes level 1
    straight to level 2. The renderer owns the governor; the overlay holds the level in React
    state (canvas `data-scene-detail`, `maxCharacters` into `useStages`); frame periods 32 / 48 ms
    (book: architecture "Scene Overlay", "Frame-time governor").
    As built (T059): the frame loop stops itself on the first frame where `state()` is not
    `running` (SC-010 guard: rAF is cancelled within a frame even if no event announced the
    pause); it resumes only through `setStages`, `visibilitychange`, `setMode`, a context restore
    or a governor step.
    *Deviation (T061)*: "frame cost" is `max(draw ms, gap since the previous animated frame −
    frame period)`, and a frame that covered several periods counts for each of them in the
    30-frame streak. Under SwiftShader the raster runs outside the timed draw, so draw time alone
    left the scenes at level 1 with frames 70 ms apart. A streak whose average exceeds 48 ms
    (4 × budget) goes from level 0 straight to 2. The engine prewarms one stage per kind (canvas
    and still-target programs) at creation, and a still draw fills at most 2 targets. Numbers are
    in `perf-baseline.md` "With scenes".
    *Decision (T070, for T071)*: a gap longer than 1 s since the previous animated frame (tab
    resumed, clock jumped by `page.clock.fastForward`) is not slowness: the engine treats that frame
    like the first one after `start()` and feeds the governor no gap. Without it, one jump counts
    for dozens of late periods and drops straight to level 2. Gags run on the engine time, the raw
    rAF timestamp / 1000 passed to `draw`, modulo 600 s (not counted from the engine's start).
    *As built (T071)*: `createFrameLoop` passes `gapMs` undefined when more than 1000 ms passed
    since its previous frame (exactly 1000 ms is still a gap). Every gag lasts `GAG_S` = 2.8 s
    (f3-gags-card looks 0.5 s in and expects it gone 3.5 s in). The renderer sets each stage's gag
    before every draw (`playingGag(spec.gags, time)`), and null on every still draw (still mode,
    governor level 2, cached still targets), so no gag ever plays still. A circus whose troupe has
    no juggler or slackliner plays the gag with a decorative guest act (`gag-guest`, never a person
    colour); the river gag always uses a guest diver. The overlay shows `data-gag` only while its
    state is `running`. Details in the book, `architecture/050-scene-overlay.md` "Rare gags".
  - Context loss: `webglcontextlost` → `preventDefault()`, state `lost`, scenes hidden;
    `webglcontextrestored` → rebuild and resume (FR-024). WebGL unavailable at creation → state
    `unsupported`, no retry, no message, until the next reload (spec assumption).
  - Scroll sync: on `scroll` the measure pass and the draw run in the same animation frame; in still
    mode a scroll triggers one redraw. No hide-while-scrolling (not needed at 30 fps; revisit if
    screenshots show drift).
  - Dispose on unmount (`renderer.dispose()`, `forceContextLoss()`), important for Vite HMR.
  - *As built (Three.js optimisation pass, R21)*: the idle import has a 1500 ms timeout and no
    longer waits for the first measure (engine creation still does). Draws made by `setStages`
    feed the governor no gap: the bench pins rAF time while `performance.now` runs, so a gap taken
    from `performance.now` read as lateness. Lateness comes only from the loop's own frames, and
    the loop skips its tick within one period after a layout draw (`FrameLoop.touch`).
  - *Decision (T090, owner idea for performance, 2026-11-29)*: hover to animate. The calendar engine
    (`createSceneEngine(canvas, { hover: true, onActive })`, a `HoverEngine` with `hover(key)`,
    `play(id, ms)`, `calm()`) animates a stage only while the pointer is over it; the others show
    their still picture from the still-target cache, also inside animated frames. The overlay finds
    the hovered stage from passive `pointermove` / `pointerleave` listeners on the scroller (touch
    ignored): the client point minus the scroller origin (read once per pointer entry or window
    resize) is matched against the last layout's stage boxes, and re-matched on every measure pass
    (box math only, no layout read during a scroll). The canvas keeps `pointer-events: none`, no
    listener prevents a default, so FullCalendar clicks and drags are untouched. Waking and
    settling are fades: per stage a `mix` rises over 0.3 s and falls over 0.5 s; the renderer draws
    the live scene then blits the still picture over it at `1 − smoothstep(mix)`, and the scene
    time slows with the mix (a `lag` accumulates), so the moves ease out instead of freezing. A
    waking stage never renders a missing still picture (that render poses it still and would drop a
    jump about to start, R14); a settling one may. During the intro a stage neither hovered nor
    played fills its missing still picture unseen (`prefill`, same per-draw budget), so a first
    wheel that ends the intro finds the cache warm (integrator, 2026-11-29: without it that first
    scroll step went from ~0.6 s to ~1.3 s under SwiftShader).
    Exceptions that animate without hover: the intro (every stage ~2.5 s from the first complete
    draw; a press, wheel or key on the calendar ends it early, even before the engine exists), a
    newly added festival with its sunrise (`freshFestivalId`, ~3 s), a jumping attendee's festival
    (`useStages` calls `onPlay` with the jump request, ~2 s; the first frame of a played stage is
    already live under its still picture), and the card engine (no `hover`: always animated).
    `data-scene-state` is `running` while any visible stage moves, else `still` (or `paused`);
    markers carry `data-stage-active`. Only frames with a live stage feed the governor.
    *Rejected*: freezing in place on leave (a hard stop, and the frozen pose differs from the
    seeded still picture the screenshots and the cache use); a per-stage clock (gags must stay on
    the rAF time, f3-gags-card jumps the clock to `gag.at`).
  - *Decision (T091)*: a governor step to level 1 no longer rebuilds every stage on the critical
    path. A spec that only shrinks the crowd within the cap (`capsOnly`: same kind, sky, sun,
    props, gags, still time, the same days and the same attendees with their outfits, so a
    person removed or recoloured while capped rebuilds at once) keeps its built scene and still picture, marked
    stale; a stale stage is rebuilt at the next idle period, and only if it animates then. With
    T090 most stages are still, so a drag right after load no longer lands on a full rebuild. GL
    objects over two 6-month scroll round trips (bench, dev server, 2026-11-29): growth after the
    first trip (still targets and geometry VAOs filling: Texture +26, Framebuffer +9, VAO +163),
    none after the second (Texture −1, VAO −16): no leak. Production bench (`npm run bench`,
    2026-11-29): second trip +0 for every GL object type. `npm run perf` after T090/T091 and the
    intro prefill: slowest drag step 373–638 ms (HEAD 1027–1217 ms under the same load), not yet
    under the ~300 ms target; slowest scroll step 298–543 ms (one 1031 ms outlier in six runs,
    a governor step landing on the first wheel); toggle attendance 946–1141 ms as at HEAD
    (perf-baseline "Hover to animate").
- **Rationale**: FR-024 to FR-026, SC-004, SC-009 to SC-011.
- **Alternatives considered**: IntersectionObserver per stage (stages are not DOM elements; the
  measure pass already knows visibility); 60 fps (double the cost for little gain at this size).

## R12. Reduced motion, still mode and deterministic tests

- **Decision**: Still mode when `prefers-reduced-motion: reduce` matches or governor level 2: each
  stage is drawn once at `t = spec.stillTime` (seeded, 1.5–3.5 s, a readable pose), redrawn only when
  layout changes. After the first complete draw of all visible stages the canvas gets
  `data-scenes-ready="true"`; it goes back to `"false"` when the set of stages changes and returns to
  `"true"` after the next complete draw (FR-029). The overlay root always mirrors it, and reports
  `"true"` in `off`, `unsupported` and `paused` (data-model "Runtime state"), so `scenesReady()` works
  on every project. CSS: one global
  `@media (prefers-reduced-motion: reduce)` block sets animation and transition durations to
  `0.01ms` and stops the mandala.
  Playwright: `use.reducedMotion: 'reduce'` globally in `playwright.config.ts` (deterministic and
  cheaper), and `launchOptions.args: ['--enable-unsafe-swiftshader']` so headless Chromium has
  WebGL. Tests of animated behaviour opt out with `test.use({ reducedMotion: 'no-preference' })`
  and drive time with `page.clock` (which also controls rAF and `performance.now`). `seed()` in
  `tests/e2e/fixtures.ts` gains `clock?: 'fixed' | 'install'` (default `'fixed'`, today's
  `setFixedTime`); `'install'` calls `page.clock.install({ time: SEED_NOW })` then
  `page.clock.pauseAt(SEED_NOW)` instead. Long jumps use `page.clock.fastForward(ms)` followed by a
  short `runFor(500)`; `runFor(600_000)` is used only in still mode (no loop runs). CSS animations
  follow the document timeline, not `page.clock`: their timing is checked with
  `effect.getComputedTiming().endTime` and `animation.finished`, never with the fake clock. A new `wide` project is **not** added: 1920×1080 stays a
  `test.use({ viewport })` block as in feature 002.
  WebGL-off tests use an init script in `tests/e2e/helpers.ts` (`disableWebGL(page)`) that makes
  `HTMLCanvasElement.prototype.getContext` return null for `webgl`/`webgl2`. Context loss uses
  `WEBGL_lose_context`.
  *Implementation note (T015)*: the reduced-motion block sets the `--dur-*` tokens to `0.01ms` and,
  on every element, `animation-duration`/`transition-duration: 0.01ms !important` with
  `animation-iteration-count: 1 !important`; the mandala's single 360° turn ends where it started.
  shadcn Sheet and Dialog animations therefore finish at once in e2e, and Radix `animationend` still
  fires.
  *Deviation (T025–T027)*: transitions are cut to `transition-duration: 0s !important`, not `0.01ms`.
  `transition-property` defaults to `all`, so a non-zero duration on `*` starts a transition on every
  style change of every element; under Playwright's fixed clock they never finished
  (`document.getAnimations()` showed ~105 stuck row transitions) and the calendar rows stayed at a
  stale height (`f2-fullpage.spec.ts`, top week off by ~6 px). Animations keep `0.01ms`; nothing in
  `src`, Sonner or Radix listens for `transitionend`.
  *Implementation note (T005/T008)*: the current Playwright Chromium still falls back to SwiftShader
  WebGL2 without the flag, so `f3-webgl-smoke.spec.ts` cannot be shown red on this machine; the flag
  is kept as forward protection and the smoke test is a forward guard for when the implicit fallback
  goes away.
  *Deviation (T061)*: the animation half of the block targets `[class*='animate-']`, not `*`.
  Every CSS animation in the app is an `animate-*` class, and declaring `animation-*` on every node
  cost +55 ms of style recalc at load with 50 festivals (SC-011). Transitions stay on `*`.
- **Rationale**: FR-023, FR-029, SC-008, `tests/AGENTS.md` (no sleeps; wait for an observable
  attribute).
- **Alternatives considered**: pixel baselines with `toHaveScreenshot` (SwiftShader antialiasing
  noise; captures are reviewed by a person anyway); an app test flag in the URL (a second path to
  maintain; reduced motion is a real user setting and covers it).

## R13. Test hooks for scenes

- **Decision**: Canvas pixels are not inspectable, so the overlay mirrors each drawn stage as an empty
  absolutely positioned `<div data-testid="scene-stage" data-festival-id data-segment
  data-scene-kind data-characters>` inside an `aria-hidden` layer, moved in the same frame as the
  draw. Tests check kind, count, alignment with day cells (bounding boxes) and that each day area has
  at most one stage. Overlay root attributes (always present):
  `data-testid="scene-overlay"`, `data-scene-state` (`off|loading|running|still|paused|lost|unsupported`),
  `data-scenes-ready`; the canvas (`data-testid="scene-canvas"`) mirrors both when present and adds
  `data-scene-detail`. Stage markers also carry `data-gag-at`, `data-gag` and `data-jump` (Stories 3
  and 5).
  Full list in [contracts/ui-delta.md](./contracts/ui-delta.md).
- **Rationale**: SC-003, SC-006, SC-009, SC-010 measurable without pixel reading.
- **Alternatives considered**: `window.__scenes` debug object (not visible in the DOM contract; harder
  to keep honest); reading pixels with `readPixels` (needs `preserveDrawingBuffer`, slow).

## R14. Micro-animations

- **Decision**: CSS only, tokens from R1, every keyframe ≤ 1 s, end state = no-animation state:
  - **Sunrise**: `App` keeps `freshFestivalId` from `addFestival`'s returned id (cleared on
    `animationend` or after the first render that used it); `RollingCalendar` passes it in
    `extendedProps.fresh`; `FestivalBar` adds `animate-sunrise` (clip-path circle from the start
    edge, 450 ms spring) and renders three ray spans that fade (700 ms).
  - **Dot pulse**: `FestivalBar` remembers the previous attendee ids in a ref (empty on first mount,
    so nothing pulses on load or reload) and gives newly added dots `animate-dot-pulse` (sun ring
    scale 1→2.8, 500 ms). The engine receives attendee changes via `setStages` and makes the
    matching character jump with its arms up (≤ 1 s, not in still mode); while it plays the stage
    marker carries `data-jump="true"` so the e2e can observe it.
  - **Toasts**: Sonner `toastOptions.classNames` with `animate-toast-rise` (rise + glow, 700 ms
    spring) on the dusk surface; the "Annuler" action button gets an inline lucide `Undo2Icon` that
    spins once (`animate-spin-once`). The action label stays exactly "Annuler".
  - **Hover**: `@media (hover: hover) and (pointer: fine)` only: bar gradient sweep
    (`background-position` 0→100 %, 400 ms), button lift 2 px + stronger glow (180 ms). Touch gets
    `:active` scale 0.97.
  - **Mandala**: inline SVG (`src/features/shell/Mandala.tsx`, 24 + 12 string lines generated once)
    rotating one turn per 120 s via CSS; `aria-hidden`.
- **Implementation note (T065)**: classes `animate-sunrise`, `animate-sun-ray` (one per ray span,
  angle from an inline `--ray-angle`), `animate-toast-rise`, `animate-spin-once`, the
  `animate-dot-pulse` utility (ring on `::after`, so the reduced-motion override also targets
  `[class*='animate-']::after`), and the utilities `hover-sweep`, `hover-lift` (fine pointer only) and
  `press-scale` (every pointer). The mock-up delays (rays +0.35 s, spin +1.1 s) are dropped so each
  row stays within the contract's ≤ 700 ms. Toast rise and spin animate `translate` / `rotate`, not
  `transform`, because Sonner owns the toast's transform; press scale uses the `scale` property, so
  tests measure the box, not the computed `transform`. Fill `backwards` leaves no clip-path behind.
  The dot row's `overflow-clip` (2 px margin) would hide the 2.8× ring: T067 must widen it while a
  dot pulses.
- **Implementation note (T066–T068)**, deviations from the decision above:
  - Sunrise: `App` holds the id returned by `addFestival` and hands it to the calendar as
    `freshFestivalId` only on the first frame without any `[role=dialog]`, or it played unseen
    behind the closing sheet. It is cleared on the document-level `animationend` of `sun-ray` (also
    fired under reduced motion) and, as a bound, 1.5 s later, so a bar whose week is off-screen
    never rises later when scrolled to. A second add replaces the id and may cut the first sunrise
    short. `FestivalBar` renders the class and rays only when `isStart` (the module-level
    `renderEventContent` passes `info.isStart`).
  - Dot pulse: the ref is null on first mount; while a dot pulses, the dot row's
    `overflow-clip-margin` grows from 2 px to 12 px so the ring is not clipped. The pulse and the
    jump play while the festival panel is open, as the e2e requires; at 1280 the 448 px sheet hides
    bars under Friday to Sunday, so there they play unseen (owner UX point).
  - Jump: `scene-engine.ts` is unchanged. `useStages` diffs attendance (`addedAttendees`, pure, in
    `src/features/scenes/jump-request.ts`) and attaches a `JumpRequest` to the new `SceneSpec` that
    an attendee change always produces (colours are in the cache key), held in a `WeakMap`;
    `buildScene` takes it once (`takeJump`) and reports start and end through the request's
    callbacks, which `SceneOverlay` mirrors as `data-jump`. Attendees of a festival created in the
    same change do not jump (it gets the sunrise). Values: 0.8 s, hop 0.32 local units (about
    9–11 px at 1280), arms up ±2.75 rad with a small wave, dropped if not started within 1.5 s,
    never on still frames (`BuiltScene.update(time, still)`); the pose is undone before the
    activity's next update so moves that set a value once (river) never drift.
  - Toasts: the toast shadow is set inline (`toastOptions.style.boxShadow`), not with an
    `!important` class, which would beat the `toast-rise` glow keyframe. `animate-toast-rise` has no
    `!` so Sonner's swipe-out animations still win. The "Annuler" label is a fragment with an
    `aria-hidden` `Undo2Icon` (`size-3.5 animate-spin-once`); the action button gets `gap-1`.
  - Buttons: `hover-lift` and `press-scale` sit on the base class of every `Button` variant (ghost,
    link and `aria-haspopup` triggers included); `transition-all` and
    `active:not-aria-[haspopup]:translate-y-px` are gone, so disabled opacity no longer transitions.
- **Rationale**: FR-003, FR-021, FR-022, FR-023; CSS animations cost nothing for SC-004.
- **Alternatives considered**: framer-motion (new dependency for a handful of keyframes); JS-driven
  animations (harder to switch off globally).

## R15. Card stage scene (P3)

- **Decision**: On desktop with scenes available, `FestivalCard` renders a 160 px
  `data-testid="card-stage"` box at the top; after the card has painted (one rAF after the sheet's
  open animation ends) a second engine instance draws one larger stage (`sceneSpec` with
  `segment: -1`, `maxCharacters: 8`) on its own small canvas. Two contexts in total, never more. On
  phone or without WebGL the box shows the CSS sunset gradient only. Cuttable: if SC-004 card
  opening exceeds 1 s or the schedule slips, keep the gradient box only.
- *As built (T072, T073)*: `CardStage.tsx` waits for the sheet content's `getAnimations()` to
  finish, then one rAF, then imports `scene-engine` and creates the engine with `prewarm: false`
  (it draws one known scene; the three sample kinds would only delay its first frame) and no
  `maxCharacters`, so the kind's card cap applies (8 before T081; now 16 dancers, 8 acts, 9 campers). The engine is disposed when the card unmounts;
  a governor step lowers the cap through `detailOf`; a `ResizeObserver` follows the sheet width.
  Camera fit: the stage box is 160 px but `freeHeight` is 104 px, the ground under the dates pill,
  so the card's characters (8 at the time, up to 16 dancers since T081) fit across the ~416 px sheet and stand below the pill (with 160 only about 3
  oversized characters showed, R19 scaling rule). The dates moved from the old dusk band into a
  `bg-dusk/85` pill at the stage's top left, a sibling of the `aria-hidden` box so screen readers
  still read them. *Deviation*: without WebGL on desktop, `data-scenes-ready` turns `true` once
  the engine attempt fails (after the open animation, one frame and the chunk import), not at
  first render: probing support beforehand would open a short-lived third context and break the
  two-context rule. Phone stays `true` at once. Under the e2e clock the governor reads page time,
  so the `31-card-stage` capture drives the installed clock (`shootDriven`).
- **Rationale**: FR-032, Story 5 scenarios 4–5.
- **Alternatives considered**: reusing the calendar canvas (the card sheet covers it; z-order and
  scissor conflict); glTF hero characters (see R10).

## R16. Seed data for scene kinds

- **Decision**: Add one festival to `tests/e2e/fixtures.ts`: `hadra` — "Hadra Trance Festival",
  2027-07-14 to 2027-07-18, `musicStyle: 'Psytrance'`, `camping: false`, attendee Léa — in a week
  with no other festival, so existing tests are unaffected. Existing data then covers all three
  rules: Hellfest and Eurockéennes (camping → river), Hadra (dancefloor), Nuits sonores / Download /
  Jazz / Rock en Seine (seeded). Hellfest (Fri 18 → Mon 21 June) crosses a week boundary (two stages, segments 0 and 1;
  Eurockéennes, Wed 30 June → Sat 3 July, stays in one row); Hellfest and
  Download overlap (one stage per day area). The kind that `sceneSpec` gives each fixture is pinned
  by a unit test once `scene-spec.ts` lands (T038). If no fixture rolls `circus`, a second named
  fixture with a style that rolls circus is added to `tests/e2e/fixtures.ts` in a free week
  (2027-08-02 → 2027-08-08 is empty; `us2-add.spec.ts` uses 2027-07-10 → 2027-07-12), never inside
  the screenshot test.
- **Rationale**: spec Story 2 independent test; `tests/AGENTS.md` (fixture keys, no global counts).
- **Alternatives considered**: changing an existing festival's style (would alter data other tests
  read).

## R17. Performance baselines (SC-004, SC-011)

- **Decision**: Before any change, run `npm run perf` and write the "load to first bar" and scroll /
  open timings into `specs/003-golden-hour-design/perf-baseline.md`. "Load to first bar" is measured
  5 times (fresh page each time) and the **median** is the value; all samples are recorded. The
  SC-011 check also uses the median of 5, compared with the baseline median × 1.10 (one wall-clock
  sample is too noisy at ~300 ms). The perf spec gains
  `test.use({ reducedMotion: 'no-preference' })` (scenes animated, worst case), waits for
  `data-scene-state="running"` before the scroll loop, keeps every `< 1000 ms` assertion, and adds
  `load to first bar ≤ baseline × 1.10` (SC-011), the baseline value copied as a constant in
  `perf.spec.ts` with a comment pointing to that file. That `three` stays out of the entry chunk is
  checked by `scripts/check-bundle.mjs` (run by `npm run perf` after `vite build`) on the manifest
  graph, not on a text search (minifiers mangle class names): from `dist/.vite/manifest.json` it takes
  the `isEntry` chunk, collects its static `imports` recursively, and fails if any chunk of that set
  has a `src` under `node_modules/three` or contains three's `REVISION` constant (the string
  `"187"` next to `REVISION`); it also fails unless `src/features/scenes/engine/scene-engine.ts` is
  reached only through `dynamicImports` (`build.manifest: true` in `vite.config.ts`). No chunking
  config is added; if one is ever needed, Vite 8 uses Rolldown (`build.rolldownOptions`), check its
  docs first.
  *Implementation note (T009)*: the minifier renames the `REVISION` binding and inlines `'187'`, so
  the script also detects three by its `__THREE__` global (a property name, never mangled), keeping
  the `REVISION` pattern as well. It takes an optional build-directory argument (default `dist/`).
  *Deviation (T061)*: the load sample is stamped by the page (a rAF visibility check reported
  through `page.exposeFunction`), not by `expect().toBeVisible()`, whose 100 / 250 / 500 ms re-polls
  rounded a 50 ms change to a step. `perf.spec.ts` sets `trace: 'off'`, because tracing added
  ~150 ms per load. The baseline was re-measured with the same method on the T003 code under the
  same load (desktop 631, phone 658 ms, one constant per project). The drag test also waits for
  `running` and `data-scenes-ready` before the gesture.
- **Rationale**: SC-004 carried over, SC-011 relative to the same machine.
- **Alternatives considered**: absolute first-paint budget (machine dependent).

## R18. No network at run time

- **Decision**: e2e `tests/e2e/f3-offline.spec.ts`: (1) records every request from `goto` until
  `data-scenes-ready="true"` and asserts each URL is same-origin with `baseURL` (fonts and the
  `three` chunk included); (2) after `document.fonts.ready`, asserts
  `document.fonts.check('16px "Shrikhand"')` and the Bricolage check are true, proving the fonts come
  from the bundle. A real offline reload is not tested: the dev server is the origin.
- **Rationale**: FR-028, SC-012, Story 1 scenario 8.

## R19. Visual spec (values from the mock-up)

- **Decision**: the builder copies these values from `reference/mockup-golden-hour.html` (CSS at
  lines 10–149) into tokens and token classes; each is a starting point checked in the screenshot
  loop, not a pixel contract.
  - **Header**: 64 px tall on desktop; `background-color` dusk; bottom strip (separate `aria-hidden`
    6 px element) with the sunset stops dusk 72 %, magenta 84 %, tangerine 93 %, sun 100 % of the
    mock-up gradient. Title: Shrikhand 25 px (16 px below 700 px), sand, `text-shadow: 0 2px 0`
    magenta `, 0 0 18px` tangerine at 33 % alpha. Mandalas: one 260 px at opacity .42 turning in
    `--dur-mandala` (120 s), one 180 px at opacity .25 turning in reverse in 90 s; both hidden
    below 700 px, absolutely placed, clipped by the header (`overflow: hidden`).
  - **Primary button**: pill, 38 px, gradient sun → tangerine 60 % → coral, ink text 800 weight,
    glow `0 0 0 2px` sun 33 % `, 0 6px 18px` tangerine 33 %.
  - **Month label**: Shrikhand 30 px (22 px on phone), `transform: scaleY(1.25)` from the left,
    the month word in a magenta → tangerine text gradient (the label text and test id unchanged).
    *Deviation (T025)*: the gradient ends in **terracotta deep**, not tangerine: tangerine on sand is
    about 2.6:1, below AA even for large text (SC-002); terracotta deep is 5.31:1 and already the
    weekend label colour. The label has a fixed height so a font swap cannot move the grid.
  - **Weekday header**: 12 px uppercase, letter-spacing .08em, muted ink, weekend terracotta deep;
    phone 10 px, no letter-spacing.
  - **Day chip**: min 26 × 22 px, 12.5 px bold, tabular numbers, radius full; on staged cells sand at
    90 % with `0 1px 4px` dusk 20 %; today: radial sun gradient, `0 0 0 2px` tangerine `, 0 0 0 4px`
    sun 40 % `, 0 0 14px` sun (the mock-up's pulsing and dotted spinning ring are kept only if they
    stop under reduced motion); phone min 20 × 18 px, 11 px.
  - **Bar**: radius 14 px, `inset 0 1px 0` white 47 % `, inset 0 -2px 0` dusk 13 % `, 0 0 0 2px`
    sun 33 % `, 0 6px 16px` dusk 27 %; 13 px bold name; dots 12 px with a 2 px sand ring (phone 8 px,
    1 px ring). The 2-line layout of feature 002 is kept, so captures will not match the mock-up's
    single-line bars.
    *Deviation (T027)*: the bar stays 28 px tall, so the name is 13 px bold from 640 px up and 11 px
    on phone (14 px line height), and the dots stay 8 px (`DOT_PX`) with a 2 px sand ring from 640 px
    up and 1 px on phone; `PersonDot` (card and pickers) gets the 2 px sand ring.
  - **Toast**: dusk pill, sand text, `0 0 0 2px` sun 33 % `, 0 14px 34px` dusk 40 % `, 0 0 40px`
    tangerine 27 %; action button sun with ink text.
  - These rgba glows are written as tokens (`--glow`, `--glow-strong`, `--shadow-bar`,
    `--shadow-toast`) built with `color-mix()` from the colour tokens, never literals in components.
- **Scene palettes**: `SKY_DANCEFLOOR`, `SKY_CIRCUS`, `SKY_RIVER`, `WATER_A/B/SUN`, `SCENE_OUTFITS`,
  `SCENE_SKIN`, `SCENE_HAIR`, `SCENE_PANTS` in `src/domain/golden-hour.ts` (values in
  [data-model.md](./data-model.md), from mock-up lines 331–334 and 853–855, outfits re-picked to stay
  ≥ 60 RGB apart from every person colour). `SceneSpec.sky` = the kind's sky with `mid` and `low`
  mixed 25 % / 20 % toward the bar's `to` / `from` colours, as the mock-up does.
- **Scaling rule** (real stages are smaller than the mock-up's 196 px rows: about 130 px rows at
  1280×800 with 2-line bars of about 28 px, so a scene keeps about 40–70 px under the day chip and the
  bar lanes): the camera keeps the mock-up's world height `UNITS_H = 3` over the **free height** =
  stage height − the bottom of the lowest bar segment in that stage (measured by `measure.ts`), so
  the extra top part is sky behind the bars. Characters are about 40 % of the free height; the
  ground origin sits at 0.36 of the free height from the stage bottom; `lookY = UNITS_H × (0.5 −
  {dancefloor: .12, circus: .13, river: .3 (T052, mock-up .2, note k)})`, tilt 0.25 rad (mock-up `buildScene`, lines 837–850).
  On 1920×1080 the larger cells scale the same rule (sharper, same cap).
- **Characters**: the mock-up's `pack()` width fill (lines 877–900) is replaced by the spec count
  rule (`sceneSpec`, per-kind `COUNTS`, data-model "Counts"). T081 (owner: "add more dancers, I
  don't care much about performance, as long as it's beautiful"): the first cut's cap of 6 per row
  (8 in the card) read sparse in our ≈ 70 px free heights, so a dancefloor now holds 8 dancers on
  two days up to 28 on a week (card 16) on the mock-up's three depth rows; circus 4–11 (card 8) and
  river 4–13 (card 9) grow less, as each act sweeps more room. Counts depend on days only (the
  spec never sees pixels); the dancefloor layout widens the cluster with the room instead
  (050-scene-overlay "Dancefloor"). Checked on screenshots 24–26c at 1280 and 1920.
- **Port map** (mock-up function → engine file, approximate lines): `gradientMap`, `toon`, `mesh`,
  `stretch`, `chibi`, geometry table `G` (≈ 293–370) → `characters.ts`; `A_stomper`, `A_armsUp`,
  `A_spinner`, `A_totem`, `A_dj` (391–456) → `activities/dancefloor.ts`; `A_juggler`, `A_poi`,
  `A_hoop`, `A_stilts`, `A_slack`, `A_drums` (457–562), `A_lyra` (634–651) → `activities/circus.ts`;
  `campfire`, `A_guitar`, `A_hammock`, `tree`, `A_tent` (563–633), `A_swimmer`, `A_sup` (paddle),
  `A_cannonball` (652–705) → `activities/river.ts`; `petalGeo`, `lycraFlower`, `lycraSail`, `speaker`,
  `flagBanner`, `rainbowTex`, `hippieTent`, `festoon`, `tipi`, `bush` (706–787) and the jetty →
  `props.ts`, the water prop drawn by `activities/river.ts` with `waterFS`;
  `skyFS` / `sky` and `waterFS` (788–835) → `shaders.ts`; `buildScene` camera and generic layout
  (837–980) → `build-scene.ts`, the per-kind layout → `activities/<kind>.ts` behind the
  `KindStage` interface of `props.ts` (note i). Every colour literal of the mock-up becomes a named constant of
  `golden-hour.ts` (constitution V v2.0.1). `Math.random()` calls become the scene's seeded stream.
- *Implementation notes (T045/T046)*: (a) `SceneSpec` has no draw for the sun radius or the dune
  phase and `Math.random()` is forbidden, so the radius is fixed at 0.19 (middle of the mock-up's
  0.17–0.21) scaled by free height / stage height, and the dune phase is `(sunX × 7919) mod 10`;
  the seeded spec stream is unchanged. (b) The free height is clamped to at least 0.3 of the stage
  height, so a row nearly filled by bars does not zoom the world in. (c) The sun-disc stops and glow
  are the constants `SUN_DISC_LOW` / `SUN_DISC_HIGH` / `SUN_GLOW` (the mock-up's linear
  (1,.42,.25), (1,.9,.45), (1,.8,.5) as hex), read as linear in the shader. (d) No interim solid
  `SKY_*.mid` fill: the sky shader landed with the engine. (e) The rounded window is a hard
  `discard`; a 1 px antialiased edge would need alpha blending with the premultiplied transparent
  canvas, left for the screenshot loop (T047) if the edge shows.
  (f) The renderer is created without MSAA (`antialias: false`): the sky quad has no edge to
  smooth and MSAA cost ~40 % per draw under SwiftShader, which pushed the slowest 002 drag e2e
  tests past 30 s under a parallel run; T049 decides again once characters bring real edges.
  *T049 decision*: MSAA stays off. In the T047 screenshots (24–26 at 1280×800 and 1920×1080) the
  window corner and character silhouettes show no stair-stepping at 1×, only when zoomed, and the
  002 drag e2e have no margin left (see note h). Note (e) stands: the hard `discard` edge is kept.
- *Implementation notes (T047–T049)*: (g) Characters (`engine/characters.ts`): the looks stream
  (skin, hair, pants, then accessory colours) is `mulberry32(fnv1a(sunX:stillTime:looks))`, because
  `buildScene` never sees the festival id and the R9 spec stream is closed. Colours without a
  palette constant were mapped to constants: cheeks `CORAL` at 0.6 opacity (mock-up `#FF7F8A`),
  crown ring `SCENE_OUTFITS[3]` (mock-up `#3E8E41`), crown flowers `SUN` / `CORAL` / `MAGENTA` /
  `WHITE` / `SUN_GLOW`, hemisphere `MUTED` over `MAGENTA` (mock-up `#FFE2B0`), key light `SUN_GLOW`
  (mock-up `#FFC58A`), rim `MANGO` read as linear (mock-up `vec3(1,.62,.22)`), bandana and fringe
  from `SCENE_OUTFITS`. One rim strength (0.33, the mock-up default) keeps exactly one material per
  colour. `CharacterSpec.accessory` `hat` is the mock-up's top hat (`INK`, `CORAL` band); its
  random beanie, bun and cap are dropped. The dj wears a headphones group named `dj`; the booth is
  T050's `A_dj`. Each `spec.props` entry is an empty group named after the prop until T050–T052
  fill it. `CharacterSpec.depth` 0 → 1 maps to world z 0.8 → −1.0 and characters are scaled by
  `CHARACTER_SCALE = 1.35`: at scale 1 they were about 29 % of the free height against the ~40 % of
  the scaling rule, and z 1.1 at the front cut the front row's feet at the stage bottom
  (screenshot review). (h) Still mode renders each stage once into its own sRGB render target
  (keyed by device-pixel size, free height and still time) and blits it on later draws: with
  characters, redrawing every mesh on each scroll frame took the p90 frame under SwiftShader from
  25 to 63 ms and timed the 002 `f2-edit-drag` desktop tests out; with the cache it is back to
  ~24 ms (120 frames 1.93 s against 2.0 s for the sky-only HEAD). Those tests still sit near the
  30 s limit under a full parallel `npm run e2e` (11 s alone), on the sky-only HEAD too.
  *Superseded by notes (i)–(k)*: props are no longer empty anchors (dancefloor note i, circus
  note j, river note k), and `CHARACTER_SCALE` is now 1.55.
- *Implementation note (T050)*: (i) Dancefloor. Each kind's moves and prop layout live in
  `activities/<kind>.ts` behind `KindStage` (`props.ts`: `sunX`, `layout(width, usable)`,
  `characterX`, `update`, `dispose`), props and activities being `Piece { obj, update }`;
  `build-scene.ts` keeps camera, sky, ground, prop groups and characters. Props are rebuilt in
  `setSize` on a width change from `mulberry32(fnv1a(sunX:stillTime:props))` (+1 drop timing, +2
  activity extras), same rationale as note (g). Every kind gets a ground in `spec.sky.ground`: a
  per-size `ShapeGeometry` whose bottom corners are ellipses (rz = r / sin(TILT)) landing on the
  sky window's rounded corners, because a plain plane covered them. `CHARACTER_SCALE` 1.35 → 1.55
  (≈ 46 % of the free height against ~40 %: characters too small to read at ~26 px) and the side
  margin is 0.4 × `CHARACTER_SCALE` (hands past the stage edge at 72 px). The booth sits at
  `djX = clamp((sunX − .5) × W, ±0.2 W)` and the sun follows it. Dancers flank the booth (1.25 to
  5.4 × scale away, spec x < .5 left) instead of spreading over the width, so 5 read as a party.
  Stompers also pump their fists in turn (z rotation up to −2.3 rad): the mock-up's x-only swing
  looked idle from the front. Sails: `round(W / (2.6 × scale))`, at least 3, skip zone near the
  canopy ≤ W / 6 so one always remains. Dust: 2 px untextured points (jsdom has no 2D canvas).
  Colour substitutions: hot pink → `SCENE_OUTFITS[0]`, violet → `[1]`, lime → `[3]`, cyan → `[4]`;
  bar colours g0 / g1 (canopy, booth front, flags) → `SUN` / `TANGERINE` (the builder never sees
  bar colours); booth and speaker cones → `SCENE_PANTS[4]`; wood → `SCENE_HAIR[1]`; LEDs and totem
  discs → `SUN`; lycra shine → `SAND` at 0.35; dust → `SUN_GLOW` / `SAND`; mandala → `SUN` / `SAND`.
  Confetti (the `confetti` gag) is ported in T071; other `rare` events are not. The crowd cap of 6
  per row was raised by T081 (owner decision): up to 28 dancers on a week row, three depth rows,
  three new moves (`waver`, `clapper`, `shuffler`) so a big crowd does not repeat three moves.
- *Implementation note (T051)*: (j) Circus, `activities/circus.ts`, same `KindStage` shape. The
  task's `rainbowTex` canvas texture became the private `rainbowToon` plus `stripedToon`: sRGB
  `DataTexture`s painted pixel by pixel (jsdom has no 2D canvas), cached per colour key, material
  colour white. Poi trails are two shared torus arcs of the orbit circle rotated to end on the
  head, not the mock-up's frame-history points (cannot be posed in still mode, would need a dot
  texture). Juggler balls are scaled 2 (mock-up 1.35) with a wider, higher arc (±0.24, 0.8 against
  ±0.17, 0.58) so they read at ~30 px; the hoop is tipped toward the camera; stilts and lyra use
  `Piece.scale` 0.78 / 0.8 to stay under the bars. The drums act seats a second chibi named
  `drummer` (outfit from `SCENE_OUTFITS`, looks from the extras stream, never a person colour):
  one chibi beyond `SceneSpec.characters` that the governor does not cap, a small extra cost.
  Layout: troupe in `CharacterSpec.x` order on the ring, slot `2 × REACH × scale`, spread up to
  `min(0.8 W, 1.8 × tight width)`, squeezed inside the stage when narrow; ring centre seeded within
  ±W/4, `rx = min(0.32 W, 2.6 × scale)`, `rz = 1.1`; big top 0.95 × scale in a seeded free gap
  between acts (on top of an act the lyra blended into the patchwork); festoon at 1.22 × scale,
  lanterns 0.45 × scale apart, its rope a `THREE.Line` the stage disposes. Colour substitutions:
  pink / violet / lime / cyan as note (i), `#FFD166` → `GOLD` = `SCENE_OUTFITS[7]`; wood → `WOOD` =
  `SCENE_HAIR[1]`; ring sawdust → `SCENE_HAIR[3]`; ropes and strings → `DUSK` / `INK`; lanterns and
  fire glow → `SUN_GLOW`; LED poi → `SCENE_OUTFITS[11]` / `[10]` / `[3]`, fire poi `SUN_GLOW`;
  drums `TERRACOTTA` / `SUN`; stilt stripes `SAND` + the character's own outfit, so a person colour
  stays on its attendee. `jugglerDrop` / `slacklineFall` are ported in T071. Not ported: the forced
  crown hats on stilts and lyra (the accessory comes from the spec).
- *Implementation note (T052)*: (k) River, `activities/river.ts`, same `KindStage` shape; every
  river prop group now holds meshes (no empty anchor is left on any kind). `KindStage.layout`
  gets a third argument `StageFrame` (side inset, ground z of the window bottom, `ground(far)` the
  window-shaped ground from z `far`; the former ground geometry became `stageFrame()` in
  `build-scene.ts`), so the water (`waterMaterial()` in `shaders.ts`, port of `waterFS` with
  ripples, bank foam and the glint at the stage's `sunX`) covers the window from the bank down
  without painting over its rounded corners. `lookY` offset 0.3 instead of the mock-up's 0.2: at
  our 40–70 px free heights the mock-up value left a 6 px lagoon strip, 0.3 gives about 20 px,
  close to the mock-up's proportion. `Piece.z` (optional) replaces the depth-mapped z: bank edge
  `BANK_Z = −0.3`, water acts z = 0.9 − 1.5 × depth, land acts z = −0.65 − 1.2 × (depth − 0.45),
  tent 0.45 further back, cannonball at `BANK_Z − 0.25`. Shared props: the first cannonball uses
  the spec's `jetty` and the first guitarist the spec's `campfire`; otherwise the act brings its
  own; a lone jetty or campfire goes to the most free x of 6 seeded candidates. Sizes: tent 1.15
  with its camper at 0.65 (at 0.8 the camper hid the tent), hammock 0.8 (tree crowns under the
  bars), cannonball and jetty 0.75, tipis 0.6–0.8 × `CHARACTER_SCALE`. The cannonball runs the
  mock-up's continuous hop, tuck, splash (12 `WHITE` balls) and wave loop; it hides while upside
  down and deep under water and wades legless, since nothing clips parts below the surface and
  they poked out under small stages (regression test). Colour substitutions: meadow `OLIVE`
  (`#8A9A3B`, token `--olive`, T089) at 0.55 opacity (mock-up `#9DB83A`, opaque); bushes `OLIVE`
  or `OLIVE_DEEP` (`#6B7A2E`, token `--olive-deep`; mock-up `#6E9E2F` / `#86A83A` / `#5E8C3A`);
  foliage `OLIVE` / `OLIVE_DEEP` / `OLIVE` / `MANGO` (owner's olive over the mock-up's autumn
  golds, an occasional mango crown kept for warmth); trunks and wood `WOOD`;
  planks `WOOD` / `SCENE_HAIR[2]`, piles `SCENE_HAIR[0]`; bank edge `SCENE_HAIR[2]`; tipi canvas
  `SAND` / `MUTED` with `TERRACOTTA` / `MAGENTA` / `TANGERINE` / `LAGOON` stripes; tent flaps
  `SAND`; doors `INK` / `DUSK`; ropes `DUSK`; guitar `SCENE_HAIR[2]` + `WOOD`; float rings `PINK` /
  `TANGERINE` / `SUN` on `SAND`; board `SUN` / `SAND` / `CORAL`; blade `TANGERINE`. The olive
  tokens came with T089 (`golden-hour.ts` and its `src/index.css` mirror, drift test in
  `tests/unit/tokens.test.ts`). Not
  ported: the `zTex` "z" sprites over the napper, the points-based guitar notes (now small `SAND`
  head-and-stem meshes) and the campfire sparks, all needing a 2D canvas texture jsdom lacks; the
  rare `cannonballSplash` gag is ported in T071 (a guest diver, not the cannonball act).
- **Rationale**: the owner chose the mock-up's look; without these values the target cannot be
  reproduced from the artifacts.

## R20. Dev-server e2e with a lazy `three`, and spotting the engine chunk

- **Decision**: `npm run e2e` runs on the Vite dev server. `three` is reached only through a dynamic
  import, so on a fresh cache Vite's dependency optimizer would discover it mid-test, re-bundle and
  reload the page ("new dependencies optimized, reloading"). `vite.config.ts` therefore sets
  `optimizeDeps: { include: ['three'] }` with a comment (stable dev-server e2e), and builders delete
  `node_modules/.vite` once after installing `three`, before the first e2e run.
  Requests for the scene engine are identified by one predicate in `tests/e2e/helpers.ts`,
  `isSceneEngineRequest(url)`: dev URLs `/node_modules/.vite/deps/three` or
  `/src/features/scenes/engine/`; preview (`E2E_PREVIEW=1`) URLs `/assets/scene-engine-*.js` (or the
  engine file name read from `dist/.vite/manifest.json`). The helper documents both modes next to it.
- **Rationale**: FR-024 (lazy load), SC-011; no flaky reloads; testable "no engine request on phone"
  and "engine request after first bar".
- **Alternatives considered**: matching "three" in any URL (hashed build names may not contain it);
  `manualChunks` (deprecated path under Rolldown, unnecessary with a named entry file).

## R21. Three.js optimisation pass (owner request 2026-11-28)

- **Decision**: make the scenes cheaper to draw without changing what they show (owner rule:
  beauty first; same crowds, moves, props, colours, gags and still pictures). The baseline bench
  (`tests/e2e/perf-scenes.spec.ts`, `npm run bench`) showed the cost in the GPU process under
  SwiftShader (about 11 s of CPU per second against 0.43 s for the renderer process), so the levers
  were draw calls, program switches, triangles and shaded pixels, then main-thread work on scroll
  and toggle. Numbers: `perf-baseline.md` "Three.js optimisation pass".
- **Draw calls**: one shared `THREE.Scene` with the lights (G2); opaque chibi parts as
  `InstancedMesh` batches by (geometry, class) with an exact instanced normal (G1); the face as two
  shared geometries (G9); rigid prop parts baked per prop group into vertex-colour meshes (G3,
  `rigid()` contract in the book); festoon halos instanced; translucent lycra single-pass (G5).
- **Pixels**: the sky draws last among opaque objects and its quad is cropped to the band above
  the horizon plus the two bottom corner squares (G7). Drawing it last alone saved nothing under
  SwiftShader (no early-z with `discard`); the crop did.
- **Tessellation (G4, R19)**: kept eye and cheek 6×4, hand 8×5, smile 4×8, ball 8×6 (a few pixels
  wide; differences limited to single sub-pixel facet pixels). Reverted: heads and hair stay
  18×14 / 18×10 (at 16 segments the card-stage heads showed faint outline rings), bush and tree
  blobs stay 18×14 (at 12×8 and 16×12 their toon band edges moved by a pixel).
- **Compile (T061 as built)**: canvas variants and the blit-with-map variant at creation. With
  `KHR_parallel_shader_compile`, `compileAsync` (draws held until it settles, at most 3 s) and the
  still-target variants at idle (2 s timeout), or at once in still mode. Without it (SwiftShader)
  the target variants stay in the boot: a blocking compile deferred to idle landed on the first
  drag step after ready (`perf.spec` drag step ~1.2 s, integration finding). The samples are the
  first seeded id with the most props per kind, so every optional prop's program is compiled
  (`tests/unit/scene-prewarm.test.ts`).
- **Engine and React**: build at the real size (P04); recolour in place on an attendance change
  (R4, `sameSceneButOutfits`); no double draw per scroll frame (P01); an unchanged layout publishes
  nothing (`sameLayout`) and goes straight from the measure rAF to the engine (`onLayout` sink);
  one DOM query per measure pass; one warm card engine reused between cards (`card-engine.ts`);
  the "Je viens" scene re-seed runs after the label paints (T083).
- **Alternatives considered and dropped**: a governor level lowering the pixel ratio (softens the
  picture, changes the governor contract); lazily built gag guests (risk on seeded draw order,
  ~1 ms gain); a 10 fps sky and water layer (changes the motion); freezing the calendar behind the
  card sheet (visible); per-colour merged head and torso geometries (break instancing by geometry).
  `useDeferredValue` for the toggle was tried and replaced by `afterPaint`: React's deferred render
  usually runs before the next frame, so it could not guarantee the label paints first.


## R22. Toggle and drag follow-ups (T092, 2026-11-29)

- **Decision**: keep object identities across saves and keep attendance out of FullCalendar's
  options, instead of deferring more work. Measured hot spot (Chrome trace, production build): a
  "Je viens" click re-rendered every FullCalendar week and day cell because (1) `store.update`
  re-parses the stored document, so festivals, people and rows all got new identities, and (2) the
  bar dots lived in `events[].extendedProps`.
- **Store**: `shareUnchanged(previous, next)` (`src/storage/store.ts`) re-uses every festival,
  person and row equal to its previous counterpart (same key, same own values, key order ignored)
  and each array whose items all survived in place; `update` applies the change to that shared
  document and `reload` (another tab) shares too. Stored format unchanged (no version bump).
- **Calendar**: `events` depends on `festivals` and `freshFestivalId` only. Bars read their
  attendees from an attendee board (`src/features/calendar/attendee-board.ts`: `attendeeLists`
  keeps the previous array of every untouched festival, `useFestivalAttendees` subscribes through
  `useSyncExternalStore`), updated in `RollingCalendar`'s layout effect so the new dot and its pulse
  paint in the same commit as the card's label. `FullCalendar` is wrapped in `memo`: with stable
  props a parent render (card open, toggle) no longer runs its option reducer and tree walk.
- **Result**: click task ~100 ms → ~22 ms; first toggle after opening a card median 1536 → 998 ms on
  a loaded machine (perf-baseline "Post-merge follow-ups").
- **Left as is, with the reason**: the first toggle can still meet the card stage boot (sync
  program link under SwiftShader, ~1 s of main-thread block right after the open animation). Kept:
  prewarming the card context at page idle would hold a second WebGL context from boot (and the
  30 s idle release would undo it for most users); a per-program incremental compile is not
  available through three's API. The drag step's cost is FullCalendar's internal `flushSync`
  re-render per drag state and the re-render of the stage picture whose cells the preview takes;
  deferring that picture to idle would show a stretched scene under the preview (visual cut).
- **Alternatives considered and dropped**: skipping the re-parse when the raw string equals the
  last one written (cheaper, but the in-memory transform output is not exactly the parsed shape,
  and another tab's change would still renew everything); `renderer.debug.checkShaderErrors =
  false` (the link wait only moves to the first `getActiveUniform`).
