# UI contract delta: Character outfits (feature 007)

> Amended by 009 (`specs/009-shirt-dot-colour/contracts/`): "Ma couleur" is removed; the "Haut" row lists the 20 person colours then "Torse nu"; the swatch is an `outfit-dot` (`outfit-swatch` removed) with a `shirt-swatches` radiogroup; dots follow the shirt colour (white while topless); `data-value` is a palette hex or `bare`. Where this page disagrees, 009 wins.

Base contract: `specs/001-festival-calendar-ui/contracts/ui.md` (People screen, identity menu, festival
scenes as amended by 006). This delta is merged into the base contract in the batch that ships it.
Labels are French. Buttons are found by role and name; test ids are listed only where no role and name
fit.

## Entry points

- **People screen**: each person line (`listitem`) gains `button` "Personnage", placed before
  "Modifier". Lucide `Shirt` icon; below 640 px the text is visually hidden, the accessible name stays
  "Personnage". Same size as "Modifier" and "Supprimer". Opens the picker for that person.
- **Identity menu**: when an identity is chosen ("Je suis : <nom>"), the popover shows
  `button` "Mon personnage" between the people list and "Gérer les personnes". It closes the popover and
  opens the picker for the chosen person. Absent while no identity is chosen.

## Invitation (FR-021)

Shown only while an identity is chosen and that person has no saved outfit; gone as soon as one is
saved (on this device or pulled by sync). Never opens anything by itself, never a dialog, never blocks
another control.

- **Header**: `button` "Habille ton personnage" (`data-testid="outfit-invite"`,
  `data-place="header"`) right after the identity button, same height and chip style as the identity
  button, lucide `Shirt` icon with a small `sun` dot. Below 640 px the text is visually hidden, the
  accessible name stays "Habille ton personnage"; touch area at least 44 × 44 px. Opens the picker for
  "me"; focus returns to it (or, once it is gone after a save, to the identity button).
- **People screen**: on "me"'s line only, a link-style `button` "Habille ton personnage"
  (`data-testid="outfit-invite"`, `data-place="people"`) under the name. Opens the picker for "me".
- Contrast AA on its real background (dusk header, card line); colours from tokens only.

## Picker

`<div role="dialog" data-testid="outfit-picker" data-person-id="<id>">`, title (`DialogTitle`)
"Personnage de <nom>", no description. Centred two-column dialog from 640 px (preview left, rows
right); full screen below 640 px (preview at the top, rows, footer pinned).

### Preview

`<div data-testid="outfit-preview" aria-hidden="true">`:
- `data-preview` = `webgl` | `text`;
- `data-scenes-ready` = `"true"` once the first picture is drawn or the engine attempt failed (as on
  `card-stage`);
- `data-outfit` = the draft's raw values joined by `|` in key order (shirt, item), e.g.
  `#EA580C|elf-hat` or `bare|none` (009: never `own`); updated on every change.
- WebGL: one character, gently swaying; turns its back for about 1.2 s when the "Accessoire" row lands
  on a back item (wings, unicorn backpack). Reduced motion: still, three-quarter view, neutral pose,
  items not moving, no turn.
