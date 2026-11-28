# Source Layout

One frontend project at the repository root. Domain logic and storage stay free of
React so unit tests run fast; the UI is grouped by feature.

## `src/`

- `main.tsx`: mounts `App` and loads `index.css` (Tailwind, shadcn theme, Geist font).
- `App.tsx`: layout (header, calendar, panels), opens and closes panels, returns focus to the control that opened them.
- `domain/`: pure TypeScript.
  - `types.ts`: `Festival`, `Person`, `Attendance`, `AppData`, `DATA_VERSION`.
  - `schema.ts`: zod schemas shared by the forms and the stored document.
  - `dates.ts`: `YYYY-MM-DD` arithmetic through UTC midnight, French formatting.
  - `palette.ts`: the 12 person colours. `id.ts`: UUIDs, also outside secure contexts.
- `storage/store.ts`: the only module that touches `localStorage`.
  - Pure transforms `(data: AppData) => AppData`: `addFestival`, `updateFestival`, `deleteFestival`, `toggleAttendance`, `markComing`, `addPerson`, `updatePerson`, `deletePerson`.
  - `createAppStore(storage, now)`: a small external store; `update()` re-reads the stored document, applies the change, writes it whole, and rolls back if the write fails.
  - `useAppData()`: React hook over `useSyncExternalStore`.
- `features/calendar/`
  - `RollingCalendar.tsx`: FullCalendar day grid over a long `visibleRange` inside a scroll container; widens the range near either end; desktop drag selection and phone two-tap selection.
  - `range.ts`: initial range (26 weeks back, 79 ahead), `widenRange` (+26 weeks), month label of a week.
  - `FestivalBar.tsx` + `dots.ts`: bar content, name then dots and "+N" fitted to the bar width.
  - `MonthLabel.tsx`, `useDragAutoScroll.ts`: sticky month label, auto-scroll while dragging near an edge.
- `features/festival/`: `FestivalPanel` (Sheet, right on ≥ 640 px, bottom below), `FestivalCard` (read mode, "Je viens"), `FestivalForm`.
- `features/people/`: `PeopleScreen`, `IdentityPicker`, `PersonDot`.
- `components/ui/`: shadcn/ui components (generated; `form.tsx` written by hand).
- `lib/`: `cn()` and `useMediaQuery`.

## `tests/`

- `tests/unit/`: Vitest + jsdom. `tests/e2e/`: Playwright, one spec per user story plus shell, cross-tab, accessibility, polish, screenshots and perf. Rules: `tests/AGENTS.md`.

## Data flow

1. A component calls an action from `useAppData()` (for example `toggleAttendance(festivalId)`).
2. The store re-reads `fft:data` (another tab may have saved) and applies the pure transform; a transform that throws (for example a name another tab just took) saves nothing.
3. The whole document is written back; if the write fails the UI keeps the stored state and shows the banner.
4. Subscribers re-render; other tabs reload through the `storage` event ([ADR-0002](700-adr/ADR-0002-localstorage-and-cross-tab-sync.md)).
