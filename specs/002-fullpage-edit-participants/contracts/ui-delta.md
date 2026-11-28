# Contract delta: User interface (vs 001 contracts/ui.md)

Apply these changes to [../../001-festival-calendar-ui/contracts/ui.md](../../001-festival-calendar-ui/contracts/ui.md) in the same change set.

## Layout

- The page is exactly the window height; the calendar (`data-testid="calendar"`) fills all space under the header and month label. No empty band below it at any size; no horizontal scroll at 375 px.
- Week rows are between 72 px (64 px on phone) and 160 px tall; the number of visible weeks follows.

## Festival card

- Header: festival name and a "Modifier" button side by side (visible without scrolling).
- "Qui vient": list of dots and names, with a "Choisir" button. "Choisir" shows the attendee picker inline with "Enregistrer" and "Annuler".
- "Je viens" / "Je ne viens plus" stays below "Qui vient".
- "Supprimer" stays at the bottom.

## Attendee picker (`data-testid="attendee-picker"`)

- One row per person: tick box (`role="checkbox"`, accessible name = person name), person dot, name.
- Empty people list: text "Aucune personne pour l'instant" and a "Gérer les personnes" link.
- Scrolls inside the panel when long.

## Festival form

- New field "Qui vient" (attendee picker) after "Informations supplémentaires". On add, the current identity is pre-ticked.

## Calendar (desktop only)

- Drag a bar to move the festival; drag its left/right edge to change start/end. The bar shows a resize cursor on its edges.
- After a move or resize: toast "« <nom> » déplacé du <dd/MM> au <dd/MM>" with "Annuler" (6 s). If the festival changed or was deleted since (another tab), "Annuler" changes nothing and shows the toast "Impossible d'annuler".
- An invalid result (end before start, or one-day festival with end time before start time) puts the bar back and shows a toast "Dates impossibles".
