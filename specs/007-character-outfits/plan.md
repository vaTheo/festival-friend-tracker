# Implementation Plan: Character outfits

**Branch**: `007-character-outfits` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/007-character-outfits/spec.md`, research in [research.md](./research.md).

## Summary

Each person gets an outfit: a shirt ("Ma couleur", one of the 12 app colours, or "Torse nu") and one
item or "Rien" for each of six body places (head, face, hand, back, waist, wrists), from a fixed list
of 17 items. A character picker (a dialog, full screen on phones) shows a live preview of the
character and one row per feature with a previous and a next arrow. It opens from "Personnage" on the
People screen and from "Mon personnage" in the identity menu. A person who never saved an outfit keeps
a seeded surprise look, derived from the person id.

Approach (research R1-R34):

- **Data**: one optional `Person.outfit` object with stable ASCII keys. `DATA_VERSION` 3 → 4, old
  documents read as is. Unknown items are kept, shown as "Rien". `sameRecord` learns one nested level
  so structural sharing survives. Sync carries the outfit inside the person's `data`; no SQL change.
- **Engine**: a new `engine/outfits.ts` owns the 17 items. Each item hangs on an anchor parented to the
  body part that carries it, so every pose moves it for free. One engine pass, `dress()`, runs after
  each scene's update: item motion, glow, hand items set aside in busy hands, long items kept under
  the bar band, the flamingo ring kept level. Scenes only declare busy hands and item moments.
- **Picker**: a shadcn `Dialog` with a draft outfit in local state. The preview reuses the warm card
  engine (no third WebGL context) with a new preview-only `portrait` scenario.

## Technical Context

**Language/Version**: TypeScript strict (Vite, React 19)

**Primary Dependencies**: three (lazy `scene-engine` chunk), shadcn/ui (`Dialog`, `Button`), lucide icons, zod 4, Tailwind; no new dependency

**Storage**: `localStorage` document `fft:data` v3 → v4 (one optional field on `Person`); Supabase sync unchanged (opaque `people.data` JSON, no SQL change, R6)

**Testing**: Vitest + Testing Library (domain, store, sync, engine items, per-scene outfit sweeps, picker component); Playwright desktop 1280×800 and phone 375×812 (WebGL off by default, preview and scene specs opt in); `npm run screenshots` (new outfit states, 1920 copies); opt-in `@scenes` pixel suite; the 006 appbench copied for SC-004

**Target Platform**: evergreen browsers, desktop and phone; WebGL2 optional (the picker works without it, FR-018)

**Project Type**: single-page web app (static), one Supabase endpoint

**Performance Goals**: preview reflects a change within 100 ms (FR-005); a saved outfit shows in every scene within 1 s (FR-008, SC-003); SC-004: 16 festivals, every character in a full outfit, main thread and graphics process at most +10 % over the 006 build, measured in the same interleaved run (R32)

**Constraints**: at most two WebGL contexts (calendar + warm card/preview engine); no extra draw call per item with multi-draw; item colours are named constants in `golden-hour.ts`; poses stay pure in time (nothing carries over between frames); reduced motion = stills; items never above `bounds.ceiling(z)` nor outside the stage

**Scale/Scope**: 17 items over 6 places, 3 shirt kinds; 7 scenes + 2 shared ambiances + card stage + preview; groups of 5-12 people (no cap); about 40 new captures

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1.*

| Principle | Status | How |
|---|---|---|
| I. Static frontend, storage, one endpoint | Pass | One optional field, version 3 → 4, v2 and v3 still read, nothing rewritten on load (R2); unknown values kept (R3); no new network call; the surprise look and the picker draft are never stored |
| II. French UI | Pass | "Personnage", "Mon personnage", "Personnage de <nom>", row labels, 17 item names (FR-003), "Ma couleur", "Torse nu", "Rien", "Au hasard", "Annuler", "Enregistrer"; delta in [contracts/ui.md](./contracts/ui.md), merged into the base contract by the batch that ships it |
| III. Tests first | Pass | Each task starts with a failing test: domain (catalogue, surprise look, resolve, schema), store (v4, `setOutfit`, `updatePerson` keeps the outfit, `sameRecord`), sync (diff, merge, queue), engine (items, `dress`), per-scene sweeps with the tallest outfit, picker component; e2e per story at desktop and phone (R28-R29) |
| IV. Screenshot review | Pass | Capture matrix R31 at 1280×800, 1920×1080 and 375×812, stills after `data-scenes-ready`; every capture opened before a batch is committed |
| V. Golden Hour, colour meaning, optional motion | Pass with a recorded tension | Item colours as `OUTFIT_ITEM_COLOURS` in `golden-hour.ts`, ≥ 60 RGB from every person colour (R10); dots, bars and bubbles keep `Person.color` (FR-013, R7); reduced motion freezes items; preview `aria-hidden`; picker usable without WebGL. **Tension**: FR-002 lets a shirt take any of the 12 person colours, so friend A's colour can sit on friend B's shirt. The spec chose it; the plan keeps identification off the shirt (SC-006) and lists it in Complexity Tracking for the owner. No constitution amendment is made here |
| VI. Spec as authority | Pass | Session calls kept as written; reconciled research choices (R8, R12) follow the spec; each scene's `SCENE.md` gains its outfit paragraph (FR-020) |
| Engineering constraints | Pass | `three` stays lazy; `src/domain/outfit.ts` free of React and three; store transform pure; no `docs/`; book updated per batch (R33) |
| Delivery gates | Pass | typecheck, test, e2e before each commit touching `src/` or `tests/`; build before close; no `supabase/` change, so no `test:sql` gate |

Re-check after Phase 1: data model, contracts and quickstart add no violation.

## Delivery steps

Each step is tested and committed by task id. Step 4 can start once step 1 is merged, in parallel
with steps 2 and 3 (disjoint files).

1. **Outfit data and sync** (US4, FR-001..003, FR-012..015): `src/domain/outfit.ts` (catalogue, places,
   keys, `surpriseOutfit`, `resolveOutfit`, `lookKey`), tolerant `outfitSchema`, `DATA_VERSION` 4,
   nested `sameRecord`, `setOutfit` and `updatePerson` keeping the outfit, `PersonData` with
   `outfit`, `personChange`, wire schema; old-version fixtures moved 4 → 5. Unit tests only.
2. **Items on the characters** (US2, US3, FR-008..010, FR-013): `engine/outfits.ts` (17 items, anchors,
   merged vertex-colour geometries, topless torso), `dress()` pass in `living-stage.ts` (motion, glow,
   hand placement, sockets, level ring, ceiling fit), `CastMember.look`, `sameCast` and `CardStage`
   keyed on it, surprise look replacing `addAccessory`, scene accessory overrides removed, batching
   fallback kind `rim-vc`, `data-outfits` stage marker, colour constants. Unit tests for items, `dress`,
   living stage, batching guard.
3. **Scenes wear the outfits** (US2, FR-009..011, FR-020): per scene, `busyHands` and `itemMoment`
   declarations, same-kind swaps (chai, poi), the outfit sweep with the tallest cast and one pass per
   hand item, the `SCENE.md` "Outfit items" paragraph; the shared rule written once in
   `specs/006-living-scenes/scenes.md`. One scene per commit; scenes are disjoint lanes.
4. **The picker** (US1, US5, FR-004..007, FR-016..019): `OutfitPicker` dialog, rows and arrows, live
   region, footer, close paths, deleted-person close, entry points in `PeopleScreen` and
   `IdentityPicker`, preview through the renamed warm engine and the `portrait` scenario, no-WebGL text,
   App wiring `onSaveOutfit`. Component tests, `f7-picker`, `f7-identity`, `f7-sync`, `f7-outfit-scenes`.
   The `portrait` preview needs step 2's items; the rest of the picker does not.
5. **Proof and close**: capture matrix (R31), `f7-pixels` `@scenes`, SC-004 bench (R32), contract
   merge into `specs/001-festival-calendar-ui/contracts/`, book pages and ADR-0010 (R33),
   `npm run build`, final report listing the session calls for the owner.

## Project Structure

### Documentation (this feature)

```text
specs/007-character-outfits/
├── spec.md              # feature spec (with session clarifications)
├── plan.md              # this file
├── research.md          # Phase 0 decisions R1-R34
├── research-notes/      # five raw research reports (characters, scene-hands, data-sync, picker-ui, tests-perf)
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1 validation guide
├── contracts/
│   ├── ui.md            # UI contract delta
│   └── storage.md       # storage contract delta
├── measurements/app/    # step 5: appbench copy, .log and .json
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
src/domain/
├── outfit.ts                    # NEW catalogue, OUTFIT_PLACES, item keys, outfitSchema, surpriseOutfit, resolveOutfit, lookKey
├── types.ts                     # Person.outfit?, DATA_VERSION 4
├── schema.ts                    # personSchema + outfit (tolerant), withoutAbsentOutfit
├── document.ts                  # sameRecord compares one nested level
├── scene-people.ts              # CastMember.look, castOf carries it
└── golden-hour.ts               # + OUTFIT_ITEM_COLOURS

