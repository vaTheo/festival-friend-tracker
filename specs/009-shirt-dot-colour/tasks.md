---
description: "Task list for feature 009 shirt colour is the dot colour"
---

# Tasks: Shirt colour is the dot colour

**Input**: design documents in `specs/009-shirt-dot-colour/` (spec.md, plan.md, research.md, data-model.md, contracts/ui.md, contracts/storage.md, quickstart.md)
**Prerequisites**: feature 007 merged (main at `3267e8b` or later); branch `009-shirt-dot-colour` with the spec commits.
**Tests**: tests first for every behaviour (project rule, `tests/AGENTS.md`): write the failing test, see it fail for the expected reason, then implement. A 007 test that encodes "the dot keeps `Person.color` while the shirt differs" is rewritten in the same task, never deleted.
**Model tags (D74)**: `{opus}` for the data model and migration, the helpers and anything reflective (colour fitting, picker draft and swatch layout, SC-003 proof, final review); `{sonnet}` for simple well-specified work, docs and every review. Each batch closes with a `{sonnet}` review; an `{opus}` agent fixes what it finds.

## Format: `[ID] [P?] [Story] {model} Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 choose my colour by my shirt, US2 topless white dot, US3 one setting two places, US4 old data, US5 friends told apart (spec.md)
- Rules for every task: work in `/home/tvincent/code/festival-friend-tracker-009`; distinct `FFT_DEV_PORT` / `FFT_PREVIEW_PORT` per parallel agent (5189/4189 and up); Playwright with `--workers=2`; never open a visible browser window (D75); stage explicit paths only; tick the task in this file in the same commit; new French text follows the inclusive wording of branch `008-inclusive-wording`.

---

## Phase 1: Setup

- [x] T168 {sonnet} Record baseline gates in Notes below: `npm run typecheck`, `npm run test`, `npm run e2e` (counts, failures, duration). Record whether `008-inclusive-wording` is merged into main; if it is, rebase onto main first (research R19).
- [x] T169 {sonnet} Constitution (plan step 0, FR-011): through the `speckit-constitution` procedure replace the first rule of principle V in `.specify/memory/constitution.md` with the text of research R16; new Sync Impact Report head block (feature 009, owner decisions D88, D89), the 3.1.0 block moved under "Previous report"; version 3.1.0 → 3.2.0 and the date in the footer. No code.

---

## Phase 2: Foundational — colours, data rules and save (plan steps 1-2, blocks every story)

**Purpose**: the 20 colours, the reading rule, the dot helpers and the one-write save; unit tests only.

