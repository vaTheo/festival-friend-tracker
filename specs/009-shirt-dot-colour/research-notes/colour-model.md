# Research notes: colour model and stored data (009)

Scope: how the shirt choice is stored, the 007 migration, `DATA_VERSION`, the atomic save, the derived
dot colour, the white token, sync and compatibility with 007 devices. Read only; nothing in `src/` changed.

## Q1. How is the shirt choice stored now?

- **Decision**: keep the stored shape and its strings. `Person.outfit = { shirt, item, ...extras }` stays.
  The 009 app writes only two known shirt values: `'own'` ("wear my colour") and `'bare'` ("Torse nu").
  A palette hex is no longer written by 009. `Person.color` is the one source of the colour.
  `NO_OUTFIT` stays `{ shirt: 'own', item: 'none' }`.
  `SHIRT_CHOICES` becomes the picker row list `[...PERSON_COLORS, 'bare']` (row values, not stored values);
  its comment must say so. Add named constants `SHIRT_WORN = 'own'` and `SHIRT_BARE = 'bare'`.
- **Rationale**:
  - The shape is in `src/domain/types.ts:36-48` and `src/domain/schema.ts:182-202`; it already keeps
    unknown values and extra keys (FR-009 needs exactly that, 007 R3).
  - A 007 device already reads `'own'` as `person.color` (`src/domain/outfit.ts:110`) and `'bare'` as
    topless. So 009 data is valid 007 data with the same meaning for the shirt.
  - The spec's Key Entity "Shirt choice" is two-valued: "Torse nu" or "wear my colour".
- **Alternatives**:
  - New value `'worn'`: a 007 device would treat it as unknown (`'Ma couleur'`, same look) but its picker
    would start on the first choice (`outfit.ts:100-104`). No gain, more risk.
  - A boolean `bare: true`: a new key, needs a version bump and a 007 device would ignore it (shows a shirt).
  - Keep writing the hex in `shirt` and mirror it into `color`: two copies of one value; they can drift.
- **Risks**: `Outfit.shirt` stays `string`, so code must not assume only two values (unknown values stay).

## Q2. Migration of 007 outfits (FR-009, US4, SC-005)

- **Decision**: normalise in memory when a person is parsed, never by a write on load. A new pure helper in
  `src/domain/outfit.ts`, for example `shirtAsColour(person)`, applied at the end of `personSchema`
  (after `withoutAbsentOutfit`, `src/domain/schema.ts:196-202`):

  | Stored `shirt` (007) | In memory (009) |
  |---|---|
  | `'own'` | unchanged: shirt and dot are `Person.color` |
  | palette hex equal to `Person.color` (any case) | `shirt: 'own'`, colour unchanged |
  | palette hex different from `Person.color` | `color` = that palette hex (upper case constant), `shirt: 'own'` |
  | `'bare'` | unchanged: topless, white dot, `Person.color` kept |
  | anything else (unknown, non-palette hex like `#123456`) | untouched; shirt and dot show `Person.color` |
  | broken outfit | dropped as today (`schema.ts:199-200`) |

  Extra keys and `item` are never touched. `updatedAt` is never touched.
- **Rationale**:
  - Owner call: "Stored outfits whose shirt colour differs from the person's colour simply set the
    person's colour" (spec Clarifications; FR-009, US4-2).
  - `personSchema` is the one door for every person: local read (`src/storage/store.ts:238-241`), every
    save re-reads storage first (`store.ts:471-474`), and every pulled row (`src/sync/merge.ts:51-54`).
    One transform covers them all, and every reader then reads `Person.color` only.
  - Loading never writes (`store.ts:233`, `:239-241`), so nothing is rewritten until someone saves (SC-005).
  - Because the in-memory document is already normalised, `diffChanges` (`src/sync/diff.ts:55-60`) sees no
    difference for untouched people: no sync change is queued by the migration itself.
  - Unknown values: 007 already shows them as the person colour (`outfit.ts:88-89`, `:110`;
    `tests/unit/outfit.test.ts:93`). Non-palette hex is "unknown", as in 007.
- **Alternatives**:
  - Derive at display (`effectiveColour(p)` = shirt hex or `p.color`) everywhere: every dot site
    (`FestivalBar.tsx:140`, `FestivalCard.tsx:169`, `AttendeePicker.tsx:41`, `IdentityPicker.tsx:31,70`,
    `PeopleScreen.tsx:38,61,164`, `OutfitPreview.tsx:134`, `scene-people.ts:21`, `sync/diff.ts:15`) would
    need it, and a People-screen swatch would have to rewrite the hex too. Two sources stay alive. Rejected.
  - Rewrite storage on load: breaks "loading never writes" and SC-005.
