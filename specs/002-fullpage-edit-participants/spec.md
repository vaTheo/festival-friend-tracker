# Feature Specification: Full-page calendar, editable events, several participants

**Feature Branch**: `main`

**Created**: 2026-11-28

**Status**: Draft

**Input**: User description (French): "Cool c'est un bon début. Déjà j'aimerais faire en sorte que le tableau des jours prenne toute la page. Ensuite j'aimerais que les événements soient modifiables. J'aimerais que tu fasses en sorte qu'on puisse ajouter plusieurs personnes à l'événement, pas que moi." Builds on feature 001 (specs/001-festival-calendar-ui), which is delivered.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The calendar fills the whole page (Priority: P1)

A friend opens the site and the grid of days uses all the space below the header, on any screen size. There is no empty band under the calendar any more; the week rows grow or shrink to fill the window.

**Why this priority**: It is the first thing everyone sees, and today about a quarter of a desktop screen is empty below the grid.

**Independent Test**: Open the app at 1280×800, 1920×1080 and 375×812. In each case the bottom of the grid touches the bottom of the window (no empty band), the header stays visible, and scrolling still moves week by week.

**Acceptance Scenarios**:

1. **Given** any window size, **When** the app opens, **Then** the calendar grid fills the height between the header and the bottom of the window, with no empty band below it.
2. **Given** the window is resized, **When** the resize ends, **Then** the grid fills the new height and the week shown at the top stays the same.
3. **Given** a tall window, **When** the app opens, **Then** about 5 weeks are visible with taller rows, rather than a small grid with empty space.
4. **Given** a phone screen, **When** the app opens, **Then** the grid fills the screen below the header and there is still no horizontal scroll.

---

### User Story 2 - Add several people to a festival (Priority: P1)

A friend opens a festival and marks several friends as coming, not only themselves. For example, Théo knows Léa and Sam are going too and adds them in one go. Each one then shows as a coloured dot on the festival.

**Why this priority**: Today only the chosen identity can be marked, so one friend cannot record the plans of the group.

**Independent Test**: With people Théo, Léa and Sam and one festival, open the card, choose Léa and Sam in the people list, confirm, and check that the bar shows their two dots and the card lists both, even after a reload. Then remove Sam and check that his dot disappears.

**Acceptance Scenarios**:

1. **Given** a festival card, **When** the user opens "Qui vient" for editing, **Then** they see every person from the people list with a tick box showing whether that person is coming.
2. **Given** that list, **When** the user ticks or unticks several people and confirms, **Then** exactly the ticked people are marked as coming, the bar shows their dots, and the card lists them.
3. **Given** the add or edit festival form, **When** the user fills it, **Then** they can also choose who is coming, with the current identity pre-ticked when a new festival is added.
4. **Given** the people list is empty, **When** the user opens "Qui vient", **Then** they are invited to add people on the "Personnes" screen.
5. **Given** an identity is chosen, **When** the user presses "Je viens" / "Je ne viens plus", **Then** it still works as a one-tap shortcut for themselves.

---

### User Story 3 - Edit a festival easily (Priority: P2)

A friend changes a festival's details: name, dates, times, links or the people coming. The "Modifier" action is easy to find at the top of the card, and the form includes who is coming. On desktop, the friend can also change dates directly on the calendar: drag a bar to move the whole festival, or stretch its left or right edge to change the start or end date.

**Why this priority**: The user asked for both a clearer form and direct editing on the calendar (answer "A and B"). It comes after Stories 1 and 2 because editing through the form already works.

**Independent Test**: Change a festival's end date and its participants, and check that the bar's length and dots change and survive a reload.

**Acceptance Scenarios**:

