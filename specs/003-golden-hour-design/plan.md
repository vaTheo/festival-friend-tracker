# Implementation Plan: Golden Hour Dancefloor design

**Branch**: `003-golden-hour-design` | **Date**: 2026-11-28 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/003-golden-hour-design/spec.md`. Builds on features 001
([plan](../001-festival-calendar-ui/plan.md)) and 002 ([plan](../002-fullpage-edit-participants/plan.md)).
Visual target: [reference/mockup-golden-hour.html](./reference/mockup-golden-hour.html) and
[reference/mockup-1280.png](./reference/mockup-1280.png) (Direction C of
[reference/art-directions.md](./reference/art-directions.md)).

## Summary

This is the design PR that constitution principle V waited for (amended to v2.0.0 for it, clarified in v2.0.1). Five
layers, each shippable and screenshot-reviewed on its own:

1. **Tokens and identity (Story 1)**: the Direction C palette, radii, glows and motion durations
   replace the grey shadcn tokens in `src/index.css`, mapped onto shadcn names so every generated
   component follows; Shrikhand + Bricolage Grotesque via `@fontsource` (research R1–R2). Dusk header
   with an SVG string-art mandala, sun-disc today, gradient "wristband" bars with automatic text
   contrast from a seeded pair (R3), all styled through FullCalendar's class hooks because its class
   names are hashed (R4).
2. **Scenes (Story 2)**: one transparent WebGL canvas behind the scroller content, one scissored
   viewport per visible "stage" (a festival's run of days in one week row where it is the top bar),
   measured from the DOM in one read pass and laid out by a pure function (R5–R8). A pure, seeded
   `sceneSpec()` decides kind (camping → river, psy/trance → dancefloor, else seeded), characters,
   attendee outfits, props and gags (R9). Plain `three`, procedural toon chibis, lazily loaded (R10).
3. **Calm and robust (Story 4)**: still mode under reduced motion, pause when hidden or nothing is
   visible, frame-time governor, context-loss recovery, WebGL-free fallback, `data-scenes-ready`
   for tests (R11–R13).
4. **Micro-animations (Story 3)**: CSS-only sunrise bar, dot pulse, toast rise, undo spin, fine-pointer
   hover (R14).
5. **Gags and card stage (Story 5)**: seeded rare gags in the engine; a cuttable desktop card stage (R15).

Stored data does not change (no version bump). Every UI step goes through the Playwright verification
loop at 1280×800, 1920×1080 and 375×812 (constitution IV v2.0.1).

## Technical Context

**Language/Version**: TypeScript (strict), Node 24 — unchanged

**Primary Dependencies**: React 19, Vite 8, Tailwind 4, shadcn/ui, FullCalendar 7, react-hook-form +
zod, sonner — unchanged. **New**: `three@~0.187.0` (dependency, lazy chunk), `@types/three` (dev),
`@fontsource/shrikhand@^5`, `@fontsource-variable/bricolage-grotesque@^5`. **Removed**:
`@fontsource-variable/geist`.

**Storage**: `fft:data` version 1 — unchanged; no migration (FR-033)

**Testing**: Vitest (seed, contrast, bar colours, stage layout, scene spec, token drift), Playwright
(001/002 specs unchanged + new `f3-*.spec.ts` at desktop and phone, 1920×1080 blocks), screenshot loop
`@screenshots`, perf `@perf` with scenes animated

**Target Platform**: current desktop browsers with WebGL 1/2 for scenes; any current browser (desktop
or phone) for the app itself; static hosting

**Project Type**: single-page web app (frontend only)

**Performance Goals**: SC-004 (< 1 s scroll steps and card opening, 50 festivals, 10 people, scenes
on); SC-011 (first bar ≤ baseline × 1.10); scenes 30 fps cap, frame cost EMA < 12 ms or detail drops;
loop stopped within one frame when nothing is visible (SC-010)

**Constraints**: no network at run time (FR-028); French UI, no label change (FR-010); person colours
only on attendee dots and attendee characters (FR-007, FR-019); reduced motion → nothing moves
(FR-023); WebGL optional (FR-024); 375 px without horizontal scroll (SC-005); stable FullCalendar
options (ADR-0004)

**Scale/Scope**: ~10 people, up to 50 festivals, ~6–10 visible stages at once; touches `index.css`,
App shell, calendar, bar, card, sonner, people screens (styling only), new `src/domain/*` modules,
new `src/features/scenes/` and `src/features/shell/`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution **v2.0.1** (`.specify/memory/constitution.md`, amended for this feature: principle V
"Golden Hour Design, Meaningful Colour, Optional Motion"; principle IV now includes 1920×1080; 2.0.1
clarifies that the token set is `src/index.css` plus its drift-tested mirror `src/domain/golden-hour.ts`
and forbids colour literals in `src/features/**` and `src/App.tsx`, research R1):

| Principle | Check | Result |
|---|---|---|
| I. Frontend only, browser storage | No server, no network (fonts and `three` bundled, test R18); stored format unchanged, no version bump | PASS |
| II. French UI | No visible text added except decorative elements without text; no label changes; contract delta in [contracts/ui-delta.md](./contracts/ui-delta.md) applied to 001 `contracts/ui.md` | PASS |
| III. Tests first | Every task starts with a failing Vitest or Playwright test; pure logic (seed, contrast, bar colours, stage layout, scene spec, governor) in Vitest; DOM measure and `buildScene` have jsdom unit tests; each story has desktop + phone Playwright tests (Story 4 included: reduced motion and no-WebGL on phone) | PASS |
| IV. Screenshot review | Loop extended with scene, animation, no-WebGL and card-stage states at 1280×800, 1920×1080 and 375×812; still mode + `data-scenes-ready` make captures stable without sleeps | PASS |
| V. Golden Hour design | Tokens only (`src/index.css` ↔ `src/domain/golden-hour.ts`, drift test over `CSS_TOKENS`; bar pairs, skies, water and outfits are named constants of `golden-hour.ts`; `no-color-literals` unit test over `src/features/**` and `src/App.tsx`); dots keep exact `Person.color` + ring; person colour in scenes only on attendee characters (unit test); AA contrast unit-tested for tokens and every bar pair; reduced motion and fine-pointer gating; scenes decorative, `aria-hidden`, pointer-transparent, optional; phone usable | PASS |
| VI. Spec as authority | Tasks trace to stories / FRs / SCs of spec 003; spec assumptions recorded decisions are kept | PASS |
| Engineering constraints | `three` lazy and bundled; domain modules React- and DOM-free; SC-004 measured with scenes on; docs only in `book/` (ADR-0005, ADR-0006, page updates, SUMMARY.md) | PASS |

Post-design re-check (after research, data model and contracts): **PASS**, unchanged. No violation to
justify.

## Project Structure

### Documentation (this feature)

```text
specs/003-golden-hour-design/
├── spec.md
├── plan.md              # This file
├── research.md          # Phase 0 decisions R1–R18
├── data-model.md        # No stored change; derived seed, bar colours, stage layout, SceneSpec
├── quickstart.md        # Run and validate, incl. screenshot states
├── contracts/
│   └── ui-delta.md      # UI changes vs 001 contracts/ui.md (new data attributes, no label change)
├── perf-baseline.md     # NEW in the first task: npm run perf timings before any change
├── reference/           # art directions, mock-up, research notes (input, unchanged)
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (files touched)

```text
package.json                                   # + three, @types/three, @fontsource/shrikhand,
                                               #   @fontsource-variable/bricolage-grotesque; - geist;
                                               #   perf script runs scripts/check-bundle.mjs
vite.config.ts                                 # build.manifest: true (bundle split check);
                                               #   optimizeDeps.include ['three'] (stable dev e2e, R20)
scripts/check-bundle.mjs                       # NEW: manifest graph check: no three in the entry's
                                               #   static imports; scene-engine.ts only dynamic (R17)
AGENTS.md                                      # neutral-style rule -> Golden Hour token rule (T002)
playwright.config.ts                           # use.reducedMotion 'reduce'; --enable-unsafe-swiftshader
src/
├── index.css                                  # Golden Hour tokens (shadcn names + named tokens),
│                                              #   fonts, keyframes (sunrise, rays, dot-pulse,
│                                              #   toast-rise, spin-once; the mandala reuses
│                                              #   Tailwind's built-in spin), hover/pointer
│                                              #   gating, reduced-motion block, print rules; .dark removed
├── App.tsx                                    # dusk header + Mandala + display title; freshFestivalId
│                                              #   from addFestival; banner restyle
├── domain/
│   ├── seed.ts                                # NEW: fnv1a, mulberry32, pick, range, shuffle
│   ├── golden-hour.ts                         # NEW: palette constants, CSS_TOKENS, skies, water,
│   │                                          #   SCENE_OUTFITS/SKIN/HAIR/PANTS, prop colours
│   ├── contrast.ts                            # NEW: luminance, contrast, pickText
│   ├── bar-colors.ts                          # NEW: BAR_PAIRS, barColors(id)
│   ├── stage-layout.ts                        # NEW: coveredDays, weekIndex, stageSpans
│   └── scene-spec.ts                          # NEW: isPsyStyle, sceneKind, sceneSpec
├── lib/use-media-query.ts                     # + SCENES_QUERY '(min-width: 768px)',
│                                              #   REDUCED_MOTION_QUERY, FINE_POINTER_QUERY
├── features/
│   ├── shell/
│   │   └── Mandala.tsx                        # NEW: string-art SVG, aria-hidden, CSS rotation
│   │                                          #   (Tailwind spin; 2nd web = 0.75 × --dur-mandala = 90 s)
│   ├── calendar/
│   │   ├── RollingCalendar.tsx                # transparent events + eventClass/eventInnerClass,
│   │   │                                      #   viewClass, dayCellClass with coveredDays (keeps
│   │   │                                      #   range-start), dayCellTopContent (chip, sun disc;
│   │   │                                      #   dayCellTopInnerClass for the wrapper if needed),
│   │   │                                      #   dayHeaderClass, moreLinkClass, popoverClass; renders
│   │   │                                      #   <SceneOverlay> behind the scroller; passes fresh id
│   │   ├── grid-dom.ts                        # NEW: visibleTop, topWeek moved out (shared with
│   │   │                                      #   scenes/measure.ts, no behaviour change)
│   │   ├── FestivalBar.tsx                    # gradient wristband from barColors, data-bar-*,
│   │   │                                      #   ringed dots, sunrise + rays, dot pulse
│   │   └── MonthLabel.tsx                     # display font
│   ├── scenes/
│   │   ├── SceneOverlay.tsx                   # NEW: overlay root + canvas + stage markers; media
│   │   │                                      #   queries, lazy import, visibility, state attrs
│   │   ├── measure.ts                         # NEW: DOM read pass → CellBox[]/SegmentBox[]
│   │   ├── useStages.ts                       # NEW: dirty flags (scroll, resize, mutation, data) →
│   │   │                                      #   StageBox[] + SceneSpec per stage
│   │   ├── governor.ts                        # NEW: pure frame-time governor (levels 0/1/2)
│   │   ├── gag-mirror.ts                      # T071: renderer → overlay `data-gag` (no three)
│   │   └── engine/                            # lazy chunk; the only importers of `three`
│   │       ├── scene-engine.ts                # lazy entry: createSceneEngine(canvas, opts) →
│   │       │                                  #   { setStages, redraw, setMode, dispose }
│   │       ├── renderer.ts                    # context, scissor loop, 30 fps cap, governor,
│   │       │                                  #   still mode, context loss, ready signal
│   │       ├── build-scene.ts                 # SceneSpec + rect → THREE.Scene, camera, updaters
│   │       ├── characters.ts                  # procedural chibi + toon materials
│   │       ├── activities/gags.ts             # T071: gag schedule (GAG_S), GagPlayer hand-off
│   │       ├── activities/dancefloor.ts       # stomper, armsUp, spinner, totem, dj, confetti gag
│   │       ├── activities/circus.ts           # juggler, poi, hoop, stilts, slackline, drums, lyra, gags
│   │       ├── activities/river.ts            # swimmer, paddle, cannonball, hammock, tent, guitar, gag
│   │       ├── props.ts                       # canopy, sails, speakers, flags, big top, festoon,
│   │       │                                  #   water, jetty, tipis, bushes, campfire
│   │       └── shaders.ts                     # sky (rounded window, sun, dunes), water
│   ├── festival/
│   │   ├── FestivalCard.tsx                   # warm sections; CardStage at top (P3)
│   │   ├── CardStage.tsx                      # NEW (P3): gradient box + lazy second engine
│   │   ├── FestivalPanel.tsx                  # display title, warm sheet surface
│   │   ├── FestivalForm.tsx, AttendeePicker.tsx  # token classes only
│   └── people/{IdentityPicker,PeopleScreen,PersonDot}.tsx  # token classes; PersonDot ring
└── components/ui/{button,sheet,dialog,popover,sonner,input,checkbox,switch,textarea}.tsx
                                               # only where tokens are not enough (button glow and
                                               #   lift, sonner classNames + undo icon); noted in ADR-0005
tests/
├── unit/
│   ├── seed.test.ts                           # NEW
│   ├── contrast.test.ts                       # NEW: tokens AA + bans + outfits vs person colours
│   ├── bar-colors.test.ts                     # NEW: every BAR_PAIR valid, stops are tokens
│   ├── tokens.test.ts                         # NEW: index.css ↔ golden-hour.ts drift (CSS_TOKENS)
│   ├── no-color-literals.test.ts              # NEW: no colour literal in src/features, App.tsx
│   ├── governor.test.ts                       # NEW
│   ├── measure.test.ts                        # NEW: jsdom DOM read pass, stubbed rects
│   ├── build-scene.test.ts                    # NEW: three in jsdom, no renderer
│   ├── stage-layout.test.ts                   # NEW
│   ├── scene-spec.test.ts                     # NEW
│   └── festival-bar.test.tsx                  # NEW: gradient attrs, pulse only for new attendees
└── e2e/
    ├── fixtures.ts                            # + hadra (Psytrance, 14–18 July 2027)
    ├── fixtures.ts (seed)                     # + clock: 'fixed' | 'install' option
    ├── helpers.ts                             # + scenesReady, sceneState, sceneStages, disableWebGL,
    │                                          #   loseContext/restoreContext, isSceneEngineRequest
    ├── f3-webgl-smoke.spec.ts                 # NEW: SwiftShader gives a webgl2 context headless
    ├── f3-identity.spec.ts                    # NEW: Story 1 (fonts, header, sun disc, bars, dots, 375 px)
    ├── f3-scenes.spec.ts                      # NEW: Story 2 (overlay attributes, kinds, segments,
    │                                          #   overlap, alignment, determinism across reloads)
    ├── f3-scenes-input.spec.ts                # NEW: Story 2 (click, range select, drag, stretch,
    │                                          #   delete through the overlay; phone no engine load)
    ├── f3-motion.spec.ts                      # NEW: Story 3 (motion allowed, clock-controlled)
    ├── f3-robust.spec.ts                      # NEW: Story 4 (reduced motion, no WebGL, context loss,
    │                                          #   pause on hidden, a11y, lazy chunk)
    ├── f3-offline.spec.ts                     # NEW: FR-028 / SC-012
    ├── f3-gags-card.spec.ts                   # NEW: Story 5
    ├── cross-tab.spec.ts                      # + scene follows a camping edit made in the other tab
    ├── screenshots.spec.ts                    # + states 24–32; shoot() awaits fonts.ready +
    │                                          #   scenesReady and also captures 1920×1080 on desktop
    └── perf.spec.ts                           # scenes animated; SC-011 vs baseline
specs/001-festival-calendar-ui/contracts/ui.md # apply contracts/ui-delta.md
.specify/memory/constitution.md                # v2.0.0 + 2.0.1 (done in the plan step); Sync Impact
                                               #   Report kept, its ⚠ follow-ups ticked in T077
tests/AGENTS.md, .agents/skills/e2e-test-execution/SKILL.md   # 1920×1080 width, scenes-ready rule,
                                               #   reducedMotion default, SwiftShader note
book/src/
├── SUMMARY.md                                 # + ADR-0005, ADR-0006, design page
└── specs/
    ├── architecture/
    │   ├── 001-overview.md, 010-source-layout.md, 030-ui-contract.md   # update
    │   ├── 040-design-system.md               # NEW: tokens, fonts, bars, motion, scenes overview
    │   ├── 800-limits-roadmap.md              # phone scenes, glTF, night theme as later options
    │   └── 700-adr/
    │       ├── README.md                      # + rows
    │       ├── ADR-0003-shadcn-ui.md          # "neutral until design" consequence superseded
    │       ├── ADR-0005-golden-hour-design-tokens.md   # NEW
    │       └── ADR-0006-webgl-scene-overlay.md         # NEW
    └── dev-guide/003-testing.md               # 1920×1080, reduced motion default, scenes-ready,
                                               #   SwiftShader, WebGL-off helper
```

**Structure Decision**: same single frontend project. Pure logic goes to six new `src/domain/`
modules; everything that touches `three` lives under `src/features/scenes/engine/` and is reached only
through one dynamic import, so the first paint never waits for it.

## Delivery order (input for `/speckit-tasks`)

0. **Precondition** (T001): the other in-progress work (feature 002, other pane or session) is
   finished and committed: every 002 task ticked, only the 003 artifacts and the constitution
   uncommitted, no other agent active on the repo, ports 5173/4173 free, typecheck/test/e2e green.
   Stop and report otherwise.
1. **Setup**: perf baseline (`perf-baseline.md`), dependencies, Playwright flags, fixture `hadra`,
   helpers; prove WebGL works in headless Chromium with a tiny smoke test.
2. **Foundation** (blocking): `seed.ts`, `golden-hour.ts`, `contrast.ts` + tests; tokens in
   `index.css` + drift test; fonts.
3. **Story 1** (P1): header + mandala, calendar hooks (cells, chips, sun disc, weekday header, +N),
   `bar-colors.ts` + FestivalBar, dots ring, panels/forms/people/toasts/banner restyle; verification
   loop.
4. **Story 2** (P1): `stage-layout.ts`, `scene-spec.ts` + tests; SceneOverlay (state attributes,
   lazy import, markers), measure/useStages; engine skeleton (sky only, still mode, ready signal);
   then one scene kind at a time (dancefloor, circus, river), each with its own screenshot review;
   pointer-through and alignment e2e; verification loop.
5. **Story 4** (P2): pause/resume, governor, context loss, no-WebGL, a11y, lazy-chunk and offline
   tests; perf with scenes; verification loop.
6. **Story 3** (P2): sunrise, dot pulse (+ character jump), toast rise and undo spin, hover gating;
   verification loop.
7. **Story 5** (P3): gags; card stage (cuttable); verification loop.
8. **Polish**: contract update in 001 `ui.md`, book pages, ADR-0005, ADR-0006, SUMMARY, tests/AGENTS.md
   and skill updates, full validation (`typecheck`, `test`, `e2e`, `screenshots`, `perf`, `build`),
   owner screenshot review (SC-013).

## Complexity Tracking

No constitution violations to justify. The one structural addition (a WebGL engine) is required by
the spec (Story 2) and isolated behind a lazy import and a 4-method interface (ADR-0006).