- **Risks**:
  - Once any save happens on a device, the whole document is written normalised, including people the
    user did not touch. Their server rows keep the 007 hex until someone saves that person. Harmless: every
    009 reader normalises the pulled row the same way, and `sameRecord` then matches
    (`src/domain/document.ts:19-30`), so no extra write.
  - The previous `Person.color` of a hex-shirt person is gone after the next save of that person. This is
    the owner's rule; say it in the release note.
  - Tests that store a hex shirt expect it back and must change: `tests/unit/store-v4.test.ts:123-124`,
    `tests/unit/sync-outfit.test.ts:133-138`, `tests/unit/outfit.test.ts:90-91`,
    `tests/unit/schema.test.ts:238`. The unknown-value tests (`store-v4.test.ts:188`,
    `schema.test.ts:250`, `outfit-picker.test.tsx:148`, `sync-outfit.test.ts:43`) stay valid.

## Q3. Does `DATA_VERSION` change?

- **Decision**: no. Stay at 4. Readers still accept 2, 3, 4; `> 4` stays read-only.
- **Rationale**:
  - Constitution I bumps on a change "to the stored format" (`.specify/memory/constitution.md:55-56`).
    006 and 007 bumped because they added a new optional key that an older reader would strip and write
    back (`specs/007-character-outfits/research.md` R2; `src/domain/schema.ts:232-242` drops unknown fields).
  - 009 adds no key and no new value. It writes a subset of the 007 values. A 007 tab or device reads
    009 data fully and erases nothing.
  - A bump would only turn 007 tabs on the same device read-only, and would not stop 007 devices in the
    group from syncing (sync never checks the document version).
- **Alternatives**: bump to 5 to lock out stale 007 tabs. Rejected: nothing to protect, and all
  "newer version" fixtures would move again.
- **Risks**: the meaning of a palette hex in `shirt` changes (it now sets the colour). That is a reading
  rule, recorded in the 009 data-model and in `contracts/storage.md` of 007/001 updates.

## Q4. One save writes `Person.color` and the outfit together

- **Decision**: extend the pure `setOutfit(data, personId, outfit, now)` (`src/storage/store.ts:183-189`)
  to accept a picker draft whose `shirt` may be a palette hex. It builds the candidate
  `{ ...p, outfit: outfitSchema.parse(outfit) }`, runs the same `shirtAsColour` helper as the reader, and
  stamps one `updatedAt`. So a hex sets `color` and stores `shirt: 'own'`; `'bare'` keeps `color`;
  an unknown value the row never moved is kept. No-op rule: if `color` and `outfit` are both equal to the
  stored ones (`sameRecord`), return `data` (no sync change). Today it compares the outfit only (`:187`).
  The store method `setOutfit` (`store.ts:642-648`) keeps its signature; the picker sends its draft.
  Optionally rename to `setLook`; not needed.
- **Rationale**:
  - One transform inside one `store.update` gives one document write and one `person` Change carrying
    `name`, `color` and `outfit` with one `updatedAt` (`src/sync/diff.ts:15-18`). Nothing is half-applied.
  - Reusing the reader's helper means a save and a reload give the same person (the comment at `store.ts:185`
    already asks for this).
  - `updatePerson` (People screen swatch, `store.ts:173-177`) already spreads the person, so it keeps
    `'bare'` (FR-005, US2-3) and, since memory never holds a palette hex in `shirt`, the shirt follows
    the swatch with no extra code.
- **Alternatives**: the picker calls `updatePerson` then `setOutfit`: two writes, two stamps, two Changes;
  another tab or a pull can land in between. Rejected.
- **Risks**:
  - The picker draft must start from the person: `'bare'` stays `'bare'`; `'own'` shows `Person.color`
    as the row value; an unknown value shows `Person.color` but is kept unless the row moves.
  - A person colour outside the palette (allowed by `schema.ts:157`, regex only) is not in the row list;
    `stepChoice` treats it as unknown (`outfit.ts:100-104`). Saving without moving the row must keep it.
  - `choiceName('shirt', ...)` returns "Ma couleur" for `'own'` and unknown (`outfit.ts:96`); with
    "Ma couleur" gone (FR-001) it needs the person colour to name it.

## Q5. Displayed dot colour (white while bare, never stored)

- **Decision**: one pure helper in `src/domain/outfit.ts`:
  `dotColour(p: Pick<Person, 'color' | 'outfit'>) = p.outfit?.shirt === 'bare' ? BARE_DOT : p.color`.
  Every dot site calls it instead of reading `person.color`: `FestivalBar.tsx:140`, `FestivalCard.tsx:169`,
  `AttendeePicker.tsx:41`, `IdentityPicker.tsx:31,70`, `PeopleScreen.tsx:164`, `OutfitPreview.tsx:134`,
  the picker's live dot, and the scene name bubbles. Never stored, never sent.
  `resolveOutfit` keeps its rule (`outfit.ts:107-113`): `'bare'` → no shirt, else `Person.color`
  (the palette-hex branch still serves the picker draft preview).
  `CastMember.colour` (`src/domain/scene-people.ts:10-11,21`) stays `Person.color`: it is the shirt
  fallback in `outfitOfLook` (`characters.ts:330`) and the `sameCast` key (`useStages.ts:84`,
  `living-stage.ts:156`). The bubble dot is derived from the look (`'bare|…'`) or a new `dot` field.
