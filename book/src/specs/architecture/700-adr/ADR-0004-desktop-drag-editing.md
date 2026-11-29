# ADR-0004 — Desktop Drag Editing with an Undo Toast

Status: Accepted

## Context

Feature 002 lets friends change a festival's dates from the calendar itself: drag the
bar to move it, drag an edge to change the start or the end. On a phone the same
gestures fight with scrolling and with the two-tap range selection, and a drop saves
at once, so a slip must be easy to take back.

## Decision

- FullCalendar's own editing: `editable` and `eventResizableFromStart`; `eventDrop` and `eventResize` call the store's `moveFestivalDates`, which changes only `startDate` and `endDate`.
- Desktop only, decided by `TOUCH_QUERY` (`(pointer: coarse), (max-width: 639px)` in `src/lib/use-media-query.ts`): when it matches, bars are not editable and touch keeps scrolling and the two-tap selection. On a phone, dates change through "Modifier".
- Touchscreen laptops follow the same query: when their primary pointer is a trackpad or a mouse (`pointer: fine`) and the window is 640 px or wider, they count as desktop and bars are editable there too.
- The new dates are checked with the stored-festival schema first. Invalid (for example a one-day festival whose end time is before its start time): the bar goes back and the toast "Dates impossibles" shows. A failed write: the bar goes back and the storage banner shows.
- After a move, a Sonner toast "« <nom> » déplacé du <dd/MM> au <dd/MM>" offers "Annuler" for 6 s. All moves share one toast id, so only the last move can be undone.
- "Annuler" puts the old dates back only if the festival still has the moved dates; if another tab changed or deleted it, nothing changes and "Impossible d'annuler" shows. Errors use their own toast id, so they never replace a still-valid undo.
- While a bar is dragged or stretched, `useDragAutoScroll` scrolls the calendar near its top or bottom edge, as it does for a range selection.

## Consequences

- The FullCalendar options are kept stable in `RollingCalendar.tsx`: a changed option re-renders all rendered weeks. The attendee dots are not part of `events` (attendee board, `features/calendar/attendee-board.ts`) and `FullCalendar` is wrapped in `memo`; the store keeps unchanged festivals, people and rows across saves (`shareUnchanged`), so a "Je viens" no longer re-renders the weeks (T092).
- FullCalendar still re-renders all rendered weeks (about 105) on each drag state change. With 50 festivals on the production build a drag step takes about 150 ms and a drop about 280 ms (`npm run perf`). A shorter rendered range would be faster but changes the rolling scroll of [ADR-0001](ADR-0001-fullcalendar-rolling-day-grid.md).
- Drag handles are found in tests by their computed resize cursor, as FullCalendar 7 hashes its class names.
- Tests: `tests/e2e/f2-edit-drag.spec.ts`, timings in `tests/e2e/perf.spec.ts`.

## Alternatives considered

- A custom drag layer: much more code; FullCalendar's interaction plugin was already installed.
- Editing on phones too: conflicts with scrolling and the two-tap selection.
- A confirmation dialog before saving a move: slows every drag; the undo toast keeps a drop one gesture.

Details: [research.md R3–R5](../../../../../specs/002-fullpage-edit-participants/research.md), [spec.md Story 3](../../../../../specs/002-fullpage-edit-participants/spec.md).
