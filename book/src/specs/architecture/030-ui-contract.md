# UI Contract

French labels are part of the contract: tests select by role and label, and by
`data-testid` where roles are not enough. The full list of labels and test ids is in
[contracts/ui.md](../../../../specs/001-festival-calendar-ui/contracts/ui.md); change it together with the code and the tests.

## Layout

- **Header**: title "Festivals entre amis", identity picker, "Aujourd'hui", "Ajouter un festival", "Personnes".
- **Calendar** (`data-testid="calendar"`): Monday-first week rows, about 5 visible, continuous vertical scroll, sticky month label (`calendar-month-label`), today highlighted.
- **Festival bar** (`festival-bar`, `data-festival-id`): line 1 the name, line 2 the dots (`attendee-dot`, `title` = person name) and "+N".
- **Festival panel**: shadcn Sheet, from the right at 640 px and wider, from the bottom below. Read mode, then form mode for add and edit.
- **People screen**: Sheet with the list of people and a 12-swatch colour palette.
- **Messages**: storage errors in a banner at the top (`role="alert"`).

## Adding by day range

- Desktop: click-drag across days opens the form with those dates.
- Phone: tap a first day, then a last day; the hint "Choisis le dernier jour" and "Annuler" show meanwhile.

## Accessibility

- A festival bar opens with the keyboard; its dots carry a label "Viennent : Théo, Léa", so the people coming are named, not only shown as colours.
- Panels trap focus, close with Escape, and return focus to the bar or button that opened them.
- Every form input has a label.
- Checked by `tests/e2e/a11y.spec.ts`.

Manual scenarios per story: [quickstart.md](../../../../specs/001-festival-calendar-ui/quickstart.md).
