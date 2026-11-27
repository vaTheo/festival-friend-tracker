---
description: "Task list for the Festival Calendar UI"
---

# Tasks: Festival Calendar UI

**Input**: Design documents from `specs/001-festival-calendar-ui/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included. The user asked for a Playwright screenshot loop over every screen (decision D7), and the plan defines Vitest unit tests and one Playwright test per story. Write each story's tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built, tested and shown on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story from spec.md (US1–US6)
- Paths are relative to the repository root (single project, see plan.md)

---

## Phase 1: Setup

**Purpose**: a running, empty Vite app with the chosen tools.

- [x] T001 Scaffold Vite + React + TypeScript in the repository root (`package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `src/main.tsx`, `src/App.tsx`), keeping README.md, `.claude/` and `.specify/` untouched
- [x] T002 Add `.gitignore` for `node_modules/`, `dist/`, `test-results/`, `playwright-report/` in `.gitignore`
- [x] T003 Install Tailwind CSS 4 with its Vite plugin and import it in `src/index.css`
- [x] T004 Initialise shadcn/ui (`components.json`, `src/lib/utils.ts`) and add Button, Sheet, Dialog, Input, Textarea, Switch, Label, Popover, Form components under `src/components/ui/`
- [x] T005 [P] Install `@fullcalendar/react` 7.1 and `temporal-polyfill`, plus react-hook-form, `@hookform/resolvers` and zod 4 (research.md R2, R7) in `package.json`
- [x] T006 [P] Configure Vitest + Testing Library + jsdom in `vite.config.ts` and `tests/unit/setup.ts`
- [x] T007 [P] Configure Playwright (Chromium; projects `desktop` 1280×800 and `phone` 375×812; base URL from the Vite dev server) in `playwright.config.ts`
- [x] T008 Add npm scripts `dev`, `build`, `typecheck`, `test`, `e2e`, `screenshots` as listed in quickstart.md, in `package.json`

**Checkpoint**: `npm run dev` serves an empty page; `npm run typecheck`, `npm run test` and `npm run e2e` run (with zero or placeholder tests).

---

## Phase 2: Foundational (blocks all stories)

**Purpose**: domain types, validation, storage and the app shell that every story uses.

- [x] T009 [P] Define `Festival`, `Person`, `Attendance`, `AppData` types per data-model.md (`Festival.*`, `Person.*`, `Attendance.*`) in `src/domain/types.ts`
- [x] T010 [P] Write failing unit tests for the schemas (valid festival; empty name; end before start; bad URL; end time before start time on a one-day festival; duplicate person name) in `tests/unit/schema.test.ts`
- [x] T011 Implement zod schemas for the festival form and the stored document: data-model.md `Festival.name`, `Festival.startDate`, `Festival.endDate`, `Festival.startTime`, `Festival.endTime`, `Festival.camping`, `Festival.musicStyle`, `Festival.volunteering`, `Festival.eventUrl`, `Festival.ticketUrl`, `Festival.notes`, `Festival.id`, `Festival.createdAt`, `Festival.updatedAt`; `Person.id`, `Person.name`, `Person.color`; `Attendance.festivalId`, `Attendance.personId` (pair unique), with French error messages, in `src/domain/schema.ts`
- [x] T012 [P] Write failing unit tests for date helpers (inclusive day count, ISO ↔ `dd/MM/yyyy`, Monday-first week start, "du … au …" label with optional times) in `tests/unit/dates.test.ts`
- [x] T013 [P] Implement the date helpers (research.md R9) in `src/domain/dates.ts`
- [x] T014 Write failing unit tests for the store per contracts/storage.md: empty default, round trip, invalid JSON → backup key + empty data + error flag, orphan attendance dropped, higher version → read-only, write failure → error and rollback, `fft:me` cleared when the person is missing, in `tests/unit/store.test.ts`
- [x] T015 Implement the store (load, validate, save the whole document, `fft:me` identity, error state) and a `useAppData` React hook exposing actions per data-model.md state changes, in `src/storage/store.ts`
- [x] T016 Build the app shell per contracts/ui.md: header with title "Festivals entre amis" and placeholder slots for identity picker, "Aujourd'hui", "Ajouter un festival", "Personnes"; storage error banner (`role="alert"`); French `lang`; neutral styling, in `src/App.tsx`
- [x] T017 [P] Add the Playwright seed helper (writes a fixed `fft:data` and `fft:me` into localStorage before load, freezes the date at 2027-06-01) and seed fixtures (3 people, 6 festivals incl. one overlap and one crossing June→July) in `tests/e2e/fixtures.ts`

