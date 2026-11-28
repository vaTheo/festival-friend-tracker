---
description: "Task list for feature 002: full-page calendar, editable events, several participants"
---

# Tasks: Full-page calendar, editable events, several participants

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/ui-delta.md](./contracts/ui-delta.md), [quickstart.md](./quickstart.md). Feature 001 docs in `specs/001-festival-calendar-ui/` stay valid unless changed here.

**Tests**: Included (constitution III). Every UI task ends with the Playwright verification loop (constitution IV and user rule 2026-11-28): run the story's e2e tests, take screenshots at 1280×800 and 375×812 of the touched screens, open each image, fix UI/UX problems, repeat until clean.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [x] T001 Add shadcn/ui `Checkbox` and `Sonner` components to `src/components/ui/` (French close labels like the other components; import `cn` from `@/lib/utils`) and mount the `Toaster` once in `src/main.tsx`

---

## Phase 2: Foundational (blocks the stories)

- [x] T002 [P] Write failing unit tests for the row-height maths (clamp between MIN and MAX per research.md R1, visible weeks count, phone MIN) in `tests/unit/rows.test.ts`
- [x] T003 [P] Implement `computeRowHeight(available, isPhone)` and `visibleWeeks(available, rowHeight)` in `src/domain/rows.ts`
- [x] T004 [P] Write failing unit tests for `setAttendees` per data-model.md (exact set, dedupe, unknown ids ignored, empty list, other festivals untouched; store wrapper honours read-only, failed write and cross-tab re-read) in `tests/unit/attendees.test.ts`
- [x] T005 [P] Write failing unit tests for `moveFestivalDates` per data-model.md (keeps `Festival.startTime`/`Festival.endTime`, attendance, `Festival.id`, `Festival.createdAt`; sets `Festival.updatedAt`; refuses `Festival.endDate` before `Festival.startDate` and the one-day time rule) in `tests/unit/move-dates.test.ts`
- [x] T006 Implement `setAttendees` and `moveFestivalDates` as pure transforms plus store wrappers (returning boolean, going through `update()`) and expose them in `useAppData`, in `src/storage/store.ts`

**Checkpoint**: unit tests green; no UI change yet.

---

## Phase 3: User Story 1 — The calendar fills the whole page (P1) 🎯

**Goal**: no empty band under the grid at any size; rows adapt; top week kept on resize.
**Independent test**: at 1280×800, 1920×1080 and 375×812 the grid bottom touches the window bottom; resize keeps the top week.

- [x] T007 [P] [US1] Write the failing Playwright test (grid bottom = viewport bottom ±1 px at 1280×800, 1920×1080, 375×812; row height within limits; resize keeps the top week; still no horizontal scroll at 375 px) in `tests/e2e/f2-fullpage.spec.ts`
- [x] T008 [US1] Make the app a full-height layout (`h-dvh` flex column; header, banner, month label fixed; calendar `flex-1 min-h-0`) in `src/App.tsx`
- [x] T009 [US1] Replace the fixed scroller height with fill-height + a `ResizeObserver` driving a CSS row-height variable from `src/domain/rows.ts`, keeping the top week anchored on resize, in `src/features/calendar/RollingCalendar.tsx`
- [x] T010 [US1] Playwright verification loop for Story 1: run `f2-fullpage` and all 001 e2e tests; screenshots of the calendar at 1280×800, 1920×1080, 375×812 (empty and seeded); open each, fix, repeat until clean

**Checkpoint**: Story 1 test green; 001 suite green.

---

## Phase 4: User Story 2 — Several participants (P1)

**Goal**: tick any number of people on the card and in the form; "Je viens" still works.
**Independent test**: tick Léa and Sam on Hellfest, save, two dots, reload, still there; untick Sam, dot gone.

