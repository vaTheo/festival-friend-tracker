<!--
Sync Impact Report
- Version change: template (unversioned) -> 1.0.0 (MAJOR: first ratified constitution)
- Modified principles:
  - All placeholders replaced by I-VI below
- Rationale: record the principles feature 001 (festival calendar UI) was actually
  built under, so later features (backend, design PR) are checked against them.
- Added sections:
  - Core Principles I-VI
  - Engineering Constraints
  - Delivery Workflow & Quality Gates
  - Governance
- Removed sections:
  - None
- Templates requiring updates:
  - ✅ `.specify/templates/plan-template.md` (generic "Constitution Check" gate reads this file; no change needed)
  - ✅ `.specify/templates/spec-template.md` (no principle-specific section; no change needed)
  - ✅ `.specify/templates/tasks-template.md` (tests-first ordering already compatible)
- Follow-up TODOs:
  - Amend principle I when the backend step is specified.
-->

# Festival Friend Tracker Constitution

## Core Principles

### I. Frontend Only, Browser Storage

The app MUST run as static files with no server, no account and no network call.
All data MUST live in the browser's `localStorage`: one versioned JSON document
under `fft:data` and the chosen identity under `fft:me`
(`specs/001-festival-calendar-ui/contracts/storage.md`). Every change to the
stored format MUST bump `version` and keep older documents readable; unreadable
data MUST be backed up, never overwritten. A backend MAY only be introduced by
its own specified feature, which amends this principle.

### II. French User Interface

Every visible text, label, message and date format MUST be French (weeks start
on Monday, dates `18/06/2027`). UI labels are part of the contract
(`specs/001-festival-calendar-ui/contracts/ui.md`) and MUST NOT change without
updating that contract and the tests that select by them. Code identifiers,
comments and commit messages stay in English.

### III. Tests First (NON-NEGOTIABLE)

Every behavior MUST be covered by a test written before the code and seen to
fail for the expected reason. Domain and storage logic MUST be tested with
Vitest; each user story MUST have at least one Playwright test at desktop
(1280×800) and phone (375×812) widths. A bugfix MUST add two tests: one that
reproduces the bug and one robustness case. Tests MUST NOT be stabilised with
sleeps, inflated timeouts or retries.

### IV. Screenshot Review for UI Changes

Any frontend change MUST go through the Playwright verification loop: run the
e2e tests, capture every touched screen and state at desktop (1280×800) and phone
(375×812) widths with `npm run screenshots` (fixed seeded data, frozen date), open
each capture, fix what is wrong and repeat until it is clean. UI and UX MUST be
watched throughout development, not only at the end.

### V. Plain Design Until the Design PR

Until the dedicated design feature, the interface MUST use Tailwind and
shadcn/ui defaults with neutral styling. Colour is reserved for meaning
(person dots, today, errors). Work MUST favour a coherent, usable UX at 375 px
without horizontal scroll over visual polish.

### VI. Spec as Authority

The feature spec (`specs/<NNN-feature>/spec.md`) is the authority on behavior.
Code, tests and documentation MUST follow it; when they disagree, the spec is
corrected first through spec-kit (`speckit-clarify`, `speckit-specify`), then the
code. Every task MUST trace to a story or requirement.

## Engineering Constraints

- Stack: Vite + React + TypeScript (strict), Tailwind CSS + shadcn/ui, FullCalendar 7
  via `@fullcalendar/react`, react-hook-form + zod.
- Domain logic and storage MUST stay free of React (`src/domain/`, `src/storage/`).
- Performance: with 50 festivals and 10 people, scrolling and opening a card MUST
  respond in under 1 s (SC-004, `npm run perf`).
- Official documentation lives only in the mdBook `book/`; no `docs/` folder.

## Delivery Workflow & Quality Gates

- Order: `spec.md` -> `plan.md` -> `tasks.md` -> implementation, each task committed
  with its id (`T0NN: ...`) and ticked in `tasks.md`.
- Before a commit touching `src/` or `tests/`: `npm run typecheck`, `npm run test`,
  `npm run e2e` MUST pass; `npm run build` MUST pass before a feature is closed.
- UI changes add the screenshot review (principle IV).

## Governance

This constitution is authoritative for spec-kit planning and delivery artifacts in
this repository. If another document conflicts with it, contributors MUST follow
this constitution and propose an amendment.

Amendment policy:

- Principle additions, removals or redefinitions require a documented amendment
  (Sync Impact Report) in the same change set as related template updates.
- Versioning follows semantic versioning:
  - MAJOR: incompatible governance or principle redefinition/removal.
  - MINOR: new principle/section or materially expanded requirements.
  - PATCH: clarifications and wording.
- Compliance is checked in the plan's "Constitution Check" gate and in PR review.

**Version**: 1.0.0 | **Ratified**: 2026-11-28 | **Last Amended**: 2026-11-28
