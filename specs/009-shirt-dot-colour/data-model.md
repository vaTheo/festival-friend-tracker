# Data model: Shirt colour is the dot colour (feature 009)

The stored shape does not change. What changes: the 20 person colours, the meaning of a hex in
`Person.outfit.shirt` (now a legacy value read as the person colour), the values 009 writes, and two
derived values (the dot colour and the dot edge). Base: `specs/001-festival-calendar-ui/data-model.md`
and `specs/007-character-outfits/data-model.md`.

## Stored (document `fft:data`, version 4, unchanged)

### Person

| Field | Type | Rule |
|---|---|---|
| `color` | hex string | The one source of the person's colour: dot and shirt. Written by a People-screen swatch (`updatePerson`) or by a picker save of a colour (`setOutfit`). One of the 20 `PERSON_COLORS` when written by 009. Kept unchanged while the person is topless. Never white. |
| `outfit` | `Outfit`, optional | Absent = plain character in `color` (FR-010). Written only by "Enregistrer". |
| other fields | unchanged | `updatedAt` stamped once per save |

### Outfit.shirt

| Value | Written by 009? | Meaning |
|---|---|---|
| `'own'` (`SHIRT_WORN`) | yes | wears a shirt in `Person.color` |
| `'bare'` (`SHIRT_BARE`) | yes | "Torse nu": bare torso, white dot, `color` kept |
| palette hex | no (legacy 007) | read as `color` = that hex, `shirt` = `'own'` (R3) |
| anything else | no | unknown (newer app or non-palette hex): kept untouched, shown as `color` |

`item` and extra keys: unchanged from 007.

## Person colours (code, not data)

`src/domain/palette.ts`, in this order (the People-screen swatch order and the "Haut" row order).
The 8 new values are final (T170, research R7, owner call D91). Six were nudged within their name; Fuchsia
and Indigo pass as the spec gives them.

| # | Hex | Name | Edge (contrast on white < 3) |
|---|---|---|---|
| 1 | `#DC2626` | Rouge | no (4.83) |
| 2 | `#EA580C` | Orange | no (3.56) |
| 3 | `#CA8A04` | Moutarde | yes (2.94) |
| 4 | `#65A30D` | Vert pomme | no (3.09) |
| 5 | `#16A34A` | Vert | no (3.30) |
| 6 | `#0D9488` | Turquoise | no (3.74) |
| 7 | `#0891B2` | Cyan | no (3.68) |
| 8 | `#2563EB` | Bleu | no (5.17) |
| 9 | `#7C3AED` | Violet | no (5.70) |
| 10 | `#DB2777` | Rose | no (4.60) |
| 11 | `#92400E` | Marron | no (7.09) |
| 12 | `#475569` | Ardoise | no (7.58) |
| 13 | `#CAB700` (spec `#EAB308`) | Jaune | yes (2.04) |
| 14 | `#F32451` (spec `#F43F5E`) | Corail | no (4.05) |
| 15 | `#C026D3` | Fuchsia | no (4.71) |
| 16 | `#4F46E5` | Indigo | no (6.29) |
| 17 | `#68A7EA` (spec `#38BDF8`) | Bleu ciel | yes (2.53) |
| 18 | `#3BE183` (spec `#34D399`) | Menthe | yes (1.71) |
| 19 | `#9CE569` (spec `#A3E635`) | Lime | yes (1.52) |
| 20 | `#020202` (spec `#171717`) | Noir | no (20.75) |
| 21 | `#7FFF00` (CSS chartreuse, added after 009, not nudged) | Chartreuse | yes (1.30) |

Nudges (T170): the smallest RGB move from the spec value that passes every rule while keeping the
name (hue within 14°, lightness within 0.1, saturation within 0.3 of the spec value) and staying at
least 45 RGB from every other person colour, so a new colour never reads as an old one. Bleu ciel
takes `#68A7EA` (move 55) over the smallest pass `#45EDFF` (move 50), which is a light cyan beside
"Cyan". Noir cannot pass by its own move (every black is within 60 of the decor `EYE`), so Noir goes
to `#020202` (61 from the item `INK`, no new item constant) and `EYE` moves the smallest step:
`#1E1222` → `#28162C` (14.7 RGB, animal eyes, still a dark plum). `SCENE_CLEAR` (`#000000`, drawn at
alpha 0) leaves `SCENE_DECOR_COLORS` (D91) and is not moved. No `CSS_TOKENS` token and no item
constant moved; no item look changed.

Rules (FR-014): each ≥ 60 RGB from every `SCENE_DECOR_COLORS`, `SCENE_OUTFITS` and
`OUTFIT_ITEM_COLOURS` entry; never equal to a bar stop; a French name used as the swatch's accessible
label. Moutarde (2.94) is the one existing colour that gains the edge; the captures check it still
reads as before. `isPaletteColor` and the People form schema accept these 20 only. White is not in the list.

