# Research: Full-page calendar, editable events, several participants

## R1. Calendar fills the page

- **Decision**: Make the app a full-height flex column (`h-dvh`): header, optional banner, month label, then the calendar scroller as `flex-1 min-h-0`. A `ResizeObserver` on the scroller computes the row height from its height: `rowHeight = clamp(available / 5, MIN, MAX)` with MIN 72 px (64 px on phone) and MAX 160 px, exposed as a CSS variable used by the week rows. When the clamp hits MIN or MAX, the number of visible weeks follows from `available / rowHeight` (shown, not fixed). On resize, keep the top week anchored with the existing anchor logic (`topWeek` + offset restore).
- **Rationale**: Today the scroller is fixed at `5×6rem+2rem` (RollingCalendar.tsx), which leaves an empty band on tall windows (seen at 1280×800). `dvh` handles mobile browser bars. The pure maths goes in `src/domain/rows.ts` for unit tests.
- **Alternatives considered**: FullCalendar `height="100%"` with `expandRows` (works for one visible range, not for our long natural-height range in a scroller); CSS-only `grid-auto-rows` (cannot target FullCalendar's internal rows reliably).

## R2. Several participants

- **Decision**: Add a pure action `setAttendees(data, festivalId, personIds)` that replaces the festival's attendance rows with exactly the given known person ids (deduplicated, unknown ids ignored), plus a store wrapper going through `update()` (so cross-tab re-read, read-only and rollback rules apply). A shared `AttendeePicker` (tick boxes, person dot + name, "Gérer les personnes" link when empty) is used inline on the card ("Qui vient" → "Choisir" → picker → "Enregistrer"/"Annuler") and as a form field. The add form pre-ticks the current identity, replacing the implicit creator auto-attendance (same result, now visible and changeable). "Je viens" stays as a one-tap shortcut (`markComing` / `toggleAttendance`).
- **Rationale**: Spec Story 2, FR-004–FR-007. One component keeps card and form consistent.
- **Alternatives considered**: a multi-select dropdown (harder on phone, hides who is ticked); per-person toggles directly on the card without a save step (many writes, no cancel).

## R3. Drag to move, stretch to resize (desktop)

- **Decision**: Enable FullCalendar's `editable` with `eventStartEditable` and `eventDurationEditable` only when not touch (same media query as range selection). Handle `eventDrop` and `eventResize` by calling a new pure action `moveFestivalDates(data, id, startDate, endDate)` (keeps times, attendance, `createdAt`; updates `updatedAt`; converts FullCalendar's exclusive end). If validation fails (end before start), call `info.revert()`. Keep `selectable` for empty days; FullCalendar already distinguishes a click on a bar (opens the card) from a drag.
- **Rationale**: Spec Story 3 scenarios 5–7, FR-009. Built into the interaction plugin already installed; no new dependency.
- **Alternatives considered**: a custom drag layer (much more code); enabling it on phone (conflicts with scroll and two-tap selection — spec assumption).

## R4. Undo toast

- **Decision**: After a drag or resize is saved, show a toast "« Hellfest » déplacé au 25/06 – 28/06" with an "Annuler" action (shadcn `Sonner`), visible 6 s. "Annuler" restores the previous start/end through the same action. Only the last change is undoable.
- **Rationale**: Spec scenario 8; drag changes are easy to make by mistake.
- **Alternatives considered**: a confirmation dialog before saving (slows every drag).

## R5. Auto-scroll while dragging a bar

- **Decision**: Reuse `useDragAutoScroll` (already scrolls the outer scroller near its edges during a day selection) and activate it while an event drag is in progress (`eventDragStart`/`eventDragStop`), verifying FullCalendar keeps the drop target in sync while the container scrolls.
- **Rationale**: Spec scenario 9; FullCalendar does not auto-scroll our outer scroller (found in 001 T028).

## R6. "Modifier" placement

- **Decision**: Move "Modifier" into the card header next to the festival name (icon + text button, shadcn `Button` variant `outline` size `sm`), keep "Supprimer" at the bottom. The edit form includes the attendee picker.
- **Rationale**: Spec scenario 4 / FR-009b: visible without scrolling, even on phone bottom sheets.
