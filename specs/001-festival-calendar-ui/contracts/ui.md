# Contract: User interface

French labels are part of the contract, as tests select by role and label. `data-testid` values are listed where roles are not enough.

Feature 003 (Golden Hour design, [delta](../../003-golden-hour-design/contracts/ui-delta.md)) changes no label, role, accessible name or existing `data-testid`; it only adds the decorative elements and test attributes marked "(feature 003)" below. The mock-up's "c'est moi" and "La bande" legend are not adopted.

## Header (always visible)

- Title "Festivals entre amis" (Shrikhand, feature 003).
- Feature 003: dusk `background-color` (`rgb(61, 26, 58)`) with the sunset gradient on a separate 6 px `aria-hidden` strip at the bottom edge; a decorative `<svg data-testid="header-mandala" aria-hidden="true">` turning once per 120 s (still under reduced motion). "Ajouter un festival" is the tangerine primary with ink text.
- Identity picker: button showing "Je suis : Théo" with the person's dot, or "Qui es-tu ?" when no identity is chosen. Opens a list of people and a link to the People screen.
- Button "Aujourd'hui": scrolls the calendar to the current week.
- Button "Ajouter un festival": opens the form with empty dates.
- Button "Personnes": opens the People screen.

## Calendar (`data-testid="calendar"`)

- Monday-first week rows; continuous vertical scroll. The page is exactly the window height and the calendar fills all space under the header and month label, with no empty band and no horizontal scroll at 375 px. Rows are 72 px (64 px on phone) to 160 px tall, about 5 visible; past a limit the number of visible weeks follows (feature 002).
- Sticky label with the month and year of the top visible row (`data-testid="calendar-month-label"`).
- Today's cell highlighted.
- Feature 003: the month word is a magenta → terracotta deep gradient in Shrikhand (same text and test id). Day cells are sand, weekend cells blush when no festival covers them. The day number is a rounded `<span>` chip rendered by `dayCellTopContent` from FullCalendar's `info.text` (same text, including "1 juillet" / "1 juil."), inside FullCalendar's own `aria-hidden` wrapper, which stays the first `aria-hidden` element of the cell; today's chip is a sun disc with `data-today="true"`. The phone selection keeps the `range-start` class on the cell. Weekday header: sticky, opaque sand, uppercase muted-ink labels, weekend labels terracotta deep (`#A94430`). "+N" popover: solid white surface.
- Festival bar (`data-testid="festival-bar"`, `data-festival-id`): line 1 is the name; line 2 holds dots (`data-testid="attendee-dot"`, `title` = person name) and "+N". Feature 003: `data-bar-from`, `data-bar-to`, `data-bar-text` (hex values from `barColors`, for contrast tests); 14 px rounded wristband with gradient and inset highlight; dots keep the exact `Person.color` inline with a 2 px sand ring.
- Desktop: click-drag across days opens the form with those dates. Phone: tap a day, then a second day, with the hint "Choisis le dernier jour" and "Annuler".
- Click on a bar opens the festival panel.
- Desktop only (feature 002): drag a bar to move the festival; drag its left or right edge (resize cursor) to change the start or end. Toast "« <nom> » déplacé du <dd/MM> au <dd/MM>" with "Annuler" (6 s) restores the previous dates, unless the festival changed or was deleted meanwhile (toast "Impossible d'annuler"); an invalid result puts the bar back with the toast "Dates impossibles". Holding a drag at the top or bottom edge scrolls the calendar.

## Festival scenes (feature 003, desktop `min-width: 768px`)

Overlay inside `[data-testid="calendar"]`, behind the scroller content. No scene element is in the accessibility tree; pointer input (click, range selection, drag, stretch, "+N") always reaches the calendar; nothing is drawn above the weekday header or outside the scroller box.

- `<div data-testid="scene-overlay" aria-hidden="true">`: always present on the calendar at every width; always carries `data-scene-state` and `data-scenes-ready`, whether a canvas exists or not.
- `<canvas data-testid="scene-canvas" aria-hidden="true" role="presentation">` (`pointer-events: none`): the one WebGL overlay, with the same `data-scene-state` and `data-scenes-ready` as the root plus `data-scene-detail` = `0` | `1` | `2` (governor level). Absent before load, below 768 px and when WebGL is unsupported.
- `data-scene-state`: `off` | `loading` | `running` | `still` | `paused` | `lost` | `unsupported`. `running`: at least one visible stage animates; with motion allowed and nothing hovered or played, the calendar reads `still` once its ~2.5 s intro has ended (T090).
- `data-scenes-ready`: `"true"` once every visible stage has drawn its first frame since the last stage change; also `"true"` in `off`, `unsupported` and `paused`.
- `<div data-testid="scene-stage">` (inside the overlay, empty, invisible), one per drawn stage, its box equal to the stage's day-cell area: `data-festival-id`, `data-segment`, `data-scene-kind` = `dancefloor` | `circus` | `river`, `data-characters` (count), `data-attendee-characters` (count), `data-gag-at` (seconds of the first scheduled gag, `SceneSpec.gags[0].at`), `data-gag` (gag kind while one plays, absent otherwise), `data-jump` (`"true"` while an attendee character's jump plays, absent otherwise), `data-stage-active` (`"true"` while the stage animates, absent otherwise).
- Hover to animate (T090): a calendar stage animates only while the mouse is over its day cells or bars (passive pointer listeners on the scroller; clicks and drags are untouched), waking in ~0.3 s and easing back to its still picture in ~0.5 s on leave. Also animated without hover: every stage for ~2.5 s after the first ready (ended early by a press, wheel or key on the calendar), a just-added festival with its sunrise (~3 s), a festival whose attendee jumps (~2 s), and the card stage while the card is open.
- Below 768 px: overlay root with `data-scene-state="off"` and `data-scenes-ready="true"`, no canvas, no stage marker, the `scene-engine` chunk (and `three`) not requested.
- Paint order: the calendar view, cells of staged days and the scroller are transparent so the canvas shows; the sticky weekday header and the "+N" popover stay opaque.