- [x] T011 [P] [US2] Write the failing Playwright test (card "Choisir" → picker → tick/untick several → "Enregistrer" updates dots and list; "Annuler" changes nothing; add form pre-ticks the identity and saves ticked people; edit form changes participants; empty people list shows "Aucune personne pour l'instant" + "Gérer les personnes"; "Je viens" still toggles) in `tests/e2e/f2-participants.spec.ts`
- [x] T012 [US2] Build `AttendeePicker` per contracts/ui-delta.md (tick box with person name as accessible name, dot, name; empty state; scrolls inside the panel) in `src/features/festival/AttendeePicker.tsx`
- [x] T013 [US2] Add the inline "Qui vient" picker ("Choisir", "Enregistrer", "Annuler") to `src/features/festival/FestivalCard.tsx`, wired to `setAttendees` in `src/App.tsx`
- [x] T014 [US2] Add the "Qui vient" field to `src/features/festival/FestivalForm.tsx` (pre-tick the identity on add; current participants on edit) and save it with `setAttendees` after add/edit in `src/App.tsx`, replacing the implicit creator auto-attendance (same result, now visible)
- [x] T015 [US2] Playwright verification loop for Story 2: run `f2-participants` and the us2/us3/us4/us6 tests; screenshots of the card with picker open, form with "Qui vient", empty-people state, at 1280×800 and 375×812; open each, fix, repeat until clean

**Checkpoint**: Story 2 test green; 001 suite green.

---

## Phase 5: User Story 3 — Edit a festival easily (P2)

**Goal**: "Modifier" in the card header; desktop drag to move and edge-stretch to resize, with an "Annuler" toast.
**Independent test**: drag Hellfest one week later, toast, "Annuler" restores; stretch right edge +1 day; invalid drop reverts.

- [x] T016 [P] [US3] Write the failing Playwright test, desktop project (drag bar moves dates and keeps length/times/participants; edge resize changes only start or end; invalid result reverts with "Dates impossibles"; toast "Annuler" restores; click on a bar still opens the card; drag held at the bottom edge scrolls; reload keeps the change) and phone project ("Modifier" visible in the card header without scrolling; no drag handles) in `tests/e2e/f2-edit-drag.spec.ts`
- [x] T017 [US3] Move "Modifier" into the card header next to the name (research.md R6) in `src/features/festival/FestivalCard.tsx`
- [x] T018 [US3] Enable desktop-only `editable` (start + duration) on FullCalendar and handle `eventDrop`/`eventResize` with `moveFestivalDates` (exclusive end converted; `revert()` on refusal) in `src/features/calendar/RollingCalendar.tsx`
- [x] T019 [US3] Show the move toast "« <nom> » déplacé du <dd/MM> au <dd/MM>" with "Annuler" (6 s, restores previous dates) and the "Dates impossibles" toast, in `src/App.tsx`
- [x] T020 [US3] Activate auto-scroll during event drags (`eventDragStart`/`eventDragStop`) in `src/features/calendar/useDragAutoScroll.ts` and `RollingCalendar.tsx`
- [x] T021 [US3] Playwright verification loop for Story 3: run `f2-edit-drag` and all 001 e2e tests; screenshots of the card header, a bar during/after a move, the toast, the "Dates impossibles" toast, at 1280×800 (and card header at 375×812); open each, fix, repeat until clean

**Checkpoint**: Story 3 test green; full suite green.

---

## Phase 6: Polish & documentation

- [ ] T022 Extend the screenshot loop with every new state from quickstart.md (incl. 1920×1080 layout) in `tests/e2e/screenshots.spec.ts`; run `npm run screenshots`, open every image, fix, repeat; copy the final set to `/tmp/ratatouille/bootstrap-fft-t/screenshots-002/`
- [ ] T023 [P] Apply contracts/ui-delta.md to `specs/001-festival-calendar-ui/contracts/ui.md` and update the matching `book/src/` pages (UI, architecture) plus a new ADR for drag editing (desktop only, undo toast)
- [x] T024 Run `npm run perf` and confirm the SC-004 budgets still hold with the new layout and editable events
- [ ] T025 Full validation: `npm run typecheck`, `npm run test`, `npm run e2e`, `npm run build`; record outputs

---

## Dependencies & Execution Order

- T001 → Phase 2 → stories. T006 needs T004/T005 tests; T003 needs T002.
- US1 (T007–T010) first: the layout change affects every screenshot.
- US2 (T011–T015) needs T006 and T001 (Checkbox). US3 (T016–T021) needs T006 and T001 (Sonner); T017 and T013 both edit FestivalCard — US2 before US3.
- Polish after all stories.

## Parallel Opportunities

- T002–T005 together; T007, T011, T016 test files can be written ahead of their story; T023 in parallel with T022.

## Implementation Strategy

1. Setup + foundational + US1 (full page) → verify and show.
2. US2 (participants) → verify.
3. US3 (Modifier + drag/resize + undo) → verify.
4. Screenshot loop over everything, docs, perf, validation.

Commit after each task or small group, on main, with the task ID in the message.