src/storage/store.ts             # accepts v2|v3|v4, setOutfit, updatePerson keeps outfit, useAppData.setOutfit

src/sync/
├── types.ts                     # PersonData = name | color | outfit
├── diff.ts                      # personChange sends outfit when present
└── schema.ts                    # personData keeps outfit (opaque, validated in merge)

src/features/scenes/
├── SceneOverlay.tsx             # data-outfits stage marker
├── engine/
│   ├── outfits.ts               # NEW item table, builders, wear(), dress()
│   ├── characters.ts            # chibi wears outfit (shirt / topless), addAccessory removed, busy flags reset in rest()
│   ├── scenario.ts              # Character.busyHands, itemMoment, wear; StageScene = SceneKey | 'portrait'; Scenario.zoom?
│   ├── living-stage.ts          # dress() after update, sameCast compares look
│   ├── batching.ts              # 'rim-vc' instanced kind for the no-multi-draw path
│   ├── hand-props.ts            # backpack tagged userData.slot 'back'
│   ├── ambiances.ts             # hammer busyHands, quiet sip moment
│   ├── scene-engine.ts          # SCENARIOS + portrait
│   └── portrait.ts              # NEW preview-only scenario (one character, zoom, back turn)
└── scenarios/<key>/             # 7 folders: busyHands / itemMoment lines, overrides removed (spin-jam, games), SCENE.md paragraph