## Page loader (feature 003, T082, desktop with motion allowed)

- `<div data-testid="page-loader" role="status">` with the text "Le festival se prépare…": a full-page dusk layer (sun rising over the mandala) above the app while the desktop scenes load, the app root `aria-busy="true"` meanwhile. It leaves on the first `data-scenes-ready="true"`, the first pointer down or key press, or 5 s after navigation start; at once when scenes are `unsupported`. `pointer-events: none` throughout, so input always reaches the calendar. Never shown below 768 px, under reduced motion or without `WebGL2RenderingContext`; hidden in print.

## Micro-animations (feature 003, no new text)

- Festival just added: once the add panel has closed (no `role=dialog` left), its first bar segment gets `data-fresh="true"` and `animate-sunrise` plus three `aria-hidden` ray spans (≤ 700 ms), cleared when the rays end, at the latest 1.5 s later.
- Person became an attendee: that `attendee-dot` gets `data-pulse="true"` and `animate-dot-pulse` (500 ms); on desktop with scenes running, the festival's `scene-stage` gets `data-jump="true"` while the matching character jumps (≤ 1 s; absent in still mode, and not for the attendees of a festival created in the same change, which gets the sunrise instead).
- Toast appears: toast root `animate-toast-rise`, "Annuler" icon `animate-spin-once` (≤ 700 ms).
- Hover (fine pointer only): bar gradient sweep, button lift (180–400 ms). Press: button `:active` `scale: 0.97` (the `scale` property; `transform` untouched).
- Under `prefers-reduced-motion: reduce` nothing moves (the attributes may still be set).

## Festival panel (shadcn Sheet; right on ≥640 px, bottom below)

Read mode, in this order: name with a "Modifier" button beside it in the header (feature 002); dates "du 18/06/2027 au 21/06/2027" with times when set; Camping Oui/Non; Style; Bénévoles recherchés Oui/Non; "Site du festival" and "Billetterie" links (new tab, hidden when empty); notes; "Qui vient" with dots and names and a "Choisir" button, which shows the attendee picker inline with "Enregistrer" and "Annuler" (feature 002); button "Je viens" / "Je ne viens plus"; button "Supprimer".

Form mode (add and edit): fields "Nom", "Date de début", "Date de fin", "Heure de début", "Heure de fin", "Camping", "Style de musique", "Cherche des bénévoles", "Lien du festival", "Lien de la billetterie", "Informations supplémentaires", "Qui vient" (attendee picker; on add the identity is pre-ticked, feature 002); buttons "Enregistrer" and "Annuler". Errors appear under each field.

Attendee picker (`data-testid="attendee-picker"`, feature 002): one row per person with a tick box (`role="checkbox"`, accessible name = person name), dot and name; scrolls inside the panel when long. Empty people list: "Aucune personne pour l’instant" and a "Gérer les personnes" link button.

Card stage (feature 003, P3, removable without other contract change): `<div data-testid="card-stage" aria-hidden="true">` at the top of the card body, 160 px tall, sunset gradient. The date range text (same string) sits over it, top left, in a dusk pill outside the `aria-hidden` box. On desktop with WebGL a second canvas fades in after the card content and sets `data-scenes-ready="true"` on the card stage; phone: gradient only, no canvas, `data-scenes-ready="true"` at once; desktop without WebGL: `data-scenes-ready="true"` once the engine attempt has failed (after the open animation). Tests wait for the attribute rather than read it once.

Delete: confirmation dialog "Supprimer ce festival ?" with "Supprimer" and "Annuler".

## People screen (Sheet)

List of people with dot, name, "Modifier" and "Supprimer". Form: "Nom" and a colour palette of 12 swatches; error "Ce nom existe déjà". Deleting a person asks for confirmation and says how many festivals they were coming to.

## Messages

Storage errors appear in a banner at the top (`role="alert"`).

Feature 003: panels, dialogs, popovers and toasts use white or sand surfaces, 24 px radius and a warm glow shadow; toasts use the dusk surface with sand text and the "Annuler" action shows an undo icon before its label (accessible name unchanged). Every focusable element shows a 2 px magenta ring (`rgb(181, 23, 158)` in the computed `outline-color` or `box-shadow`) with a sand offset when focused by keyboard, including the FullCalendar event element around a festival bar.