1. **Given** a festival card, **When** the user chooses to edit, **Then** every field, including who is coming, can be changed with the same validation as when adding.
2. **Given** an edit is saved, **When** the user looks at the calendar, **Then** the bar shows the new dates, name and dots immediately and after a reload.
3. **Given** an edit is cancelled, **When** the user returns to the card, **Then** nothing has changed.
4. **Given** a festival card is open, **When** the user looks at it, **Then** the "Modifier" action is visible at the top of the card, next to the festival name, without scrolling.
5. **Given** the desktop calendar, **When** the user drags a festival bar to other days and drops it, **Then** the festival keeps its length and moves to the new days, and the change is saved.
6. **Given** the desktop calendar, **When** the user drags the left or right edge of a bar, **Then** only the start or end date changes, and the change is saved.
7. **Given** a drag would make the end date earlier than the start date, **When** the user drops it, **Then** the change is refused and the bar returns to its place.
8. **Given** a bar was moved or stretched by mistake, **When** the user clicks "Annuler" in the confirmation message that appears after the change, **Then** the festival returns to its previous dates.
9. **Given** a drag reaches the top or bottom edge of the calendar, **When** the user holds it there, **Then** the calendar scrolls so the festival can be moved to another month.

---

### Edge Cases

- A very small window (for example 375×600) keeps rows readable: rows never shrink below a minimum height; the grid then shows fewer weeks and scrolls.
- A very tall window (for example 2560×1440) does not make rows absurdly tall: past a maximum row height, more weeks are shown instead.
- Ticking a person who is then deleted on the People screen removes them from every festival, as today.
- Two tabs editing the same festival's participants: the last saved change wins and the other tab refreshes, as with other data today.
- Unticking everyone is allowed: the festival stays, with nobody coming.
- Dragging a bar must not start a day-range selection, and a simple click on a bar still opens its card.
- Optional start and end times are kept when a festival is moved or stretched.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The calendar grid MUST fill the full height between the header and the bottom of the window on every screen size, with no empty band.
- **FR-002**: Week rows MUST adapt their height to the window, between a minimum and a maximum row height; outside that range the number of visible weeks changes instead.
- **FR-003**: Resizing the window MUST keep the week shown at the top in place.
- **FR-004**: The festival card MUST let the user choose, among all people, who is coming, by ticking several people at once.
- **FR-005**: The add and edit festival forms MUST include the choice of who is coming; on add, the current identity is pre-ticked.
- **FR-006**: The "Je viens" / "Je ne viens plus" one-tap button for the current identity MUST remain.
- **FR-007**: Anyone using the app MAY mark or unmark any person; there is still no login (same as feature 001).
- **FR-008**: Every festival field and its participants MUST be editable, with the same validation as when adding, and changes MUST survive a reload.
- **FR-009**: On desktop, users MUST be able to move a festival by dragging its bar and change its start or end date by stretching the bar's edges; each change is saved at once and shows a short message with an "Annuler" action that restores the previous dates.
- **FR-009b**: The "Modifier" action MUST be visible at the top of the festival card without scrolling.
- **FR-010**: All existing behaviour from feature 001 (scrolling, adding, card, People screen, delete, storage messages, cross-tab sync) MUST keep working.

### Key Entities

- **Festival**, **Person**, **Attendance**: unchanged from feature 001 (specs/001-festival-calendar-ui/data-model.md). Attendance rows are now created and removed for any person, not only the current identity.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At 1280×800, 1920×1080 and 375×812 the empty space under the calendar is 0 px.
- **SC-002**: A user can mark three friends as coming to a festival in under 20 seconds, from the open card.
- **SC-003**: A user can change a festival's dates and participants in under 30 seconds and see the result on the calendar at once.
- **SC-004**: 100% of participant and edit changes are still present after a reload.
- **SC-005**: All feature 001 end-to-end checks still pass.
- **SC-006**: On desktop, a user can move a festival to another week by dragging in under 5 seconds.

## Assumptions

- The look stays plain; the colourful design is still a later, separate PR.
- "Toute la page" means the full window height under the header and the full width, on desktop and phone.
- On phone, the participant list fits in the bottom sheet and scrolls inside it when there are many people.
- Participants are picked from the existing People list; adding a new person still happens on the "Personnes" screen (a shortcut link is shown).
- Data stays in the browser (localStorage), as in feature 001.
- Moving and stretching bars is desktop only. On phone, dragging conflicts with scrolling and with the two-tap day selection, so phone users edit dates through "Modifier".
