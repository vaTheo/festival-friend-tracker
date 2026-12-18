# Overview

festival-friend-tracker (fft) is a single-page web app for a small group of friends
(about 10 people). It shows a rolling calendar that fills the window (about 5 weeks)
and scrolls week by week. Friends add multi-day festivals, open a festival card in a
side panel, choose who is coming ("Qui vient") or say "Je viens", which puts a dot in
each person's colour under the festival name. On desktop a bar can be dragged to move
the festival or stretched to change its dates, with an "Annuler" toast.

## What it is

- Static files, no account. The UI reads its own copy of the data in the browser's `localStorage`
  ([Data and Storage](020-data-and-storage.md)) and stays fully usable offline.
- Feature 016: the site installs like an app (own icon and window) and a service worker keeps the
  app's own files, so it opens with no network after the first visit; a new version runs on a later
  launch ([Offline Launch and Install](070-offline-install.md)).
- Feature 004: in a build configured with `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY`, a group code
  shared by the friends opens the calendar, and each device syncs with the group's Supabase project
  (latest save wins per item, waiting changes kept offline) ([Multi-device Sync](060-multi-device-sync.md),
  [ADR-0008](700-adr/ADR-0008-supabase-sync.md)). Without that configuration the app makes no network
  call at all.
- French interface, Monday-first weeks, dates shown as `18/06/2027`.
- Usable on desktop and on a 375 px phone without horizontal scroll.
- "Golden Hour" look (feature 003): one warm sunset palette from tokens, Shrikhand and Bricolage
  Grotesque bundled, gradient wristband bars, short micro-animations, and at every width (feature 006)
  small seeded 3D festival scenes behind each festival's days, lazy-loaded and decorative only.
  Reduced motion gives still pictures; without WebGL the calendar works unchanged
  ([Design System](040-design-system.md)).

## Stack

- Vite 8 + React 19 + TypeScript 7 (strict).
- Tailwind CSS 4 + shadcn/ui ([ADR-0003](700-adr/ADR-0003-shadcn-ui.md)), Sonner for toasts, Golden Hour tokens ([ADR-0005](700-adr/ADR-0005-golden-hour-design-tokens.md)).
- three.js for the scenes (every width), in a lazy chunk ([ADR-0006](700-adr/ADR-0006-webgl-scene-overlay.md)); fonts from `@fontsource`.
- FullCalendar 7 via `@fullcalendar/react` for the day grid and range selection ([ADR-0001](700-adr/ADR-0001-fullcalendar-rolling-day-grid.md)).
- react-hook-form + zod 4 for forms and stored-data validation.
- Supabase (Postgres 17) for sync, reached with plain `fetch` (no SDK); SQL migration in `supabase/migrations/`.
- Vitest 5 + Testing Library, Playwright 1.65, `pg` for the SQL tests.

## Screens

- Configured build, before the group code: the code screen ("Code du groupe", "Entrer") instead of the whole app.
- Calendar with a header: identity picker ("Je suis : Théo" / "Qui es-tu ?"), the sync indicator in a configured build, "Aujourd'hui", "Ajouter un festival", "Personnes".
- Festival panel: read mode (card with a sunset stage at the top, a 3D scene at every width, "Modifier" in its header and the attendee picker behind "Choisir"), then form mode to add or edit, with "Qui vient"; delete confirmation.
- People screen: add, rename, recolour, delete people.

Full behavior: [001 spec.md](../../../../specs/001-festival-calendar-ui/spec.md), then [002 spec.md](../../../../specs/002-fullpage-edit-participants/spec.md) (full-page calendar, several participants, editing), then [003 spec.md](../../../../specs/003-golden-hour-design/spec.md) (Golden Hour design and scenes), then [004 spec.md](../../../../specs/004-multi-device-sync/spec.md) (multi-device sync). Technical plan: [plan.md](../../../../specs/001-festival-calendar-ui/plan.md).
