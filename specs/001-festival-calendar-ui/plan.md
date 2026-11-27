# Implementation Plan: Festival Calendar UI

**Branch**: `main` (spec-kit suggested `001-festival-calendar-ui`; the task commits on main) | **Date**: 2026-11-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-festival-calendar-ui/spec.md`

## Summary

A single-page web app for a small group of friends. It shows a rolling, continuously scrolling calendar of about 5 weeks, where friends add multi-day festivals, open a festival card in a side panel, and say "Je viens", which shows a dot in their colour under the festival name. Everything is stored in the browser's localStorage. Stack per decision D1: Vite + React + TypeScript, Tailwind + shadcn/ui for the interface, FullCalendar v7 for the day grid and range selection. The rolling scroll is a long-range day-grid view inside a scroll container; a first spike task proves it, with a custom week grid as the fallback (see [research.md](./research.md) R1). A Playwright screenshot loop covers every screen at desktop and phone widths (decision D7).

## Technical Context

**Language/Version**: TypeScript 7.0, Node 24 (installed), ES2023 target

**Primary Dependencies**: React 19.3, Vite 8.4, Tailwind CSS 4.3, shadcn/ui (CLI 4.23: Button, Sheet, Dialog, Input, Textarea, Switch, Label, Select, Popover), FullCalendar 7.1 via `@fullcalendar/react` (daygrid + interaction sub-paths, French locale), react-hook-form + zod 4 for forms and stored-data validation

**Storage**: browser localStorage, one versioned JSON document (see [contracts/storage.md](./contracts/storage.md)); no server

**Testing**: Vitest 5 + Testing Library for domain logic and components; Playwright 1.65 for end-to-end scenarios and the screenshot loop (Chromium, viewports 1280×800 and 375×812)

**Target Platform**: current desktop and mobile browsers (Chrome, Firefox, Safari); served as static files

**Project Type**: single-page web app (frontend only)

**Performance Goals**: scrolling stays smooth with 50 festivals and 10 people; opening a card or switching identity responds in under 1 s (SC-004)

**Constraints**: no backend, no accounts; data never leaves the browser; usable at 375 px width with no horizontal scroll (SC-005); French UI, Monday-first weeks; plain neutral styling (final design is a later PR)

**Scale/Scope**: about 10 people, tens of festivals per year, 3 screens (calendar, festival panel with form, People screen)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template, so there are no project principles to check. Gate: **PASS (no constraints defined)**. Running `/speckit-constitution` later will add gates for future features.

Post-design re-check: **PASS**, unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/001-festival-calendar-ui/
├── plan.md              # This file
├── research.md          # Phase 0: decisions and alternatives
├── data-model.md        # Phase 1: entities, validation, state changes
├── quickstart.md        # Phase 1: how to run and validate
├── contracts/
│   ├── storage.md       # localStorage document schema and versioning
│   └── ui.md            # screens, controls, French labels, test ids
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

```text
index.html
package.json
vite.config.ts
components.json            # shadcn/ui config
src/
├── main.tsx
├── App.tsx                # layout: header (identity, People, Ajouter), calendar, panels
├── domain/
│   ├── types.ts           # Festival, Person, Attendance, AppData
│   ├── schema.ts          # zod schemas (form + stored document)
│   └── dates.ts           # inclusive ranges, French formatting
├── storage/
│   └── store.ts           # load/save versioned document, errors, React hook
├── features/
│   ├── calendar/          # RollingCalendar (FullCalendar wrapper), event bar with dots
│   ├── festival/          # FestivalPanel (card), FestivalForm, delete confirm
│   ├── people/            # PeopleScreen, IdentityPicker
│   └── attendance/        # "Je viens" button logic
└── components/ui/         # generated shadcn/ui components
tests/
├── unit/                  # Vitest: schema, dates, store, attendance
└── e2e/
    ├── stories.spec.ts    # one test per user story
    └── screenshots.spec.ts# screenshot loop, desktop + phone
```

**Structure Decision**: one frontend project at the repository root, since there is no backend. Domain logic and storage stay free of React so unit tests run fast; UI is grouped by feature.

## Complexity Tracking

No constitution violations to justify.

## Final step: documentation structure (after all implementation)

Requested by the user on 2026-11-27 (decision D8). Runs once, at the very end of the whole execution, after every task in `tasks.md` is done and verified.

1. Start a subagent that reads the **document-service** repository and reports how it documents code and agents: which files exist (for example `README.md`, `CLAUDE.md`/`AGENTS.md`, `docs/` folders, per-module READMEs, ADRs, `.claude/` agents or skills), what each one contains, and how they link to each other.
2. Reproduce that structure in this repository, filled with this project's real content (stack, commands from [quickstart.md](./quickstart.md), architecture from this plan, data from [data-model.md](./data-model.md)). Copy the structure and conventions, not document-service's content.
3. Verify every documented command by running it, then commit the documentation as its own commit.

Location of document-service: **not found locally** under `~/code` nor in `gh repo list vaTheo` (checked 2026-11-27). The user must give its path or GitHub name before this step runs.
