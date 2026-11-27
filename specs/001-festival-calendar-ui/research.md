# Research: Festival Calendar UI

## R1. Rolling one-month scroll with FullCalendar

- **Decision**: Use a FullCalendar day-grid view with a long `visibleRange` (about 6 months before and 18 months after today), rendered at natural height inside a scroll container whose height shows about 5 week rows. On load and on "Aujourd'hui", scroll the container to the week of today. When the user nears either end, widen the range. Show the month and year of the top visible row in a sticky header, and show "1 juin" style labels on the first day of each month.
- **Rationale**: The built-in month view flips page by page, which the user does not want. A long day-grid range gives continuous week rows while keeping FullCalendar's multi-day bars and drag selection, which is why option B was chosen.
- **Risk and fallback**: This use of FullCalendar is not a documented "infinite scroll" mode. Task 1 is a spike that must show: smooth scroll across 2 years, correct bar segments across weeks and months, drag selection inside the scroll container, and fast enough rendering with 50 festivals. If it fails, replace only `features/calendar/` with a custom week grid (CSS grid, one row per week, bars placed by date). One festival per day (D6) keeps that grid simple. The rest of the app does not change.
- **Spike outcome (T018)**: PASS, FullCalendar kept. Measured in Playwright Chromium (Vite dev server, desktop 1280×800 and phone 375×812) with a `dayGrid` view over 105 weeks (26 weeks back, 79 ahead), `height="auto"` inside a 5-row scroll container: (1) scrolling the whole 2-year range in 120 px steps, one step per animation frame, gave frame times median 16 ms, p95 19–20 ms, max 21–26 ms (no dropped-frame stalls); (2) with 50 seeded festivals, a 1–5 day festival crossing a Sunday renders as exactly 2 segments, one inside a week renders as 1, and one crossing a month inside a week (30 June–3 July) stays 1 continuous segment (no split at month boundaries, since the view is not a month view); (3) mouse drag from 2 June to 15 June inside the scroller fires `select` with 2027-06-02 → 2027-06-16 (exclusive end), touch taps fire `dateClick`, and clicking a bar fires `eventClick`; (4) page load to first bar painted ≈2.6 s in dev mode including Vite module transforms for the 50-festival seed, with 735 day cells and 71 bar segments. Notes: the row min-height comes from `aspectRatio` (width / ratio / 6), so `aspectRatio={100}` plus a fixed row min-height class gives constant 96 px rows; the French locale already writes "1 juin" on the first day of each month and marks today with `aria-current="date"`; the weekday header row stays sticky inside the scroller. Chromium logs a benign "ResizeObserver loop completed with undelivered notifications" on load (FullCalendar's own size watchers); no visible effect.
- **Alternatives considered**: FullCalendar multi-month view stacked in one column (scrolls, but by whole month blocks with gaps, not a rolling window); paging month view (rejected by the user); MUI X Scheduler (option A, rejected in D1).

## R2. FullCalendar v7 packaging

- **Decision**: Install `@fullcalendar/react` 7.1 and import the day-grid and interaction plugins from its sub-paths (`@fullcalendar/react/daygrid`, `@fullcalendar/react/interaction`), plus the French locale. It needs `temporal-polyfill` as a peer.
- **Rationale**: In v7 the React package bundles the plugins (checked with `npm view @fullcalendar/react@7.1.5 exports`). The separate `@fullcalendar/daygrid` package is still at 6.1.22 and must not be mixed in.
- **Alternatives considered**: FullCalendar 6 (tagged `legacy`).

## R3. Festival bar with dots under the name

- **Decision**: Use FullCalendar's custom event content to render two lines: the festival name, then up to N dots in the people's colours and "+N" when more are coming. N depends on the bar width. Optional times never appear on the bar.
- **Rationale**: Matches FR-006 and FR-009 and the user's choice "under the name".

## R4. Adding by day range on desktop and phone

- **Decision**: Desktop uses FullCalendar's click-drag selection (`selectable`). On phone, a long-press drag is awkward inside a scrolling list, so a tap on a day starts a range and a second tap ends it, with a visible "Choisis le dernier jour" hint and a cancel control. Both open the same form with the dates filled in. The "Ajouter un festival" button opens the form with empty dates.
- **Rationale**: Matches the acceptance scenario in Story 2 and keeps scrolling usable on touch screens.

## R5. Side panel

- **Decision**: shadcn/ui `Sheet`, from the right at 640 px and wider, from the bottom below that. The calendar keeps its scroll position when the panel closes. The add/edit form uses the same panel.
- **Rationale**: Decision D5; one panel for reading and editing keeps the UX consistent.

## R6. Storage

- **Decision**: One localStorage key `fft:data` holding a versioned JSON document, validated with zod on load, and a separate key `fft:me` for the chosen identity. Every change writes the whole document. Failed writes or invalid stored data show a visible message (FR-013). Details: [contracts/storage.md](./contracts/storage.md).
- **Rationale**: The data is tiny (tens of festivals), so writing the whole document is simple and safe. The version field allows a migration when a backend arrives.
- **Alternatives considered**: IndexedDB (more complex, not needed at this size).

## R7. Forms and validation

- **Decision**: react-hook-form with zod schemas shared between the form and stored-data validation. Links must be `http(s)` URLs. End date must be on or after the start date; when both times are given on the same day, the end time must be after the start time.
- **Rationale**: This is shadcn/ui's standard form pattern, and one schema keeps the rules in one place (FR-005, SC-006).

## R8. Testing and screenshot loop

- **Decision**: Vitest for domain and storage logic. Playwright for one end-to-end test per user story, plus `screenshots.spec.ts`, which seeds known data into localStorage and captures every screen and state at 1280×800 and 375×812 into `test-results/screenshots/`. Each screenshot is reviewed by reading it before work is called done (D7).
- **Rationale**: The user asked for a screenshot loop to check that everything is done well. Seeding fixed data and freezing the date makes the screenshots repeatable.
- **Alternatives considered**: Pixel-diff visual regression (too early, as the design will change in the next PR).

## R9. Locale and dates

- **Decision**: French locale, weeks start on Monday, dates shown as `18/06/2027`, stored as ISO `YYYY-MM-DD` strings (no time zone). Times are stored as `HH:mm` strings.
- **Rationale**: Whole-day events never shift with time zones when stored as plain dates.
