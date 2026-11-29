# Data Model: Golden Hour Dancefloor design

**No stored change.** Festival, Person, Attendance and the `fft:data` document stay exactly as in
[../001-festival-calendar-ui/data-model.md](../001-festival-calendar-ui/data-model.md) and
[contracts/storage.md](../001-festival-calendar-ui/contracts/storage.md); `version` stays 1 and
there is no migration (FR-033). `src/domain/palette.ts` (person colours) is unchanged.

Everything below is **derived**, recomputed on render, never written to `localStorage`. All of it
lives in `src/domain/` (pure, no React, no DOM, no `three`) and is unit-tested with Vitest.

## Seed (`src/domain/seed.ts`)

| Function | Contract |
|---|---|
| `fnv1a(text: string): number` | 32-bit FNV-1a, unsigned; same text → same number on every platform |
| `mulberry32(seed: number): Rng` | `Rng = () => number` in `[0, 1)`; same seed → same sequence |
| `pick(rng, items)`, `range(rng, min, max)`, `shuffle(rng, items)` | consume the generator in a fixed way; `shuffle` returns a copy |

Seeds used: bars `fnv1a(festivalId)`; scene kind `fnv1a(festivalId)` (its own generator, one draw,
so every row and the card stage of a festival share one kind: FR-013, Story 5, T053); rest of the
scene `fnv1a(festivalId + ':' + segment)`; gags `fnv1a(festivalId + ':' + segment + ':gags')`; card
stage uses `segment = -1`.

## Golden hour palette (`src/domain/golden-hour.ts`)

The TypeScript mirror of the design tokens (constitution V v2.0.1). Every colour used by bars or
scenes is a named constant here; code under `src/features/` and `src/App.tsx` holds no colour
literal (unit test `tests/unit/no-color-literals.test.ts`, allow-list: `Person.color` passed through).

**UI palette** (each one has a CSS token in `src/index.css`, uppercase hex; listed in `CSS_TOKENS`):

| Constant | Hex | CSS token | Use |
|---|---|---|---|
| `SAND` | `#FFF1DC` | `--background`, `--sand` | page, calendar, sticky weekday header |
| `INK` | `#2B0F2E` | `--foreground`, `--ink` | text, ink text on light bars |
| `MUTED_INK` | `#7A4A6E` | `--muted-foreground`, `--muted-ink` | secondary text, weekday labels |
| `MUTED` | `#FBE3C4` | `--muted` | muted surfaces |
| `DUSK` | `#3D1A3A` | `--dusk` | header, toasts |
| `TANGERINE` | `#FF6B35` | `--primary`, `--tangerine` | primary action (ink text only) |
| `SUN` | `#FFC93C` | `--accent`, `--sun` | today disc, highlights |
| `CORAL` | `#FF5E5B` | `--coral` | decoration with ink text |
| `MAGENTA` | `#B5179E` | `--ring`, `--magenta` | focus ring, dark bar stop |
| `BLUSH` | `#FFB4A2` | `--secondary`, `--blush` | weekend tint, light bar stop |
| `TERRACOTTA` | `#C8553D` | `--terracotta` | decoration only (scrollbar, shadow tint); never under or as text (3.91:1 on sand, 4.35:1 with white, 3.98:1 with ink) |
| `TERRACOTTA_DEEP` | `#A94430` | `--terracotta-deep` | weekend weekday labels (5.31:1 on sand), dark bar stop (white 5.90:1) |
| `LAGOON` | `#2EC4B6` | `--lagoon` | water only |
| `MANGO` | `#FF9F1C` | `--mango` | light bar stop |
| `BERRY` | `#8E1B7A` | `--berry` | dark bar stop |
| `DESTRUCTIVE` | `#B3261E` | `--destructive` | destructive text and buttons (5.87:1 on sand) |
| `WHITE` | `#FFFFFF` | `--card`, `--popover` | surfaces, white text on dark bars |
| `OLIVE` | `#8A9A3B` | `--olive` | scene green (T089): river meadow (0.55 opacity), bushes, tree crowns |
| `OLIVE_DEEP` | `#6B7A2E` | `--olive-deep` | scene green (T089): darker bushes and tree crowns |