- [x] T170 {opus} The 20 colours (FR-014, research R7): tests first — `tests/unit/people.test.ts` expects 20 colours and the 20 names in order; the existing distance tests in `tests/unit/scene-colors.test.ts` and `tests/unit/contrast.test.ts` and the bar-stop test in `tests/unit/bar-colors.test.ts` turn red with the spec's hex values. The readability rule (contrast ≥ 3 on white, or the ink edge) is tested in T171 with `needsDotEdge`. Then add the 8 colours and names to `src/domain/palette.ts` (and its header comment: 20, not 12), nudging per R7 (person colour within its name first, else the smallest move of the conflicting decor or item constant in `src/domain/golden-hour.ts`, never a `CSS_TOKENS` token: an item that reuses `CORAL`, `MANGO`, `LAGOON` or `INK` gets its own item constant instead; `SCENE_CLEAR` is not moved; else stop and ask the owner). Write the final hex values and every moved constant into data-model.md "Person colours" and Notes below.
- [x] T171 {opus} Helpers and tokens (FR-002, FR-003, FR-007, FR-013, research R5, R6, R8): tests first in `tests/unit/outfit.test.ts` (rewrite the 007 cases `:58-79`: "Ma couleur", `'own'` in the choices, `'bare'` → `'own'` wrap, `#123456` named "Ma couleur") — `SHIRT_CHOICES` = 20 colours then `'bare'`, wrap both ways, `choiceName('shirt', value, colour)` (palette name, "Torse nu", the person colour's name for `'own'` and unknown, "Autre couleur" for a non-palette colour), the shirt row's step from a non-palette colour (next "Rouge", previous "Torse nu"; `stepChoice` alone gives "Orange", research R8) while the "Accessoire" row keeps the `stepChoice` unknown rule, `shirtAsColour` over every row of contracts/storage.md "Migration table" (same object back when nothing changes), `dotColour`, the invariant `resolveOutfit(p).shirt ?? BARE_DOT === dotColour(p)` over every stored shape as read by `personSchema` (research R5); in `tests/unit/contrast.test.ts` the edge check of R6 over SAND, WHITE, MUTED, BLUSH, DUSK and every `BAR_PAIRS` stop, and "each of the 20 colours has contrast ≥ 3 on white or `needsDotEdge`". Then `SHIRT_WORN`, `SHIRT_BARE`, `SHIRT_CHOICES`, `choiceName`, `shirtAsColour`, `dotColour`, `needsDotEdge` in `src/domain/outfit.ts`; `BARE_DOT`, `DOT_EDGE` in `src/domain/golden-hour.ts`.
- [x] T172 {opus} Reading rule and save (FR-002, FR-003, FR-009, FR-010, SC-005, research R3, R4): tests first — `tests/unit/schema.test.ts` (a hex shirt reads as the colour; unknown kept; tolerance cases unchanged), `tests/unit/store-v4.test.ts` (a v4 document with every shirt shape loads with no write, no backup key, no queued change; colour save = one write, `color` X and `shirt: 'own'`, one `updatedAt`, one queued change; "Torse nu" keeps `color`; a colour then restores it; swatch on a topless person keeps `'bare'`; unknown `#123456` survives a swatch save and an untouched save; no-op when colour and outfit are equal; a second store on the same storage reads the same `dotColour` and look). Rewrite the 007 cases that expected a hex back (`store-v4.test.ts:123-124`, `schema.test.ts:238`); `outfit.test.ts:90-91` (`resolveOutfit` of a raw hex shirt) stays valid since `resolveOutfit` is unchanged, but its comment says it is a raw, unread shape. Then `personSchema` ends with `shirtAsColour` (`src/domain/schema.ts`) and `setOutfit` normalises and compares colour and outfit (`src/storage/store.ts`).
- [x] T173 {sonnet} Sync (FR-008, US3-3, research R14): tests first in `tests/unit/sync-outfit.test.ts` with the fake transport — two devices, A saves orange through `setOutfit`, B later saves blue through `updatePerson`; after sync both hold blue and `dotColour` equals the look-key shirt on both; a pulled 007 row with a hex shirt reads as that colour and an unchanged pull writes nothing. Rewrite `sync-outfit.test.ts:133-138`. Confirm `src/sync/**` and `supabase/**` need no change.
- [x] T174 {sonnet} Review T169-T173 against FR-002, FR-003, FR-008..FR-011, FR-014, data-model.md and contracts/storage.md; typecheck and unit gates.

**Checkpoint**: the colour is one value in memory and in every save; nothing visible changed yet except the 20 colours on the People form.

---

## Phase 3: User Story 2 + User Story 1 — dots everywhere (plan step 3, P1)

**Goal**: every dot shows `dotColour`, with the ink edge on light dots.
**Independent Test**: quickstart rows FR-002, FR-003, FR-007.

- [x] T175 [US2] {sonnet} Dot renderers (FR-002, FR-003, FR-007, FR-013, contracts/ui.md "Dots everywhere"): tests first — new `tests/unit/person-dot.test.tsx` (ink border class only when `needsDotEdge`), `tests/unit/festival-bar.test.tsx:87-111` rewritten (dot = `dotColour`, a topless attendee is white with the border, `title` = name). Then `src/features/people/PersonDot.tsx` (edge rule, comment), `src/features/calendar/FestivalBar.tsx` renders `PersonDot`, and `dotColour(person)` in `FestivalCard.tsx`, `AttendeePicker.tsx`, `IdentityPicker.tsx` (button and list), `PeopleScreen.tsx` (line dot). Update the comment in `src/domain/scene-people.ts` and `tests/unit/scene-people.test.ts` (colour = `Person.color`, a topless member keeps it).
- [x] T176 [US2] {sonnet} e2e dots: rewrite `expectDots` in `tests/e2e/f3-identity.spec.ts:114-126` (compare with the dot colour, keep the sand-ring check, check the ink border on a white dot); add `tests/e2e/f9-shirt-dot.spec.ts` "white dot visible" (seeded topless person: computed white fill and ink border on the bar, card, People line, identity button; print media keeps the border; bar `aria-label` and `title` still name the person). Desktop and phone.
- [x] T177 {sonnet} Review T175-T176 (FR-002, FR-003, FR-007, FR-013, SC-004), gates incl. full e2e and captures of a topless person on a light bar, a dark bar, the card and the header at desktop and phone.

---

## Phase 4: User Story 1 + User Story 3 — picker and People screen (plan step 4, P1/P2)

**Goal**: choose the colour by the shirt, with the dot beside the row and swatches; the People screen changes the same colour.
**Independent Test**: quickstart rows FR-001, FR-004, FR-005, FR-015, SC-001.

- [x] T178 [US1] {opus} Picker row, dot and preview (FR-001, FR-004, US1-2, US1-3, US1-5, research R8, R9, R11): tests first — rewrite `tests/unit/outfit-picker.test.tsx` (lines 51-200: 21 choices, no "Ma couleur", `outfit-dot` with `data-dot` hex or `white`, untouched row follows a rerendered colour and a touched row keeps the draft, save sends `{ ...outfit, shirt: draft or stored }`, unknown shirt saved back, "Autre couleur", "Au hasard" over 21) and `tests/e2e/f7-picker.spec.ts:38-84,260-271` (opens on "Vert" for Léa, `data-value="#16A34A"`; previous from "Vert" is "Vert pomme"; wrap "Noir" → "Torse nu" → "Rouge"; new `data-outfit` values). Then `src/features/people/OutfitPicker.tsx` (draft with `shirt: string | null`, shown value, `outfit-dot`, `swatchOf` removed) and `src/features/people/OutfitPreview.tsx` (shown colour in 3D and text mode).
- [x] T179 [US1] {opus} Picker swatches (FR-015, research R10, contracts/ui.md "Swatches under the row"): tests first — component tests (21 radios in `shirt-swatches` named "Haut", tap selects and moves row, dot and preview, roving tabindex, arrows, Home, End) and `tests/e2e/f9-shirt-dot.spec.ts` "swatches" at desktop and phone (44 × 44 px, no horizontal scroll at 375 × 812, footer visible). Rewrite the picker tab-order tests (`tests/e2e/f7-picker.spec.ts:143-161`, `tests/e2e/f7-identity.spec.ts:65-78`: the checked swatch after "Haut : suivant") and the layout tests (`f7-picker.spec.ts:166-194` fit with the swatches, `:199-211` phone centring) to the chosen phone rule. Then the radio group in `OutfitPicker.tsx` and the phone layout; capture the picker at 1280 × 800 and 375 × 812, open the captures, and write the final phone rule into contracts/ui.md "Keyboard and touch".
- [x] T180 [US3] {sonnet} People screen (FR-005, US2-3, US3-1, US3-2, research R12): tests first — `tests/unit/people.test.ts` (`freeColor` over 20, form default = `Person.color`) and `tests/e2e/us5-people.spec.ts` (`:24` count 12 → 20; 20 swatches fit 375 px; swatch save on a topless person keeps the white dot); radio counts 12 → 20 in `tests/e2e/f3-identity.spec.ts:310` and `tests/e2e/a11y.spec.ts:65`. Then `src/features/people/PeopleScreen.tsx` (20 swatches, form keyed on `editing.id` and `editing.color`). Add to `f9-shirt-dot` "two places": swatch → picker row and preview; picker save → swatch `aria-checked`.
- [x] T181 {sonnet} Review T178-T180 (FR-001, FR-004, FR-005, FR-015, SC-001, contracts/ui.md "Outfit picker" and "People screen"), gates incl. full e2e and captures of the picker (row, dot, swatches, "Torse nu", a light colour) and the People form at desktop, wide and phone.

---

## Phase 5: User Stories 1-5 end to end (plan step 5)

- [x] T182 [P] [US1] {sonnet} `tests/e2e/f9-shirt-dot.spec.ts` stories: US1-1 save a colour (every dot and every `data-outfits` within 1 s, no reload), US1-2 cancel paths leave `fft:data` byte-for-byte unchanged, US2-1/US2-2 topless then a colour, US5 two friends in the same colour (bubbles and card names), SC-001 three taps on phone. Desktop and phone.
- [x] T183 [P] [US4] {sonnet} Rewrite the 007 specs (research R17): `tests/e2e/f7-outfit-scenes.spec.ts:5-9,86-126` (same colour, names tell apart; a swatch moves the shirt and the dot; topless stays white), `tests/e2e/f7-sync.spec.ts:84,119-155` (colour names, B's dots follow A; US3-3 two devices, later save wins with dot = shirt), `tests/e2e/f6-cast.spec.ts:101-125` (Sam's dot red from a legacy shirt); add `f9-shirt-dot` "007 data" (legacy cast of `tests/support/outfit-casts.ts`, each migration row, `fft:data` unchanged after load, no backup, empty queue) and reword the comment of `outfit-casts.ts`; pin its legacy hex draw (`:16`) to the 12 colours of 007 (`PERSON_COLORS.slice(0, 12)`), so the cast stays a document 007 could have written and the 50-outfit captures keep their colours.
- [x] T184 [US2] {opus} SC-003 and SC-006 proof: `f9-shirt-dot` "scene sweep" (7 scenes × 3 ambiances × desktop row, phone row and card stage, legacy cast: each look-key shirt equals that person's dot colour, `bare` ↔ white) and "20 colours" (a cast of 20, look key = dot = colour); replace `tests/e2e/f7-pixels.spec.ts:80-110` by the identity test of research R17 (identical pixels for `{ X, 'own' }` and legacy `{ Y, X }`, positive control moves); run `FFT_DEV_PORT=5189 npm run scenes` and record the result in Notes.
- [x] T185 {sonnet} Review T182-T184 (US1-US5, SC-001..SC-006), gates incl. full e2e.

---

## Phase 6: Polish and proof (plan step 6)

- [x] T186 [P] {sonnet} Screenshot states 56-60 of quickstart section 3 in `tests/e2e/screenshots.spec.ts`; re-shoot the 007 picker, People and outfit states (`53`, `53b-picker-elf-hat-topless` now with a white dot, `53c`, `53d-people-personnage`, `54b-invite-people`, `50-outfit-*`, reword their comments, e.g. `screenshots.spec.ts:587`); list the new states in `tests/AGENTS.md`; copy captures to `/tmp/ratatouille/bootstrap-fft-t/009/` and open each one; fix and repeat until clean.
- [x] T187 [P] {sonnet} Contracts and book (research R18): merge contracts/ui.md into `specs/001-festival-calendar-ui/contracts/ui.md`; "Amended by 009" lines and changed lines in `specs/007-character-outfits/contracts/ui.md`, `contracts/storage.md`, `data-model.md`; book pages `020-data-and-storage.md`, `030-ui-contract.md`, `040-design-system.md`, `040-golden-hour-tokens.md`, `050-scene-overlay.md`; pointers in ADR-0005 and ADR-0010; new `book/src/specs/architecture/700-adr/ADR-0011-shirt-colour-is-dot-colour.md` listed in `700-adr/README.md` and `book/src/SUMMARY.md`. No `docs/` folder.
- [x] T188 {sonnet} Dead code and leftovers: no "Ma couleur", `outfit-swatch` or `swatchOf` left (`grep -rn` over `src tests`); drop `Character.colour` (`src/features/scenes/engine/characters.ts:350`) only if no `src/` code reads it, and then move its test reads to `CastMember.colour` (`scene-characters.test.ts:88`, `scenes/outfits.test.ts:207`, `scenes/dance-circle.test.ts:165`, `scenes/camp.test.ts:183`, `scenes/living-festival.test.ts:246`); otherwise keep it; no colour literal, no `any`; `npm run build` and `scripts/check-bundle.mjs` green.
- [x] T189 {opus} Whole-branch review against spec.md (every FR and SC), plan.md, data-model.md, contracts and the constitution 3.2.0, with fresh eyes; findings fixed; then final gates alone on the machine: `npm run typecheck`, `npm run test`, `npm run e2e`, `npm run scenes`, `npm run screenshots` (captures opened), `npm run build`. Per-FR/SC verdict table in Notes, and the list of session calls for the owner: "Autre couleur", any nudged colour or moved decor/item constant (and any item whose look changed), the name-bubble reading (R13), the phone picker layout, Moutarde gaining the edge, constitution 3.2.0 MINOR vs 4.0.0 MAJOR (R16), and the loss of the old `Person.color` of 007 hex-shirt people at the next save on the device.

---

## Dependencies and execution order

- T168 → T169 → Phase 2 (T170 → T171 → T172 → T173) → T174.
- After T174: Phase 3 (T175 → T176 → T177) and Phase 4 (T178 → T179 → T180 → T181) run in parallel; their files are disjoint except `PeopleScreen.tsx` and `IdentityPicker.tsx` (T175 changes only the dot lines; T180 runs after T175 is merged).
- Phase 5 after Phases 3 and 4: T182 and T183 in parallel, then T184, then T185.
- Phase 6 last: T186 and T187 in parallel, then T188, then T189.

## Parallel examples

```text
Phase 3 with Phase 4: the dot lane (T175-T177) and the picker lane (T178-T179) at once.
Phase 5: T182 and T183 at once.
Phase 6: T186 and T187 at once.
```

## Implementation strategy

1. MVP = Phases 1-2 + T175 + T178: one colour in data, dots follow it, the picker row sets it.
2. Then the swatches and People screen (T179-T180), the end-to-end proof (Phase 5), polish and docs (Phase 6).
3. Stop and fix at each review; never leave the app red between commits.

## Notes

(Filled during implementation: baseline gates, final colour values, moved constants, `npm run scenes` result, verdict table.)

### Baseline gates (T168, 2026-12-12, branch 009-shirt-dot-colour at fb06d0d, main at 3267e8b)

- `008-inclusive-wording` is NOT merged into main (origin/main head is 3267e8b, the branch tip a4224df is on no other branch): no rebase done. Re-check before the final merge; rebase then if it has landed.
- `npm run typecheck`: clean, about 15 s CPU.
- `npm run test`: 93 files, 1920 tests passed, 35 s.
- `npm run e2e` (ports 5186/6186, `--workers=2`, machine under load): 482 passed, 82 skipped, 4 failed in 24.2 min. The 4 failures are load flakes: `f6-click.spec.ts` reduced-motion bubble (desktop and phone, 30 s timeout) passed on rerun alone; `f2-participants.spec.ts:46` "the card picker sets exactly the ticked people" is intermittent at baseline (failed in the full run on both projects, then passed on desktop and failed on phone in one rerun, failed on desktop and passed on phone in the next; it reads `dotTitles` right after `page.reload()` and gets an empty list). Not caused by 009; keep in mind when T174 and later review runs show it.

### The 20 colours (T170, 2026-12-12)

- Final values (data-model.md "Person colours"): Jaune `#CAB700`, Corail `#F32451`, Fuchsia `#C026D3`, Indigo `#4F46E5`, Bleu ciel `#68A7EA`, Menthe `#3BE183`, Lime `#9CE569`, Noir `#020202`. The 12 of 007 are unchanged (pinned by `people.test.ts`).
- Red before green: with the spec values, `scene-colors.test.ts` (decor: 9 pairs, items: 7 pairs) and `contrast.test.ts` (scene outfit `#A7E22E` 9 from Lime) failed; `bar-colors.test.ts` stayed green, since no spec value equals a bar stop.
- Nudge rule: smallest RGB move from the spec value with hue ±14°, lightness ±0.1, saturation ±0.3, and ≥ 45 RGB from every other person colour (scratch search, exhaustive at step 1). Bleu ciel is a judgement call: the smallest pass `#45EDFF` (move 50) is a light cyan next to "Cyan", so `#68A7EA` (move 55, a softer sky blue).
- Moved constants: `EYE` `#1E1222` → `#28162C` (14.7 RGB; animal eyes only, `engine/animals.ts`; no SCENE.md describes the eye colour, so none changed). `SCENE_CLEAR` left `SCENE_DECOR_COLORS` (D91), value unchanged; `scene-colors.test.ts` now asserts it is out of the list. No `CSS_TOKENS` token moved, no item got its own constant, no item look changed.
- Why Noir is `#020202`, not `#171717`: every black is within 60 of `EYE`, so step (b) is needed either way. Keeping `#171717` needed `EYE` moved 46 (to a purple), the `ink` item split from `INK` (28) and `DOG_EAR` moved (5); `#020202` needs only `EYE` 14.7, and stays off `#000000` so it never equals the transparent clear colour in a pixel read.
- Owner calls for T189: Jaune `#CAB700` is a dark gold 45 RGB from Moutarde; Corail `#F32451` 45 from Rose; the Bleu ciel pick; Noir near pure black; the eye colour lift.
- To keep the app green, 12 → 20 already done here (T180 still owns its layout checks): radio counts in `us5-people.spec.ts:24`, `f3-identity.spec.ts:310`, `a11y.spec.ts:65`; and two 007 picker tests that counted the row: `outfit.test.ts:58-60` (`slice(1, -1)`), `outfit-picker.test.tsx:91` (random `1.5 / 22`). T171 and T178 rewrite them anyway. Left for T180: the comment "12 colour swatches" in `PeopleScreen.tsx:55`. Left for T187: `040-golden-hour-tokens.md:145` still says `SCENE_CLEAR` sits next to the decor list (it is now outside it).
- Gates: typecheck clean; `npm run test` 93 files, 1923 passed; e2e `us5-people`, `f3-identity`, `a11y`, `f7-picker`, `f7-identity`, `f7-outfit-scenes`, `f7-pixels`, `f6-pixels`, `f6-cast`, `f7-sync` (desktop + phone, `--workers=2`): 111 passed, 7 skipped. Captures `10-people-screen` and `13-edit-form` at desktop and phone opened: 20 swatches wrap in 3 rows on phone, no horizontal scroll; light colours have no edge yet (T171/T175).

### Helpers and tokens (T171, 2026-12-12)

- `src/domain/outfit.ts`: `SHIRT_WORN`, `SHIRT_BARE`, `SHIRT_CHOICES` (20 colours then `'bare'`), `choiceName(row, value, colour)` (overloads: the item row needs no colour, the shirt row must pass one; `'own'` and unknown values read the colour's name, a colour outside the 20 "Autre couleur"), `stepShirt` (the shirt row's own unknown rule: next "Rouge", previous "Torse nu"; `stepChoice` unchanged for "Accessoire"), `shirtAsColour` (same object back when nothing changes, idempotent), `dotColour`, `needsDotEdge`. `src/domain/golden-hour.ts`: `BARE_DOT = WHITE`, `DOT_EDGE = INK`.
- Red before green: the new `outfit.test.ts` and `contrast.test.ts` cases failed on the missing exports and on "Ma couleur"; green after. The SC-003 invariant test reads shapes with `shirtAsColour(personSchema.parse(...))`; once T172 puts `shirtAsColour` inside `personSchema` the extra call is a no-op (idempotent), so T172 may drop it.
- Bridge for T178: `src/features/people/shirt-row-007.ts` keeps the picker on its 007 row ("Ma couleur" first, `SHIRT_ROW_007`, `choiceName007`) so no visible change and no picker test changes in this task. T178 moves `OutfitPicker.tsx` and `OutfitPreview.tsx` to `SHIRT_CHOICES`, `stepShirt` and `choiceName('shirt', value, colour)`, and deletes the module together with the "Ma couleur" wording in the `OutfitPicker.tsx` comments (`randomLook` doc comment, about line 33, and the "Haut" swatch comment, about line 40) (review T174).
- Gates: typecheck clean; `npm run test` 93 files, 1974 passed; e2e `f7-picker`, `f7-sync`, `f7-identity`, `f7-outfit-scenes` (desktop + phone, `--workers=2`): 47 passed, 1 skipped. No visible change (the tokens are not drawn until T175, the picker is bridged), so no capture taken.

### Reading rule and save (T172, 2026-12-12)

- `personSchema` ends with `.transform(shirtAsColour)` (`src/domain/schema.ts`); `setOutfit` (`src/storage/store.ts`) builds `shirtAsColour({ ...person, outfit: outfitSchema.parse(outfit) })` and is a no-op only when `color` and `outfit` both equal the stored ones (a person without outfit still writes the plain look). The SC-003 invariant test in `outfit.test.ts` now reads shapes with `personSchema.parse` alone.
- Red before green: 10 new or rewritten cases in `schema.test.ts` and `store-v4.test.ts` failed on the hex shirt kept as is; green after. `store.update` always rewrites `fft:data`, so the store-level no-op check compares the stored person and the empty queue, not the raw string (key order differs from a hand-written seed).
- To keep the suite green, minimal edits ahead of T173/T183 (they still own the full rewrite): `sync-outfit.test.ts:133-138` (both devices hold colour `#16A34A` and shirt `own`), `f7-sync.spec.ts:84` (the shirt travels as Léa's colour; module helper `colourOf`), `f7-outfit-scenes.spec.ts` header, "two friends in one outfit" (both dots red, names tell apart) and the recolour test (Sam's 007 red follows Rose).
- Visible in the bridged picker (until T178): after a colour save the "Haut" row reads "Ma couleur" in that colour, since the shirt is now stored `own`.
- Gates: typecheck clean; `npm run test` 93 files, 1989 passed; e2e `f7-picker`, `f7-sync`, `f7-identity`, `f7-outfit-scenes`, `f7-pixels`, `us5-people`, `f6-cast`, `f3-identity` (desktop + phone, `--workers=2`): all passed after the edits (first run 69 passed, 6 failed in the 3 tests above; rerun of the 4 touched or cast specs 60 passed, 6 skipped). Captures `26b-full-outfit-cast` (row, card) and `53-picker` at desktop and phone opened: dots match the read colours, nothing broken.

### Sync (T173, 2026-12-12)

- Tests only: `tests/unit/sync-outfit.test.ts` gains "picker colour then form colour: the later wins everywhere" (both devices blue, `dotColour` blue) and "a pulled 007 hex shirt reads as the colour; an unchanged pull is the same object". `sync-outfit.test.ts:133-138` was already rewritten in T172. `src/sync/**` and `supabase/**` need no change (confirmed, untouched).
- No red step: T172's `personSchema` transform already made these hold, so they passed on first run (a first failure was my test using a non-palette colour, `#F97316`; the palette orange is `#EA580C`).

### Picker row, dot and preview (T178, 2026-12-12)

- `OutfitPicker.tsx`: draft `{ outfit, shirt: string | null }`; shown look = touched draft, else `shirtRowValue(person)` (new in `src/domain/outfit.ts`: `'bare'` when the live stored shirt is bare, else the live colour in palette case); row steps with `stepShirt`, names with `choiceName('shirt', value, colour)`; `outfit-dot` (`data-dot` hex or `white`, `size-4`) replaces `outfit-swatch`; `swatchOf` and the bridge `shirt-row-007.ts` removed; "Au hasard" draws over `SHIRT_CHOICES` (21). `OutfitPreview.tsx` takes the shown look (`ShownLook`): 3D wears `castMember({ ...person, color: shown colour, shirt: 'own' | 'bare' })`, text mode shows the same dot and "Haut : <couleur ou Torse nu>"; `data-outfit` = `<shown>|<item>`.
- Save: an untouched "Haut" row sends the live stored shirt (`(person.outfit ?? NO_OUTFIT).shirt`), so the row shows and saves the same thing even after a pull turned the person topless (unit test); a touched row sends the palette hex or `'bare'`, which `setOutfit` turns into `color` + `'own'`.
- Red before green: the rewritten `outfit-picker.test.tsx` (25 tests) failed 16 on the old row ("Ma couleur", no `outfit-dot`); green after. `shirtRowValue` cases added to `outfit.test.ts`.
- To keep e2e green ahead of their owners: `f7-sync.spec.ts:136,159` read "Vert" instead of "Ma couleur" (T183 rewrites); `screenshots.spec.ts` 53b presses "Haut : précédent" five times to reach "Torse nu" (T186 re-shoots). In `f7-picker.spec.ts` the "Enregistrer" test also presses five times, and "keeps an unknown stored item" now saves Vert pomme (`shirt: 'own'`, `color: '#65A30D'`).
- Gates: typecheck clean; `npm run test` 94 files, 2012 passed (with the dots lane's uncommitted T175 files in the tree); e2e `f7-picker`, `f7-identity`, `f7-invite`, `f7-outfit-scenes`, `f7-sync` (desktop + phone, `--workers=2`, private dev server on 5201 with `--bypass-lock`, since the dots lane's Vite holds the command lock): 65 passed, 1 skipped. Captures `53-picker`, `53b-picker-elf-hat-topless`, `53c-picker-no-webgl` at desktop and phone opened: "Vert" with its green dot, "Torse nu" with a white ringed dot, text mode dot and line agree.
- For T179: the "Haut" label id is inside `ChoiceRow` (`useId`); the swatch group needs it for `aria-labelledby`, so lift it or pass it in. Tab order and layout tests of `f7-picker.spec.ts:157-228` and `f7-identity.spec.ts:65-78` are untouched.

### Picker swatches (T179, 2026-12-12)

- `src/features/people/ShirtSwatches.tsx` (new): `role="radiogroup"` `shirt-swatches`, named by the row's "Haut" label (`ChoiceRow` now takes `labelId`, made with `useId` in `PickerContent`); 21 `shirt-swatch` radios over `SHIRT_CHOICES`, `aria-label` from `choiceName`, a `size-6` `PersonDot` of `dotColour` (white with the ink edge for "Torse nu") in a 44 px button; checked swatch scaled with a 2 px ink ring. Roving tabindex, arrows wrap, Home/End; "Autre couleur" checks none and "Rouge" holds the tab stop. A pick sets `draft.shirt` like the arrows, with no announcement.
- Phone rule (contracts/ui.md "Keyboard and touch"): no scroll; seven swatches per line, three lines, between the two rows; the preview keeps its 007 bounds and still reaches its 384 px cap at 375 × 812; rows block centred. Desktop: seven per line in the right column.
- Red before green: 6 new unit tests in `outfit-picker.test.tsx` failed on the missing radiogroup; e2e `f9-shirt-dot` "swatches" (3 tests) and the rewritten tab-order tests in `f7-picker.spec.ts` and `f7-identity.spec.ts` failed on desktop against the T178 picker (5 failed), green after.
- Gates: typecheck clean; `npm run test` 94 files, 2017 passed + 1 failed (`app.test.tsx` "header shows the title", passed 7/7 rerun alone: load); e2e `f7-picker`, `f7-identity`, `f9-shirt-dot` (31 + 12 passed, 1 skipped), `f7-invite`, `f7-sync`, `a11y`, `f7-outfit-scenes` (44 passed), desktop + phone, `--workers=2`. Captures `53-picker`, `53b-picker-elf-hat-topless`, `53c-picker-no-webgl` at desktop and phone opened: swatches in 3 lines of 7, checked ring readable on Vert and on the white "Torse nu", footer in view on phone.
- For T180/T181: the People screen swatches are separate (`PeopleScreen.tsx`); the picker's swatch group could be reused there only if its radios get the form's semantics, so not shared now.


### Review fixes (T177, 2026-12-12)

- No important finding. Minor ones fixed: `expectWhiteDot` in `tests/e2e/f9-shirt-dot.spec.ts` also checks the sand ring (`box-shadow`), on bar, print, card, People line and header, desktop and phone (seen red with `ring-ink` in `PersonDot`); new capture state `26c topless dot` in `tests/e2e/screenshots.spec.ts` (Léa, me, topless: light bar Nuits sonores, dark bar Hellfest, header, Hellfest card scrolled to "Qui vient"); `PersonDot` comment notes the bar's 8 px dot keeps a 6 px fill under the border.
- Gates: typecheck clean; `npm run test` 94 files, 2023 passed; e2e `f9-shirt-dot`, `f3-identity` (desktop + phone, `--workers=2`): 42 passed, 6 skipped. Captures `26c-topless-dot-bars-header` and `26c-topless-dot-card` at desktop and phone opened: white ringed dot reads on both bars, in the header and in the card list.
- Left as a separate ticket: `f6-cast.spec.ts:88`, `:105` and `f6-scenes.spec.ts:346` fail identically on main `dd4b2f4` (no stages in the three-row case).

### SC-003 and SC-006 proof (T184, 2026-12-12)

- `tests/e2e/f9-shirt-dot-scenes.spec.ts` (new; its own file so each software-GL load stays in one test under the timeout): "scene sweep (SC-003)" — 7 scenes, legacy cast `a` of `outfit-casts.ts`, calendar row (desktop project, phone project) then card stage in "Avant", "Pendant", "Après": every `data-outfits` shirt equals that person's bar dot and card dot (`bare` ↔ white); "20 colours (SC-006)" — a cast of 20 in shirt `own`, look key `<colour>|none` on row and card, each card dot and each visible bar dot in that colour. Desktop + phone, `--workers=2`: 28 passed (2.3 min). quickstart.md rows SC-003 (data) and SC-006 (scenes) point to this file.
- `tests/e2e/f7-pixels.spec.ts`: the four 007 shirt cases are replaced by the R17 identity test, one per scene (`@scenes`): `{ X, 'own' }` and the legacy `{ Y, X }` give 0 changed pixels and the same first bar dot X; the positive control `{ Z, 'own' }` moves at least `MIN_PIXELS` and its dot is Z.
- Red check (tests written after T172/T175, so the red step is a mutation): with `.transform(shirtAsColour)` removed from `personSchema`, the camp sweep failed (Léa's dot orange, shirt violet) on desktop and phone and the camp identity test failed (dot red, expected blue); green again once restored.
- `FFT_DEV_PORT=5186 npm run scenes` (desktop, 1 worker): 28 passed, 2 failed in 4.7 min; the 2 failures were the first two tests of the run, `f6-pixels.spec.ts` "camp, 8 people" (cast stage poll timed out at 5 s on the cold first load, machine under load); `f6-pixels.spec.ts` rerun alone: 9 passed. So the `@scenes` suite is green, the 7 identity tests included.
- Gates: typecheck clean; `npm run test` 94 files, 2023 passed.

### Review T182-T184 and its fixes (T185, 2026-12-12)

- Review finding (important): T184 was not delivered (work in progress left uncommitted). Fixed by committing T184 (`58eb624`), then re-running the review gates on that clean commit. Minor: none in T182/T183 code.
- Coverage: US1, US2, US5, SC-001, SC-002 in `f9-shirt-dot.spec.ts` (T182); US4 and SC-005 in the 007 rewrites and "007 data" (T183); SC-003 data half and SC-006 in `f9-shirt-dot-scenes.spec.ts`, SC-003 pixel half in `f7-pixels.spec.ts` (T184); SC-004 in `contrast.test.ts` and the sand-ring checks of `f9-shirt-dot.spec.ts` (T177).
- Gates on `58eb624`, tree clean: typecheck clean; `npm run test` 94 files, 2023 passed; `npm run e2e` (ports 5186/6186, `--workers=2`): 553 passed, 83 skipped, 2 failed in 28.0 min — the two baseline flakes of T168: `f2-participants.spec.ts:46` (passed on desktop and phone rerun with 1 worker) and `f6-click.spec.ts:349` phone reduced motion (30 s timeout on the canvas hook; passed 2/2 rerun alone; no file under `src/features/scenes` or that spec differs from main). `npm run scenes`: see T184.
- Captures `26b-full-outfit-cast` (row, card), `26c-topless-dot` (bars-header, card), `50-outfit-camp-a/b`, `53-picker`, `53b`, `53c`, `53d` at desktop and phone: dots and shirts agree, white ringed dot readable, swatches in 3 lines of 7 on phone. Nothing to fix.

### Whole-branch review and final gates (T189, 2026-12-12)

- Findings fixed (`35ae6dc`): the People-screen swatches of the five light colours (Moutarde, Jaune, Bleu ciel,
  Menthe, Lime; Lime 1.52:1) had no edge on the white form, while the same colours carry the ink border as dots
  and picker swatches (FR-014, constitution V "every control meets contrast"). They now draw the 1 px ink border
  (`needsDotEdge`). Tests red before the fix: unit `people-swatches.test.tsx` (21) and e2e `us5-people` "light
  swatches keep an ink edge" (desktop + phone). The 001 contract still called the preview's `data-outfit` "the
  draft's raw shirt|item"; now the shown value (hex or `bare`). Minor: the last "Ma couleur" test comment
  (`scene-people.test.ts`) reworded.
- No other finding: every dot site passes `dotColour` (grep of `.color` / `backgroundColor` in `src/features`:
  only the People swatches, which show palette colours, and the picker's shown colour); `personSchema` is the
  one door for local reads and pulls (`src/sync/merge.ts`); `setOutfit` no-op compares colour and outfit; no
  colour literal, no `any`; `src/sync/**`, `supabase/**` untouched.

| Req | Verdict | Evidence |
|---|---|---|
| FR-001 | met | `SHIRT_CHOICES` (`outfit.ts`), `outfit.test.ts`, `outfit-picker.test.tsx` 21 choices, `f7-picker` wrap |
| FR-002 | met | `dotColour` at 8 sites; `setOutfit` + `shirtAsColour`; `f9-shirt-dot` US1-1 (dots, `data-outfits`, 1 s, no reload) |
| FR-003 | met | `dotColour` bare → `BARE_DOT`; `store-v4` colour kept; `f9-shirt-dot` US2-1/US2-2 |
| FR-004 | met | `outfit-dot` in `ChoiceRow`; unit same-render follow; `f9-shirt-dot` cancel paths byte-for-byte |
| FR-005 | met | `PeopleScreen` 20 swatches, form key on colour; `us5-people` US2-3; `f9-shirt-dot` "two places" |
| FR-006 | met | `f9-shirt-dot` US5, `f7-outfit-scenes` same colour, names tell apart |
| FR-007 | met | `PersonDot` edge; `person-dot.test.tsx`; `f9-shirt-dot` white dot on bar, card, People, header, print; title/aria-label |
| FR-008 | met | `sync-outfit.test.ts` later save wins, dot = look key; `f7-sync` two devices |
| FR-009 | met | `personSchema` transform; `schema.test.ts`, `store-v4.test.ts` migration rows; `f9-shirt-dot-legacy` "007 data" |
| FR-010 | met | `resolveOutfit` NO_OUTFIT; `outfit.test.ts`; `f7-invite` |
| FR-011 | met | constitution 3.2.0, principle V rewritten, 3.1.0 exception removed, white dot the stated exception |
| FR-012 | met | 001 and 007 contracts amended (T187, T189); 007 tests rewritten (T176, T178, T183, T184); grep clean |
| FR-013 | met | `BARE_DOT`, `DOT_EDGE` tokens; `no-color-literals`, `tokens` unit tests green; French labels |
| FR-014 | met | 20 colours, `people.test.ts`, `scene-colors.test.ts` (60 RGB), `contrast.test.ts` (3:1 or edge), `bar-colors.test.ts`; edge now also on People swatches (T189) |
| FR-015 | met | `ShirtSwatches.tsx` radiogroup; unit roving/Home/End; `f9-shirt-dot` "swatches" 44 px, no scroll at 375 |
| SC-001 | partly | three taps on phone in `f9-shirt-dot`; the 15 s real-phone timing is the owner's check after release |
| SC-002 | met | `f9-shirt-dot` US1-1 (every dot and look key within 1 s); `f7-sync` other device after one sync |
| SC-003 | met | `f9-shirt-dot-scenes` sweep (7 scenes × 3 ambiances × row/phone/card, data); `f7-pixels` identity (`npm run scenes` 30/30) |
| SC-004 | met | `contrast.test.ts` sand or ink ≥ 3 on SAND, WHITE, MUTED, BLUSH, DUSK, every bar stop; e2e computed edges |
| SC-005 | met | `store-v4` load writes nothing; `f9-shirt-dot-legacy` `fft:data` unchanged, no backup, empty queue |
| SC-006 | met | unit colour rules; `f9-shirt-dot-scenes` "20 colours" (cast of 20, look key = dot = colour); capture `59b` |

- Final gates on the clean tree (machine quiet, load 1.3 at start, own ports 5186/6186): typecheck clean;
  `npm run test` 95 files, 2044 passed; `npm run e2e -- --workers=2` 554 passed, 83 skipped, 3 failed in 28.2 min,
  the baseline flakes of T168 (`f2-participants.spec.ts:46` desktop and phone, `f6-click.spec.ts:257` desktop
  reduced motion), all 3 passed rerun alone; `npm run scenes` 30 passed (4.4 min); `npm run screenshots --
  --workers=2` 195 passed, 11 skipped (15.5 min), captures 26c, 56-60, 59, 59b opened at desktop and phone
  (People swatches with the edge, picker "Torse nu" and Lime, light dots on bars); `npm run build` OK;
  `scripts/check-bundle.mjs` OK.
- Merge: main now holds `008-inclusive-wording` (`dd4b2f4`); this branch is on `3267e8b`. `git merge-tree` with
  main reports no conflict; the 009 French text ("Autre couleur", colour names, "Torse nu") needs no inclusive
  rewording. Rebase or merge main before the PR, then re-run the gates.
- Calls for the owner: "Autre couleur" for a colour outside the 20; the nudged colours (Jaune `#CAB700` dark gold
  45 RGB from Moutarde, Corail `#F32451` 45 from Rose, Bleu ciel `#68A7EA` over the closer `#45EDFF`, Menthe
  `#3BE183`, Lime `#9CE569`, Noir `#020202` near pure black); the animal eye colour lifted `#1E1222` → `#28162C`;
  `SCENE_CLEAR` out of the decor list (D91); no item constant moved and no item look changed; name bubbles keep
  no dot (R13); the phone picker layout (7 swatches × 3 lines between the rows, no scroll); Moutarde gains the ink
  edge, and (T189) the five light People swatches too; constitution 3.2.0 MINOR, not 4.0.0 MAJOR (R16, D91); a
  007 hex-shirt person's old `Person.color` is gone from `fft:data` at the next save of anything on the device (D91).