src/features/festival/
├── card-engine.ts               # acquireWarmEngine (renamed, two owners documented)
└── CardStage.tsx                # cast keyed on look; afterOpenAnimation moved to a shared module

src/features/people/
├── OutfitPicker.tsx             # NEW dialog: preview, rows, footer, live region
├── OutfitPreview.tsx            # NEW warm-engine lease or no-WebGL text
├── PeopleScreen.tsx             # "Personnage" button, outfitId state
└── IdentityPicker.tsx           # "Mon personnage" item, outfitOpen state

src/App.tsx                      # onSaveOutfit wiring only

tests/unit/
├── outfit.test.ts               # NEW catalogue, surprise look, resolve, look key
├── schema, store-v2 (v4 block), people, store-sharing (sameRecord), sync-diff, sync-merge, store-sync
├── scene-people, living-stage, scene-batching (cost guard), scene-colors (item colours)
├── outfit-picker.test.tsx       # NEW wrap, random, cancel, unknown item kept
└── scenes/outfits.test.ts, scenes/outfit-checks.ts, scenes/<key>.test.ts (+ outfit sweep)

tests/e2e/
├── f7-picker.spec.ts, f7-identity.spec.ts, f7-sync.spec.ts, f7-outfit-scenes.spec.ts
├── f7-pixels.spec.ts            # @scenes, desktop, 2x
└── screenshots.spec.ts          # 50-54 outfit states

book/src/specs/architecture/020-data-and-storage.md, 030-ui-contract.md, 050-scene-overlay.md,
065-sync-client.md, 060-multi-device-sync.md, 040-golden-hour-tokens.md, 700-adr/ADR-0010-outfit-items.md
specs/001-festival-calendar-ui/contracts/ui.md, storage.md (merged deltas)
```

**Structure Decision**: single web project, existing feature folders. Pure outfit logic in
`src/domain/outfit.ts`; items and the `dress` pass in the lazy `engine/` chunk; React only in the
picker, its preview and the two entry points. The picker lives in `src/features/people/` because it
edits a person.

## Agent routing (owner D74)

- **Opus**, hard or reflective work: `sameRecord` nesting and the tolerant schema (R3, R4), the
  `dress` pass and hand placement (R12-R15), item geometry and motion (R10, R16), the batching
  fallback (R19), each scene's busy-hand declarations and item moments (step 3), the `portrait`
  scenario and the warm-engine lease (R22), the SC-004 bench analysis.
- **Sonnet**, simple well-specified work and every review: catalogue and `surpriseOutfit` (R8 fixes
  the odds), version bump and fixture moves, sync type and diff widening, `setOutfit`, the picker rows,
  footer, entry points and live region (contracts fixed), `SCENE.md` paragraphs, contract merges, book
  pages, test runs and capture checks, reviews of every batch.

## Risks

- **SC-004 at the noise edge**: a full outfit nearly doubles opaque slots per character. Levers in
  order: merge parts, skip stowed copies whose stow is "hide", bake body-attached rigid items (R19).
- **Under-declared busy hands**: a totem shows through a hug or a ring. The per-scene sweep fails when
  a visible hand item is in a busy hand (R28); captures at ring, conga, hug and lift moments.
- **Bar band**: tall items in raised arms. `dress` tilts then stows; tests switch from `HEAD_TOP` to
  the measured world box (R15).
- **Stale 006 devices** drop `outfit` on pull and erase it on their next save of that person;
  accepted as for 006's `scene` field, noted in the release note (R34).
- **Faces under kaleidoscope glasses** and wide items (mushroom hat, wings) in crowds: check captures.

## Complexity Tracking

| Choice | Why needed | Simpler alternative rejected because |
|---|---|---|
| Shirt may take another person's colour | FR-002 (spec: one of the 12 app colours) | A separate shirt palette contradicts the spec's choice; flagged to the owner instead (constitution V tension) |
| `sameRecord` compares one nested level | `Person.outfit` is an object; a flat compare loses structural sharing on every save and pull (R4) | Seven flat fields on `Person` clutter the type, the form and the sync payload |
| Tolerant slot schema (`z.string()`), not an enum | FR-015 keeps unknown items through save and sync | An enum with `.catch('none')` erases an unknown item on the next save |
| Several mesh copies per hand item (hand, socket) | Set aside without re-parenting or batch rebuild (R12) | Re-parenting changes the graph the batcher collected once |
| `rim-vc` instanced kind in the fallback path | Without multi-draw, vertex-coloured items would add about 100 draws per stage (R19) | Per-person item colours or plain toon parts multiply slots or geometries |
| Preview-only `portrait` scenario | A large, centred, uncluttered character (R22) | An existing scene with one person is small, off centre, and decor may hide items |