`CSS_TOKENS: Record<string, string>` (token name → constant) is the single list the drift test
walks: every entry must appear in `src/index.css` `:root` with the same uppercase hex. Besides the
rows above it also maps the shadcn `--card-foreground`, `--popover-foreground`,
`--primary-foreground`, `--secondary-foreground` and `--accent-foreground` to `INK`;
`--border`/`--input` (`#2B0F2E1A`) have no constant.

**Canvas-only palettes** (no CSS token: a canvas cannot read CSS variables; constitution V v2.0.1):

| Constant | Value |
|---|---|
| `SKY_DANCEFLOOR` | `{ top: '#3D1A3A', mid: '#B5179E', low: '#FF8A4C', sun: '#FFC93C', hill: '#5B1E4E', ground: '#A84A3E' }` |
| `SKY_CIRCUS` | `{ top: '#4A1A45', mid: '#E0457B', low: '#FFB25B', sun: '#FFD166', hill: '#7A2E52', ground: '#D2924A' }` |
| `SKY_RIVER` | `{ top: '#3D1A3A', mid: '#D9487A', low: '#FFB36B', sun: '#FFE08A', hill: '#6E2B55', ground: '#EBC07F' }` |
| `WATER_A`, `WATER_B`, `WATER_SUN` | `#14A39A`, `#5ED6C6`, `#FFD08A` |
| `SUN_DISC_LOW`, `SUN_DISC_HIGH`, `SUN_GLOW` | `#FF6B40`, `#FFE673`, `#FFCC80` (retro sun disc stops and glow, read as linear by the sky shader) |
| `SCENE_OUTFITS` | `#FF4FB5`, `#B388FF`, `#C77DFF`, `#A7E22E`, `#22C3E6`, `#06D6A0`, `#5ED6C6`, `#FFD166`, `#FF9F1C`, `#FFB4A2`, `#FF8FAB`, `#7FDBFF` |
| `SCENE_SKIN` | `#F7D7B8`, `#EDBB91`, `#D39A6A`, `#A86B45`, `#7A4A2E`, `#F2C7A5` |
| `SCENE_HAIR` | `#2B1B17`, `#5A3825`, `#C26A2F`, `#E8C26B`, `#1B1B1B`, `#8E3B5B`, `#F2A541` |
| `SCENE_PANTS` | `#3D1A3A`, `#1F3A68`, `#8E3B5B`, `#1F6F78`, `#5B2A6E`, `#2B2B52` |
| `PROP_COLORS` | named prop constants ported with the mock-up props (stripes, lycra, lanterns, wood, fire); each a named entry, never a literal in `engine/*` |

Rules (unit tests): no `SCENE_OUTFITS` entry equals a `PERSON_COLORS` entry, and each is at least 60
apart (Euclidean RGB distance, 0–255 channels) from every person colour, so a decoration outfit is
never mistaken for a person. Sky, water, skin, hair, pants and props are never used for attendee
meaning (only `CharacterSpec.outfit` carries it).

## Contrast (`src/domain/contrast.ts`)

| Function | Contract |
|---|---|
| `luminance(hex)` | WCAG 2.x relative luminance |
| `contrast(a, b)` | ratio ≥ 1 |
| `pickText(stops: string[]): '#2B0F2E' \| '#FFFFFF' \| null` | ink if `contrast(ink, s) ≥ 4.5` for every stop, else white if white passes every stop, else `null` |

## BarColors (`src/domain/bar-colors.ts`)

```ts
interface BarColors { from: string; to: string; text: '#2B0F2E' | '#FFFFFF' }
function barColors(festivalId: string): BarColors
```

`BAR_PAIRS` (exactly these 10 `[from, to]` pairs, built only from the named constants above):

| # | from | to | text |
|---|---|---|---|
| 0 | `SUN` | `TANGERINE` | ink |
| 1 | `SUN` | `CORAL` | ink |
| 2 | `SUN` | `BLUSH` | ink |
| 3 | `TANGERINE` | `BLUSH` | ink |
| 4 | `TANGERINE` | `MANGO` | ink |
| 5 | `CORAL` | `BLUSH` | ink |
| 6 | `CORAL` | `MANGO` | ink |
| 7 | `BLUSH` | `MANGO` | ink |
| 8 | `MAGENTA` | `BERRY` | white |
| 9 | `BERRY` | `TERRACOTTA_DEEP` | white |

