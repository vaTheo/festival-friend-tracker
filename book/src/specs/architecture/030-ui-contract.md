# UI Contract

French labels are part of the contract: tests select by role and label, and by
`data-testid` where roles are not enough. The full list of labels and test ids is in
[contracts/ui.md](../../../../specs/001-festival-calendar-ui/contracts/ui.md); change it together with the code and the tests.
Feature 003 (Golden Hour, [ui-delta.md](../../../../specs/003-golden-hour-design/contracts/ui-delta.md))
changed no label, role, accessible name or existing test id: it adds decorative elements and test
attributes only (see "Golden Hour additions" below). Feature 004 (multi-device sync,
[ui.md](../../../../specs/004-multi-device-sync/contracts/ui.md)) changed nothing existing either: it
adds the code screen and the sync indicator, only in a configured build (see "Sync additions" below).

## Layout

- **Header**: title "Festivals entre copaines", identity picker, "Aujourd'hui", "Ajouter un festival", "Personnes".
- **Page**: exactly the window height; the calendar fills everything under the header and month label, with no empty band and no horizontal scroll at 375 px.
- **Calendar** (`data-testid="calendar"`): Monday-first week rows filling the space as 4 weeks (3 on phone), at least 72 px (64 px on phone) tall, continuous vertical scroll, sticky month label (`calendar-month-label`), today highlighted.
- **Festival bar** (`festival-bar`, `data-festival-id`): line 1 the name, line 2 the dots (`attendee-dot`, `title` = person name) and "+N".
- **Festival panel**: shadcn Sheet, from the right at 640 px and wider, from the bottom below. Read mode with the name and "Modifier" side by side in the header, then form mode for add and edit.
- **Qui vient**: the card lists the people coming with a "Choisir" button; it opens the attendee picker (`attendee-picker`, one tick box per person named after them) with "Enregistrer" and "Annuler". The form has the same picker; on add the chosen identity is pre-ticked. No people yet: "Aucune personne pour l’instant" and "Gérer les personnes".
- **People screen**: Sheet with the list of people and a 20-swatch colour palette (a swatch sets the dot and the shirt colour).
- **Messages**: storage errors in a banner at the top (`role="alert"`).

## Outfit additions (feature 007)

Delta: [007 contracts/ui.md](../../../../specs/007-character-outfits/contracts/ui.md), merged into the base contract. No existing label changed.

- **Entry points**: a "Personnage" button on each People line, "Mon personnage" in the identity menu, and, while the chosen identity has no saved outfit, the invitation "Habille ton personnage" (`outfit-invite`: header chip and a link on that person's People line). Saving, even the plain look, ends it.
- **Picker** (`outfit-picker`, title "Personnage de <nom>"): a live preview (`outfit-preview`, drawn by the warm card engine), the "Peau" swatches and three wrap-around rows, "Cheveux" (arrows and colour name), "Haut" (the 21 colours then Torse nu, with an `outfit-dot` and a `shirt-swatches` radiogroup) and "Accessoire" (Rien, then the 18 items), each with "<Label> : précédent" / "<Label> : suivant". Footer "Au hasard", "Annuler", "Enregistrer". Centred two-column dialog from 640 px, full screen below; controls at least 44 px; keyboard and announcements (`outfit-announce`) per the contract. Without WebGL the preview shows the item's description in words.
- **Stages**: `scene-stage` and `card-stage` carry `data-outfits` (`<personId>=<look key>` per drawn character), so tests read what each character wears.

## Sync additions (feature 004, configured build only)

A local-only build has neither element.

- **Code screen** (`<main data-testid="code-screen">`), shown instead of the whole app while the
  device has no token: heading "Festivals entre copaines", field "Code du groupe" (password, eye toggle
  "Afficher le code" / "Masquer le code"), button "Entrer", error `code-error` (`role="alert"`),
  notice `code-notice` (`role="status"`) "Le code du groupe a changé : entre le nouveau code.".
- **Sync indicator** (`sync-status`, `role="status"`, `data-sync-state`, `data-pending`) right after
  the identity picker: icon only when `synced` or `syncing`, "Hors ligne · N modifications en
  attente" when offline (its own line on a phone; at tablet widths the header wraps onto two rows).
- Details and exact texts: [Sync Client](065-sync-client.md) and the 001 contract sections
  "Code screen (feature 004)" and "Sync indicator (feature 004)".

## Golden Hour additions (feature 003)

The look itself is described in [Design System](040-design-system.md). What tests rely on:

- **Header**: `header-mandala` (`aria-hidden` SVG, hidden below 700 px); dusk background with a
  separate sunset strip, so the header's computed background stays dusk.
- **Day cells**: today's chip carries `data-today="true"`; the phone selection keeps `range-start`.
- **Festival bar**: `data-bar-from`, `data-bar-to`, `data-bar-text` (hex from `barColors`); dots show the dot colour (feature 009: the person colour, white while topless)
  with a sand ring, plus an ink border when the colour is light.
- **Focus**: a 2 px magenta ring (`rgb(181, 23, 158)`) on every focusable element, festival bars
  included.
- **Scenes** (every width since 006 T129): `scene-overlay` root, always present, with `data-scene-state`
  (`loading`, `running`, `still`, `paused`, `lost`, `unsupported`) and `data-scenes-ready`;
  `scene-canvas` (absent before load or without WebGL) adds `data-scene-detail` (governor level, `0` or `2` since 006);
  one invisible `scene-stage` marker per drawn stage with `data-festival-id`, `data-segment`,
  `data-scene`, `data-cast` (the cast segment), `data-ambiance`, `data-characters`,
  `data-attendee-characters`, and `data-walking` / `data-reaction` while a join or leave, or a click
  reaction, plays (feature 006; `data-scene-kind`, `data-gag*` and `data-jump` are gone). Every scene element is `aria-hidden` and lets
  pointer input through to the calendar.
- **Micro-animations**: `data-fresh="true"` and `animate-sunrise` on the first bar segment of a
  festival just added; `data-pulse="true"` and `animate-dot-pulse` on a new attendee's dot;
  `animate-toast-rise` on toasts and `animate-spin-once` on the "Annuler" icon. None moves under
  reduced motion; the attributes may still be set.
- **Page loader** (every width, motion allowed, WebGL2 present): `page-loader` with
  `role="status"`, label « Le festival se prépare… » and `data-state` `shown` | `leaving`; the app
  root carries `aria-busy="true"` while it shows. `pointer-events: none` from its first frame, it
  leaves on the first scenes-ready, pointer down or key press, or 5 s after navigation start.
- **Card stage**: `card-stage` (`aria-hidden`, 220 px, the whole cast, on every width) at the top of
  the card, with `data-scenes-ready` and `data-characters`; the date range sits over it in a dusk pill, same text.

Tests and captures wait for `data-scenes-ready="true"` instead of a delay (FR-029).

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
- Scenes, the mandala and the card stage are decorative and stay out of the accessibility tree; all
  information stays in the bars, dots and labels (003 FR-027).
- Text colour pairs reach 4.5:1 (unit-tested, [Golden Hour Tokens](040-golden-hour-tokens.md#rules-of-use)).
- Checked by `tests/e2e/a11y.spec.ts` and `tests/e2e/f3-identity.spec.ts`.

Manual scenarios per story: [001 quickstart.md](../../../../specs/001-festival-calendar-ui/quickstart.md), [002 quickstart.md](../../../../specs/002-fullpage-edit-participants/quickstart.md), [003 quickstart.md](../../../../specs/003-golden-hour-design/quickstart.md).
