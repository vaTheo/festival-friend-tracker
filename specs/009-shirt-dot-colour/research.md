# Research: Shirt colour is the dot colour (feature 009)

Phase 0 of the plan. Four read-only research agents (2026-12-12) studied the colour model and stored
data, the dot renderers, the picker and People screen, and the tests and docs. Their full reports are in
[research-notes/](./research-notes/). Each decision below says what was chosen, why, and what else was
weighed. Where two reports disagree, the decision says which one wins. Paths are relative to the
repository; line numbers are at the branch base `3267e8b`.

**D90 applies.** The notes were written before D90 (20 colours, tappable swatches in the picker). They
say "12 colours" and "13 shirt choices"; read 20 and 21. R7 and R10 are new and cover D90.

## Data

### R1. Stored shape unchanged

- **Decision**: keep `Person.outfit = { shirt, item, ...extras }` and its strings. 009 writes only two
  shirt values: `'own'` (wear my colour) and `'bare'` ("Torse nu"). It never writes a hex in `shirt`.
  `Person.color` is the one source of the colour. Named constants `SHIRT_WORN = 'own'` and
  `SHIRT_BARE = 'bare'` in `src/domain/outfit.ts`. `NO_OUTFIT` stays `{ shirt: 'own', item: 'none' }`.
- **Rationale**: the spec's "Shirt choice" has two values. A 007 device already reads `'own'` as
  `Person.color` and `'bare'` as topless (`src/domain/outfit.ts:107-113`), so 009 data means the same on
  007. The tolerant schema already keeps unknown values (`src/domain/schema.ts:182-202`).
- **Alternatives**: a new value `'worn'` (a 007 picker would start on the wrong choice); a boolean
  `bare` (new key, needs a bump, 007 ignores it); keep the hex in `shirt` and mirror it into `color`
  (two copies of one value that can drift).

### R2. No version bump

- **Decision**: `DATA_VERSION` stays 4. Readers accept 2, 3, 4; `> 4` stays read-only.
- **Rationale**: constitution I bumps on a change to the stored format. 009 adds no key and no value;
  it writes a subset of the 007 values. A 007 tab reads 009 data fully and strips nothing. The new 8
  colours are plain hex strings, already accepted by `personSchema` (`schema.ts:157`) and the wire
  schema (`src/sync/schema.ts:28`).
- **Alternatives**: bump to 5 to lock stale 007 tabs. Rejected: nothing to protect, and every "newer
  version" fixture would move again.

### R3. 007 shirts are read as the person colour, in memory (FR-009, SC-005)

- **Decision**: a pure helper `shirtAsColour(person)` in `src/domain/outfit.ts`, applied at the end of
  `personSchema` (after `withoutAbsentOutfit`). Table in [contracts/storage.md](./contracts/storage.md):
  a palette hex in `shirt` becomes `color` (palette case) and `shirt` becomes `'own'`; `'own'`, `'bare'`
  and unknown values are untouched. `item`, extra keys and `updatedAt` are never touched.
- **Rationale**: owner call "Stored outfits whose shirt colour differs from the person's colour simply
  set the person's colour". `personSchema` is the one door for every person: local read, the re-read
  before each save, and every pulled row (`src/sync/merge.ts:51-54`). One transform covers all of them,
  and every reader then reads `Person.color` only. Loading never writes, so nothing changes on disk
  until a save (SC-005). Untouched people diff equal, so no sync change is queued by the reading.
- **Which note wins**: colour-model Q2 wins over dot-renderers Q2 and tests-docs, which proposed a
  display-time `personColour(p) = shirt hex ?? p.color` at every site. That kept two sources alive and
  forced the People swatch to rewrite the hex too. With R3 the swatch needs no extra code.
- **Risks**: after any save on a device, the whole document is written normalised, people not touched
  included. Their server rows keep the 007 hex until someone saves them; every 009 reader normalises the
  pulled row the same way and `sameRecord` matches (`src/domain/document.ts:19-30`), so no extra write.
  The previous `Person.color` of a hex-shirt person is gone after that person's next save; this is the
  owner's rule, said in the release note. Tests that store a hex shirt and expect it back change
  (`store-v4.test.ts:123-124`, `sync-outfit.test.ts:133-138`, `schema.test.ts:238`).
  `outfit.test.ts:90-91` (`resolveOutfit` of a raw hex shirt) stays true, since `resolveOutfit` is
  unchanged (R5).

### R4. One save writes colour and outfit together (FR-002, FR-008)

