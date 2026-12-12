# Implementation Plan: Shirt colour is the dot colour

**Branch**: `009-shirt-dot-colour` | **Date**: 2026-12-12 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/009-shirt-dot-colour/spec.md`, research in [research.md](./research.md).

## Summary

A person's colour and their shirt colour become one setting (owner D88). The picker's "Haut" row offers
the 20 app colours then "Torse nu"; "Ma couleur" goes away. Saving a colour sets `Person.color`, so every
dot and every scene shirt show it. "Torse nu" gives a bare torso and a white dot, and the colour stays
underneath (owner D89). The People-screen swatches change the same colour. The palette grows from 12 to
20 colours, and the picker gains tappable swatches under the "Haut" row (owner D90).

Approach (research R1-R19):

- **Data**: no new key, no new value, `DATA_VERSION` stays 4. The app writes only `shirt: 'own'` or
  `'bare'`. A 007 shirt stored as a palette hex is read as the person's colour, in memory, when the person
  is parsed (`personSchema`). Loading never writes, so nothing changes on disk until someone saves (R1-R3).
- **Save**: the picker keeps calling `setOutfit`. Its draft shirt may be a palette hex; the store runs the
  same normalising helper as the reader, so one write sets `color` and `shirt: 'own'` with one `updatedAt`
  and one sync change (R4).
- **Dots**: one pure helper, `dotColour(person)` = white while topless, else `Person.color`. Every dot
  site calls it. Light dots (white and the light new colours) get a 1 px ink border inside the sand ring,
  so one of the two edges is at least 3:1 on every background (R5, R6).
- **Colours**: the 8 new colours are fitted against the decor, item and scene-outfit colours (60 RGB
  rule). Six of them fail today and must be nudged (R7).
- **Picker**: the "Haut" row shows the person's live colour until touched, a dot beside it, and 21 round
  swatches under it in one radio group (R8-R11).

## Technical Context

**Language/Version**: TypeScript strict (Vite, React 19)

**Primary Dependencies**: React, Tailwind, shadcn/ui (`Dialog`, `Button`), zod 4, three (lazy scene chunk, unchanged); no new dependency

**Storage**: `localStorage` document `fft:data` stays version 4; one new reading rule for `Person.outfit.shirt` (data-model.md); Supabase sync unchanged (opaque `people.data`, no SQL change)

**Testing**: Vitest + Testing Library (palette, helpers, schema reading, store save, sync, dot renderers, picker, People screen, contrast); Playwright desktop 1280×800 and phone 375×812 (`npm run e2e`), the opt-in `@scenes` pixel suite (`npm run scenes`) for SC-003, `npm run screenshots` for every touched state

**Target Platform**: evergreen browsers, desktop and phone; WebGL optional (the picker's text preview names the colour)

**Project Type**: single-page web app (static), one Supabase endpoint

**Performance Goals**: the dot beside the row follows a press at once (same render); a saved colour shows on every dot and scene within 1 s (FR-002, SC-002); no new draw call, no new WebGL context

**Constraints**: colours only from `src/domain/golden-hour.ts` and `src/domain/palette.ts` (constitution V); white is never a stored person colour; each person colour ≥ 60 RGB from every decor, item and scene-outfit colour; every picker control ≥ 44 × 44 px; no horizontal scroll at 375 px

**Scale/Scope**: 20 colours, 21 shirt choices, 8 dot sites, 1 picker, 1 People form; groups of 5-15 people; about 12 new captures

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1.*

| Principle | Status | How |
|---|---|---|
| I. Static frontend, storage, one endpoint | Pass | No new key or value, so no version bump (R2): a 007 tab reads 009 data fully and strips nothing. 007 data is normalised in memory only; nothing is written on load (SC-005). Unknown shirt values are kept. No new network call |
| II. French UI | Pass | "Ma couleur" removed; 8 new colour names (D90); "Torse nu", "Haut", arrow names unchanged; one new label "Autre couleur" for a colour outside the palette (R8, reported to the owner). Delta in [contracts/ui.md](./contracts/ui.md), merged into the 001 and 007 contracts in the batch that ships it |
| III. Tests first | Pass | Each task starts with a failing test. The 007 tests that encode "the dot keeps `Person.color` while the shirt differs" fail by design and are rewritten in the same task, not deleted (FR-012) |
| IV. Screenshot review | Pass | White and light dots on a light bar, a dark bar, the card, the People line, the header and the picker; the picker swatches at 375 × 812; at 1280 × 800, 1920 × 1080 and 375 × 812 |
| V. Golden Hour, colour meaning | **Rule text out of date, amendment required (FR-011)** | The 3.1.0 text lets a shirt take a colour unrelated to the person's colour. 009 removes that freedom: the shirt and the dot are one colour, which is closer to the original rule. But "attendee dots MUST show the exact `Person.color`" no longer holds for a topless person (white dot). The People-screen and picker swatches show every person colour as a choice, which the current text does not cover either; the reword names them. Step 0 rewords the first rule of V and records 3.2.0 before any code. MINOR is a session call: the change also takes back the 3.1.0 shirt freedom, which the amendment policy could class MAJOR (4.0.0); reported to the owner (R16). White comes from the `WHITE` token; the ink edge from `INK`; no literal in `src/features/` |
| VI. Spec as authority | Pass | D88, D89, D90 and the accepted calls applied as written. One reading recorded: name bubbles carry no dot today, so FR-002's "name bubbles" needs no code (R13). Every task traces to a story or FR |
| Engineering constraints | Pass | Helpers in `src/domain/outfit.ts` (no React); store transform pure; no `docs/`; book updated in the docs task |
| Delivery gates | Pass | typecheck, test, e2e before each commit touching `src/` or `tests/`; build before close; no `supabase/` change, so no `test:sql` gate |

Re-check after Phase 1: data model, contracts and quickstart add no other violation. Principle V stays
out of date until step 0 lands; nothing in `src/` changes before it.

## Delivery steps

Each step is tested and committed by task id. Steps 3 and 4 can run in parallel once step 2 is merged;
their files are disjoint (dot renderers vs picker and People screen).

0. **Constitution** (FR-011): reword the first rule of principle V as in research R16; Sync Impact
   Report; 3.1.0 → 3.2.0. No code.
1. **The 20 colours** (FR-014): tests first (palette length and names, decor distance, readability),
   then the 8 colours in `src/domain/palette.ts`, each nudged as needed (R7). Final hex values recorded in
   data-model.md. Unit tests only.
2. **Data rules and save** (FR-002, FR-003, FR-008, FR-009, FR-010): `SHIRT_CHOICES`, `SHIRT_WORN`,
   `SHIRT_BARE`, `shirtAsColour`, `dotColour`, `needsDotEdge`, `choiceName` with the colour; tokens
   `BARE_DOT` and `DOT_EDGE`; `personSchema` ends with `shirtAsColour`; `setOutfit` normalises and
   compares colour and outfit; sync tests. Unit tests only.
3. **Dots everywhere** (FR-002, FR-003, FR-007, FR-013): `PersonDot` takes the edge rule; `FestivalBar`
   renders `PersonDot`; every site passes `dotColour(person)`; `scene-people.ts` comment. Unit tests, then
   the e2e dot checks.
4. **Picker and People screen** (FR-001, FR-004, FR-005, FR-015): picker draft with an untouched shirt,
   the 21 choices, `outfit-dot`, preview and text mode on the shown colour, the swatch radio group; People
   screen with 20 swatches, `freeColor`, form reset. Component tests and e2e.
5. **End to end** (US1-US5, SC-001..SC-006): new `tests/e2e/f9-shirt-dot.spec.ts`; rewritten 007 specs;
   SC-003 data sweep over 7 scenes × 3 ambiances × stage sizes; `f7-pixels` identity test (`@scenes`).
6. **Proof and close**: captures, contract merges, book pages and ADR-0011, dead code sweep, build,
   whole-branch review, final report with the session calls for the owner.

## Project Structure

### Documentation (this feature)

```text
specs/009-shirt-dot-colour/
├── spec.md              # feature spec (D88, D89, D90, accepted calls)
├── plan.md              # this file
├── research.md          # Phase 0 decisions R1-R19
├── research-notes/      # four raw research reports (written before D90, see research.md)
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1 validation guide
├── contracts/
│   ├── ui.md            # UI contract delta
│   └── storage.md       # storage contract delta, migration table
├── checklists/requirements.md
└── tasks.md             # Phase 2
```

### Source Code (repository root)

```text
.specify/memory/constitution.md   # step 0: principle V reworded, 3.2.0

