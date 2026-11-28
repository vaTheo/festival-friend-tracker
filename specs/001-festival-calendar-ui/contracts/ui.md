# Contract: User interface

French labels are part of the contract, as tests select by role and label. `data-testid` values are listed where roles are not enough.

## Header (always visible)

- Title "Festivals entre amis".
- Identity picker: button showing "Je suis : Théo" with the person's dot, or "Qui es-tu ?" when no identity is chosen. Opens a list of people and a link to the People screen.
- Button "Aujourd'hui": scrolls the calendar to the current week.
- Button "Ajouter un festival": opens the form with empty dates.
- Button "Personnes": opens the People screen.

## Calendar (`data-testid="calendar"`)

- Monday-first week rows; continuous vertical scroll. The page is exactly the window height and the calendar fills all space under the header and month label, with no empty band and no horizontal scroll at 375 px. Rows are 72 px (64 px on phone) to 160 px tall, about 5 visible; past a limit the number of visible weeks follows (feature 002).
- Sticky label with the month and year of the top visible row (`data-testid="calendar-month-label"`).
- Today's cell highlighted.
- Festival bar (`data-testid="festival-bar"`, `data-festival-id`): line 1 is the name; line 2 holds dots (`data-testid="attendee-dot"`, `title` = person name) and "+N".
- Desktop: click-drag across days opens the form with those dates. Phone: tap a day, then a second day, with the hint "Choisis le dernier jour" and "Annuler".
- Click on a bar opens the festival panel.
- Desktop only (feature 002): drag a bar to move the festival; drag its left or right edge (resize cursor) to change the start or end. Toast "« <nom> » déplacé du <dd/MM> au <dd/MM>" with "Annuler" (6 s) restores the previous dates, unless the festival changed or was deleted meanwhile (toast "Impossible d'annuler"); an invalid result puts the bar back with the toast "Dates impossibles". Holding a drag at the top or bottom edge scrolls the calendar.

## Festival panel (shadcn Sheet; right on ≥640 px, bottom below)

Read mode, in this order: name with a "Modifier" button beside it in the header (feature 002); dates "du 18/06/2027 au 21/06/2027" with times when set; Camping Oui/Non; Style; Bénévoles recherchés Oui/Non; "Site du festival" and "Billetterie" links (new tab, hidden when empty); notes; "Qui vient" with dots and names and a "Choisir" button, which shows the attendee picker inline with "Enregistrer" and "Annuler" (feature 002); button "Je viens" / "Je ne viens plus"; button "Supprimer".

Form mode (add and edit): fields "Nom", "Date de début", "Date de fin", "Heure de début", "Heure de fin", "Camping", "Style de musique", "Cherche des bénévoles", "Lien du festival", "Lien de la billetterie", "Informations supplémentaires", "Qui vient" (attendee picker; on add the identity is pre-ticked, feature 002); buttons "Enregistrer" and "Annuler". Errors appear under each field.

Attendee picker (`data-testid="attendee-picker"`, feature 002): one row per person with a tick box (`role="checkbox"`, accessible name = person name), dot and name; scrolls inside the panel when long. Empty people list: "Aucune personne pour l’instant" and a "Gérer les personnes" link button.

Delete: confirmation dialog "Supprimer ce festival ?" with "Supprimer" and "Annuler".

## People screen (Sheet)

List of people with dot, name, "Modifier" and "Supprimer". Form: "Nom" and a colour palette of 12 swatches; error "Ce nom existe déjà". Deleting a person asks for confirmation and says how many festivals they were coming to.

## Messages

Storage errors appear in a banner at the top (`role="alert"`).