- No WebGL (`text`): the person's dot and name, then "Haut : <choix> · Accessoire : <choix>", then for
  an item one short plain description (e.g. "Bonnet de lutin : un bonnet pointu multicolore avec un
  grelot.").

### Peau (added by 012)

Added by feature 012 (`specs/012-skin-tone/design.md`). The first row of the picker, above "Haut":

- A wrapper `<div data-testid="skin-row">` with the visible label "Peau" (same small uppercase style as
  the other row labels) and, under it, 8 swatches: `<div role="radiogroup" data-testid="skin-swatches">`
  named by that label, radios `data-testid="skin-swatch"`, `data-value="<hex>"` (the tones of
  `SCENE_SKIN`, lightest first), `aria-label="Teinte N sur 8"` (N from 1), each a `PersonDot` in the tone.
- No arrows, no visible text besides "Peau", no tone name anywhere (not even hidden), no announcement
  (the radio says its own name and state). Keyboard as the "Haut" swatches: one tab stop (the checked
  radio), arrows move and select with wrap-around, Home and End.
- Checked: the chosen tone (`outfit.skin` read case-insensitively), else the person's seeded tone
  (`defaultSkin`); a stored value outside the 8 checks the seeded tone.
- Draft: an untouched row writes nothing (a stored `skin`, even one outside the 8, is saved back as is);
  a picked swatch saves `outfit.skin = <hex>`. "Au hasard" never changes the skin; "Annuler" drops it.
- The preview wears the shown tone; `data-outfit` is unchanged (`shirt|item`).
- One line of 8 × 44 px: the row borrows 12 px of the padding on each side so it fits the desktop column
  and a 375 px phone. Where the dialog column is narrower (viewports of about 640 to 720 px wide), the
  8 swatches wrap onto two lines; nothing scrolls sideways.

### Cheveux (added by 018)

Added by feature 018 (`specs/018-hair-colour/design.md`). An arrow row between "Peau" and "Haut":

- A `ChoiceRow` like "Accessoire": `<div role="group" data-testid="outfit-row" data-place="hair"
  data-value="<hex>">` labelled by its visible label "Cheveux", buttons "Cheveux : précédent" and
  "Cheveux : suivant", the colour's name in `outfit-choice`. No dot, no swatches, no radio group.
- Choices, in arrow order (`SCENE_HAIR_CHOICES`, names in `HAIR_NAMES`): "Noir", "Brun foncé",
  "Châtain", "Roux", "Roux clair", "Blond", "Gris", "Rose", "Prune", "Bleu", "Vert"; arrows wrap ("Cheveux :
  suivant" on "Vert" shows "Noir").
- Shown: the chosen colour (`outfit.hair` read case-insensitively), else the person's seeded colour
  (`defaultHair`, always one of the 11); a stored value outside the 11 shows the seeded colour and its name.
  `data-value` is the shown hex.
- Each step announces "Cheveux : <nom>" (e.g. "Cheveux : Noir").
- Draft: an untouched row writes nothing (a stored `hair`, even one outside the 11, is saved back as is);
  a stepped row saves `outfit.hair = <hex>`. "Au hasard" never changes the hair; "Annuler" drops it.
- The preview wears the shown colour; `data-outfit` is unchanged (`shirt|item`).

### Rows

Three arrow rows: « Cheveux » (above, 018), then the two below, in this order, each `<div role="group" data-testid="outfit-row" data-place="…" data-value="…">`
labelled by its visible label:

| `data-place` | Label | Choices, in arrow order |
|---|---|---|
| `shirt` | Haut | (009: "Ma couleur" removed; 20 colours then "Torse nu") "Rouge", "Orange", "Moutarde", "Vert pomme", "Vert", "Turquoise", "Cyan", "Bleu", "Violet", "Rose", "Marron", "Ardoise", "Torse nu" |
| `item` | Accessoire | "Rien", "Bonnet de lutin", "Chapeau champignon", "Bob à motifs", "Couronne de fleurs", "Oreilles de chat lumineuses", "Antennes d'alien", "Haut-de-forme", "Bandana", "Lunettes kaléidoscope", "Totem", "Poi lumineux", "Tasse de chaï", "Didgeridoo", "Ailes de fée", "Sac licorne", "Bouée flamant rose", "Bracelets fluo", "Bonnet étoile" |

- The colour names are the `COLOR_NAMES` of `src/domain/palette.ts`, in palette order (the contract
  lists them as of 006; the code list wins if it is reworded).
- `data-value` = the draft's stored value for that row: (009) a palette hex or `bare`; `none`, an item
  key, or an unknown stored value kept as is.
- Inside each row: `button` "<Label> : précédent" (left chevron), the label and the choice name
  (`data-testid="outfit-choice"`), `button` "<Label> : suivant" (right chevron). Names:
  "Haut : précédent", "Haut : suivant", "Accessoire : précédent", "Accessoire : suivant".
- Arrows wrap: next from the last choice → first; previous from the first → last. From "Rien", three
  presses of "Accessoire : suivant" show "Bob à motifs" (US1-1); "Accessoire : suivant" on "Bonnet
  étoile" shows "Rien" and "Accessoire : précédent" on "Rien" shows "Bonnet étoile" (US1-2).
- An unknown stored item shows "Rien" (009: an unknown shirt shows the person's colour); next goes to the first
  item, previous to the last. A row never touched keeps its stored value on save.
- (009) The "Haut" row shows an `outfit-dot` for every choice, white with an ink border for "Torse nu".

### Footer

- `button` "Au hasard" (dice icon): both rows take a random choice; nothing saved.
- `button` "Annuler": closes, nothing saved.
- `button` "Enregistrer": saves, closes; if the save is refused the picker stays open and the app banner
  (`role="alert"`) says why.
- Close `button` "Fermer" (the dialog's ×), Escape and a click outside behave like "Annuler".
- If the person is deleted while the picker is open (this tab, another tab or a sync pull), it closes
  without saving.

### Announcements

One visually hidden `<p role="status" aria-live="polite" data-testid="outfit-announce">`:
"<Label> : <choix>" after an arrow (e.g. "Accessoire : Bonnet de lutin"), "Tenue au hasard : <haut>,
<accessoire>" after "Au hasard".

### Keyboard and touch

- Focus on open: "Haut : précédent". Tab order, trapped inside the dialog (after the last, back to the first):
  1. "Haut : précédent"
  2. "Haut : suivant"
  3. (009) the checked "Haut" swatch
  4. "Accessoire : précédent"
  5. "Accessoire : suivant"
  6. "Au hasard"
  7. "Annuler"
  8. "Enregistrer"
  9. "Fermer"
  10. (012) the checked "Peau" swatch (first in the DOM, but focus opens on "Haut : précédent")
  11. (018) "Cheveux : précédent"
  12. (018) "Cheveux : suivant" (both before "Haut" in the DOM, so after "Fermer" in the cycle, like the swatch)
- Enter and Space press the focused button. Escape cancels.
- Focus on close: back to the control that opened it ("Personnage", "Habille ton personnage"), or to
  the identity button when opened from "Mon personnage" or when the opener is gone.
- Every picker control (arrows, footer buttons, "Fermer") is at least 44 × 44 px. No horizontal scroll at
  375 × 812 or 1280 × 800; at 375 × 812 the preview, both rows and the footer are visible without
  vertical scroll (018: with the "Peau" and "Cheveux" rows too, "Enregistrer" stays on screen and the
  preview stays at least 192 px tall). Focus ring as the other buttons.

## Calendar and card stages

- `<div data-testid="scene-stage">` and `<div data-testid="card-stage">` gain
  `data-outfits` = `<personId>=<look key>` for each drawn character, in cast order, joined by spaces
  (look key: resolved shirt hex or `bare`, `|`, item key or `none`, e.g. `p1=bare|elf-hat`; feature 012 adds
  a third segment `|<tone hex>` only when one of the 8 `SCENE_SKIN` tones is chosen, e.g.
  `p1=bare|elf-hat|#3C251A`; feature 018 adds a fourth segment `|<hair hex>` only when a hair colour is
  chosen, the skin segment then empty when no tone is, e.g. `p1=bare|elf-hat||#FF6FAE`).
  It changes within one second of a save (FR-008).
- Characters wear the resolved outfit in every scene, ambiance and stage size. A person without outfit
  shows `<hex>|none` and no item. Name bubbles keep the person's name and colour; attendance dots and
  festival bars follow the shirt colour (009).
- `__fftSceneInfo` (webdriver only): unchanged.