src/domain/
├── palette.ts                    # 20 PERSON_COLORS, 20 COLOR_NAMES
├── outfit.ts                     # SHIRT_CHOICES = 20 colours + 'bare'; SHIRT_WORN, SHIRT_BARE;
│                                 # shirtAsColour, dotColour, needsDotEdge; choiceName(row, value, colour)
├── schema.ts                     # personSchema ends with shirtAsColour
├── golden-hour.ts                # BARE_DOT = WHITE, DOT_EDGE = INK; decor/item constants nudged if R7 needs it
└── scene-people.ts               # comment only (cites 007 FR-013 today)

src/storage/store.ts              # setOutfit normalises, compares colour + outfit, one updatedAt

src/features/
├── people/PersonDot.tsx          # 1 px ink border when needsDotEdge(color)
├── people/OutfitPicker.tsx       # draft with untouched shirt, 21 choices, outfit-dot, shirt-swatches group
├── people/OutfitPreview.tsx      # shown colour in the 3D preview and the text mode
├── people/PeopleScreen.tsx       # 20 swatches, dotColour on lines, freeColor, form reset key
├── people/IdentityPicker.tsx     # dotColour on the button and the list
├── festival/FestivalCard.tsx     # dotColour
├── festival/AttendeePicker.tsx   # dotColour
└── calendar/FestivalBar.tsx      # renders PersonDot with dotColour

