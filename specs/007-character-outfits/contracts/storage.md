# Storage contract delta: Character outfits (feature 007)

> Amended by 009 (`specs/009-shirt-dot-colour/contracts/`): `shirt` is written as `"own"` or `"bare"` only; a palette hex is a legacy value read as `Person.color` (`shirtAsColour`); `PERSON_COLORS` has 20 colours. See the migration table in 009.

Base contracts: `specs/001-festival-calendar-ui/contracts/storage.md`,
`specs/004-multi-device-sync/contracts/storage.md`, `specs/006-living-scenes/contracts/storage.md`.
Only the differences are listed.

## Stored shape

- `fft:data.version` becomes `4`. Readers accept `2`, `3` and `4`; `> 4` → read-only with the existing
  "newer version" banner. No migration rewrites data on load; the next save writes `4`.
- `Person.outfit?`:

  ```json
  {
    "id": "p1", "name": "Théo", "color": "#16A34A", "updatedAt": "2026-12-11T20:00:00.000Z",
    "outfit": { "shirt": "bare", "item": "elf-hat" }
  }
  ```

  - `shirt`: `"own"` | `"bare"` | a palette hex (legacy: 009 reads it as `Person.color` and never writes it).
  - `item`: an item key of `data-model.md` or `"none"`. One item per person (D81).
  - `skin` (added by 012, optional): the hex of one of the 8 tones of `SCENE_SKIN`, written only when
    the person picks a "Peau" swatch. It is an extra key, so `keepOutfitExtras` keeps it: no new
    document version, no migration, and a device without 012 carries it through its own saves. An
    absent value, or one outside the 8 (read case-insensitively), shows the seeded tone (`defaultSkin`)
    and is saved back unchanged while the row is untouched.
  - `hair` (added by 018, optional): the hex of one of the 11 colours of `SCENE_HAIR_CHOICES`, written
    only when the person steps the "Cheveux" row. It is an extra key, so `keepOutfitExtras` keeps it: no
    new document version, no migration, and a device without 018 carries it through its own saves. An
    absent value, or one outside the 11 (read case-insensitively), shows the seeded colour (`defaultHair`)
    and is saved back unchanged while the row is untouched.
  - Writers MUST write both known keys when they write an outfit, MUST carry unknown extra keys read
    from the stored outfit through unchanged, and MUST omit `outfit` when the person has none (no
    `null`, no explicit `undefined`).
  - Writers MUST store `"own"` for a worn shirt (009: the colour is `Person.color`), never a hex.
  - A person without `outfit` is a plain character; nothing derived (look, invitation) is written.
- `updatePerson` (rename, recolour) MUST keep `outfit` unchanged.
- `setOutfit` with an outfit equal to the stored one, or for an unknown person id, MUST leave the
  document unchanged (no write, no sync change). `setOutfit` with `{ "shirt": "own", "item": "none" }`
  for a person without outfit MUST write it (it ends the invitation, FR-021).
- `fft:me` is unchanged; the invitation is derived from it.

## Reading old and unknown data

- A version 2 or 3 document has no `outfit`: every person shows as a plain character in their own
  colour; nothing is written (SC-007).
- Readers MUST keep an unknown `item` value (a string ≤ 40 chars) unchanged, and MUST keep unknown
  extra keys (string values ≤ 40 chars, at most 16 extras). Display shows "Rien" for an unknown item.
- A non-string `shirt` / `item` reads as `"own"` / `"none"`; a non-object `outfit` reads as absent.
- An outfit MUST NEVER invalidate a person, back up the document, or make a pulled person be skipped.
- Structural sharing: two parses of the same person with an outfit MUST compare equal (`sameRecord`
  compares one nested level), so an unchanged pull writes nothing.

## Sync payload

- Person `data` = `{ name, color, outfit? }`; `outfit` is sent only when present. The wire schema
  passes it as an object; `mergePulled` validates it with the person schema.
- Server: unchanged (`supabase/migrations/20261129000000_fft_sync.sql`, `people.data` jsonb ≤ 32 KB,
  stored verbatim). No SQL migration, no SQL test change.
- Latest save wins on the whole person by `updatedAt`, as for name and colour.
- Queued changes in `fft:sync` carry `outfit` and survive a reload.
- Known limit: a device still on 006 drops `outfit` on pull and pushes the person without it on its
  next rename or recolour of that person. Accepted; everyone reloads to 007.

## Not stored

- The picker draft, the resolved outfit, the look key and the invitation (memory only).
