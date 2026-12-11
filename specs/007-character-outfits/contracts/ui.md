# UI contract delta: Character outfits (feature 007)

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

## Picker

`<div role="dialog" data-testid="outfit-picker" data-person-id="<id>">`, title (`DialogTitle`)
"Personnage de <nom>", no description. Centred two-column dialog from 640 px (preview left, rows
right); full screen below 640 px (preview at the top, rows scroll, footer pinned).

### Preview

`<div data-testid="outfit-preview" aria-hidden="true">`:
- `data-preview` = `webgl` | `text`;
- `data-scenes-ready` = `"true"` once the first picture is drawn or the engine attempt failed (as on
  `card-stage`);
- `data-outfit` = the draft's raw values joined by `|` in place order (shirt, head, face, hand, back,
  waist, wrists), e.g. `own|elf-hat|none|none|none|none|none`; updated on every change.
- WebGL: one character, gently swaying; turns its back for about 1.2 s after a change of the "Dos" row.
  Reduced motion: still, three-quarter view, items not moving.
- No WebGL (`text`): the person's dot and name, then "<Ligne> : <choix>" lines joined by " · ".

### Rows

Seven rows in this order, each `<div role="group" data-testid="outfit-row" data-place="…" data-value="…">`
labelled by its visible place label:

| `data-place` | Label | Choices, in arrow order |
|---|---|---|
| `shirt` | T-shirt | "Ma couleur", "Rouge", "Orange", "Moutarde", "Vert pomme", "Vert", "Turquoise", "Cyan", "Bleu", "Violet", "Rose", "Marron", "Ardoise", "Torse nu" |
| `head` | Tête | "Rien", "Bonnet de lutin", "Chapeau champignon", "Bob à motifs", "Couronne de fleurs", "Oreilles de chat lumineuses", "Antennes d'alien", "Haut-de-forme", "Bandana" |
| `face` | Visage | "Rien", "Lunettes kaléidoscope" |
| `hand` | Main | "Rien", "Totem", "Poi lumineux", "Tasse de chaï", "Didgeridoo" |
| `back` | Dos | "Rien", "Ailes de fée", "Sac licorne" |
| `waist` | Taille | "Rien", "Bouée flamant rose" |
| `wrists` | Poignets | "Rien", "Bracelets fluo" |

- `data-value` = the draft's stored value for that place: `own`, `bare`, a palette hex, `none`, an item
  key, or an unknown stored value kept as is.
- Inside each row: `button` "<Label> : précédent" (left chevron), the place label and the choice name
  (`data-testid="outfit-choice"`), `button` "<Label> : suivant" (right chevron). Example names:
  "Tête : suivant", "T-shirt : précédent".
- Arrows wrap: next from the last choice → first; previous from the first → last.
- An unknown stored item shows "Rien" (an unknown shirt shows "Ma couleur"); next goes to the first item
  after "Rien", previous to the last. A row never touched keeps its stored value on save.
- The T-shirt row shows a colour swatch (`PersonDot`) before "Ma couleur" (the person's colour) and each
  colour name.

### Footer

- `button` "Au hasard" (dice icon): every row takes a random choice; nothing saved.
- `button` "Annuler": closes, nothing saved.
- `button` "Enregistrer": saves, closes; if the save is refused the picker stays open and the app banner
  (`role="alert"`) says why.
- Close `button` "Fermer" (the dialog's ×), Escape and a click outside behave like "Annuler".
- If the person is deleted while the picker is open, it closes without saving.

### Announcements

One visually hidden `<p role="status" aria-live="polite" data-testid="outfit-announce">`:
"<Label> : <choix>" after an arrow (e.g. "Tête : Bonnet de lutin"), "Tenue au hasard" after
"Au hasard".

### Keyboard and touch

- Focus on open: "T-shirt : précédent". Tab order: the 14 arrows row by row, "Au hasard", "Annuler",
  "Enregistrer", "Fermer". Enter and Space press the focused button. Escape cancels.
- Focus on close: back to the "Personnage" button that opened it, or to the identity button when opened
  from "Mon personnage".
- Every picker control (arrows, footer buttons, "Fermer") is at least 44 × 44 px. No horizontal scroll at
  375 × 812 or 1280 × 800. Focus ring as the other buttons.

## Calendar and card stages

- `<div data-testid="scene-stage">` and `<div data-testid="card-stage">` gain
  `data-outfits` = `<personId>=<look key>` for each drawn character, in cast order, joined by spaces.
  It changes within one second of a save (FR-008).
- Characters wear the resolved outfit in every scene, ambiance and stage size. Name bubbles keep the
  person's name and colour; attendance dots and festival bars are unchanged (FR-013).
- `__fftSceneInfo` (webdriver only): unchanged.
