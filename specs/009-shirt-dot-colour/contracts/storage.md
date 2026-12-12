# Storage contract delta: Shirt colour is the dot colour (feature 009)

Base contracts: `specs/001-festival-calendar-ui/contracts/storage.md`,
`specs/004-multi-device-sync/contracts/storage.md`, `specs/007-character-outfits/contracts/storage.md`.
Only the differences are listed.

## Stored shape

- `fft:data.version` stays `4`. No new key, no new value. Readers accept `2`, `3`, `4`; `> 4` read-only.
- `Person.color`: one of the 20 `PERSON_COLORS` when written by this app. Never white.
- `Person.outfit.shirt`: writers MUST write `"own"` or `"bare"` only. A palette hex is a legacy 007 value:
  read (table below), never written.
- `fft:me` and `fft:sync` unchanged.

## Migration table (read time, in memory)

Applied by `shirtAsColour` at the end of `personSchema`: local read, re-read before each save, every
pulled row. Nothing is written on load. Each row lists what the app shows and what is written. Any save
on the device rewrites the whole `fft:data` with every person as read (people not saved included), so
the last column is what `fft:data` holds after the next save of anything; the server row of a person
changes only when that person is saved.

| Stored `shirt` | Stored `color` | In memory | Dot | Scene shirt | Written to `fft:data` at the next save |
|---|---|---|---|---|---|
| absent outfit | C | unchanged | C | C (plain) | as chosen; no outfit until a picker save |
| `"own"` | C | unchanged | C | C | `"own"`, C (or the new colour) |
| palette hex H, H = C (any case) | C | `shirt: "own"`, `color` C | C | C | `"own"`, C |
| palette hex H, H ≠ C | C | `shirt: "own"`, `color` H (palette case) | H | H | `"own"`, H; C is gone (owner call) |
| `"bare"` | C | unchanged | white | bare torso | `"bare"`, C kept |
| non-palette hex (e.g. `"#123456"`) | C | unchanged | C | C | kept as is unless the "Haut" row is moved |
| other unknown string ≤ 40 chars | C | unchanged | C | C | kept as is unless the "Haut" row is moved |
| missing, non-string or > 40 chars | C | `"own"` (007 rule) | C | C | `"own"`, C |
| malformed outfit | C | absent (007 rule) | C | C (plain) | no outfit |

- `item`, unknown extra keys and `updatedAt` are never changed by the reading.
- A person whose stored `color` is not in the 20 (data written outside this app or by a newer app) is
  kept as is. The picker names it "Autre couleur"; a People swatch or a picker colour replaces it.
- Reading MUST NOT queue a sync change, back up the document or rewrite `fft:data`.
- Two reads of the same stored person compare equal (`sameRecord`), so an unchanged pull writes nothing.

## Writes

- `setOutfit(personId, outfit)`: `outfit.shirt` may be a palette hex (picker colour), `"bare"`, or the
  stored value (row untouched). The transform applies `shirtAsColour`, then stamps one `updatedAt`.
  - colour X: `color` = X, `shirt` = `"own"`;
  - `"bare"`: `color` unchanged, `shirt` = `"bare"`;
  - unknown value: kept.
  - If `color` and `outfit` both equal the stored ones, nothing is written and no sync change is queued;
    a person without outfit who saves the plain look still writes it (007 rule).
  - An unknown person id changes nothing.
- `updatePerson` (People form): writes `name` and `color`; keeps `outfit` as is, so `"bare"` stays.
- One save = one document write = one queued person change carrying `name`, `color`, `outfit`.

## Sync payload

- Unchanged: person `data` = `{ name, color, outfit? }`; server unchanged, no SQL migration, no SQL test
  change. Latest `updatedAt` wins for the whole person, so the dot and the shirt never disagree after a
  sync.
- Pulled rows go through the same reading rule.

## Known limits

- A device still on 007 shows a topless person's dot in their colour, not white.
- A 007 device that saves a hex shirt sets that person's colour on 009 devices.
- A 007 People form lists 12 colours; editing a person with a new colour there replaces it.
- Accepted; everyone reloads to 009.

## Not stored

- The dot colour, the dot edge, the shown "Haut" value and the picker draft (memory only).
