# Contract: User interface

French labels are part of the contract, as tests select by role and label. `data-testid` values are listed where roles are not enough.

Feature 003 (Golden Hour design, [delta](../../003-golden-hour-design/contracts/ui-delta.md)) changes no label, role, accessible name or existing `data-testid`; it only adds the decorative elements and test attributes marked "(feature 003)" below. The mock-up's "c'est moi" and "La bande" legend are not adopted.

Feature 004 (multi-device sync, [delta](../../004-multi-device-sync/contracts/ui.md)) changes no existing label, role, accessible name or `data-testid`; it adds the code screen and the sync indicator below, both marked "(feature 004)". **A local-only build (without `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY`) has neither**: the app is exactly as described by features 001–003.

## Header (always visible)

- Title "Festivals entre copaines" (Shrikhand, feature 003). Feature 008: inclusive wording; below 640 px the title breaks after "entre" so it shares one row with the identity button and the outfit invitation.
- Feature 003: dusk `background-color` (`rgb(61, 26, 58)`) with the sunset gradient on a separate 6 px `aria-hidden` strip at the bottom edge; a decorative `<svg data-testid="header-mandala" aria-hidden="true">` turning once per 120 s (still under reduced motion). "Ajouter un festival" is the tangerine primary with ink text.
- Identity picker: button showing "Je suis : Théo" with the person's dot (feature 009: its colour is the dot colour, white while topless), or "Qui es-tu ?" when no identity is chosen. Opens a list of people and a link to the People screen.
- Feature 007 identity menu: when an identity is chosen, `button` "Mon personnage" (lucide `Shirt` icon, at least 44 px high) sits between the people list and "Gérer les personnes"; it closes the menu and opens the outfit picker for "me" (focus goes back to the identity button when the picker closes). Absent while no identity is chosen. The picker closes without saving if "me" is deleted or changes while it is open.
- Feature 007 invitation (FR-021): while an identity is chosen and that person has no saved outfit, `button` "Habille ton personnage" (`data-testid="outfit-invite"`, `data-place="header"`) right after the identity button: same chip style, lucide `Shirt` icon with a small `sun` dot, text visually hidden below 640 px (accessible name kept, at least 44 × 44 px). Opens the picker for "me"; never opens by itself, never modal, never blocks another control. Derived from the document and `fft:me`, never stored; gone once an outfit is saved here or pulled by sync (saving the plain look counts). Focus returns to it, or to the identity button once it is gone.
- Feature 004, configured build: the sync indicator right after the identity picker (see "Sync indicator (feature 004)").
- Button "Aujourd'hui": scrolls the calendar to the current week.
- Button "Ajouter un festival": opens the form with empty dates.
- Button "Personnes": opens the People screen.

## Calendar (`data-testid="calendar"`)

- Monday-first week rows; continuous vertical scroll. The page is exactly the window height and the calendar fills all space under the header and month label, with no empty band and no horizontal scroll at 375 px. Rows split the space into 4 weeks (3 on phone, feature 006) with no upper limit, so a tall window gets taller rows and bigger scenes; rows are at least 72 px (64 px on phone), and below that the number of visible weeks follows (feature 002).
- Sticky label with the month and year of the top visible row (`data-testid="calendar-month-label"`).
- Today's cell highlighted.
- Feature 003: the month word is a magenta → terracotta deep gradient in Shrikhand (same text and test id). Day cells are sand, weekend cells blush when no festival covers them. The day number is a rounded `<span>` chip rendered by `dayCellTopContent` from FullCalendar's `info.text` (same text, including "1 juillet" / "1 juil."), inside FullCalendar's own `aria-hidden` wrapper, which stays the first `aria-hidden` element of the cell; today's chip is a sun disc with `data-today="true"`. The phone selection keeps the `range-start` class on the cell. Weekday header: sticky, opaque sand, uppercase muted-ink labels, weekend labels terracotta deep (`#A94430`). "+N" popover: solid white surface.
- Festival bar (`data-testid="festival-bar"`, `data-festival-id`): line 1 is the name; line 2 holds dots (`data-testid="attendee-dot"`, `title` = person name) and "+N". Feature 003: `data-bar-from`, `data-bar-to`, `data-bar-text` (hex values from `barColors`, for contrast tests); 14 px rounded wristband with gradient and inset highlight; dots show the person's dot colour (feature 009): `Person.color`, or white with an ink border while topless; every dot keeps a 2 px sand ring, and a dot with less than 3:1 contrast on white (white and the light colours) also has a 1 px ink border inside the ring. Bar dots render `PersonDot` (same `attendee-dot`, `title` = name).
- Desktop: click-drag across days opens the form with those dates. Phone: tap a day, then a second day, with the hint "Choisis le dernier jour" and "Annuler".
- Click on a bar opens the festival panel.
- Desktop only (feature 002): drag a bar to move the festival; drag its left or right edge (resize cursor) to change the start or end. Toast "« <nom> » déplacé du <dd/MM> au <dd/MM>" with "Annuler" (6 s) restores the previous dates, unless the festival changed or was deleted meanwhile (toast "Impossible d'annuler"); an invalid result puts the bar back with the toast "Dates impossibles". Holding a drag at the top or bottom edge scrolls the calendar.

