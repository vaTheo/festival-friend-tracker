# Data model: Character outfits (feature 007)

> Amended by 009 (`specs/009-shirt-dot-colour/contracts/`): `shirt` is `own` or `bare` when written; a palette hex is a legacy read (becomes `Person.color`); the picker row is the 20 colours then "Torse nu"; dots follow the shirt colour. See 009 `data-model.md`.

Stored data changes by one optional field on `Person`. The resolved outfit, the look key, the
invitation and the picker draft are derived or held in memory, never stored. A person without `outfit`
is a plain character (D81, FR-012): nothing is derived from a seed any more.

## Stored (document `fft:data`, version 3 → 4)

### Person (changed)

| Field | Type | Rule |
|---|---|---|
| `outfit` | `Outfit`, optional | Absent = plain character: shirt in `Person.color`, no item (FR-012). Written only by "Enregistrer" (`setOutfit`). Never `null`, never an explicit `undefined` key. A malformed value on read → treated as absent (R3). |
| other fields | unchanged | see `specs/001-festival-calendar-ui/data-model.md`; `updatePerson` keeps `outfit` (R5) |

### Outfit (new)

| Field | Type | Rule |
|---|---|---|
| `shirt` | string | `'own'` (worn in `Person.color`; 009: "Ma couleur" removed), `'bare'` ("Torse nu"), or a palette hex (legacy, read as `Person.color` by 009). Non-string on read → `'own'`. |
| `item` | string | one item key of the catalogue below, or `'none'` ("Rien"). Non-string on read → `'none'`. |
| unknown key | string | written by a newer app: kept as is if a string ≤ 40 chars, at most 16 extra keys; otherwise dropped |

- Every known value is a string ≤ 40 chars. A string this version does not know (an item of a newer
  app) is **kept** in the data and shown as "Rien" (FR-015). A string > 40 chars reads as `'none'`
  (`shirt`: `'own'`).
- When an outfit is written, both known keys are present.
- Key order (rows, look key): `shirt`, `item`.

### Item catalogue (code, not data)

`src/domain/outfit.ts`. One list of 18 items in the FR-003 order; the "Accessoire" row offers
`none` ("Rien") then the 18 items, so the arrows cycle "Rien" → items → "Rien" (US1-1, US1-2). Each item
knows the body place its anchor hangs on.

| Key | Place | French name | Own motion (FR-010) |
|---|---|---|---|
| `elf-hat` | head | Bonnet de lutin | tip and bell swing, lagging the head |
| `mushroom-hat` | head | Chapeau champignon | none |
| `bucket-hat` | head | Bob à motifs | none |
| `flower-crown` | head | Couronne de fleurs | none |
| `led-cat-ears` | head | Oreilles de chat lumineuses | glow in "after" |
| `alien-antennae` | head | Antennes d'alien | bounce |
| `top-hat` | head | Haut-de-forme | none |
| `bandana` | head | Bandana | none (fixed colour) |
| `kaleido-glasses` | face | Lunettes kaléidoscope | none |
| `totem` | hand (one) | Totem | upright sway; raised in `solo` and `lead` moments |
| `poi` | hands (two) | Poi lumineux | idle swing; spin in `solo`; ball always unlit |
| `chai` | hand (one) | Tasse de chaï | kept upright; sipped in `quiet` moments |
| `didgeridoo` | hands (two) | Didgeridoo | played in `music` moments (Le camp's and Le festival vivant's drum circles) |
| `wings` | back | Ailes de fée | flap; open wide in the air; folded when face up |
| `unicorn-backpack` | back | Sac licorne | none; hidden when face up or under a scene backpack |
| `flamingo-ring` | waist | Bouée flamant rose | head bob; kept level; floats on water |
| `glow-bracelets` | wrists | Bracelets fluo | glow in "after" |
| `star-beanie` | head | Bonnet étoile | three star points sway, lagging the head (015) |

Shirt choices, in arrow order (009): the 20 `COLOR_NAMES` (Rouge … Noir) in palette order,
"Torse nu".

## Derived (never stored)

### No outfit
`NO_OUTFIT = { shirt: 'own', item: 'none' }`: what a person without `outfit` wears, and the picker's
starting draft for them. Same on every device and reload because it depends on nothing. The 006
seeded accessories (`person:<id>:accessory` stream, the spin-jam and games overrides) are removed;
skin, hair and pants keep their `person:<id>:looks` stream, so faces do not change. Since feature
012 the skin is the person's chosen tone when there is one (the draw still happens, so hair and pants
keep theirs); since feature 018 the hair is the person's chosen colour when there is one (also still
drawn, so the pants keep theirs); every face is the same, ink with a white catchlight in each eye (012 T4b).