**Checkpoint**: unit tests for schema, dates and store pass; the shell renders and shows the error banner when storage is broken.

---

## Phase 3: User Story 1 — Browse the calendar by scrolling (P1) 🎯 MVP

**Goal**: about 5 week rows visible, continuous vertical scroll, today highlighted, "Aujourd'hui" returns to this week, month and year always readable.

**Independent test**: open with no data; today is visible and highlighted; scroll 3 months down and back; no gaps or jumps; "Aujourd'hui" works.

- [ ] T018 [US1] SPIKE (research.md R1): in a throwaway branch of `src/features/calendar/RollingCalendar.tsx`, render FullCalendar day grid with a long `visibleRange` inside a scroll container; check smooth scroll over 2 years, bars split correctly across weeks and months, drag selection inside the scroller, and render time with 50 seeded festivals. Record the result (pass, or switch to the custom week grid fallback) in research.md R1 and the dossier before continuing
- [ ] T019 [P] [US1] Write the failing Playwright test for Story 1 (today highlighted on load, about 5 rows visible, scroll +3 months shows later weeks, month label updates, "Aujourd'hui" scrolls back) in `tests/e2e/us1-scroll.spec.ts`
- [ ] T020 [US1] Implement `RollingCalendar` per the spike outcome: Monday-first rows, French locale, about 5 rows tall, initial scroll to today's week, range widening near both ends, "1 juin" labels on the first day of a month, today highlight, in `src/features/calendar/RollingCalendar.tsx`
- [ ] T021 [US1] Add the sticky month/year label (`data-testid="calendar-month-label"`) driven by the top visible row in `src/features/calendar/MonthLabel.tsx`
- [ ] T022 [US1] Wire the "Aujourd'hui" header button to scroll the calendar to the current week in `src/App.tsx`

**Checkpoint**: `npx playwright test tests/e2e/us1-scroll.spec.ts` passes on desktop and phone.

---

## Phase 4: User Story 2 — Add a festival (P1)

**Goal**: add a festival from the button or a day-range selection; it shows as one bar across its days and survives a reload; the creator is marked as coming.

**Independent test**: add Hellfest 18/06/2027 → 21/06/2027 with camping and links; one bar spans 18–21 June; still there after reload.

- [ ] T023 [P] [US2] Write the failing Playwright test for Story 2 (button → empty form; drag 10–12 July on desktop and two taps on phone → dates pre-filled; validation errors for empty name, end before start, bad URL; save → bar spans the right days; reload keeps it; creator auto-marked when an identity is set) in `tests/e2e/us2-add.spec.ts`
- [ ] T024 [US2] Build `FestivalForm` with react-hook-form + the schema from T011, fields and French labels per contracts/ui.md (form mode), covering data-model.md `Festival.name`, `Festival.startDate`, `Festival.endDate`, `Festival.startTime`, `Festival.endTime`, `Festival.camping`, `Festival.musicStyle`, `Festival.volunteering`, `Festival.eventUrl`, `Festival.ticketUrl`, `Festival.notes`, errors under each field, in `src/features/festival/FestivalForm.tsx`
- [ ] T025 [US2] Build the responsive side panel wrapper (Sheet from the right ≥640 px, from the bottom below, research.md R5) used for both form and card, in `src/features/festival/FestivalPanel.tsx`
- [ ] T026 [US2] Implement the `addFestival` action (generates `Festival.id`, `Festival.createdAt`, `Festival.updatedAt` per data-model.md; adds an attendance for the current identity, D6) in `src/storage/store.ts`
- [ ] T027 [US2] Render festivals as bars on the calendar (name on line 1; reserved empty line 2 for dots; overlapping festivals stacked with "+N more") in `src/features/calendar/FestivalBar.tsx`
- [ ] T028 [US2] Add range selection (desktop click-drag via `selectable`; phone tap-start/tap-end with hint "Choisis le dernier jour" and "Annuler", research.md R4) opening the form with dates, in `src/features/calendar/RollingCalendar.tsx`
- [ ] T029 [US2] Wire the "Ajouter un festival" header button to open the empty form in `src/App.tsx`

