# UI Contract

French labels are part of the contract: tests select by role and label, and by
`data-testid` where roles are not enough. The full list of labels and test ids is in
[contracts/ui.md](../../../../specs/001-festival-calendar-ui/contracts/ui.md); change it together with the code and the tests.

## Layout

- **Header**: title "Festivals entre amis", identity picker, "Aujourd'hui", "Ajouter un festival", "Personnes".
- **Page**: exactly the window height; the calendar fills everything under the header and month label, with no empty band and no horizontal scroll at 375 px.
- **Calendar** (`data-testid="calendar"`): Monday-first week rows 72 px (64 px on phone) to 160 px tall, about 5 visible, continuous vertical scroll, sticky month label (`calendar-month-label`), today highlighted.
- **Festival bar** (`festival-bar`, `data-festival-id`): line 1 the name, line 2 the dots (`attendee-dot`, `title` = person name) and "+N".
- **Festival panel**: shadcn Sheet, from the right at 640 px and wider, from the bottom below. Read mode with the name and "Modifier" side by side in the header, then form mode for add and edit.
- **Qui vient**: the card lists the people coming with a "Choisir" button; it opens the attendee picker (`attendee-picker`, one tick box per person named after them) with "Enregistrer" and "Annuler". The form has the same picker; on add the chosen identity is pre-ticked. No people yet: "Aucune personne pour l’instant" and "Gérer les personnes".
- **People screen**: Sheet with the list of people and a 12-swatch colour palette.
- **Messages**: storage errors in a banner at the top (`role="alert"`).

## Adding by day range

- Desktop: click-drag across days opens the form with those dates.
- Phone: tap a first day, then a last day; the hint "Choisis le dernier jour" and "Annuler" show meanwhile.

## Editing on the calendar (desktop)

- Drag a bar to move the festival; drag its left or right edge to change the start or end.
- Toast "« Hellfest » déplacé du 25/06 au 28/06" with "Annuler" for 6 s; "Impossible d'annuler" when another tab changed or deleted the festival meanwhile; "Dates impossibles" when the result breaks the date rules, and the bar goes back.
- Holding a drag at the top or bottom edge scrolls the calendar.
- Not on touch screens or below 640 px, where touch keeps scrolling and the two-tap range selection. Why: [ADR-0004](700-adr/ADR-0004-desktop-drag-editing.md).

## Accessibility

- A festival bar opens with the keyboard; its dots carry a label "Viennent : Théo, Léa", so the people coming are named, not only shown as colours.
- Panels trap focus, close with Escape, and return focus to the bar or button that opened them.
- Every form input has a label.
- Checked by `tests/e2e/a11y.spec.ts`.

Manual scenarios per story: [001 quickstart.md](../../../../specs/001-festival-calendar-ui/quickstart.md), [002 quickstart.md](../../../../specs/002-fullpage-edit-participants/quickstart.md).
