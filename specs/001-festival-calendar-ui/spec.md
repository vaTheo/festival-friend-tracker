# Feature Specification: Festival Calendar UI

**Feature Branch**: `main`

**Created**: 2026-11-27 (rewritten the same day from the user's detailed description)

**Status**: Draft

**Input**: User description (French, summarised): "A way to add events to the calendar; events span multiple days, not hours. Clicking an event opens a card with its information: festival name, start/end, camping yes/no, music style, volunteering (bénévolat), event link, ticketing link, free extra information. People with access to the site can say they are coming, shown as a small coloured dot on the event in the calendar. The main goal is a calendar base where you navigate a rolling one-month view by scrolling. Lots of colours later, but the final design is a separate PR. For now: a functional web app with a coherent UX, built step by step. No multi-user management yet; people can be entered by hand." Earlier decisions: UI only with browser local storage (D2); stack option B, shadcn/ui + FullCalendar, for the plan phase (D1).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Browse the calendar by scrolling (Priority: P1)

A friend opens the site and sees about one month of days. Scrolling moves smoothly week by week into the past or the future, so the visible window is always a rolling month, not a fixed calendar month.

**Why this priority**: The user named the scrolling calendar as the main goal. Every other story is displayed on it.

**Independent Test**: Open the site with no data. Check that today is visible and highlighted. Scroll down for 3 months and back up, and check that weeks follow each other without gaps or jumps, and that month names stay readable.

**Acceptance Scenarios**:

1. **Given** the site opens, **When** it loads, **Then** about 5 weeks are visible and the week containing today is in view, with today highlighted.
2. **Given** the calendar is shown, **When** the user scrolls down or up, **Then** later or earlier weeks appear continuously, with no page flip.
3. **Given** the user scrolled far away, **When** they use a "today" control, **Then** the calendar returns to the current week.
4. **Given** any scroll position, **When** the user looks at the calendar, **Then** they can tell which month and year each visible day belongs to.

---

### User Story 2 - Add a festival (Priority: P1)

A friend adds a festival with its information, either from an "Ajouter un festival" button or by selecting a range of days on the calendar, which pre-fills the dates. It appears on the calendar as one bar across all its days.

**Why this priority**: Without festivals the calendar is empty. Together with Story 1 this is the minimum useful app.

**Independent Test**: Add "Hellfest" from 2027-06-18 to 2027-06-21 with camping yes, style "Metal" and both links. Scroll to June 2027 and check that one bar spans 18 to 21 June, and that it is still there after a reload.

**Acceptance Scenarios**:

1. **Given** the calendar, **When** the user clicks "Ajouter un festival", **Then** a form with empty dates opens. **When** the user instead selects a range of days on the calendar (click-drag on desktop, tap a start day then an end day on phone), **Then** the same form opens with those dates pre-filled.
2. **Given** the form, **Then** it asks for name, start date, end date, optional start and end times, camping (yes/no), music style, volunteering (yes/no), event link, ticketing link and free extra information.
3. **Given** the form, **When** the user saves with a name and valid dates, **Then** the festival appears on the calendar across every day from start to end.
4. **Given** the form, **When** the name is empty, the end date is before the start date, or a link is not a valid web address, **Then** the form refuses to save and says what to fix.
5. **Given** an identity is chosen, **When** the user saves a new festival, **Then** that person is automatically marked as coming.
6. **Given** saved festivals, **When** the user reloads or reopens the browser, **Then** the festivals are still there.

---

### User Story 3 - Open a festival card (Priority: P1)

A friend clicks a festival on the calendar. A card opens in a side panel with all its information, and the links can be opened. The panel slides in from the right on desktop and from the bottom on phone, and the calendar stays visible behind it.

**Why this priority**: The card is how people read the details they came for.

**Independent Test**: With one saved festival, click its bar and check that every field is shown, and that the event and ticketing links open the right pages in a new tab.

**Acceptance Scenarios**:

1. **Given** a saved festival, **When** the user clicks it, **Then** a side panel opens and its card shows: festival name, start and end dates with times when given, camping yes/no, music style, volunteering, event link, ticketing link, extra information, and who is coming.
2. **Given** an optional field is empty, **When** the card opens, **Then** that field is hidden or marked as not provided, never shown as broken.
3. **Given** the card is open, **When** the user closes it, **Then** the calendar is at the same scroll position as before.

---

### User Story 4 - Say "I'm coming" and see the dots (Priority: P2)

A friend picks "who am I" once from the list of people; the browser remembers it. Then each festival card has one "Je viens" button to mark or unmark themselves. Each person who is coming shows as a small dot in their own colour, on a line under the festival name in the calendar bar.

**Why this priority**: This is the social part of the app, but it needs Stories 1 to 3 first.

**Independent Test**: With people "Théo" (blue) and "Léa" (green) and one festival, choose Théo as "who am I" and press "Je viens", then switch to Léa and do the same. Check that the bar shows a blue and a green dot under the name, and the card lists both names. As Léa, press the button again to unmark, reload, and check that only the blue dot remains and Léa is still the chosen identity.

**Acceptance Scenarios**:

1. **Given** no identity is chosen, **When** the user presses "Je viens", **Then** the app asks them to pick who they are first.
2. **Given** an identity is chosen, **When** the user presses "Je viens" on a card, **Then** a dot in their colour appears under the festival name, the card lists them, and the button becomes "Je ne viens plus".
3. **Given** the user is marked as coming, **When** they press the button again, **Then** their dot disappears.
4. **Given** many people are coming, **When** the dots do not fit on the bar, **Then** the bar shows as many as fit plus a "+N" count.
5. **Given** attendance was changed or an identity chosen, **When** the page is reloaded, **Then** the same dots and the same identity are shown.

---

### User Story 5 - Manage the list of people (Priority: P2)

People are entered by hand on a small "People" screen, each with a name and a colour. There are no accounts.

**Why this priority**: Story 4 needs people, but the list changes rarely.

**Independent Test**: Add a person with a name and a colour, check that they can be marked as coming, then remove them and check that their dots disappear.

**Acceptance Scenarios**:

1. **Given** the people list, **When** a person is added with a name and a colour, **Then** they can be chosen as "who am I".
2. **Given** a person who is coming to festivals, **When** they are removed, **Then** their dots disappear from all festivals.
3. **Given** two people with the same name, **When** the second one is saved, **Then** the app refuses and asks for a different name.

---

### User Story 6 - Edit or delete a festival (Priority: P3)

A friend fixes a mistake in a festival or removes a cancelled one.

**Why this priority**: Needed for a coherent UX, but the app is usable for a first test without it.

**Independent Test**: Change a festival's end date and check that the bar's length changes. Delete it, confirm, reload, and check that it is gone.

**Acceptance Scenarios**:

1. **Given** a festival card, **When** the user edits fields and saves, **Then** the calendar and card show the new values, with the same validation as when adding.
2. **Given** a festival card, **When** the user deletes and confirms, **Then** the festival and its attendance disappear.
3. **Given** the delete confirmation, **When** the user cancels, **Then** nothing changes.

---

### Edge Cases

- A one-day festival (start equals end) shows as a single-day item.
- A festival that spans two weeks or two months shows as connected segments on each week row.
- Usually there is only one festival per day. When two do overlap (rare), both are visible, stacked, with a "+N more" hint if they don't fit.
- A very long extra-information text is shown in full in the card, with scrolling inside the card.
- If the browser's storage is unavailable or full, the user sees a clear message that changes cannot be saved.
- If stored data is unreadable, the app still opens with an empty calendar and tells the user.
- Scrolling far into the past or future (several years) keeps working.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The calendar MUST show about 5 weeks at once and scroll continuously week by week in both directions, with no fixed month pages.
- **FR-002**: The calendar MUST highlight today, show which month and year each day belongs to, and offer a control to return to today.
- **FR-003**: Festivals MUST be whole-day events with a start date and an end date (inclusive). The calendar MUST NOT have hour or time-slot views.
- **FR-004**: Users MUST be able to add a festival with: name (required), start date (required), end date (required), optional start time and optional end time (shown only on the card, never on the calendar), camping (yes/no, default no), music style (free text), volunteering (yes/no: the festival looks for volunteers, default no), event link (optional), ticketing link (optional), extra information (optional free text).
- **FR-005**: The system MUST reject an empty name, an end date before the start date, and links that are not valid web addresses, and show the reason next to the field.
- **FR-006**: The calendar MUST show each festival as one bar across its days, with its name on the first line and the attendance dots on a second line under it.
- **FR-006b**: Users MUST be able to start adding a festival from an "Ajouter un festival" button, or by selecting a range of days on the calendar, which pre-fills the start and end dates.
- **FR-007**: Clicking a festival MUST open a side panel (from the right on desktop, from the bottom on phone) with a card showing all its fields and the list of people coming. Links MUST open in a new tab.
- **FR-008**: Users MUST be able to choose "who am I" from the people list; the choice is remembered in the browser and can be changed at any time. Each festival card MUST have one "Je viens" / "Je ne viens plus" button for the chosen person.
- **FR-009**: Each person coming MUST appear as a small dot in that person's colour on the line under the festival name, with a "+N" count when the dots don't fit.
- **FR-010**: People MUST be entered by hand with a unique name and a colour; there are no accounts or logins. People are added, renamed, recoloured and removed on a small "People" screen in the app.
- **FR-011**: Users MUST be able to edit a festival and delete it after confirming.
- **FR-012**: All festivals, people and attendance MUST be kept in the user's own browser and survive reloads and restarts, with no server.
- **FR-013**: The system MUST tell the user when data cannot be saved or loaded.
- **FR-014**: The app MUST be usable on desktop and phone widths.

### Key Entities

- **Festival**: an event friends may attend. Name, start date, end date, optional start time, optional end time, camping yes/no, music style, volunteering yes/no, event link, ticketing link, extra information.
- **Person**: a friend entered by hand. Unique name and a colour used for their dot.
- **Attendance**: a link between a person and a festival meaning "this person is coming".

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time user can add a festival and find it on the calendar in under 1 minute, without help.
- **SC-002**: A user can scroll from today to a festival 6 months ahead in under 5 seconds, with no visible jump or blank area.
- **SC-003**: 100% of festivals, people and attendance are still present after a reload and after reopening the browser.
- **SC-004**: With 50 festivals and 10 people, scrolling and opening a card respond in under 1 second.
- **SC-005**: Every user story can be completed on a 375-pixel-wide phone screen without horizontal scrolling.
- **SC-006**: Invalid input is never saved, in 100% of attempts.

## Assumptions

- Data lives in one browser for now. Friends on other devices do not see the same data until a backend is added in a later step.
- Nobody logs in. "Who am I" is a convenience, not security: anyone can pick any name and add festivals.
- The interface is in French, because the user writes in French and named the fields in French.
- Visual design stays plain for now: neutral colours, except for the people's dots. The final, colourful design is a separate PR.
- Times, when given, only add information on the card; the calendar always shows whole days.
- Music style is free text, not a fixed list.
- The app is not a festival directory: it holds only the festivals friends add because they want to go. There is no import of a full festival list.
- In general there is one festival per day, so the calendar is laid out for one bar per day; overlaps are rare.
- A list view, year view, search, filters and images are out of scope for this step.
- Dates follow the French format (day/month/year) and the week starts on Monday.
- The plan phase uses option B (shadcn/ui + FullCalendar), chosen by the user.