**Checkpoint**: `tests/e2e/us2-add.spec.ts` passes; US1 test still passes.

---

## Phase 5: User Story 3 — Open a festival card (P1)

**Goal**: clicking a bar opens the side panel with every field; links open in a new tab; closing keeps the scroll position.

**Independent test**: with one seeded festival, click it; all fields show; links have `target="_blank"`; close returns to the same scroll position.

- [ ] T030 [P] [US3] Write the failing Playwright test for Story 3 (all fields in order per contracts/ui.md read mode; empty optional fields hidden; links open in a new tab; scroll position kept after close) in `tests/e2e/us3-card.spec.ts`
- [ ] T031 [US3] Build `FestivalCard` (read mode) showing data-model.md `Festival.name`, `Festival.startDate`/`Festival.endDate` with `Festival.startTime`/`Festival.endTime` when set, `Festival.camping`, `Festival.musicStyle`, `Festival.volunteering`, `Festival.eventUrl`, `Festival.ticketUrl` (new tab, `rel="noopener noreferrer"`), `Festival.notes` (scroll inside the card when long), and a "Qui vient" list, in `src/features/festival/FestivalCard.tsx`
- [ ] T032 [US3] Open the card in `FestivalPanel` on bar click and restore the calendar scroll position on close in `src/App.tsx`

**Checkpoint**: US1–US3 tests pass. This is the MVP: browse, add, read.

---

## Phase 6: User Story 4 — Say "Je viens" and see the dots (P2)

**Goal**: choose "who am I" once; "Je viens" / "Je ne viens plus" on each card; dots in the person's colour under the festival name, "+N" when they don't fit.

**Independent test**: seed Théo (blue) and Léa (green); as Théo press "Je viens", switch to Léa and do the same; two dots; as Léa unmark; reload; one blue dot, identity still Léa.

- [ ] T033 [P] [US4] Write failing unit tests for attendance actions (toggle on/off, pair uniqueness per data-model.md `Attendance.festivalId` + `Attendance.personId`, no identity → refused) in `tests/unit/attendance.test.ts`
- [ ] T034 [P] [US4] Write the failing Playwright test for Story 4 (no identity → asked to pick; toggle adds/removes dot; "+N" with many people; reload keeps dots and identity) in `tests/e2e/us4-attendance.spec.ts`
- [ ] T035 [US4] Implement `toggleAttendance` and identity get/set (`fft:me`) in `src/storage/store.ts`
- [ ] T036 [US4] Build `IdentityPicker` ("Je suis : <nom>" with dot, or "Qui es-tu ?"; list of people; link to "Personnes") in `src/features/people/IdentityPicker.tsx` and place it in the header in `src/App.tsx`
- [ ] T037 [US4] Add the "Je viens" / "Je ne viens plus" button and the "Qui vient" list to `src/features/festival/FestivalCard.tsx`, asking for an identity first when none is set
- [ ] T038 [US4] Render attendee dots (`data-testid="attendee-dot"`, `title` = person name, colour from data-model.md `Person.color`) on line 2 of the bar, with "+N" when they don't fit, in `src/features/calendar/FestivalBar.tsx`

**Checkpoint**: US1–US4 tests pass.

---

## Phase 7: User Story 5 — Manage the list of people (P2)

**Goal**: a "Personnes" screen to add, rename, recolour and remove people; unique names; removing a person removes their dots.

**Independent test**: add a person, use them as identity, remove them; their dots disappear; a duplicate name is refused.

- [ ] T039 [P] [US5] Write the failing Playwright test for Story 5 (add with name and colour; duplicate name → "Ce nom existe déjà"; rename/recolour updates dots; delete with confirmation removes dots and clears identity if needed) in `tests/e2e/us5-people.spec.ts`
- [ ] T040 [US5] Implement `addPerson`, `updatePerson`, `deletePerson` (generates `Person.id`; enforces data-model.md `Person.name` uniqueness and `Person.color` from the 12-colour preset palette; delete cascades attendance and clears `fft:me`) in `src/storage/store.ts`
- [ ] T041 [US5] Build `PeopleScreen` (list with dot, name, "Modifier", "Supprimer"; form with "Nom" and 12 swatches; delete confirmation saying how many festivals the person was coming to) in `src/features/people/PeopleScreen.tsx`
- [ ] T042 [US5] Wire the "Personnes" header button and the link from `IdentityPicker` to open `PeopleScreen` in `src/App.tsx`

