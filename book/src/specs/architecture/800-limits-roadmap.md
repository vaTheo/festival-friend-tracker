# Limits and Roadmap

## Current limits

- No accounts: anyone with the browser (or, in a configured build, the group code) can act as any person ("Qui es-tu ?").
- A local-only build keeps data in one browser; sharing needs a build configured for the group's Supabase project (feature 004).
- Installed app (feature 016, [Offline Launch and Install](070-offline-install.md)):
  - On iPhone the app added to the home screen keeps its data apart from Safari: it starts empty, and
    typing the group code once brings the calendar back (without sync the data stays in Safari).
  - iPhone has no install prompt; installing goes through Safari's Share menu.
  - A new version is applied a few seconds after the app opens or comes back on screen, by one
    reload; it waits while a dialog, a picker or a text field is in use.
- Sync (feature 004, [Multi-device Sync](060-multi-device-sync.md)):
  - Supabase's free plan pauses a project after about a week without activity; a daily GitHub
    workflow (`.github/workflows/keepalive.yml`) calls the database to prevent it. If the project
    pauses anyway, the app shows "Hors ligne" and keeps working on its local copy until the owner
    resumes the project ([owner guide](../dev-guide/004-supabase-setup.md)).
  - Latest save wins per item, with device clocks: a skew of up to 5 minutes ahead is accepted (and
    further ahead is capped), so a device with a wrong clock can win or lose a close race.
  - Two friends adding the same festival offline get two festivals; duplicates are removed by hand.
  - No live push: other devices see a change at their next cycle (2 s after an edit there, on
    focus, on return online, or every 30 s while visible).
  - A tab that holds the sync lock syncs for the others; a tab that keeps finding it taken retries
    3 times, then relies on the holder and the 30 s interval.
- The layout assumes about one festival per day; rare overlaps stack in the day grid with a "+N" hint when they do not fit.
- Moving or stretching a bar works with a mouse only; on a phone, dates change through "Modifier".
- FullCalendar re-renders every rendered week (about 105) on each drag state change: on the production build a drag step takes about 150 ms and a drop about 280 ms with 50 festivals (`npm run perf`). Rendering fewer weeks would make it faster but touches the rolling scroll ([ADR-0001](700-adr/ADR-0001-fullcalendar-rolling-day-grid.md)).
- Out of scope for now: list or year view, search, filters, images, festival import.
- Scenes run on phones too (006 T129), judged on emulated 375×812 captures until the owner checks
  a real phone before release. A device without WebGL keeps the calendar with no scenes until the next reload.
- Scene cost (006 T132, ADR-0009): a page of 16 festivals with friends costs about 16 % of one core
  on the main thread with nothing hovered and about 22 % with one hovered (the 003 engine: 7 % and
  13 %), because every festival with friends now moves. Idle pages and reduced motion draw nothing.
  Battery, real phones, Safari and 120 Hz screens are not measured; lowering the ambient rate from
  12 to 8 would save about 13 %.
- Scene characters are procedural chibis (no models, no textures to download), one per friend
  who comes; on a machine too slow for the frame-time budget the governor turns every scene
  into a still picture rather than dropping characters.
- The seven scenes are fixed art and there is no scene editor: a festival picks one of the seven by name
  (Automatique or its own choice). A friend's looks come from an outfit picker (`OutfitPicker.tsx`:
  shirt colour, item, skin tone, hair colour; features 007, 009, 012, 015, 019); what a friend did not
  choose is still drawn from the person id, so it stays the same in every scene.
- One light palette: there is no dark or night theme.

## Next steps

- Sync hardening: move the tables and helpers into a private schema not exposed by PostgREST (today
  they are private by RLS without policy and revoked grants, ADR-0008); a live channel instead of
  the 30 s interval if the group asks for it.
- Later design options (feature 003 left them out of scope): simplified scenes on phones (allowed
  without spec change, research R7), CC0 glTF hero characters for the card stage only (research R10,
  R15), a night theme (needs a second token set, ADR-0005).

Feature list: [Implementation](../implementation/README.md). Scope of feature 001: [spec.md](../../../../specs/001-festival-calendar-ui/spec.md).