- Worst stops: ink on coral 5.79:1 (light pairs), white on magenta 5.86:1 (dark pairs). `TERRACOTTA`
  is never a bar stop (fails 4.5:1 with both text colours).
- Rule: `pickText([from, to])` is never `null` and equals the table's text for every pair (unit
  test, SC-002). Every stop is a `CSS_TOKENS` value (unit test).
- Pair index = `fnv1a(festivalId) % 10`. Same id → same pair (SC-006). Pairs never use a person colour.

## Covered days (`src/domain/stage-layout.ts`)

`coveredDays(festivals: Festival[]): Set<IsoDate>`: every date from `startDate` to `endDate` of every
festival. Used by `dayCellClass` to make staged cells transparent (research R8).

## Stage layout (`src/domain/stage-layout.ts`)

```ts
interface Box { left: number; top: number; right: number; bottom: number }
interface CellBox extends Box { date: IsoDate; rowMonday: IsoDate }
interface SegmentBox extends Box { festivalId: string }
interface StageBox extends Box {
  festivalId: string
  segment: number      // week rows since the festival's start week (0, 1, …)
  days: number         // cells in this stage
  firstDate: IsoDate
}
function stageSpans(cells: CellBox[], segments: SegmentBox[], startDates: Map<string, IsoDate>): StageBox[]
function weekIndex(startDate: IsoDate, rowMonday: IsoDate): number
function coveredDays(festivals: Festival[]): Set<IsoDate>   // start and end days included
```

`CellBox`, `SegmentBox` and `StageBox` are exported types (the tests and `measure.ts` import them).

DOM read pass (`src/features/scenes/measure.ts`, research R6), the input of `stageSpans`:

```ts
function measureGrid(scroller: HTMLElement): {
  cells: CellBox[]                 // the 7 cells of each visible row
  segments: SegmentBox[]           // festival-bar boxes inside visible rows
  barBottoms: Map<IsoDate, number> // keyed by rowMonday: lowest bar bottom of rows with a bar
}
```

Boxes are `getBoundingClientRect()` minus the scroller's left/top (no `scrollTop` added: the canvas
covers the scroller box). Visible rows run from `topWeek()` to the last row whose top is above the
scroller's bottom edge. A bar's row is the row of the cell that contains it in the DOM; its festival id
is read with `closest('[data-festival-id]')`. Reads only, no DOM writes.

Rules (FR-015, FR-016, edge cases):
- A cell is owned by the segment whose box covers the cell's horizontal centre, lies vertically inside
  the cell's row, and has the smallest `top`; ties (should not happen) go to the smaller `left`.
- Consecutive owned cells of the same row with the same festival merge into one stage; the stage box
  is the union of those cells (full cell height).
- A festival has at most one stage per row; different rows give different `segment` values. When a
  festival owns two separate runs of cells in one row, only the widest run is kept (most readable
  scene; on equal width the earliest, not tested).
- Size thresholds are inclusive: exactly 72 × 56 px is kept.
- Cells owned by nobody produce no stage; segments not passed in (hidden behind "+N") never own cells.
- Stages narrower than 72 px or shorter than 56 px are dropped (research R7).

## SceneSpec (`src/domain/scene-spec.ts`)