**Checkpoint**: US1–US5 tests pass.

---

## Phase 8: User Story 6 — Edit or delete a festival (P3)

**Goal**: edit any field with the same validation; delete with confirmation, removing its attendance.

**Independent test**: change the end date, the bar changes length; delete and confirm, gone after reload; cancel changes nothing.

- [ ] T043 [P] [US6] Write the failing Playwright test for Story 6 (edit end date → bar length changes; invalid edit refused; delete → confirm → gone after reload; cancel → unchanged) in `tests/e2e/us6-edit-delete.spec.ts`
- [ ] T044 [US6] Implement `updateFestival` (updates data-model.md `Festival.updatedAt`) and `deleteFestival` (cascades attendance) in `src/storage/store.ts`
- [ ] T045 [US6] Add "Modifier" (opens `FestivalForm` pre-filled in the same panel) and "Supprimer" with the "Supprimer ce festival ?" dialog to `src/features/festival/FestivalCard.tsx`

**Checkpoint**: all six story tests pass.

---

## Phase 9: Polish, screenshot loop and documentation

- [ ] T046 Write the screenshot loop (seeded data, frozen date, desktop + phone; states: empty calendar, filled calendar, scrolled +3 months, add form, form errors, range selection, festival card, after "Je viens", identity picker, People screen, delete confirmation, storage error banner) saving to `test-results/screenshots/` in `tests/e2e/screenshots.spec.ts`
- [ ] T047 Run `npm run screenshots`, open and review every image (Read tool), fix layout or UX problems found (no horizontal scroll at 375 px, readable labels, consistent panel behaviour), and repeat until clean; copy the final set to `/tmp/ratatouille/bootstrap-fft-t/screenshots/`
- [ ] T048 [P] Performance check with 50 festivals and 10 people (scroll smoothness, card opens under 1 s, SC-004) using the seed helper in `tests/e2e/perf.spec.ts`
- [ ] T049 [P] Accessibility pass: keyboard access to bars, panel focus trap and Escape to close, labels on all inputs, colour dots also have names (`title`/`aria-label`) in `src/features/`
- [ ] T050 Run the full quickstart.md validation (`npm run typecheck`, `npm run test`, `npm run e2e`, `npm run build`) and record the outputs
- [ ] T051 Final step (plan.md, decision D8): start a subagent that studies how the document-service repository documents code and agents, then reproduce that structure in this repo with fft content; verify every documented command; commit separately. Needs the document-service location from the user first

---

## Dependencies & Execution Order

- **Setup (Phase 1)** → **Foundational (Phase 2)** → stories.
- **US1** first: the spike T018 decides the calendar approach for everything that draws on it.
- **US2** needs US1 (bars live on the calendar). **US3** needs US2's panel (T025) and bars.
- **US4** needs US3's card; its tests seed people directly, so it does not wait for US5's screen. **US5** can run in parallel with US4 after US3, except both touch `src/storage/store.ts` and `src/App.tsx` (do those edits one after the other).
- **US6** needs US2 (form) and US3 (card).
- **Polish** after all stories; **T051** last of all.

## Parallel Opportunities

- Phase 1: T005, T006, T007 together after T001–T004.
- Phase 2: T009, T010, T012, T013, T017 together; then T011, T014, T015.
- Each story: its test task(s) marked [P] can be written while the previous story is finishing.
- After US3: US4 (T033–T038) and US5 (T039–T042) in parallel, with store and App edits serialised.
- Polish: T048 and T049 together.

### Parallel example: User Story 4

```text
T033 tests/unit/attendance.test.ts
T034 tests/e2e/us4-attendance.spec.ts
```

## Implementation Strategy

1. **MVP** = Setup + Foundational + US1 + US2 + US3: a scrolling calendar where friends add festivals and read their cards. Stop and show it.
2. Add US4 (dots), then US5 (people), each shown on its own.
3. Add US6 (edit/delete).
4. Polish with the screenshot loop until every screen looks right on desktop and phone.
5. Documentation structure from document-service (T051).

Commit after each task or small group, on main, with the task ID in the message.
