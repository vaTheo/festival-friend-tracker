# Implementation Plan: Living scenes

**Branch**: `006-living-scenes` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/006-living-scenes/spec.md`, research in [research.md](./research.md).

## Summary

Replace the feature-003 festival scenes with seven living scenes: one character per attendee in
their colour, characters that play together, a click or tap reaction with a name bubble, before /
during / after ambiances with a viewer switch in the card, a per-festival scene choice in the form,
four week rows on desktop and three on phone, scenes on phones, full-density smooth drawing at
12 pictures a second (30 under the mouse).

Approach A (D71): move the prototype's engine and seven scenarios (branch `spike/scene-scenarios`)
and the measured savings (branch `opt/combined`) into `src/features/scenes`, behind the app's
existing overlay shell and single drawing surface (ADR-0006), keeping the 003 building blocks the
prototypes reuse and deleting the 003 behaviour. The code is cleaned to project rules on the way
(identity by person id, no colour literals, no functions inside functions, split long files).

## Technical Context

**Language/Version**: TypeScript strict (Vite, React 19)

**Primary Dependencies**: three (lazy `scene-engine` chunk), FullCalendar 7, react-hook-form + zod 4, shadcn/ui, Tailwind

**Storage**: `localStorage` document `fft:data` v2 → v3 (one optional field); Supabase sync unchanged (opaque `data` JSON, no SQL change)

**Testing**: Vitest + Testing Library (unit, jsdom scene-graph tests per scene), Playwright (desktop 1280×800, phone 375×812; WebGL off by default, scene specs opt in), `npm run screenshots` (+ `@gallery`), `npm run perf`, opt-in `@scenes` pixel suite

**Target Platform**: evergreen browsers, desktop and phone; WebGL2 optional (app usable without)

**Project Type**: single-page web app (static), one Supabase endpoint

**Performance Goals**: SC-004 (< 1 s scroll and card open with 50 festivals, 10 people, scenes on); SC-005 (16 scenes, one hovered: main thread ≤ prototype baseline ≈ 11 % of one core on the owner's laptop; idle = 0); ambient 12 fps on a shared beat, hover 30 fps

**Constraints**: full pixel density up to 2x, antialiasing on, multisampled still (~+100 MB graphics memory accepted, D69); one drawing surface for the calendar plus one warm card context; scenes decoration only (aria-hidden, never blocking input except a click that hits a character); reduced motion = stills; works without WebGL

**Scale/Scope**: 7 scenes (~10.8 k prototype lines to clean and split), shared engine (~2.9 k), groups usually 5-12 people (no cap), festivals 1 to many days, segments 40 px to 7 days wide

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1.*

| Principle | Status | How |
|---|---|---|
| I. Static frontend, storage, one endpoint | Pass | One optional field, version bump 2 → 3 with v2 still read (R14); no new network call; ambiance never stored |
| II. French UI | Pass | "Avant", "Pendant", "Après", "Scène", "Automatique", French scene names; contract delta in contracts/ui.md |
| III. Tests first | Pass | Every task starts with a failing test: pure domain (pick, ambiance, cast segment, cast diff, motion), per-scene scene-graph tests, e2e per story at desktop and phone (R19) |
| IV. Screenshot review | Pass | `npm run screenshots` per batch on touched states, `@gallery` for SC-002, reduced-motion stills after `data-scenes-ready` |
| V. Golden Hour, colour meaning, optional motion | Pass with amendment | All new colours as named constants; decor-vs-person distance test (R5); reduced motion stills; scenes aria-hidden; usable without WebGL. **Amendment needed**: "Phone at 375 px ... scenes there are optional" stays true; ADR-0006's "phones never download the engine" is superseded (R17) — ADR change, not a constitution change |
| VI. Spec as authority | Pass | spec.md updated with research answers (Clarifications "plan research"); SCENE.md files are part of the spec (FR-010) |
| Engineering constraints | Pass | `three` stays lazy; domain free of React; no `docs/`; book updated per batch (R21) |
| Delivery gates | Pass | typecheck, test, e2e before each commit touching `src/` or `tests/`; build before close |

No violation needs justification.

## Delivery steps (owner D71: four steps, each tested and committed)

1. **Engine and the seven scenes on desktop** (P1 stories 1, 2 and P2 story 3, P3 story 7):
   domain (v3 field, pick, cast diff, motion, cast segment, widths), building blocks moved, engine
   swapped on the single surface with quality floor, batching and scheduling, the seven scenes ported
   one per commit with their tests and `SCENE.md` "As built", click and bubbles, old behaviour and its
   tests deleted, docs rewritten. Rows 4 on desktop.
2. **Before / after and the ambiance switch** (story 4): shared ambiance acts in every decor, pure
   `ambianceFor`, memory store, card switch, cross-fade.
3. **Scene choice in the form** (story 5): form field, card read mode, sync round trip.
4. **Phones** (story 6): gate removed, 3 rows, narrow stages, tap path, phone screenshots, loss fallback.
Then: perf (SC-004, SC-005 on the owner's laptop), `@gallery`, owner review (SC-002, SC-010).

## Project Structure

### Documentation (this feature)

```text
specs/006-living-scenes/
├── spec.md              # feature spec (with session clarifications)
├── plan.md              # this file
├── research.md          # Phase 0 decisions R1-R23
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1 validation guide
├── contracts/
│   ├── ui.md            # UI contract delta
│   └── storage.md       # storage contract delta
├── scenes.md            # shared scene rules (part of the spec)
├── performance.md       # optimisation study
├── measurements/        # raw reports (study + plan research)
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
src/domain/
├── types.ts, schema.ts          # Festival.scene?, DATA_VERSION 3, tolerant zod field
├── scene-pick.ts                # NEW pickScene (FR-028), SCENE_KEYS, French names
├── ambiance.ts                  # NEW ambianceFor
├── scene-people.ts              # NEW cast, peopleDiff/peopleChange by person id, FAREWELL_S
├── motion.ts                    # NEW pure easing/timing helpers (deduplicated)
├── stage-layout.ts              # + castSegment, MIN_DECOR_WIDTH, MIN_CAST_WIDTH, widthClass
├── rows.ts                      # TARGET_WEEKS 4 / phone 3, phone max
├── golden-hour.ts               # + scene decor constants, - 003 skies
└── scene-spec.ts                # DELETED (isPsyStyle moves to scene-pick.ts)

