# UI contract delta: Shirt colour is the dot colour (feature 009)

Base: `specs/001-festival-calendar-ui/contracts/ui.md` as amended by `specs/007-character-outfits/contracts/ui.md`.
Only the differences are listed. Labels are French. This delta is merged into both files in the batch
that ships it (FR-012).

## Dots everywhere

- A person's dot shows `dotColour(person)`: the person colour, or white while the person is topless
  ("Torse nu"). Places: festival bar dots (`attendee-dot`), the card's "Qui vient" list, the attendee
  picker, the "Qui es-tu ?" list, the identity button ("Je suis : <nom>"), the People screen lines, the
  picker's `outfit-dot`, its swatches and its text preview.
- Name bubbles (`scene-name-bubble`) carry no dot; unchanged.
- Every dot keeps its sand ring. A dot whose colour has less than 3:1 contrast on white (white, and the
  light colours listed in data-model.md) also has a 1 px ink border inside the ring. One of the two
  edges is at least 3:1 on every background it sits on, and the border prints.
- Festival bar dots render `PersonDot` (same `data-testid="attendee-dot"`, `title` = name, size and
  pulse as today).
- Dots stay decorative (`aria-hidden`); the name next to them, the bar's `title` or the list label names
  the person, white dot included (FR-007).
- Base contract line `:27` "dots keep the exact `Person.color`" becomes "dots show the person's dot
  colour (feature 009): `Person.color`, or white with an ink border while topless".

## People screen

- The "Couleur" palette has **20** swatches (radios, `aria-label` = `COLOR_NAMES`), in `PERSON_COLORS`
  order: "Rouge", "Orange", "Moutarde", "Vert pomme", "Vert", "Turquoise", "Cyan", "Bleu", "Violet",
  "Rose", "Marron", "Ardoise", "Jaune", "Corail", "Fuchsia", "Indigo", "Bleu ciel", "Menthe", "Lime",
  "Noir". No white swatch. They wrap; no horizontal scroll at 375 px.
- The checked swatch is the person's colour. A swatch save sets the colour of the dot and of the shirt.
- A topless person stays topless after a swatch save: the dot stays white; the new colour shows once a
  shirt colour is chosen in the picker. A swatch save does not save an outfit, so "Habille ton
  personnage" stays until a picker save.
- The edit form resets when the person's colour changes while it is open (picker save, sync pull).
- Two people may have the same colour; no swatch is disabled for a colour already used.

## Outfit picker

### "Haut" row

| `data-place` | Label | Choices, in arrow order |
|---|---|---|
| `shirt` | Haut | the 20 colour names above, then "Torse nu" |
| `item` | Accessoire | unchanged |

- "Ma couleur" is removed everywhere (row, text preview, announcements).
- On open the row shows the person's colour, or "Torse nu" when topless. A shirt stored with feature 007
  shows the colour it set; an unknown value of a newer app shows the person's colour.
- A person colour outside the 20 shows its dot and the name "Autre couleur"; "Haut : suivant" then shows
  "Rouge" and "Haut : précédent" shows "Torse nu". A palette colour stored in lower case shows its name,
  never "Autre couleur".
- Arrows wrap: "Haut : suivant" on "Torse nu" shows "Rouge"; "Haut : précédent" on "Rouge" shows
  "Torse nu".
- While the row is untouched, it follows the person's live colour (another tab, a sync pull). Once
  touched (arrow, swatch, "Au hasard"), it keeps the draft.
- `data-value` on `outfit-row[data-place=shirt]` = the shown value: a palette hex in palette case, or
  `bare`. Never `own`.

### The dot beside the row

- Inside the "Haut" row, before the choice name:
  `<span data-testid="outfit-dot" data-dot="<hex>|white" aria-hidden="true">`, a `PersonDot`
  (`size-4`), always present. White with its ink border for "Torse nu". It changes in the same render as
  the choice name.
- It replaces the 007 `outfit-swatch` span, which is removed.

### Swatches under the row (FR-015)

- `<div role="radiogroup" data-testid="shirt-swatches" aria-labelledby="<id of the 'Haut' label>">`
  right under the "Haut" row.
- 21 `<button role="radio" data-testid="shirt-swatch" data-value="<hex>|bare">`, in the row's order,
  `aria-label` = the colour name or "Torse nu", `aria-checked="true"` on the shown value only.
  Each shows a `PersonDot` (white with its border for "Torse nu").
- Touch area at least 44 × 44 px each; they wrap; no horizontal scroll at 375 × 812.
- A tap or click selects: the row name, `data-value`, the `outfit-dot`, the preview and `aria-checked`
  change at once. Nothing is saved.
- Keyboard: one tab stop (roving `tabindex` on the checked swatch, or on "Rouge" when none is checked,
  i.e. "Autre couleur"); arrow keys move and select, wrapping; Home and End go to "Rouge" and "Torse nu".
  Same roving model as `ambiance-switch`, plus Home and End, which `ambiance-switch` does not have.
- A swatch selection adds no live-region message (the radio announces its own name and state).

### Preview

- `data-outfit` = `<shown>|<item>`, shown = palette hex or `bare`; e.g. `#EA580C|elf-hat`, `bare|none`.
- The 3D character wears the shown colour.
- Text mode (no WebGL): the `outfit-dot` colour, the name, then "Haut : <couleur ou Torse nu> ·
  Accessoire : <choix>".

### Footer

- "Enregistrer": one save of the colour and the outfit (one sync change). Every dot and every scene
  shirt of the person take the colour within one second without reload; for "Torse nu" the dot turns
  white and the colour is kept. A refused save keeps the picker open with the banner, as today.
- "Annuler", "Fermer", Escape and a click outside: nothing saved; colour, dot and outfit as they were.
- "Au hasard": unchanged rule over the 21 "Haut" choices and the "Accessoire" choices; nothing saved.

### Announcements

Unchanged form: "Haut : <couleur>" or "Haut : Torse nu" after an arrow; "Tenue au hasard : <haut>,
<accessoire>" after "Au hasard". "Ma couleur" is never announced.

### Keyboard and touch

- Tab order: "Haut : précédent", "Haut : suivant", the checked swatch, "Accessoire : précédent",
  "Accessoire : suivant", "Au hasard", "Annuler", "Enregistrer", "Fermer". Focus on open unchanged.
- At 375 × 812 the footer stays visible; the preview may shrink so the rows and swatches fit. If they
  still do not fit, the rows area scrolls vertically and the footer stays pinned. The final choice is
  written here by the picker task.

## Calendar and card stages

- `data-outfits` look keys: shirt part = `Person.color` or `bare`. A person's look-key hex always equals
  the colour of their dots; `bare` goes with a white dot.
- Base contract line "Name bubbles keep the person's name and colour; attendance dots and festival bars
  are unchanged (FR-013)" becomes "Name bubbles keep the person's name; dots follow the shirt colour
  (feature 009)".

## Test ids summary

| Test id | Status |
|---|---|
| `outfit-dot` (`data-dot`) | new, replaces `outfit-swatch` |
| `shirt-swatches`, `shirt-swatch` (`data-value`) | new |
| `outfit-row`, `outfit-choice`, `outfit-preview`, `outfit-announce`, `attendee-dot` | unchanged ids; values as above |
| `outfit-swatch` | removed |