```ts
type SceneKind = 'dancefloor' | 'circus' | 'river'
type Activity =
  | 'stomper' | 'armsUp' | 'spinner' | 'waver' | 'clapper' | 'shuffler' | 'totem' | 'dj'  // dancefloor
  | 'juggler' | 'poi' | 'hoop' | 'stilts' | 'slackline' | 'drums' | 'lyra'  // circus
  | 'swimmer' | 'paddle' | 'cannonball' | 'hammock' | 'tent' | 'guitar'     // river
type Prop = 'canopy' | 'sails' | 'speakers' | 'flags' | 'mandala'
          | 'bigTop' | 'festoon' | 'ring'
          | 'water' | 'jetty' | 'tipis' | 'bushes' | 'campfire'
type Gag = 'confetti' | 'cannonballSplash' | 'slacklineFall' | 'jugglerDrop'

interface SceneInput {
  festivalId: string
  camping: boolean
  musicStyle: string
  attendeeColors: string[]  // exact Person.color of people coming, display order
  segment: number           // -1 = card stage
  days: number              // 1..7 (card stage: 7)
  maxCharacters?: number    // default = the kind's cap (row 28/11/13, card 16/8/9); governor level 1 passes 3; always wins
}

interface CharacterSpec {
  activity: Activity
  x: number                 // 0..1 across the stage
  depth: number             // 0 front .. 1 back
  outfit: string            // hex: an attendee colour or a SCENE_OUTFITS colour
  attendee: number | null   // index in attendeeColors when this character stands for a person
  accessory: 'none' | 'crown' | 'bandana' | 'hat' | 'fringe'
  phase: number             // 0..2π
  speed: number             // 0.8..1.2
}

interface SceneSpec {
  kind: SceneKind
  kindFromRule: boolean     // true when camping / music style decided it
  sky: { top: string; mid: string; low: string; sun: string; hill: string; ground: string }
  sunX: number              // 0.25..0.75
  characters: CharacterSpec[]
  props: Prop[]
  stillTime: number         // seconds, 1.5..3.5: the pose drawn in still mode
  gags: { kind: Gag; at: number }[]  // seconds within the first 600 s, ~1 per 20 loops; gags[0].at ≥ 20
}

function sceneKind(camping: boolean, musicStyle: string, rng: Rng): { kind: SceneKind; fromRule: boolean }
function isPsyStyle(musicStyle: string): boolean
function sceneSpec(input: SceneInput): SceneSpec
```

Validation rules (each one a unit test):
- **Kind** (FR-013): `camping` → `river`; else `isPsyStyle` → `dancefloor`; else seeded among the three.
  `isPsyStyle` is case- and accent-insensitive: "Psytrance", "PSYTRANCE", "psy-trance", "Goa / Trance",
  "Progressive trance" → true; "Électro", "Rock", "" → false.
- **Determinism** (FR-014, SC-006): equal inputs → deep-equal specs; 10 festivals of the same kind →
  10 distinct specs.
- **Counts** (edge cases, FR-032; T081 owner decision "add more dancers", beauty before speed): per
  kind, from `COUNTS` in `scene-spec.ts`:

  | Kind | 1 day (seeded) | 2+ days | Row cap | Card cap (`segment = -1`) |
  |---|---|---|---|---|
  | dancefloor | 4–5 | `round(days × 4)`, min 6 | 28 | 16 |
  | circus | 2–3 | `round(days × 1.7)`, min 4 | 11 | 8 |
  | river | 2–3 | `round(days × 2)`, min 4 | 13 | 9 |

  The result is then `min(result, maxCharacters)`: `maxCharacters` always wins, so governor level 1
  (3) gives at most 3 even on a 28-dancer week. `maxCharacters` defaults to the cap. Examples:
  dancefloor 2 days → 8, 5 days → 20, 7 days → 28, card → 16; circus 3 days → 5, 7 days → 11;
  river 4 days → 8, 7 days → 13; any 7-day row or card with `maxCharacters: 3` → 3, and those 3 are
  the first 3 characters of the full crowd (same activity, outfit, accessory). Dancefloor always has
  exactly one `dj` (counted in the total). Our rows are far lower than the mock-up's (≈ 70 px of
  free height), so its dancefloor rule (6–15) looked sparse; circus acts and campers sweep more room
  each and grow less to stay readable.
- **Person colours** (FR-019, constitution V): a character's `outfit` equals an attendee colour only
  when `attendee` is set; at most one character per attendee; attendees beyond the character count
  get no character; sky and props never use attendee colours.
- **Stability on kind change** (edge case): changing only `camping` or `musicStyle` keeps `sunX`,
  `stillTime` and the outfit colour of every character both scenes have (the kinds have their own
  counts since T081): the kind has its own generator, and activities, outfits, the attendee
  shuffle and accessories are always drawn for `SLOTS` (28, the largest row cap) slots and then cut
  to the count, so no draw depends on the kind or the count before the props.
- **Scene-stream draw order** (as implemented, T038; T081 slots): `sunX`, `stillTime`, the one-day
  count draw (always taken), `SLOTS` activities, `SLOTS` outfits, the attendee shuffle of `SLOTS`
  indexes (those below the count keep their shuffled order), `SLOTS` accessories, 3 optional-prop
  draws (always 3, whatever the kind), then per character x jitter (±0.3/n around evenly spread
  shuffled slots), depth, phase, speed.