### Resolved outfit
`resolveOutfit(person): ResolvedOutfit` = `{ shirt: string | null, item: ItemKey | 'none', skin: string | null, hair: string | null }` where
`shirt` is a hex (`'own'` → `person.color`, a palette hex → itself, unknown → `person.color`) or `null`
for topless, and `item` is a known item key or `'none'` (unknown → `'none'`). Input is
`person.outfit ?? NO_OUTFIT`. `skin` (feature 012) is one of the 8 `SCENE_SKIN` tones, or `null` for the seeded tone;
`hair` (feature 018) is one of the 11 `SCENE_HAIR_CHOICES` colours, or `null` for the seeded colour.

### Look key
`lookKey(resolved)`: the resolved shirt (hex or `bare`) and item joined by `|`, for example
`#16A34A|elf-hat` or `bare|none`; a third segment `|<tone hex>` (feature 012) is present only when a tone is chosen, e.g. `#16A34A|elf-hat|#3C251A`.
A fourth segment (feature 018) is present only when a hair colour is chosen: `shirt|item|<skin or ''>|<hair>`,
e.g. `#16A34A|elf-hat||#FF6FAE` (hair only, empty skin segment) or `#16A34A|elf-hat|#3C251A|#FF6FAE`;
skin-only keys keep three segments, so every key without a chosen hair is unchanged. `CastMember.look` carries it; `sameCast` and `CardStage` compare it
(R18). The `data-outfits` stage marker exposes it to tests; the preview's `data-outfit` shows the
draft's raw values in the same order (contracts/ui.md).

### Cast member (changed)
`{ personId, colour, name, look }`. `colour` stays `Person.color` (009: dots follow the shirt colour, white while topless).

### Character (engine, per frame)
- `wear`: the resolved item and its place (read-only, for scenes).
- `busyHands(side = 'both', { plant? })`: marks hands busy this frame; reset by `rest()`.
- `itemMoment(kind, time)`: `'music' | 'solo' | 'lead' | 'quiet'`; true when the worn item has a move.
- `dress()` decides per frame: a one-hand item in L, else R, else its socket; a two-hand item in both
  hands only when both are free, else its socket (R12); posture rules (R13); level ring (R14); ceiling
  fit (R15); motion and glow (R16).

### Picker draft
An `Outfit`-shaped object in the picker's React state, started from `person.outfit ?? NO_OUTFIT`.
Arrows and "Au hasard" change it; an untouched row keeps its stored value, even an unknown one, and
unknown extra keys are carried through on save. Discarded on any close except "Enregistrer".

### Invitation (FR-021)
Shown when `me !== null` and that person has no `outfit`. Derived from the document and `fft:me`;
nothing stored. It disappears as soon as an outfit for "me" exists, whichever device saved it.

## Validation summary

| Input | Result |
|---|---|
| no `outfit` key | person valid, no key, plain character |
| `outfit` not an object (number, array, null) | person valid, no key, plain character |
| `shirt` or `item` not a string | `'own'` / `'none'` |
| `item` an unknown string ≤ 40 | kept; displayed "Rien" |
| `item` a string > 40 | `'none'` |
| extra key, string ≤ 40, ≤ 16 extras | kept |
| extra key otherwise | dropped |
| shirt a hex outside the palette | kept; displayed as the person colour (009) |

An outfit never makes a person invalid, never triggers a document backup, never makes a pulled
person be skipped.

## State transitions

- Outfit: `absent (plain; invitation when it is me)` → `saved` on the first "Enregistrer", even when
  the draft is still `NO_OUTFIT` (choosing the plain look counts as choosing and ends the invitation);
  `saved` → `saved` on later saves. There is no way back to absent.
- Picker: `closed` → `open(draft)` → `closed` (Annuler, Escape, Fermer, overlay, person deleted: draft
  dropped) or → `saving` → `closed` (store returned true) / stays `open` (false, banner shown).
- Scenes: a new look rebuilds that stage's cast batch through `setCast`, no walk-in, within one frame.

## Versioning

`DATA_VERSION` 4. Readers accept 2, 3, 4; a 2 or 3 document is read as is (no `outfit` anywhere = every
person plain in their own colour) and written as 4 on the next save. `> 4` opens read-only with the
existing banner. Nothing is rewritten on load (SC-007).

## Sync

`PersonData = { name, color, outfit? }` inside the person row's `data` (opaque jsonb on the server, no
SQL change). `personChange` sends `outfit` only when present. Latest save wins on the whole person
(`updatedAt`), as for name and colour (FR-014, US4-3). The `fft:sync` queue keeps queued outfit
changes across reloads. A device still on 006 drops `outfit` (accepted, R34).