## Derived (never stored)

### Reading rule: `shirtAsColour(person)`

Pure, in `src/domain/outfit.ts`. Applied at the end of `personSchema` (every read, every re-read before
a save, every pulled row) and inside `setOutfit`.

| Input `shirt` | Output |
|---|---|
| palette hex (any case) | `color` = palette hex (palette case), `shirt` = `'own'` |
| `'own'`, `'bare'`, unknown, absent outfit | person unchanged |

`updatedAt`, `item` and extra keys are never touched. The function returns the same object when nothing
changes, so structural sharing holds.

### Dot colour: `dotColour(person)`

`person.outfit?.shirt === 'bare' ? BARE_DOT : person.color`. Used by every dot (contracts/ui.md "Dots").
`BARE_DOT = WHITE` in `src/domain/golden-hour.ts`.

### Dot edge: `needsDotEdge(colour)`

`contrast(colour, WHITE) < 3`. True for white and the light colours (table above). Such a dot draws a
1 px `DOT_EDGE` (`INK`) border inside its sand ring. Edge contrast: one of sand or ink is ≥ 3 on every
background a dot sits on (SAND, WHITE, MUTED, BLUSH, DUSK, every `BAR_PAIRS` stop).

### Resolved outfit and look key (unchanged rule)

`resolveOutfit` code is unchanged (`'bare'` → `null`, a palette hex shirt → that hex, else `p.color`).
Since every person in memory went through the reading rule, no hex shirt reaches it from the store, so
for those people it returns `p.color` or `null`. Look key `<hex or bare>|<item>`. Invariant:
`resolveOutfit(p).shirt ?? BARE_DOT === dotColour(p)` for every person as read by `personSchema`
(SC-003, data half); not for a raw object with a hex shirt that skipped the reading rule.

### Cast member

`{ personId, colour, name, look }`. `colour` = `Person.color` (equal to the worn colour after the reading
rule; stays the kept colour while topless). The engine is unchanged.

### Shirt choices (picker row, not stored)

`SHIRT_CHOICES = [...PERSON_COLORS, 'bare']`: 21 values, wrap-around. Names: `COLOR_NAMES[hex]`,
"Torse nu" for `'bare'`, "Autre couleur" for a shown colour outside the palette. From a shown colour
outside the palette, next is "Rouge" and previous "Torse nu" (a shirt-row rule: today's `stepChoice`
would give "Orange").

### Picker draft (memory only)

| Field | Rule |
|---|---|
| `outfit` | snapshot of `person.outfit ?? NO_OUTFIT` at open (item, extras, stored shirt) |
| `shirt` | `null` while the "Haut" row is untouched; else the row value (palette hex or `'bare'`) set by an arrow, a swatch or "Au hasard" |

- Shown value = `draft.shirt`, else `'bare'` if the live stored shirt is `'bare'`, else the live
  `person.color` in palette case (`paletteHex(color) ?? color`; a stored colour may be lower case).
- Shown colour = shown value when it is a hex, else the live `person.color`.
- Dot beside the row = `dotColour({ color: shownColour, outfit: { shirt: shown } })`.
- On "Enregistrer": `setOutfit(id, { ...draft.outfit, shirt: draft.shirt ?? storedShirt })`.
- Every close path drops the draft. Nothing is stored before "Enregistrer".

## State changes

| Action | `color` | `outfit.shirt` | Dot | Scene shirt | Sync |
|---|---|---|---|---|---|
| Picker save of colour X | X | `'own'` | X | X | one person change |
| Picker save of "Torse nu" | kept | `'bare'` | white | bare torso | one person change |
| Picker save of colour Y from topless | Y | `'own'` | Y | Y | one person change |
| Picker save, "Haut" untouched | unchanged | stored value | unchanged | unchanged | none if nothing else changed |
| Any save on the device | other people: the read values (a 007 hex-shirt person is written `color` H, `'own'`; old `color` C gone from `fft:data`) | as read | unchanged | unchanged | none for them (in-memory diff is equal); their server rows keep the 007 values until they are saved |
| People swatch Z, wearing a shirt | Z | unchanged (`'own'`) | Z | Z | one person change |
| People swatch Z, topless | Z | `'bare'` | white | bare torso | one person change |
| Load of a 007 hex shirt H | H in memory | `'own'` in memory | H | H | none; disk unchanged |
| Load of an unknown shirt | unchanged | kept | `color` | `color` | none |
| Cancel or close | unchanged | unchanged | unchanged | unchanged | none |