- **Activities**: dancefloor character 0 is always the `dj` (its activity draw is still taken),
  standing at `x = sunX` (sun behind the booth, as in the mock-up). One per scene ("ONCE" in the
  mock-up): `totem`, `stilts`, `slackline`, `drums`, `lyra`, `cannonball`, `hammock`; a repeat falls
  back to the least used repeatable activity of the pool so far (pool order on ties), without an
  extra draw, so a big crowd or troupe mixes every move (T081). Dancefloor pool: stomper, armsUp,
  spinner, waver (hands up in a V swaying together), clapper (hops and claps overhead), shuffler
  (psytrance shuffle kicks), stomper, armsUp, totem.
- **Props**: dancefloor `canopy` + `speakers`, then `sails` 85 %, `flags` 70 %, `mandala` 50 %;
  circus `bigTop` + `ring`, then `festoon` 80 % (the two other draws are taken and unused); river
  `water` + `tipis`, then `bushes` 80 %, `jetty` 60 %, `campfire` 60 %. Rendering only (no draw):
  the first `cannonball` jumps from the `jetty` prop and the first `guitar` plays by the
  `campfire` prop when present; otherwise the act brings its own (research R19 note k).
- **Accessories** (one draw each from the kind's pool): dancefloor none/none/bandana/crown; circus
  crown/fringe/hat/none; river hat/none/bandana/none.
- **Depth**: river water activities (`swimmer`, `paddle`, `cannonball`) 0–0.2, river land 0.45–0.75;
  circus 0.2–0.6; `dj` 0.8–0.9; dancefloor crowd on three rows (T081, mock-up `rows`): 0.05, 0.32,
  0.62 ± 0.05, the row being the character's x order modulo 3, so neighbours stand staggered and
  the back row peeks between the front one. The builder draws the front row larger (×1.12) and the
  back row smaller (×0.84).
- **Respectful imagery** (FR-020): the `Activity`, `Prop` and `Gag` unions are the whole vocabulary;
  nothing else can be drawn. `mandala` is an abstract radial string-art / petal pattern only (spec
  assumption "Mandala").
- **Gags** (FR-031): sorted by `at`, each from the scene's kind (`confetti` dancefloor,
  `slacklineFall` / `jugglerDrop` circus, `cannonballSplash` river); generated from the separate gag
  stream: first gag at 20–60 s, then every 40–80 s while under 600 s, rounded to 0.1 s. Every spec has at least one gag (`data-gag-at` reads `gags[0].at`) and at least one prop,
  without duplicates.
- **Sky** (R19): `top`, `sun`, `hill`, `ground` equal the kind's `SKY_*` constant; `mid` and `low` are
  mixed 25 % / 20 % toward the bar's `to` / `from`. The mock-up mixes `THREE.Color` values (linear
  space), so the unit test does not pin the colour space: it checks uppercase hex, each channel
  between the base and the bar colour (±1), and nearer the base. The implementation mixes in sRGB channels; the
  drift from the mock-up is checked on the screenshots (T046+).

## Runtime state (not data; `src/features/scenes/`)

`data-scene-state` and `data-scenes-ready` are **always** mirrored on the `scene-overlay` root (one
selector works on every project); the `scene-canvas` carries the same two attributes when it exists.

| State (`data-scene-state`) | Meaning | `data-scenes-ready` | Next |
|---|---|---|---|
| `off` | scenes not wanted here (below `SCENES_QUERY`); engine never imported | `"true"` | `loading` when the window widens |
| `loading` | waiting for first paint or the `scene-engine` chunk | `"false"` | `running`, `still`, `paused`, `unsupported` |
| `running` | animation loop on: at least one visible stage animates (calendar: hovered, played, intro or easing back, T090; card: always) | `"true"` after the first complete draw of every visible stage since the last stage change, else `"false"` | `paused`, `still`, `lost` |
| `still` | reduced motion, governor level 2, or (calendar, T090) no visible stage animating: one frame per layout change | same rule as `running` | `running` when a stage is hovered or played, or the setting changes |
| `paused` | zero visible stages, or tab hidden | `"true"` (nothing left to draw) | `running` / `still` when a stage becomes visible or the tab is shown |
| `lost` | WebGL context lost | `"false"` | `running` / `still` on restore |
| `unsupported` | WebGL unavailable at creation or the chunk failed to load | `"true"` | final for this page load (spec assumption) |