- **Decision**: keep the store action `setOutfit(personId, outfit)` and its signature. The picker sends
  its draft: `shirt` is a palette hex, `'bare'`, or the stored value when the row is untouched. The pure
  transform (`src/storage/store.ts:183-189`) builds `{ ...p, outfit: outfitSchema.parse(outfit) }`, runs
  `shirtAsColour`, and stamps one `updatedAt`. A hex sets `color` and stores `'own'`; `'bare'` keeps
  `color`; an unknown value is kept. No-op when both `color` and `outfit` equal the stored ones (today it
  compares the outfit only, `:187`); a person without outfit who saves the plain look still writes it
  (007 rule, ends the invitation). A colour outside the palette is refused by `shirtAsColour` (not a
  palette hex, so it stays as an unknown shirt and never reaches `color`).
- **Rationale**: one transform in one `store.update` gives one document write and one `person` change
  carrying `name`, `color` and `outfit` (`src/sync/diff.ts:15-18`). Nothing is half-applied. Reusing the
  reader's helper means a save and a reload give the same person.
- **Which note wins**: colour-model Q4 wins over picker-people Q4 (`onSave(id, { color, outfit })` renamed
  through `PeopleScreen`, `IdentityPicker`, `CalendarApp`). Both give one write; R4 changes fewer files
  and no prop names. Memory never holds a hex shirt, so the "shirt differs from colour" state still cannot
  exist after the save.
- **Alternatives**: `updatePerson` then `setOutfit` from the picker. Rejected: two writes, two stamps, a
  window where dot and shirt disagree, and a half save if the second write fails.

### R5. Displayed dot colour (FR-003, FR-007)

- **Decision**: `dotColour(p: Pick<Person, 'color' | 'outfit'>) = p.outfit?.shirt === 'bare' ? BARE_DOT : p.color`.
  Never stored, never sent. Every dot site calls it: `FestivalBar.tsx:140`, `FestivalCard.tsx:169`,
  `AttendeePicker.tsx:41`, `IdentityPicker.tsx:31,70`, `PeopleScreen.tsx:164`, `OutfitPreview.tsx:134`,
  and the picker's `outfit-dot`. `CastMember.colour` (`src/domain/scene-people.ts:21`) stays
  `Person.color`; after R3 it equals the worn colour. `resolveOutfit` keeps its rule.
- **Rationale**: the spec's Key Entity says the displayed dot colour is derived, never stored. Storing
  white would lose the kept colour (FR-003) and add a value 007 cannot read. `CastMember.colour` must not
  turn white: it is the shirt fallback in `outfitOfLook` and the `sameCast` key.
- **Invariant tested**: for every stored shape as read (`personSchema.parse`, so after `shirtAsColour`),
  `resolveOutfit(p).shirt ?? BARE_DOT === dotColour(p)`. This is the data half of SC-003. The invariant
  does not hold for a raw, unread object with a hex shirt different from `color` (`resolveOutfit` still
  maps a palette hex shirt to that hex, `outfit.ts:110`); such objects never reach the renderers, so the
  test runs over read shapes only and the code of `resolveOutfit` is not changed.

### R6. White dot and the dot edge (FR-007, FR-013, SC-004)

- **Decision**: tokens `BARE_DOT = WHITE` and `DOT_EDGE = INK` in `src/domain/golden-hour.ts` (both
  already exist as values; no new CSS variable, Tailwind `border-ink` uses `--ink`). `PersonDot` keeps
  its sand ring and adds a 1 px `border border-ink` when `needsDotEdge(colour)`, where
  `needsDotEdge(c) = contrast(c, WHITE) < 3` (`src/domain/contrast.ts`). White qualifies, and so do the
  light new colours (R7). `FestivalBar` renders `PersonDot` instead of its own `<span>`, so the rule
  lives once.
- **Rationale** (measured with the WCAG formula, dot-renderers Q4): white on sand is 1.11, so the fill
  alone vanishes on the page. Sand ring alone fails on light surfaces (1.11 on white). Ink alone fails on
  dark bar stops and the dusk header (berry 2.14, dusk 1.16). With both edges, the weakest background
  still has one edge at 5.27 or more (sand on magenta). A `border` prints even when the browser drops
  backgrounds and shadows. FR-014 allows "a thin darker outline" for light colours, so one rule covers
  both cases.
- **Alternatives**: ink ring only (fails on 3 bar stops and the header); `MUTED_INK` ring (fails on
  tangerine and dark stops); a glow halo (not crisp at 8 px); an outline offset (clipped by
  `overflow-clip` in `FestivalBar.tsx:125-128`).
