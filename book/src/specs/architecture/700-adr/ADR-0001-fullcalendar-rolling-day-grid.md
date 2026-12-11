# ADR-0001 — FullCalendar Rolling Day Grid

Status: Accepted

## Context

The main goal of the app is a calendar navigated by scrolling: about one month visible,
moving week by week into the past or the future, never flipping page by page. Festivals
span several whole days and must render as one bar per week row, and on desktop a
click-drag across days must open the add form with those dates.

FullCalendar's month view pages by calendar month, and it has no documented
"infinite scroll" mode.

## Decision

- Use FullCalendar 7 (`@fullcalendar/react` 7.1, plugins from its sub-paths `/daygrid` and `/interaction`, French locale, `temporal-polyfill` peer). The separate `@fullcalendar/daygrid` 6.x package must not be mixed in.
- Render a `dayGrid` view over a long `visibleRange` (26 weeks back, 79 weeks ahead of the week of today) at natural height inside a scroll container sized to about 4 week rows (3 on phone, feature 006).
- Widen the range by 26 weeks when the user scrolls within 300 px of either end.
- Scroll to the week of today on load and on "Aujourd'hui"; show the month of the top visible row in a sticky label.
- Phone: tap a first day then a last day instead of a long-press drag (hint "Choisis le dernier jour").

## Consequences

- A spike (task T018) measured it in Chromium at desktop and phone sizes: 2-year scroll with median frame 16 ms, p95 19–20 ms; correct bar segments across weeks and months; drag selection inside the scroller; 50 festivals render fine.
- Only `src/features/calendar/` knows about FullCalendar. If it ever fails, the fallback is a custom CSS-grid week view replacing that folder only.
- Chromium logs a benign "ResizeObserver loop completed with undelivered notifications" on load.

## Alternatives considered

- Paging month view: rejected by the user.
- Multi-month view stacked in one column: scrolls by whole month blocks with gaps, not a rolling window.
- MUI X Scheduler (stack option A): not chosen.

Details and measurements: [research.md R1–R4](../../../../../specs/001-festival-calendar-ui/research.md).
