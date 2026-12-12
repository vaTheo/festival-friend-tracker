# Quickstart: validate "shirt colour is the dot colour" (feature 009)

Prerequisites: worktree `../festival-friend-tracker-009` on branch `009-shirt-dot-colour`; `npm ci`;
Playwright browsers installed (`.agents/skills/e2e-test-execution/SKILL.md`). Run commands from the
worktree root. Use dedicated ports so no other checkout's server is hit: `FFT_DEV_PORT=5189
FFT_PREVIEW_PORT=4189`. Never open a headed browser on the owner's screen.

## 1. Gates (every batch)

```bash
npm run typecheck      # no errors
npm run test           # unit: palette, helpers, reading rule, store save, sync, dots, picker, People, contrast
FFT_DEV_PORT=5189 npm run e2e -- --workers=2          # desktop + phone
FFT_DEV_PORT=5189 npm run screenshots -- --workers=2  # open every capture of a touched state
```

Before closing the feature, also:

```bash
FFT_DEV_PORT=5189 npm run scenes   # @scenes: SC-003 pixel identity, desktop, 1 worker
npm run build
```

Expected: all green; no capture with a white or light dot lost on its background, a swatch under 44 px,
or a horizontal scroll at 375 px.

## 2. Requirement checks

Every FR and SC maps to at least one check.

| Covers | Check | Expected |
|---|---|---|
| FR-001, US1-3 | unit `npx vitest run tests/unit/outfit.test.ts`; e2e `tests/e2e/f9-shirt-dot.spec.ts` "row choices" | `SHIRT_CHOICES` = 20 colours in `COLOR_NAMES` order then `bare`; pressing "Haut : suivant" 21 times from "Rouge" reads the 20 names, "Torse nu", then "Rouge"; "Ma couleur" never shown |
| FR-002, US1-1, SC-002 | `f9-shirt-dot` "save a colour": Léa (green), next until "Orange", "Enregistrer", `page.clock.runFor(1000)` | every `attendee-dot` titled Léa, her card dot, People line dot and identity dot compute `rgb(234, 88, 12)`; every `scene-stage` `data-outfits` has `p-lea=#EA580C\|…`; no reload |
| FR-002, SC-002 (other devices) | `npx vitest run tests/unit/sync-outfit.test.ts`; e2e `tests/e2e/f7-sync.spec.ts` | after one sync the other device shows the same colour on dots and look keys |
| FR-003, US2-1, US2-2 | `f9-shirt-dot` "topless": Sam saves "Torse nu", then "Orange" | dots compute white with an ink border, look key `bare\|…`; `fft:data` keeps `color` orange; after the second save dots and shirt are orange |
| FR-004, US1-2, US1-5 | unit `npx vitest run tests/unit/outfit-picker.test.tsx`; `f9-shirt-dot` "cancel paths" | `outfit-dot` `data-dot` follows each press in the same render (`white` for "Torse nu"); after "Annuler", Escape, "Fermer" and a click outside, `fft:data` is byte-for-byte unchanged |
| FR-005, US3-1, US3-2, US2-3 | `f9-shirt-dot` "two places"; unit `npx vitest run tests/unit/people.test.ts tests/unit/store-v4.test.ts` | a swatch save shows in the picker row and preview; a picker save checks that swatch; a topless person's swatch save keeps `shirt: "bare"` and a white dot, and the next shirt colour pick shows the new colour |
| FR-006, US5 | `f9-shirt-dot` "same colour": Léa and Sam both orange | both dots orange; hover or tap each character shows the right `scene-name-bubble`; the card lists both names |
| FR-007, SC-004 | unit `npx vitest run tests/unit/contrast.test.ts tests/unit/person-dot.test.tsx`; `f9-shirt-dot` "white dot visible" | sand or ink edge ≥ 3:1 on SAND, WHITE, MUTED, BLUSH, DUSK and every `BAR_PAIRS` stop; white dot has computed `border-color` ink on the bar, card, People, header and picker; under `page.emulateMedia({ media: 'print' })` the border stays; bar `aria-label` and dot `title` still name the person |
| FR-008, US3-3 | `npx vitest run tests/unit/sync-outfit.test.ts`; e2e `f7-sync.spec.ts` two devices | A saves orange in the picker, B saves blue with a swatch later; after sync both hold blue, `dotColour` = look-key shirt on both, one queued change per save |
| FR-009, US4, SC-005 | `npx vitest run tests/unit/schema.test.ts tests/unit/store-v4.test.ts`; `f9-shirt-dot` "007 data" with `tests/support/outfit-casts.ts` | each row of contracts/storage.md "Migration table" holds; after load `fft:data` is byte-for-byte the seeded string, no `fft:data:backup-*`, `fft:sync` queue empty; unknown `#123456` survives a swatch save and an untouched picker save |
| FR-010 | unit `outfit.test.ts`; e2e `f7-invite.spec.ts` | a person without outfit shows `<color>\|none`, dot = colour; "Habille ton personnage" still shows and still goes away after a picker save |
| FR-011 | `grep -n "Version" .specify/memory/constitution.md` and read principle V | version 3.2.0; the 3.1.0 shirt exception is gone; the white dot is the one stated exception |
| FR-012 | `grep -rn "Ma couleur\|outfit-swatch" src tests specs/001-festival-calendar-ui specs/007-character-outfits/contracts` | no hit outside "amended by 009" notes; 001 and 007 contracts carry the 009 lines |
| FR-013 | unit `npx vitest run tests/unit/no-color-literals.test.ts tests/unit/tokens.test.ts` | no colour literal in `src/features/` or `src/App.tsx`; `BARE_DOT` and `DOT_EDGE` come from `golden-hour.ts` |
| FR-014, SC-006 | unit `npx vitest run tests/unit/people.test.ts tests/unit/scene-colors.test.ts tests/unit/contrast.test.ts tests/unit/bar-colors.test.ts` | 20 colours with French names; each ≥ 60 RGB from every decor, scene-outfit and item colour; none equal to a bar stop; each with contrast ≥ 3 on white or an ink edge |
| SC-006 (scenes) | `f9-shirt-dot-scenes` "20 colours" with a cast of 20; `npm run screenshots` state 59 | each person's look key and dot equal their colour; the capture of each scene shows 20 shirts |
| FR-015 | unit `outfit-picker.test.tsx` "swatches"; `f9-shirt-dot` "swatches" at desktop and phone | 21 `shirt-swatch` radios in one `shirt-swatches` group named "Haut"; tap selects and the row, dot and preview follow; arrow keys, Home, End move and select; each ≥ 44 × 44 px; `document.documentElement.scrollWidth` ≤ 375 at 375 × 812; footer visible |
| SC-001 | `f9-shirt-dot` phone: open "Personnage", tap the orange swatch, "Enregistrer" | three taps, dots orange; the owner confirms under 15 s on a real phone after release |
| SC-003 (data) | `f9-shirt-dot-scenes` "scene sweep": 7 scenes × "Avant", "Pendant", "Après" × desktop row, phone row and card stage, with the legacy cast | for every person in every `data-outfits`, the shirt part equals that person's `attendee-dot` colour (`bare` ↔ white) |
| SC-003 (pixels) | `FFT_DEV_PORT=5189 npm run scenes` (`tests/e2e/f7-pixels.spec.ts`) | per scene: `{ color: X, shirt: "own" }` and the legacy `{ color: Y, shirt: X }` give identical pixels and the same dot X; `{ color: Z }` moves at least `MIN_PIXELS` |
| Edge: deleted person | `f7-picker.spec.ts` (unchanged) | the picker closes without saving |
| Edge: no WebGL, reduced motion | `f9-shirt-dot` default run (WebGL off) | text preview shows the dot (white for "Torse nu") and "Haut : <couleur ou Torse nu>" |
| Edge: colour changed elsewhere while the picker is open | unit `outfit-picker.test.tsx` rerender | untouched row follows the new colour; a touched row keeps the draft; the later save wins |
| Edge: print | `f9-shirt-dot` print media | the white dot keeps its ink border |
| Colour outside the palette (R8) | unit `outfit.test.ts`, `outfit-picker.test.tsx` | a non-palette colour reads "Autre couleur", next "Rouge", previous "Torse nu", "Rouge" holds the swatch tab stop; a lower-case palette colour reads its name |

## 3. Screenshot states (`npm run screenshots`)

Open every capture at 1280 × 800, 1920 × 1080 and 375 × 812:

- 56 white dot on a light bar (sun / coral) and a dark bar (berry), with the card open;
- 57 identity button and People line of a topless "me";
- 58 picker on "Torse nu" (row, white `outfit-dot`, swatches) and on a light colour (Lime);
- 59 People form with 20 swatches; a 20-person cast in one scene;
- 60 light-colour dots (Jaune, Bleu ciel, Menthe, Lime, Moutarde) on bars and in the card.

## 4. Not checked here

- Real-phone timing (SC-001) and the look on real screens: the owner, after release.