- **Risks**: on the 8 px phone bar dot the border leaves 6 px of fill. Judge in captures.

### R7. The 20 colours (FR-014, D90)

- **Decision**: `PERSON_COLORS` = the 12 of today, then Jaune, Corail, Fuchsia, Indigo, Bleu ciel,
  Menthe, Lime, Noir, in that order; `COLOR_NAMES` gains the 8 names. Each must pass:
  1. at least 60 RGB from every colour in `SCENE_DECOR_COLORS`, `SCENE_OUTFITS` and
     `OUTFIT_ITEM_COLOURS` (the existing tests `scene-colors.test.ts` and `contrast.test.ts` already loop
     over `PERSON_COLORS`);
  2. never equal to a bar stop (`bar-colors.test.ts`);
  3. readable as a small dot on white: contrast ≥ 3, or `needsDotEdge` true so the ink edge carries it.
  Nudge procedure, in order: (a) move the person colour within its name (a "Jaune" stays yellow); (b) if
  no such value passes, move the conflicting decor or item constant by the smallest step that passes,
  keeping its look; (c) if neither works, stop and ask the owner. Never drop a colour. Final values go in
  data-model.md; every moved constant is listed in the final report.
  Step (b) never moves a UI token of `CSS_TOKENS` (pinned to `src/index.css` by `tokens.test.ts`, used
  by bars and the whole UI). Four of the conflicts are tokens reused as item colours:
  `OUTFIT_ITEM_COLOURS.coral` = `CORAL` `#FF5E5B`, `.mango` = `MANGO` `#FF9F1C`, `.lagoon` = `LAGOON`
  `#2EC4B6`, `.ink` = `INK` `#2B0F2E`. For those, (b) means giving the item key its own item-only
  constant (the item's look changes; listed for the owner), never moving the token. `#000000` is
  `SCENE_CLEAR`, the transparent clear colour, which no viewer sees; it is in `SCENE_DECOR_COLORS` so
  the 60 RGB test covers it, and Noir's 40 against it is a rule question, not a visible clash: if Noir
  cannot pass otherwise, ask the owner whether `SCENE_CLEAR` leaves the decor list rather than moving it.
- **Measured at `e461b6c`** (scratch script, same distance as the tests):

  | Name | Spec hex | On white | Too close (distance) |
  |---|---|---|---|
  | Jaune | `#EAB308` | 1.92 | decor `#FFC21A` (31), `#FF9F1C` (35, also an item), `#FF9A1F` (40), `#FFD21F` (44) |
  | Corail | `#F43F5E` | 3.67 | item `#FF5E5B` (33), decor `#E85F52` (36), `#FF6A4B` (48) |
  | Fuchsia | `#C026D3` | 4.71 | none |
  | Indigo | `#4F46E5` | 6.29 | none |
  | Bleu ciel | `#38BDF8` | 2.14 | decor and item `#2FA4FF` (27), `#22C3E6` (29) |
  | Menthe | `#34D399` | 1.92 | item `#2EC4B6` (33), decor `#06D6A0` (47) |
  | Lime | `#A3E635` | 1.51 | decor and item `#A7E22E` (9) |
  | Noir | `#171717` | 17.93 | decor `EYE` `#1E1222` (14), `SCENE_CLEAR` `#000000` (40), `DOG_EAR` `#4A2C14` (55); item `INK` `#2B0F2E` (32) |

- **Rationale**: FR-014 and the D90 note ("a colour that fails the rules of FR-014 is nudged, not
  dropped"). The decor constants are decoration and already follow the 60 RGB rule against person
  colours (constitution V), so moving one keeps the rule's intent.
- **Risks**: Lime and Noir almost surely need step (b). Some names sit close to an old colour (Jaune 52
  from Moutarde, Corail 43 from Rouge, Indigo 47 from Bleu). No rule forbids it; names tell people apart.

## Picker

### R8. The "Haut" row (FR-001)

- **Decision**: `SHIRT_CHOICES = [...PERSON_COLORS, 'bare']` (21 row values, not stored values; the
  comment says so). The row's shown value: the touched draft value, else `'bare'` when the stored shirt is
  `'bare'`, else `person.color` read live. Arrows step from the shown value and wrap: next on "Torse nu"
  is "Rouge", previous on "Rouge" is "Torse nu". `choiceName('shirt', value, colour)` names a palette hex
  by `COLOR_NAMES`, `'bare'` "Torse nu", and anything else by the person's colour name.
  The live colour is shown in palette case (`paletteHex(person.color) ?? person.color`): `personSchema`
  accepts any `#rrggbb` case, and a lower-case palette colour must not read as "Autre couleur".
  A person colour outside the palette (only from data written outside this app or by a newer app) shows
  its dot and the name "Autre couleur"; next goes to "Rouge", previous to "Torse nu". This is NOT what
  `stepChoice` does today: it treats an unknown value as index 0, so next gives `choices[1]` ("Orange")
  once `'own'` is no longer first (`outfit.ts:99-105`). The "Accessoire" row needs that rule (unknown =
  "Rien" = index 0), so the shirt row gets its own unknown rule (a parameter or a small `stepShirt`),
  tested in T171.
- **Rationale**: the People swatches iterate `PERSON_COLORS`, so the same constant gives FR-001's order.
  "Ma couleur" is gone, so an unknown stored shirt (newer app) shows as the person's colour (FR-009).
- **Alternatives**: from "Torse nu", land on the kept colour (breaks the plain cycle of FR-001); snap a
  non-palette colour to the nearest palette colour (silently changes a colour on save).
- **Note for the owner**: "Autre couleur" is a new label for a case the app cannot create itself. It is
  a session call, listed in the final report.

### R9. Untouched shirt follows the live person; "Torse nu" keeps the colour (FR-003, FR-004)

- **Decision**: the draft holds `outfit` (as in 007, snapshot at open) and `shirt: string | null`,
  `null` while the "Haut" row is untouched. An arrow, a swatch or "Au hasard" sets it. On save the
  picker sends `{ ...draft.outfit, shirt: draft.shirt ?? storedShirt }`. Landing on "Torse nu" sends
  `'bare'`, so `color` is not touched: the colour underneath is the colour the person has at save time,
  never a colour stepped through on the way.
- **Rationale**: a picker opened only for the accessory must not write back an old colour changed
  meanwhile by another tab or a pull (picker-people Q2). 007 already keeps untouched rows as stored.
  Simpler than picker-people's `{ color, bare }` draft: with R4, `'bare'` leaves `color` alone by itself.
- **Risks**: two writers still race: the later save wins (spec Edge Cases), and the save is one write.

### R10. Swatches under the row (FR-015, D90)

- **Decision**: under the "Haut" row, `<div role="radiogroup" data-testid="shirt-swatches">` labelled by
  the row's visible "Haut" label (no new string). 21 `role="radio"` buttons `data-testid="shirt-swatch"`,
  `data-value` = palette hex or `bare`, `aria-label` = the colour name or "Torse nu", `aria-checked` on
  the shown value. Each draws a `PersonDot` (white with its edge for "Torse nu") inside a 44 × 44 px
  hit area. Roving `tabindex`; arrow keys move and select, as the ambiance switch does
  (`src/features/festival/AmbianceSwitch.tsx`), plus Home and End, which the ambiance switch does not
  have. When no swatch is checked (a colour outside the palette, "Autre couleur"), "Rouge" holds the
  tab stop so the group stays reachable. A tap or key sets the same draft value as the arrows, so the row name, the dot and
  the preview follow at once. No live-region message for a swatch: the radio already announces its name
  and state. Layout: wraps, `gap` 0; at 375 px seven per line, three lines.
- **Rationale**: FR-015 asks for one group usable by keyboard and screen reader, 44 px targets and no
  horizontal scroll. Reusing the ambiance switch pattern keeps one keyboard model in the app.
- **Risks**: phone height. 007's contract keeps the preview, both rows and the footer on one 375 × 812
  screen. The three swatch lines take about 132 px. The preview shrinks first; if that is not enough,
  the rows area scrolls and the footer stays pinned. The picker task decides from captures and updates
  the contract line.

### R11. The dot beside the row, preview and "Au hasard" (FR-004)

- **Decision**: the 007 `outfit-swatch` becomes `<span data-testid="outfit-dot" data-dot="<hex>|white">`,
  a `PersonDot` of `dotColour({ ...person, color: shownColour, outfit: { shirt: shown } })`, always
  present, `aria-hidden`, `size-4`. The 3D preview uses the same shown colour:
  `castMember({ ...person, color: shownColour, outfit: { ...draft.outfit, shirt: shown === 'bare' ? 'bare' : 'own' } })`.
  The text mode shows the same dot. `data-outfit` = `<shown>|<item>` with shown = palette hex or `bare`.
  "Au hasard" keeps its 007 rule (uniform draw on both rows, R25 of 007) over the 21 shirt choices; a
  colour draw moves the dot; nothing is saved.
- **Rationale**: FR-004; the test id change marks the new meaning and breaks the old tests on purpose
  (FR-012). "Au hasard" is not mentioned by the owner ("Fine for the rest"), so its behaviour stays.

## People screen and dots

### R12. People screen (FR-005, US3)

- **Decision**: 20 swatch radios (`PERSON_COLORS`, `aria-label` = `COLOR_NAMES`), checked = `Person.color`
  (after R3 this is also a 007 hex shirt). `updatePerson` is unchanged: its spread keeps `'bare'`, so a
  topless person stays topless with a white dot (US2-3). `freeColor` picks the first unused of 20. The
  person line dot uses `dotColour`. The edit form is keyed on `editing.id` and `editing.color`, so it
  resets when the colour changes under it (a picker save on the same line, a pull). No white swatch.
- **Rationale**: one stored colour, so "a swatch change sets the shirt colour, and a shirt change moves
  the swatch" holds with no extra code. The key reset avoids a form that writes back an old colour.
- **Alternatives**: disable swatches while topless (the owner kept them); close the form when the picker
  opens (loses typed text).
- **Risks**: 20 swatches must fit 375 px without horizontal scroll; check in captures.

### R13. Name bubbles have no dot

- **Decision**: no code. `src/features/scenes/NameBubbles.tsx:66-75` is a dusk pill with the name only.
  FR-002 and US1-1 list "name bubbles" among the places that show the dot; nothing there can disagree with
  the dot. 009 adds no dot to the bubble.
- **Rationale**: adding a dot is not asked. Recorded so nobody adds one, and reported to the owner as a
  reading of the spec.

## Sync and compatibility

### R14. Sync (FR-008, US3-3)

- **Decision**: no wire, transport or backend change. `personData` sends `name`, `color`, `outfit`;
  `mergePulled` parses with `personSchema`, so pulled rows are normalised by R3. The newest `updatedAt`
  wins for the whole person row (`supabase/migrations/20261129000000_fft_sync.sql:209-250`).
- **Rationale**: a picker save and a swatch save each send the whole person; dot and shirt are read from
  that one row, so they never disagree after a sync.

### R15. Devices still on 007 or 006

- 007 reads 009 data: `'own'` same meaning; `'bare'` shows a coloured dot (007 has no white dot).
- 009 reads 007 data: R3. A 007 picker that saves a hex shirt sets the colour on 009 devices.
- A 007 People form lists 12 colours; it cannot keep one of the 8 new colours when that person is edited
  there. Rare and heals on reload.
- 006 devices: unchanged risk from 007 R34 (they drop `outfit`).
- **Decision**: accept; the release note asks everyone to reload, as for 006 and 007.

## Rules, tests and docs

### R16. Constitution 3.2.0 (FR-011)

- **Decision**: MINOR bump 3.1.0 → 3.2.0. Replace the first rule of principle V with:

  > - Person colour keeps its meaning: a person colour MAY appear only on something that stands for that
  >   person or on the swatches that choose it, never as decoration: their attendee dots and their own
  >   scene character, whose shirt and dot are one setting and MUST show the same colour. One exception: while a person is topless, their dot
  >   is white (the `WHITE` token) with an outline visible on every background, and their colour is kept
  >   for when they wear a shirt again. Bar and scene colours come from palettes separate from the person
  >   palette. Two people MAY share a colour; a name, never a colour alone, identifies a person.

  New Sync Impact Report head block (feature 009, owner decisions D88, D89); the 3.1.0 block moves under
  "Previous report"; footer version and date.
- **Rationale**: one rule bullet changes and the principle stays; 3.1.0 was MINOR for the opposite move.
  Land it first so reviews do not flag the code. The swatches are named because the People-screen
  palette and the new picker swatches show every person colour as a choice, which the old text did
  not cover either.
- **Version, honestly**: the amendment also takes back a freedom 3.1.0 granted (a shirt in any palette
  colour), and the constitution's policy calls an "incompatible ... redefinition" MAJOR. MINOR is
  proposed because the principle keeps its purpose and returns close to its 3.0.0 meaning, with one
  stated exception; this is a session call reported to the owner (MAJOR 4.0.0 is the alternative).

### R17. Tests

- **Unit rewrites** (they encode 007 FR-013): `outfit.test.ts:58-79` (choices, wrap, names), `outfit-picker.test.tsx`
  (swatch → `outfit-dot`, save payload, unknown value label, live colour), `store-v4.test.ts` (`setOutfit`
  cases), `sync-outfit.test.ts` (latest save wins on colour and shirt), `scene-people.test.ts`,
  `festival-bar.test.tsx`, `people.test.ts` (length 20).
- **Unit additions**: helper table over every stored shape and the R5 invariant; reading a v4 document
  with every shirt shape writes nothing, backs nothing up, queues nothing; colour save = one write, one
  change; "Torse nu" keeps `color`, a colour restores it; swatch on a topless person; unknown shirt kept
  through a swatch and an untouched picker save; two devices, picker vs swatch, later wins with dot =
  shirt; `needsDotEdge` and the edge contrast ≥ 3 on SAND, WHITE, MUTED, BLUSH, DUSK and every
  `BAR_PAIRS` stop (SC-004); the 20 colours (R7).
- **Palette size** (12 → 20): `people.test.ts:55-57`, and the e2e radio counts `us5-people.spec.ts:24`,
  `f3-identity.spec.ts:310`, `a11y.spec.ts:65`. `tests/support/outfit-casts.ts:16` draws its legacy hex
  from `PERSON_COLORS.length`; pin it to the 12 colours of 007 so it stays a true 007 document.
- **Picker tab order** (the swatch group adds one tab stop after "Haut : suivant"):
  `f7-picker.spec.ts:143-161` and `f7-identity.spec.ts:65-78`; the fit test `f7-picker.spec.ts:166-194`
  and the phone centring test `:199-211` gain the swatches and follow the phone rule chosen in T179.
- **`Character.colour` is read by tests** (so T188 may drop it only with them):
  `scene-characters.test.ts:88`, `scenes/outfits.test.ts:207`, and the torso checks
  `scenes/dance-circle.test.ts:165`, `scenes/camp.test.ts:183`, `scenes/living-festival.test.ts:246`.
- **Unchanged**: `schema.test.ts:220-276` tolerance, engine scene sweeps, `outfit-invite.test.tsx`.
- **e2e**: new `tests/e2e/f9-shirt-dot.spec.ts` (desktop and phone) per story; rewrite
  `f7-outfit-scenes.spec.ts:86-126`, `f7-picker.spec.ts:38-82,260-271`, `f7-sync.spec.ts:84,119-155`,
  `f3-identity.spec.ts:114-126`; extend `f6-cast.spec.ts:101-125` (Sam's dot red from a legacy shirt).
- **SC-003**: data half in `npm run e2e`: for 7 scenes × 3 ambiances × the stage sizes (desktop row,
  phone row, card), each person's look-key shirt equals their `attendee-dot` colour (`bare` ↔ white),
  with the legacy cast of `tests/support/outfit-casts.ts`. Pixel half in `f7-pixels.spec.ts` (`@scenes`):
  per scene, document A `{ color: X, shirt: 'own' }` and document B `{ color: Y, shirt: X }` (legacy)
  must give identical pixels and the same dot X; a positive control `{ color: Z }` must move. Colour
  matching by pixel is rejected (`f6-pixels.spec.ts:10-13`).
- **Screenshots**: white dot on a light bar, a dark bar, the card, the People line, the header; the
  picker with its dot and swatches; the People form with 20 swatches; light-colour dots; desktop, wide
  and phone.

### R18. Contracts and book

- `specs/001-festival-calendar-ui/contracts/ui.md`: bar dots (`:27`), People screen (`:126`, 20 swatches),
  picker lines (`:133-134`), identity button.
- `specs/007-character-outfits/contracts/ui.md`, `storage.md`, `data-model.md`: an "Amended by 009" line
  on top and the changed lines (no "Ma couleur", dots follow, hex shirt is a legacy read).
- Book: `020-data-and-storage.md`, `030-ui-contract.md`, `040-design-system.md`,
  `040-golden-hour-tokens.md`, `050-scene-overlay.md`; ADR-0005 and ADR-0010 get a pointer; new
  `700-adr/ADR-0011-shirt-colour-is-dot-colour.md`, listed in `700-adr/README.md` and `book/src/SUMMARY.md`.
- `tests/AGENTS.md`: the new screenshot states.

### R19. Merge order with 008

- **Decision**: 009 branches from main. Before the final review, if `008-inclusive-wording` is merged,
  rebase onto main and resolve `src/domain/outfit.ts`, `tests/unit/outfit.test.ts`, the 001 UI contract
  and `book/.../030-ui-contract.md`. New French text in 009 follows 008's inclusive wording.
