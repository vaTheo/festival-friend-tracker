# Limits and Roadmap

## Current limits

- Data lives in one browser: friends do not see each other's festivals or dots yet.
- No accounts: anyone with the browser can act as any person ("Qui es-tu ?").
- The layout assumes about one festival per day; rare overlaps stack in the day grid with a "+N" hint when they do not fit.
- Moving or stretching a bar works with a mouse only; on a phone, dates change through "Modifier".
- FullCalendar re-renders every rendered week (about 105) on each drag state change: on the production build a drag step takes about 150 ms and a drop about 280 ms with 50 festivals (`npm run perf`). Rendering fewer weeks would make it faster but touches the rolling scroll ([ADR-0001](700-adr/ADR-0001-fullcalendar-rolling-day-grid.md)).
- Out of scope for now: list or year view, search, filters, images, festival import.
- Scenes are desktop only (≥ 768 px); phones get the Golden Hour palette, bars and animations
  without scenes. A device without WebGL keeps the calendar with no scenes until the next reload.
- Scene characters are procedural chibis (no models, no textures to download), capped per week row
  and lowered by the frame-time governor on slow machines.
- One light palette: there is no dark or night theme.

## Next steps

- A backend feature to share data between friends; it migrates the `fft:data` document using its `version` field and amends constitution principle I.
- Later design options (feature 003 left them out of scope): simplified scenes on phones (allowed
  without spec change, research R7), CC0 glTF hero characters for the card stage only (research R10,
  R15), a night theme (needs a second token set, ADR-0005).

Feature list: [Implementation](../implementation/README.md). Scope of feature 001: [spec.md](../../../../specs/001-festival-calendar-ui/spec.md).