src/features/scenes/
├── SceneOverlay.tsx             # shell kept; new markers; capture-phase click claim; no gate
├── NameBubbles.tsx              # NEW bubble layer (aria-hidden, z-20)
├── ambiance-store.ts            # NEW memory-only overrides
├── useStages.ts, measure.ts, after-paint.ts   # kept (cast diff replaces jump hand-off)
├── governor.ts                  # reduced to still-mode fallback (levels 0 | 2)
├── jump-request.ts, gag-mirror.ts             # DELETED
├── engine/
│   ├── scene-engine.ts          # entry kept; new stage model; loss retry cap
│   ├── renderer.ts              # single surface; dpr 2; antialias; aligned ticks; hover 30
│   ├── scenario.ts              # NEW scenario API (from spike types.ts)
│   ├── living-stage.ts          # NEW stage lifecycle (rebuild, change, farewell, clicks)
│   ├── still-picture.ts         # NEW multisampled still + depth blit with origin
│   ├── bounds.ts, picking.ts    # NEW
│   ├── batching.ts              # NEW multi-draw batches with fallback (replaces instancing.ts)
│   ├── background.ts            # NEW sky/ground/water/sun extracted from build-scene.ts
│   ├── characters.ts, props.ts, shaders.ts    # kept, looks seeded by person id
│   ├── kit.ts, hand-props.ts, marks.ts, accents.ts, scenery.ts, flowers.ts, animals.ts  # NEW (from spike)
│   ├── ambiances.ts             # NEW shared before/after acts
│   └── build-scene.ts, instancing.ts, activities/**  # DELETED
└── scenarios/<key>/             # 7 folders: SCENE.md + index.ts, layout.ts, acts.ts, reactions.ts, decor.ts

src/features/festival/
├── CardStage.tsx, card-engine.ts  # 220 px, whole cast, no governor coupling
├── AmbianceSwitch.tsx             # NEW radio group
├── FestivalCard.tsx               # switch under the stage, scene name in read mode
└── FestivalForm.tsx (+ schema)    # "Scène" select

src/features/shell/PageLoader.tsx  # gate without SCENES_QUERY

tests/unit/
├── scene-pick, ambiance, scene-people, motion, stage-layout (cast segment), rows, schema v3, store v2→v3, golden-hour decor distance, no-color-literals (0x)
└── scenes/<key>.test.ts          # per scene: cast, inside stage, bar band, determinism, click, walk-in/out, >12, ambiances, 60 Hz sampler

tests/e2e/
├── f6-scenes.spec.ts            # overlay markers, cast counts, rows, phone
├── f6-click.spec.ts             # click/tap claim and pass-through (FR-019..021)
├── f6-ambiance.spec.ts          # switch, reload, not synced
├── f6-scene-choice.spec.ts      # form, read mode, sync via page.route
├── screenshots.spec.ts          # updated states + @gallery
└── f3-*.spec.ts                 # rewritten or deleted per R19

book/src/specs/architecture/050-scene-overlay.md, 700-adr/ADR-0006, ADR-0007, ADR-0009, 800-limits-roadmap.md, 040-golden-hour-tokens.md
specs/001-festival-calendar-ui/contracts/ui.md (merged delta)
```

**Structure Decision**: single web project, existing feature folders. New engine files live in the
lazy `engine/` chunk; pure logic in `src/domain/`; React only in the overlay, bubbles, card and form.

## Agent routing (owner D70, D74)

- **Opus**: design and reflection, and the hard coding: engine port and single-surface scheduling,
  scenario ports (each scene's logic, packing beyond 12, width classes), ambiance acts, click claim.
- **Sonnet**: the reviewers of every batch, and the coding of easy, fully specified tasks: pure domain
  functions (pick, ambiance, rows, schema v3), colour constant moves, contract and book updates,
  deleting 003 tests, test runs and screenshot checks.

## Complexity Tracking

| Choice | Why needed | Simpler alternative rejected because |
|---|---|---|
| Capture-phase click claim on the scroller | FR-019..021: click a character without breaking calendar input | Pointer events on the canvas break FullCalendar drags and native scroll (R10) |
| Re-render ambient stages at held beat while hovering | One surface clears every frame | Replaced by per-stage last-beat copies in T132 (R8 option b): the re-render cost 2.2× the old engine while hovering |
| Multi-draw batching with fallback path | 3× fewer draw calls; Firefox lacks the extension | Batching only would triple draw calls in Firefox (R7) |
| Two width thresholds (decor 40 px, cast 90 px) | Phone one-day cells are about 49 px | One threshold drops phone decor entirely (R12) |
