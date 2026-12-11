# Data model: Character outfits (feature 007)

Stored data changes by one optional field on `Person`. The surprise look, the resolved outfit, the
look key and the picker draft are derived or held in memory, never stored.

## Stored (document `fft:data`, version 3 → 4)

### Person (changed)

| Field | Type | Rule |
|---|---|---|
| `outfit` | `Outfit`, optional | Absent = surprise look (FR-012). Written only by "Enregistrer" (`setOutfit`). Never `null`, never an explicit `undefined` key. A malformed value on read → treated as absent (R3). |
| other fields | unchanged | see `specs/001-festival-calendar-ui/data-model.md`; `updatePerson` keeps `outfit` (R5) |

### Outfit (new)

| Field | Type | Rule |
|---|---|---|
| `shirt` | string | `'own'` ("Ma couleur", follows `Person.color`), `'bare'` ("Torse nu"), or one of the 12 `PERSON_COLORS` hex values. Non-string on read → `'own'`. |
| `head` | string | a head item key or `'none'` |
| `face` | string | a face item key or `'none'` |
| `hand` | string | a hand item key or `'none'` |
| `back` | string | a back item key or `'none'` |
| `waist` | string | a waist item key or `'none'` |
| `wrists` | string | a wrists item key or `'none'` |
| unknown place | string | written by a newer app: kept as is if a string ≤ 40 chars, at most 16 extra keys; otherwise dropped |

- Every known slot value is a string ≤ 40 chars. A string this version does not know (an item of a
  newer app) is **kept** in the data and shown as "Rien" (FR-015). A non-string slot reads as `'none'`.
- When an outfit is written, all seven known keys are present.
- Place order (rows, look key): `shirt`, `head`, `face`, `hand`, `back`, `waist`, `wrists`.

### Item catalogue (code, not data)

`src/domain/outfit.ts`. Order inside a place is the FR-003 order; "Rien" (`none`) comes first in
every place's choice list.