tests/unit/
├── outfit.test.ts, people.test.ts (palette), schema.test.ts, store-v4.test.ts, sync-outfit.test.ts
├── contrast.test.ts, scene-colors.test.ts, bar-colors.test.ts
├── festival-bar.test.tsx, scene-people.test.ts, outfit-picker.test.tsx
├── scene-characters.test.ts, scenes/*.test.ts  # only if Character.colour is dropped (T188)
└── person-dot.test.tsx           # NEW edge rule

tests/e2e/
├── f9-shirt-dot.spec.ts          # NEW US1-US5, desktop and phone
├── f7-picker, f7-identity (tab order), f7-outfit-scenes, f7-sync, f6-cast, f3-identity, us5-people,
│   a11y (12 → 20 radios) (rewritten parts)
├── f7-pixels.spec.ts             # @scenes: SC-003 identity test replaces "fixed colour does not follow"
└── screenshots.spec.ts           # 56-60 states (white and light dots, picker swatches, 20 swatches)

tests/support/outfit-casts.ts     # comment: the 007 legacy mix; legacy hex pinned to the 12 colours of 007

book/src/specs/architecture/020-data-and-storage.md, 030-ui-contract.md, 040-design-system.md,
040-golden-hour-tokens.md, 050-scene-overlay.md, 700-adr/ADR-0005, ADR-0010 (amended),
700-adr/ADR-0011-shirt-colour-is-dot-colour.md (NEW, + 700-adr/README.md and book/src/SUMMARY.md)
specs/001-festival-calendar-ui/contracts/ui.md, specs/007-character-outfits/contracts/ui.md, storage.md,
data-model.md (pointers "amended by 009")
tests/AGENTS.md                   # new screenshot states
```

**Structure Decision**: single web project, existing folders. The colour rules are pure functions in
`src/domain/outfit.ts` next to the 007 shirt rules; the store keeps one save action; React files only
read the helpers. No engine file changes: the engine already draws the hex it is given.

## Agent routing (owner D74)

- **Opus**, data model, migration, helpers and anything reflective: the colour fitting and its nudges
  (R7), the helpers and the reading rule (R3, R5), `setOutfit` and the store tests (R4), the picker draft
  and the swatch radio group with the phone height budget (R8, R10), the SC-003 sweep and the pixel
  identity test, the final whole-branch review.
- **Sonnet**, simple well-specified work and every review: baseline gates, the constitution text (given
  in R16), sync tests, the dot renderers, the People screen, the e2e rewrites listed in R17, captures,
  contracts, book pages and ADR, dead code sweep, and the review after each batch.

## Risks

- **Six new colours fail the 60 RGB rule today** (R7): Jaune, Corail, Bleu ciel, Menthe, Lime and Noir
  sit 9 to 55 from decor, item or scene-outfit colours. Lime is 9 from the decor/item green `#A7E22E`;
  Noir is 14 from `#1E1222` and 40 from `#000000`. Nudging may not be enough while keeping the name true;
  then the decor or item constant moves instead. Every moved value is listed for the owner. If neither
  works, stop and ask: the spec says nudged, never dropped. Four conflicts are UI tokens reused as item
  colours (`CORAL`, `MANGO`, `LAGOON`, `INK`): the token never moves; the item gets its own constant,
  which changes that item's look. `#000000` is `SCENE_CLEAR` (transparent, never seen): Noir is the most
  likely stop-and-ask.
- **Light dots**: Jaune, Bleu ciel, Menthe and Lime are under 3:1 on white (1.5 to 2.1). They take the
  same ink edge as the white dot (allowed by FR-014). On the 8 px phone bar dot a 1 px edge leaves 6 px of
  fill; judge in the captures.
- **Phone height in the picker**: 007 keeps the preview, both rows and the footer on one 375 × 812 screen.
  21 swatches at 44 px need three lines (about 132 px). The preview gives up height first; if that is not
  enough, the rows area scrolls and the footer stays pinned. Decided from captures in the picker task.
- **Colours close to each other**: Jaune is 52 from Moutarde, Corail 43 from Rouge, Indigo 47 from Bleu.
  No rule forbids it (two friends may even share a colour); the name next to every dot tells people apart.
- **007 devices**: a topless person shows a coloured dot there; a 007 picker save of a hex shirt changes
  the colour on 009 devices; a 007 People form cannot keep a new colour (its form lists 12). All heal when
  everyone reloads; the release note asks it (R15).
- **Merge with `008-inclusive-wording`**: it touches `src/domain/outfit.ts`, `tests/unit/outfit.test.ts`,
  the 001 UI contract and the book's UI page. Rebase on main once 008 lands; new French text follows its
  inclusive wording.
- **007 hex-shirt people lose their old colour locally at the next save of anything** (not only their
  own): the store writes the whole document as read. Owner rule ("simply set the person's colour");
  server rows change only when that person is saved (contracts/storage.md).
- **A dot site missed**: it would show the hidden colour of a topless person. The e2e checks every site
  listed in contracts/ui.md, and the review greps `.color` in dot code.

## Complexity Tracking

| Choice | Why needed | Simpler alternative rejected because |
|---|---|---|
| Constitution V reworded (3.2.0) | FR-011; the white dot breaks "dots show the exact `Person.color`" | Leaving 3.1.0 makes every review flag the code |
| Ink edge on light dots, sand ring kept | No single ring colour reaches 3:1 on both light and dark backgrounds (R6) | Ink ring only fails on berry bars (2.14) and the dusk header (1.16) |
| Picker draft keeps "untouched" for the shirt | A picker opened only for the accessory must not undo a colour changed meanwhile in another tab or by sync | A snapshot at open silently reverts that colour on save |