Rules:
- With zero visible stages after loading, the state is `paused` and `data-scenes-ready="true"`
  (the engine still loads so that scrolling to a festival does not wait for the chunk).
- `paused` is reached from `running` and from `still` (a hidden tab or an empty week in still mode
  is also `paused`); leaving `paused` returns to the mode that applies (`still` under reduced motion
  or governor level 2 or with nothing animating, else `running`). Resuming keeps the same stages,
  specs and hover.
- Stage motion (T090, calendar engine created with `hover: true`): per stage key a `mix` in [0, 1]
  (1 live, 0 its still picture) and a `lag` in seconds. A stage wants motion while hovered
  (`hover(key)`), while its festival is played (`play(id, ms)`: a jump ~2 s, a new festival's sunrise
  ~3 s), or during the intro (~2.5 s from the first complete draw; `calm()` on a press, wheel or key
  ends it). `mix` rises over 0.3 s and falls over 0.5 s on loop ticks (rAF time, at most 0.1 s per
  tick); scene time is frame time minus `lag`, and `lag` grows by `dt × (1 − smoothstep(mix))`, so a
  settling stage slows down while its cached still picture fades in over it. A stage with no motion
  draws its still picture (the still-target cache) even in animated frames; `StageMotion.prefill`
(intro only, neither hovered nor played) lets a live stage fill its missing still picture unseen; gags play only on moving
  stages, with the frame time. The marker `data-stage-active` mirrors "wants motion or `mix` > 0"
  (`onActive`). Reduced motion and governor level 2 drop every motion at once.
- `paused` with zero visible stages clears the canvas (one bare draw): no picture of the stages that
  scrolled away may stay on screen (T078). A hidden tab leaves the canvas as it is.
- Engine time comes from the `requestAnimationFrame` timestamp (or `performance.now()`), never
  `Date.now()`: the e2e `seed()` freezes `Date`.
- Stage input of the engine: `useStages` returns `{ stages: { box, freeHeight, spec }[], viewTop } | null`
  (`viewTop` = weekday header bottom in scroller coordinates; `null` until the first measure, which
  gates the engine creation; the chunk itself is fetched at the first idle period). The overlay owns
  `off` / `loading` / `unsupported`, the engine the rest.
- Built stage (Three.js optimisation pass, `engine/build-scene.ts`): `BuiltScene` is
  `{ scene: THREE.Group, camera, instances: { group, sync(), dispose() }, setSize, update,
  retint(next): boolean, dispose }`. `scene` is the stage root (named `stage`, no lights: the
  renderer's one shared scene holds them); `instances` draws the opaque chibi parts as
  `InstancedMesh` batches, outside `scene`. `retint(next)` recolours outfits in place and returns
  `false` when it cannot (a changed outfit paints gear, `OUTFIT_GEAR`).
- Engine sync rules: a new stage is built at its real box size; a spec equal to the built one but
  for `characters[i].outfit` / `attendee` (`sameSceneButOutfits` in `scene-spec.ts`) is retinted,
  any other change rebuilds. Either way it counts as a change (ready `false` then `true`).
  Exception (T091): a spec that only shrinks the crowd within the governor cap (same kind, sky, sun,
  props, gags, still time, days and attendees with their outfits; `capsOnly` in `scene-engine.ts`) keeps the built scene and its
  still picture, marked stale, and is no change; a stale stage is rebuilt at the next idle period
  only once it animates.
  `StageRenderer` adds `prewarm(scenes, targetsNow) → Promise | null`, `forget(built)`,
  `width` / `height` (from a `ResizeObserver`) and the `onResize` option; `FrameLoop` adds
  `touch()` and `recent()` (rAF time).
- Readiness for tests: `scenesReady(page)` waits for
  `[data-testid="scene-overlay"][data-scenes-ready="true"]`; it never hangs on phone, on an empty
  calendar or without WebGL, because those states report `"true"` on the root.