| Key | Place | French name | Own motion (FR-010) |
|---|---|---|---|
| `elf-hat` | head | Bonnet de lutin | tip and bell swing, lagging the head |
| `mushroom-hat` | head | Chapeau champignon | none |
| `bucket-hat` | head | Bob à motifs | none |
| `flower-crown` | head | Couronne de fleurs | none |
| `led-cat-ears` | head | Oreilles de chat lumineuses | glow in "after" |
| `alien-antennae` | head | Antennes d'alien | bounce |
| `top-hat` | head | Haut-de-forme | none |
| `bandana` | head | Bandana | none (seeded colour) |
| `kaleido-glasses` | face | Lunettes kaléidoscope | none |
| `totem` | hand | Totem | upright sway; raised in `solo` and `lead` moments |
| `poi` | hand | Poi lumineux | idle swing; spin in `solo`; ball always unlit |
| `chai` | hand | Tasse de chaï | kept upright; sipped in `quiet` moments |
| `didgeridoo` | hand | Didgeridoo | played in `music` moments (Le camp's drum circle) |
| `wings` | back | Ailes de fée | flap; open wide in the air; folded when face up |
| `unicorn-backpack` | back | Sac licorne | none; hidden when face up or under a scene backpack |
| `flamingo-ring` | waist | Bouée flamant rose | head bob; kept level; floats on water |
| `glow-bracelets` | wrists | Bracelets fluo | glow in "after" |

17 items. Shirt choices: "Ma couleur", the 12 `COLOR_NAMES` (Rouge … Ardoise) in palette order,
"Torse nu".

## Derived (never stored)

### Surprise look
`surpriseOutfit(personId): Outfit`, pure, seeded (R8):
- head: today's `person:<id>:accessory` draw over `none, none, bandana, crown, hat`; `bandana` →
  `bandana`, `crown` → `flower-crown`, `hat` → `top-hat`; `none` → stream `person:<id>:wear:head` picks
  one of the 8 head items, or stays `none` one time in three;
- face 20 %, hand 20 %, back 15 %, waist 5 %, wrists 25 % chance of an item from stream
  `person:<id>:wear:<place>`, then an even pick in that place;
- shirt `'own'`.
Same result on every device and reload. Shown whenever `Person.outfit` is absent.

### Resolved outfit
`resolveOutfit(person): ResolvedOutfit` = `{ shirt: string | null, head, face, hand, back, waist, wrists }`
where `shirt` is a hex (`'own'` → `person.color`, a palette hex → itself, unknown → `person.color`) or
`null` for topless, and each place is a known item key or `'none'` (unknown → `'none'`). Input is
`person.outfit ?? surpriseOutfit(person.id)`.

### Look key
`lookKey(resolved)`: the resolved values joined by `|` in place order, for example
`#16A34A|elf-hat|none|totem|none|none|none` (topless shirt = `bare`). `CastMember.look` carries it;
`sameCast` and `CardStage` compare it (R18). The `data-outfits` stage marker exposes it to tests; the
preview's `data-outfit` shows the draft's raw values in the same order (contracts/ui.md).

### Cast member (changed)
`{ personId, colour, name, look }`. `colour` stays `Person.color` (dots, bars, bubbles, FR-013).

### Character (engine, per frame)
- `wear`: the resolved items per place (read-only, for scenes).
- `busyHands(side = 'both', { plant? })`: marks hands busy this frame; reset by `rest()`.
- `itemMoment(kind, time)`: `'music' | 'solo' | 'lead' | 'quiet'`; true when the worn item has a move.
- `dress()` decides per frame: hand item in L, else R, else its socket (R12); posture rules (R13);
  level ring (R14); ceiling fit (R15); motion and glow (R16).

### Picker draft
A `Outfit`-shaped object in the picker's React state, started from `person.outfit ?? surpriseOutfit(id)`.
Arrows and "Au hasard" change it; untouched rows keep their stored value, even an unknown one.
Discarded on any close except "Enregistrer".

## Validation summary

| Input | Result |
|---|---|
| no `outfit` key | person valid, no key, surprise look |
| `outfit` not an object (number, array, null) | person valid, no key, surprise look |
| slot not a string | slot `'none'` (`shirt` → `'own'`) |
| slot an unknown string ≤ 40 | kept; displayed "Rien" |
| slot a string > 40 | `'none'` |
| extra place, string ≤ 40, ≤ 16 extras | kept |
| extra place otherwise | dropped |
| shirt a hex outside the palette | kept; displayed "Ma couleur" (person colour) |

An outfit never makes a person invalid, never triggers a document backup, never makes a pulled
person be skipped.

## State transitions

- Outfit: `absent (surprise look)` → `saved` on the first "Enregistrer"; `saved` → `saved` on later
  saves. There is no way back to absent; "Au hasard" or arrows produce a saved outfit.
- Picker: `closed` → `open(draft)` → `closed` (Annuler, Escape, Fermer, overlay, person deleted: draft
  dropped) or → `saving` → `closed` (store returned true) / stays `open` (false, banner shown).
- Scenes: a new look rebuilds that stage's cast batch through `setCast`, no walk-in, within one frame.

## Versioning

`DATA_VERSION` 4. Readers accept 2, 3, 4; a 2 or 3 document is read as is (no `outfit` anywhere = every
person on their surprise look) and written as 4 on the next save. `> 4` opens read-only with the existing
banner. Nothing is rewritten on load (SC-007).

## Sync

`PersonData = { name, color, outfit? }` inside the person row's `data` (opaque jsonb on the server, no
SQL change). `personChange` sends `outfit` only when present. Latest save wins on the whole person
(`updatedAt`), as for name and colour (FR-014, US4-3). The `fft:sync` queue keeps queued outfit
changes across reloads. A device still on 006 drops `outfit` (accepted, R34).
