# Implementation Plan: Full-page calendar, editable events, several participants

**Branch**: `main` (spec-kit suggested `002-fullpage-edit-participants`; this project commits on main) | **Date**: 2026-11-28 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-fullpage-edit-participants/spec.md`. Builds on feature 001 ([../001-festival-calendar-ui/plan.md](../001-festival-calendar-ui/plan.md)).

## Summary

Three changes to the delivered festival calendar:
1. **Full page**: the app becomes a full-height layout; the calendar scroller takes all the space under the header, and week-row height is computed from that space (clamped between a minimum and a maximum), so there is never an empty band (research R1).
2. **Several participants**: a new pure store action sets the whole list of people coming to a festival; the card gets an inline "Qui vient" picker with tick boxes, and the add/edit form gets the same picker (research R2).
3. **Editing**: "Modifier" moves to the card header; on desktop, FullCalendar's built-in event dragging and edge resizing move or stretch a festival, saved at once with an "Annuler" toast that restores the previous dates (research R3–R5).

Every UI change goes through the Playwright verification loop (constitution IV, user rule 2026-11-28): e2e tests plus screenshots at 1280×800 and 375×812, opened and fixed until clean, plus new 1920×1080 checks for the full-page layout.

## Technical Context

**Language/Version**: TypeScript (strict), Node 24 — unchanged from 001

**Primary Dependencies**: React 19, Vite 8, Tailwind 4, shadcn/ui, FullCalendar 7 (`@fullcalendar/react`, daygrid + interaction already installed), react-hook-form + zod. New: shadcn/ui `Checkbox` and `Sonner` (toast) components.

**Storage**: localStorage document `fft:data` version 1 — unchanged; no migration (attendance rows already support any person)

**Testing**: Vitest (store actions, row-height maths), Playwright (stories at desktop/phone, plus a 1920×1080 layout check), screenshot loop `@screenshots`, perf `@perf`

**Target Platform**: current desktop and mobile browsers, static hosting

**Project Type**: single-page web app (frontend only)

**Performance Goals**: drag/resize feedback is immediate; saving a moved festival < 1 s; existing SC-004 budget unchanged (`npm run perf`)

**Constraints**: no horizontal scroll at 375 px; drag/resize desktop only (spec assumption); plain design (constitution V); French labels (constitution II)

**Scale/Scope**: ~10 people, tens of festivals; touches calendar, card, form, store, App layout

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution v1.0.0 (`.specify/memory/constitution.md`):

| Principle | Check | Result |
|---|---|---|
| I. Frontend only, browser storage | No server; storage format unchanged (no version bump needed) | PASS |
| II. French UI | New labels listed in [contracts/ui-delta.md](./contracts/ui-delta.md); ui contract updated with them | PASS |
| III. Tests first | Each task starts with a failing Vitest or Playwright test; desktop + phone per story | PASS |
| IV. Screenshot review | Screenshot loop extended with the new states; every image reviewed (also user rule 2026-11-28) | PASS |
| V. Plain design | shadcn defaults (Checkbox, Sonner); colour only for dots/today/errors | PASS |
| VI. Spec as authority | Tasks trace to stories/FRs of spec 002 | PASS |
| Engineering constraints | Domain/storage stay React-free (new actions in `src/storage/store.ts` as pure transforms); docs in `book/` updated | PASS |

Post-design re-check: **PASS**, unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/002-fullpage-edit-participants/
├── plan.md              # This file
├── research.md          # Phase 0 decisions R1–R6
├── data-model.md        # No schema change; new state transitions
├── quickstart.md        # Run and validate, incl. screenshot loop
├── contracts/
│   └── ui-delta.md      # UI changes vs 001 contracts/ui.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (files touched)

```text
src/
├── App.tsx                                # full-height layout (h-dvh flex column)
├── storage/store.ts                       # setAttendees, moveFestivalDates (pure + store wrappers)
├── domain/rows.ts                         # NEW: row-height / visible-weeks maths (pure)
├── features/calendar/
│   ├── RollingCalendar.tsx                # fill height, CSS var row height, editable desktop, eventDrop/eventResize
│   └── useDragAutoScroll.ts               # also active while dragging an event
├── features/festival/
│   ├── FestivalCard.tsx                   # "Modifier" in header; inline "Qui vient" picker
│   ├── FestivalForm.tsx                   # attendees field
│   └── AttendeePicker.tsx                 # NEW: tick-box list of people, shared by card and form
└── components/ui/{checkbox,sonner}.tsx    # shadcn add
tests/
├── unit/{attendees,rows,move-dates}.test.ts
└── e2e/{f2-fullpage,f2-participants,f2-edit-drag}.spec.ts, screenshots.spec.ts (extended)
book/src/…                                  # update architecture/UI pages + ADR for drag editing
specs/001-festival-calendar-ui/contracts/ui.md  # updated with the delta
```

**Structure Decision**: same single frontend project; one new pure module (`rows.ts`) and one new component (`AttendeePicker.tsx`), reused by card and form.

## Complexity Tracking

No constitution violations to justify.