- **Rationale**: "Displayed dot colour ... derived, never stored" (spec Key Entities). Storing white
  would lose the kept colour (FR-003) and add a value 007 cannot read.
- **Alternatives**: set `CastMember.colour` to the dot colour: then the shirt fallback and any code using
  `Character.colour` (`characters.ts:350`) would turn white. Rejected.
- **Risks**: a site missed keeps a coloured dot for a topless person. A unit test that greps dot sites
  (like `tests/unit/no-color-literals.test.ts`) or an e2e over every dot site is advised.
  The swatch "used" set (`PeopleScreen.tsx:38`) must keep reading `Person.color`, not the dot.

## Q6. White as a design token

- **Decision**: add `BARE_DOT = WHITE` and an outline token `BARE_DOT_RING = INK` in
  `src/domain/golden-hour.ts` (`WHITE` exists at `:27`). If a Tailwind class is used for the ring, mirror it
  as a CSS variable in `src/index.css` and `CSS_TOKENS` (`golden-hour.ts:30`); `tests/unit/tokens.test.ts`
  checks the mirror.
- **Rationale**: constitution V forbids colour literals in features (`constitution.md:88-96`); FR-013.
  Measured: white on sand is 1.11:1, so the fill alone is invisible on the page; an ink ring is 15.6:1 on
  sand, 17.4:1 on white, 11.3:1 on sun, 6.1:1 on tangerine. On berry bars ink is only 2.14:1, but there the
  white fill itself is 8.1:1. So "ink ring + white fill" keeps one of the two at 3:1 or more everywhere
  (SC-004). `PersonDot` today uses `ring-sand` (`src/features/people/PersonDot.tsx:11`).
- **Alternatives**: `SAND` or `MUTED` as the topless colour (reads as "no colour" less clearly; not white
  as the owner asked); `MUTED_INK` ring (2.44:1 on tangerine, 1.17:1 on berry).
- **Risks**: the white must never be a person colour: `isPaletteColor` and the form schema stay on the
  12 colours (`palette.ts:5-18,38`; `schema.ts:218`). Exact ring layout belongs to the UI topic.

## Q7. Sync and "latest save wins" (FR-008, US3-3)

- **Decision**: no wire or backend change. `personData` already sends `name`, `color`, `outfit`
  (`src/sync/diff.ts:15`); the wire schema already accepts them (`src/sync/schema.ts:25-29`);
  `mergePulled` parses with `personSchema`, so pulled rows are normalised too (`merge.ts:40,51-54`).
- **Rationale**: the server keeps one row per person and the newest `updatedAt` wins for the whole row
  (007 R6, `supabase/migrations/20261129000000_fft_sync.sql:209-250`). A picker save and a swatch save
  each send the whole person. Whichever is later wins on both devices, and because dot and shirt are
  both read from that one row, they never disagree.
  A queued local change newer than a pulled row is held (`merge.ts:9-15`), as today.
- **Alternatives**: separate colour and outfit timestamps: they could race and disagree. Rejected.
- **Risks**: none new. Unit tests to add: picker save vs swatch save with two stamps on two fake devices
  (`tests/unit/sync-outfit.test.ts` style), the later one wins with `color` and shirt equal.

## Q8. Compatibility with a device still on 007

- **007 reads 009 data**: `'own'` → shirt and dot `Person.color`, the same. `'bare'` → topless with a
  coloured dot (007 has no white dot). Acceptable; it heals when the device reloads.
- **009 reads 007 data**: as in Q2. A 007 picker that writes a different palette hex in `shirt` makes that
  hex the person's colour on 009 devices (the owner's rule), while the 007 device itself keeps the old dot.
- **007 People-screen swatch on a person with a 007 hex shirt**: 007 changes `color` and keeps the hex;
  009 then reads the hex as the colour, so the swatch looks ignored on 009. Rare (needs a 007 hex shirt
  that 009 never saved), heals once anyone saves that person on 009.
- **Same device, stale 007 tab**: no version bump, so it stays writable. Everything it writes is readable
  by 009 with the Q2 rules. No data loss.
- **006 devices**: unchanged risk from 007 R34 (they drop `outfit` on pull and can push a person without it).
- **Decision**: accept; the release note asks everyone to reload, as for 006 and 007.
