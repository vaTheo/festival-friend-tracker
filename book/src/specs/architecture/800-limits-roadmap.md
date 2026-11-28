# Limits and Roadmap

## Current limits

- Data lives in one browser: friends do not see each other's festivals or dots yet.
- No accounts: anyone with the browser can act as any person ("Qui es-tu ?").
- The layout assumes about one festival per day; rare overlaps stack in the day grid with a "+N" hint when they do not fit.
- Moving or stretching a bar works with a mouse only; on a phone, dates change through "Modifier".
- FullCalendar re-renders every rendered week (about 105) on each drag state change: on the production build a drag step takes about 150 ms and a drop about 280 ms with 50 festivals (`npm run perf`). Rendering fewer weeks would make it faster but touches the rolling scroll ([ADR-0001](700-adr/ADR-0001-fullcalendar-rolling-day-grid.md)).
- Out of scope for now: list or year view, search, filters, images, festival import.
- Styling is plain on purpose.

## Next steps

- A backend feature to share data between friends; it migrates the `fft:data` document using its `version` field and amends constitution principle I.
- A design feature for colours and visual identity (constitution principle V).

Feature list: [Implementation](../implementation/README.md). Scope of feature 001: [spec.md](../../../../specs/001-festival-calendar-ui/spec.md).