## Festival scenes (features 003 and 006, every width since 006 T129)

Overlay inside `[data-testid="calendar"]`, behind the scroller content. No scene element is in the accessibility tree; pointer input (click, range selection, drag, stretch, "+N") reaches the calendar everywhere except on a character (feature 006, below); nothing is drawn above the weekday header or outside the scroller box.

- `<div data-testid="scene-overlay" aria-hidden="true">`: always present on the calendar at every width; always carries `data-scene-state` and `data-scenes-ready`, whether a canvas exists or not.
- `<canvas data-testid="scene-canvas" aria-hidden="true" role="presentation">` (`pointer-events: none`): the one WebGL overlay, with the same `data-scene-state` and `data-scenes-ready` as the root plus `data-scene-detail` = `0` | `2` (governor level; level `1` removed by feature 006). Absent before load and when WebGL is unsupported.
- `data-scene-state`: `loading` | `running` | `still` | `paused` | `lost` | `unsupported`. `running`: at least one visible stage animates (ambient 12 pictures a second, 30 under the mouse or, on a touch screen, on the topmost fully visible stage, feature 010); a calendar whose visible stages have nobody coming reads `still`. No intro (feature 006).
- `scene-overlay` root, feature 010: `data-boost-mode` = `touch` | `mouse`, always present once the overlay has mounted. `touch` when the device has a coarse pointer (`(any-pointer: coarse)`) or once a finger or a pen has pressed the calendar; `mouse` otherwise. It never goes back from `touch` to `mouse` in a session. These three attributes are test hooks on `aria-hidden` elements; no label, role, `data-testid`, layout or colour changes.
- `data-scenes-ready`: `"true"` once every visible stage has drawn its first frame since the last stage change; also `"true"` in `unsupported` and `paused`.
- `<div data-testid="scene-stage">` (inside the overlay, empty, invisible), one per drawn stage, its box equal to the stage's day-cell area:
  - `data-festival-id`, `data-segment`;
  - `data-scene` = `dance-circle` | `spin-jam` | `camp` | `games` | `living-festival` | `swim` | `parade` (feature 006; history: every festival showed `dance-circle` until the seven scenes were wired, now `effectiveScene` in `src/domain/scene-pick.ts` gives the picked or the automatic scene);
  - `data-cast` = `"true"` on the festival's cast segment (at most one per festival: at least 90 px wide, the one holding today during the festival, else the widest), absent elsewhere;
  - `data-ambiance` = `before` | `during` | `after` (from today and the festival dates);
  - `data-characters`: characters drawn on this stage, leavers included (the cast size on the cast segment, 0 elsewhere); `data-attendee-characters`: the cast size on the cast segment, 0 elsewhere;
  - `data-walking` = `in` | `out` while a join or a leave plays, absent otherwise;
  - `data-reaction` = person id while that character's click reaction plays, absent otherwise;
  - `data-stage-active` = `"true"` while the stage animates, absent otherwise.
  - `data-fading` = `"true"` while a scene or ambiance cross-fade (about 0.3 s, FR-026a) plays, absent otherwise; never under reduced motion.
  - `data-outfits` (feature 007) on the cast segment only, absent elsewhere: `<personId>=<look key>` per drawn attendee, in cast order, joined by spaces; look key = resolved shirt hex (always the colour of the person's dots, feature 009) or `bare` (white dot), `|`, item key or `none` (e.g. `p1=bare|elf-hat`); optional 3rd segment `|<skin hex>` when a skin tone is chosen (feature 012) and 4th `|<hair hex>` when a hair colour is chosen (feature 019, the skin segment then empty when no tone is: `shirt|item||<hair>`); see `specs/007-character-outfits/contracts/ui.md`. A person who never saved an outfit reads `<own hex>|none` and wears no item; a save changes it within one second.
  - `data-boosted` = `"true"` (feature 010, touch only) on the one stage the touch rule chose: the topmost stage whose whole box lies under the weekday header, above the bottom of the calendar scroller and outside any open `[role=dialog]`, the leftmost on a tie. Absent on every other marker, absent on all markers in `mouse` mode, and absent everywhere when no stage is fully visible. It changes only 300 ms after the last scroll, resize, card open or close, or input mode change, never during a continuous scroll.
  - `data-smooth` = `"true"` (feature 010) while the engine runs that stage towards the smooth rate: it is the mouse-hovered stage or the boosted stage, it animates, and the scene state is `running`. Absent for an empty or decor-only stage, under reduced motion, in governor still mode and while the page is hidden. A mouse-hovered stage on desktop carries it too; with a mouse and a touch screen the mouse stage wins and the boosted one gets it back when the mouse leaves.
  - Removed by feature 006: `data-scene-kind`, `data-gag-at`, `data-gag`, `data-jump`.
- Click or tap on a character (feature 006): a press whose point falls in a drawn character's head + torso box, under the bar band and not on a bar, button or link, is consumed (no festival opened, no day selected, no drag started; native scroll kept) and plays that character's reaction (`data-reaction`; none under reduced motion); the latest click wins. Any other press reaches the calendar exactly as above.
- Name bubble (feature 006): `<div data-testid="scene-name-bubble" aria-hidden="true">` holding the person's name, above that character's head, in a `pointer-events: none` layer at z-20 over the scroller (above the bars). One at a time: shown while a mouse or pen hovers a character, and after a click or tap on one (also under reduced motion, where it is the only feedback), for 3 s or until the next press, `pointercancel` or hover elsewhere replaces it. Never focusable, absent from the accessibility tree, hidden in print; hidden while its head is not drawn (under the weekday header, left the stage).
- Test hook (feature 006, automation only: `navigator.webdriver`): the calendar canvas's `__fftSceneInfo` function also carries `pick(x, y)` → `{ festivalId, personId }` or `null`, and `heads()` → the client-pixel head points `{ festivalId, personId, x, y }` of the characters a click would hit now, so e2e clicks a character without reading pixels.
- Motion (feature 006): a stage with at least one person coming animates on the shared 12 pictures-a-second beat, hovered or not; a stage with nobody (or a decor-only segment) is a still picture, even under the mouse. The stage under the mouse (passive pointer listeners on the scroller; clicks and drags are untouched) wakes to 30 pictures a second in ~0.3 s and eases back in ~0.5 s on leave. A person who joins walks in, a person who leaves waves and walks off within ~2 s (instant under reduced motion).
- Phones (feature 006 T129, FR-032): the same overlay, stages and markers as on desktop, a tap acting as a click on a character; the `off` state and the 768 px gate are gone. A stage under 90 px (a phone one-day cell is about 53 px) shows the decor only; the cast goes to a segment of at least 90 px, otherwise only to the card.
- Paint order: the calendar view, cells of staged days and the scroller are transparent so the canvas shows; the sticky weekday header and the "+N" popover stay opaque.

## Page loader (feature 003, T082, desktop with motion allowed)

- `<div data-testid="page-loader" role="status">` with the text "Le festival se prépare…": a full-page dusk layer (sun rising over the mandala) above the app while the scenes load, the app root `aria-busy="true"` meanwhile. It leaves on the first `data-scenes-ready="true"`, the first pointer down or key press, or 5 s after navigation start; at once when scenes are `unsupported`. `pointer-events: none` throughout, so input always reaches the calendar. Shown on every width (feature 006 T129); never under reduced motion or without `WebGL2RenderingContext`; hidden in print.

## Micro-animations (feature 003, no new text)

- Festival just added: once the add panel has closed (no `role=dialog` left), its first bar segment gets `data-fresh="true"` and `animate-sunrise` plus three `aria-hidden` ray spans (≤ 700 ms), cleared when the rays end, at the latest 1.5 s later.
- Person became an attendee: that `attendee-dot` gets `data-pulse="true"` and `animate-dot-pulse` (500 ms); on desktop with scenes running, the festival's cast `scene-stage` gets `data-walking="in"` while the person's character walks in (absent in still mode).
- Toast appears: toast root `animate-toast-rise`, "Annuler" icon `animate-spin-once` (≤ 700 ms).
- Hover (fine pointer only): bar gradient sweep, button lift (180–400 ms). Press: button `:active` `scale: 0.97` (the `scale` property; `transform` untouched).
- Under `prefers-reduced-motion: reduce` nothing moves (the attributes may still be set).

## Code screen (feature 004)

Configured build, no device token. Shown instead of the whole app (header, calendar, panels are not rendered, so no shared data is in
the DOM, FR-001).

| Element | Contract |
|---|---|
| `<main data-testid="code-screen">` | full page; dusk background of the 003 header, sand card centred, no horizontal scroll at 375 px |
| heading (level 1) | "Festivals entre copaines" (Shrikhand) |
| intro text | "Entre le code du groupe pour voir le calendrier partagé." |
| notice (`role="status"`, `data-testid="code-notice"`) | only after a refused token: "Le code du groupe a changé : entre le nouveau code." |
| text field | label "Code du groupe"; `type="password"` by default, `type="text"` when shown; `autocomplete="off"`, `autocapitalize="none"`, `spellcheck="false"`; focused when the screen opens |
| eye toggle (`button`) | accessible name "Afficher le code" with `aria-pressed="false"` (lucide `Eye`); after a press "Masquer le code" with `aria-pressed="true"` (lucide `EyeOff`); does not submit; keeps the caret in the field |
| submit (`button type="submit"`) | "Entrer"; disabled with `aria-busy="true"` while the check runs; Enter in the field submits |
| error (`role="alert"`, `data-testid="code-error"`) | one of: "Le code est obligatoire" (empty after trimming); "Code incorrect"; "Pas de connexion : impossible de vérifier le code. Réessaie quand le réseau revient." (outcome `offline`); "Trop d'essais, réessaie dans N min" (N = `ceil(retryAfterS / 60)`, at least 1); the 001 text "Impossible d'enregistrer : le stockage du navigateur est indisponible" when the device token cannot be kept (read-only store or failed write, engine result `storage`; the app's banner is not on this screen). The field keeps its text after an error. |

After `ok` the code screen stays, "Entrer" still busy, until the first sync cycle has ended (pulled,
offline or refused), then the app replaces it and mounts once with the group's data (SC-005, Batch 6);
the field's value is dropped from memory.

## Sync indicator (feature 004)

Configured build, device joined. In the header, right after the identity picker ("Je suis : …"), before the action buttons, on every
width. On a phone (below 640 px) the icon sits on the title row and the offline sentence takes its own
line under the buttons. (Deviation from the first wording "before Personnes", batch 7: inside the
phone's button row the icon squeezed "Personnes" and the offline sentence overlapped it.)

| Element | Contract |
|---|---|
| `<div data-testid="sync-status" role="status">` | attributes `data-sync-state` = `synced` \| `syncing` \| `offline` and `data-pending` = queue length |
| `synced` | lucide `CloudCheck` (`aria-hidden`) + visually hidden text "Synchronisé" |
| `syncing` (queue not empty, last outcome not offline) | lucide `RefreshCw` (`aria-hidden`, turns only with motion allowed) + visually hidden text "Synchronisation…" |
| `offline` (last outcome offline, or storage read-only) | lucide `CloudOff` (`aria-hidden`) + visible text "Hors ligne"; when `data-pending` > 0 the text continues " · 1 modification en attente" or " · N modifications en attente" |

Rules:
- A background pull with an empty queue never changes the indicator (no flicker, no announcement).
- Colours: sand text and icon on the dusk header, via tokens; AA contrast; offline text may wrap on
  phone, never overflow horizontally.
- Between phone and desktop widths (e.g. 768 px) the header may wrap onto two rows; it grows and the
  calendar starts below it (screenshot `47b-sync-offline-pending-768`).

## Installed app (feature 016)

- Installed name "Festivals entre copaines"; under the home-screen icon "Festivals". Window bar dusk, launch screen sand.
- Icon "Copaines at sunset": the full drawing at 48 px and up, a simplified one as the tab icon.
- No install button, banner or update notice anywhere in the app: the browser's own install offer is the only one, and a new version runs at the next launch without a message. A home-screen app on iPhone has its own storage (the group code is typed again).
- Details: `specs/016-pwa-offline-install/contracts/install-and-offline.md`.

## Festival panel (shadcn Sheet; right on ≥640 px, bottom below)

Read mode, in this order: name with a "Modifier" button beside it in the header (feature 002); dates "du 18/06/2027 au 21/06/2027" with times when set; Camping Oui/Non; Style; Bénévoles recherché·es Oui/Non (feature 008: the visible label is `aria-hidden`, a `sr-only` twin reads "Bénévoles recherchés ou recherchées"); a line "Scène : <nom français de la scène effective>" (feature 006, e.g. "Scène : Le camp"); "Site du festival" and "Billetterie" links (new tab, hidden when empty); notes; "Qui vient" with dots and names and a "Choisir" button, which shows the attendee picker inline with "Enregistrer" and "Annuler" (feature 002); button "Je viens" / "Je ne viens plus"; button "Supprimer".

Form mode (add and edit): fields "Nom", "Date de début", "Date de fin", "Heure de début", "Heure de fin", "Camping", "Style de musique", "Cherche des bénévoles", "Lien du festival", "Lien de la billetterie", "Informations supplémentaires", "Scène" (feature 006: native `<select name="scene">`, first option "Automatique (Le camp)" with the current FR-028 pick in brackets, updated as the fields change and selected for a festival without `scene`, then the seven French names in FR-009 order; Automatique stores no `scene`), "Qui vient" (attendee picker; on add the identity is pre-ticked, feature 002); buttons "Enregistrer" and "Annuler". Errors appear under each field.

Attendee picker (`data-testid="attendee-picker"`, feature 002): one row per person with a tick box (`role="checkbox"`, accessible name = person name), dot and name; scrolls inside the panel when long. Empty people list: "Aucune personne pour l’instant" and a "Gérer les personnes" link button.

Card stage (feature 003, P3, removable without other contract change): `<div data-testid="card-stage" aria-hidden="true">` at the top of the card body, 220 px tall (feature 006), sunset gradient, with `data-characters` = the whole cast and, feature 007, `data-outfits` = its look keys in the calendar marker's format. The date range text (same string) sits over it, top left, in a dusk pill outside the `aria-hidden` box. With WebGL, on desktop and phone (feature 006 T129), a second canvas fades in after the card content and sets `data-scenes-ready="true"` on the card stage; without WebGL: `data-scenes-ready="true"` once the engine attempt has failed (after the open animation). Tests wait for the attribute rather than read it once. Feature 006: `data-scene` on the card stage = the festival's effective scene, the same value as its calendar `scene-stage` markers. Feature 006 (T124): `data-ambiance` on the card stage = `before` | `during` | `after`, the ambiance shown now. Right under the stage, `<div role="radiogroup" aria-label="Ambiance" data-testid="ambiance-switch">` holds three `role="radio"` buttons "Avant", "Pendant", "Après" (`aria-checked` on the current one, roving `tabindex`, arrow keys move and select); pressing one switches that festival's scenes in the card and on the calendar, kept in page memory only (never stored, never synced, gone on reload). A scene or ambiance change cross-fades in about 0.3 s, never cuts (instant under reduced motion). Feature 006 (T136): a click or tap on a card stage character plays its reaction (`data-reaction` = that person id on the card stage while it plays, absent otherwise) and shows its `scene-name-bubble` inside the card stage, with the same rules as on the calendar (hover with a fine pointer, 3 s after a press, the next press replaces or clears it; name only under reduced motion); the card stays open.

Delete: confirmation dialog "Supprimer ce festival ?" with "Supprimer" and "Annuler".

## People screen (Sheet)

List of people with dot, name, "Personnage" (feature 007), "Modifier" and "Supprimer". Form: "Nom" and a colour palette of 21 swatches (feature 009, plus Chartreuse `#7FFF00` added after 009: radios named by `COLOR_NAMES`, no white, a light swatch with the dot's 1 px ink border, they wrap without horizontal scroll at 375 px; a swatch save sets the dot and the shirt colour, a topless person stays topless and keeps the dot white; two people may share a colour); error "Ce nom existe déjà". Deleting a person asks for confirmation and says how many festivals they were coming to.

Feature 007: "Personnage" (lucide `Shirt` icon, text visually hidden below 640 px, accessible name unchanged, same size as "Modifier") opens the outfit picker for that person. Feature 007 invitation: on "me"'s line only, while "me" has no saved outfit, a link-style `button` "Habille ton personnage" (`data-testid="outfit-invite"`, `data-place="people"`) under the name opens the picker for "me" (at least 44 px high below 640 px); once it is gone after a save, focus goes to that line's "Personnage". Because button names match by substring, tests find "Personnage" with `exact: true`.

## Outfit picker (feature 007, dialog)

`<div role="dialog" data-testid="outfit-picker" data-person-id="<id>">` titled "Personnage de <nom>", no description; centred, two columns from 640 px (preview left, rows right), full screen below. Details in `specs/007-character-outfits/contracts/ui.md` "Picker"; in short:
- Preview `<div data-testid="outfit-preview" aria-hidden="true">` with `data-preview` = `webgl` | `text`, `data-scenes-ready="true"` once drawn or once the engine attempt failed, `data-outfit` = `<shown shirt>|<item>` (feature 009: the shown shirt is a palette hex or `bare`, never `own`). With WebGL one character on the warm card engine (still under reduced motion); without, the person's dot and name, "Haut : <choix> · Accessoire : <choix>" and the item's plain description.
- Picker rows: "Peau" (012, swatches), then three arrow rows `<div role="group" data-testid="outfit-row" data-place="hair|shirt|item" data-value="<stored value>">` labelled "Cheveux" (019), "Haut" and "Accessoire" (rules in `specs/007-character-outfits/contracts/ui.md`), each with buttons "<Ligne> : précédent" and "<Ligne> : suivant" (wrap around) around the choice name (`data-testid="outfit-choice"`); Feature 009: "Haut" has the 21 person colours (the 20 of 009, then Chartreuse added after 009) then "Torse nu" (no "Ma couleur"), opens on the person's colour or "Torse nu", and a colour outside the 21 shows "Autre couleur" (next "Rouge", previous "Torse nu"). Its `data-value` is a palette hex or `bare`, never `own`. Inside the row, an `outfit-dot` (`data-dot` = hex or `white`, replaces the 007 `outfit-swatch`); right under it `<div role="radiogroup" data-testid="shirt-swatches">` holds 22 `shirt-swatch` radios (`data-value` = hex or `bare`, 44 px, roving tabindex, arrows, Home and End; selecting saves nothing). "Enregistrer" saves the colour and the outfit in one change; "Annuler" saves nothing. An unknown stored item shows "Rien" and is saved back unchanged while its row is untouched. Full rules: `specs/009-shirt-dot-colour/contracts/ui.md`.
- Footer "Au hasard" (both rows drawn at random, nothing saved), "Annuler", "Enregistrer" (saves and closes; stays open when the save is refused, the banner says why); the dialog's "Fermer" (last in the tab order), Escape and a click outside behave like "Annuler". A person deleted meanwhile closes it without saving.
- One visually hidden `<p role="status" data-testid="outfit-announce">`: "<Ligne> : <choix>" after an arrow, "Tenue au hasard : <haut>, <accessoire>" after "Au hasard".
- Focus opens on "Haut : précédent" and returns to the opener on close; every picker control is at least 44 × 44 px; no horizontal scroll at 375 × 812 and 1280 × 800.

## Messages

Storage errors appear in a banner at the top (`role="alert"`). Feature 004: on the code screen the same storage text appears in the code screen's own alert (`data-testid="code-error"`), not in the banner.

Feature 003: panels, dialogs, popovers and toasts use white or sand surfaces, 24 px radius and a warm glow shadow; toasts use the dusk surface with sand text and the "Annuler" action shows an undo icon before its label (accessible name unchanged). Every focusable element shows a 2 px magenta ring (`rgb(181, 23, 158)` in the computed `outline-color` or `box-shadow`) with a sand offset when focused by keyboard, including the FullCalendar event element around a festival bar.
