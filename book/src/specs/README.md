# Specs

This is the main documentation entry point for festival-friend-tracker (fft).

## How to navigate

- Start with `Architecture` for how the app is built and why.
- Use `Dev Guide` for local setup, coding rules and the test and screenshot loop.
- Use `Implementation` to find the spec-kit folders (spec, plan, tasks) of each feature.

## Section map

- `Architecture`
  - overview, source layout, data and storage, UI contract
  - design system, Golden Hour tokens, scene overlay
  - multi-device sync (overview, server, client) and offline launch and install
  - the 12 ADRs (see `architecture/700-adr/README.md`): FullCalendar rolling day grid, localStorage and
    cross-tab sync, shadcn/ui, desktop drag editing, Golden Hour tokens, WebGL scene overlay, scene
    draw batching, Supabase sync, scene quality and power, outfit items in the scene engine, shirt
    colour is the dot colour, service worker precache
  - limits and roadmap
- `Dev Guide`
  - getting started, coding rules, testing and screenshots, Supabase setup
- `Implementation`
  - index of `specs/<NNN-feature>/` folders

## Source-of-truth rule

- New documentation belongs under `book/src/specs/` and is declared in `book/src/SUMMARY.md`; there is no `docs/` folder.
- Feature behavior lives in `specs/<NNN-feature>/spec.md`; book pages link to it instead of copying it.
- Agent obligations live in `AGENTS.md` (root) and `tests/AGENTS.md`, not in the book.
