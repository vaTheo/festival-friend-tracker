<!--
Sync Impact Report
- Version change: 1.0.0 -> 2.0.0 -> 2.0.1
  - 2.0.0 (MAJOR): principle V redefined; its "plain design" rule is replaced by the
    Golden Hour design system rules
  - 2.0.1 (PATCH, same change set, review of feature 003 tasks): principle V wording
    clarified: tokens live in `src/index.css` AND their drift-tested TypeScript mirror
    `src/domain/golden-hour.ts`; canvas-only colours (scene skies, water, outfits,
    props) are named constants there; no colour literal in `src/features/**` or
    `src/App.tsx` except a passed-through `Person.color`
- Modified principles:
  - IV. Screenshot Review for UI Changes: screenshot widths now 1280x800, 1920x1080
    and 375x812; scenes captured in still mode after the "scenes ready" signal
  - V. Plain Design Until the Design PR -> V. Golden Hour Design, Meaningful Colour,
    Optional Motion (2.0.1: token source clarified, see above)
- Rationale: feature 003-golden-hour-design is the design PR principle V waited for;
  the owner chose Direction C "Golden Hour Dancefloor". 2.0.1: bar gradients and WebGL
  scenes cannot read CSS variables, so the TypeScript mirror is part of the token set.
- Added sections:
  - None (Engineering Constraints extended: three bundled and lazy-loaded, fonts via
    @fontsource, design tokens in `src/index.css` + `src/domain/golden-hour.ts`)
- Removed sections:
  - None
- Templates requiring updates:
  - ✅ `.specify/templates/plan-template.md` (generic "Constitution Check" gate; no change needed)
  - ✅ `.specify/templates/spec-template.md` (no principle-specific section; no change needed)
  - ✅ `.specify/templates/tasks-template.md` (tests-first ordering already compatible)
  - ⚠ `book/src/specs/dev-guide/003-testing.md`, `tests/AGENTS.md`,
    `.agents/skills/e2e-test-execution/SKILL.md`: add the 1920x1080 screenshot width
    (planned as tasks of feature 003, T077)
  - ⚠ `AGENTS.md` (CLAUDE.md symlink): "Style visuel volontairement neutre" rule to be
    replaced by the Golden Hour token rule (feature 003, T002)
- Follow-up TODOs:
  - ADR-0005 (design direction and tokens, records the 2.0.1 token-source choice) and
    ADR-0006 (WebGL scene overlay) to be written by feature 003 (T075); principle V
    points at them. ADR-0003's "neutral until the design feature" consequence to be
    marked superseded by ADR-0005 (T075).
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
e2e tests, capture every touched screen and state at desktop (1280×800), wide
desktop (1920×1080) and phone (375×812) with `npm run screenshots` (fixed seeded
data, frozen date; 3D scenes in their reduced-motion still picture, captured only
after the `data-scenes-ready` signal), open each capture, fix what is wrong and
repeat until it is clean. UI and UX MUST be watched throughout development, not
only at the end.

### V. Golden Hour Design, Meaningful Colour, Optional Motion

The interface MUST use the Golden Hour design system (feature
`specs/003-golden-hour-design`, ADR-0005): colours, fonts, radii, shadows and
motion durations come only from the design tokens in `src/index.css` and their
TypeScript mirror `src/domain/golden-hour.ts` (a unit test fails if the two
drift), never from ad hoc values in components. Colours that only a canvas or a
computed gradient can use (scene skies, water, character outfits, props, bar
pairs) MUST be named constants of `src/domain/golden-hour.ts`; code under
`src/features/` and `src/App.tsx` MUST NOT contain colour literals, except a
`Person.color` passed through. Rules:

- Person colour keeps its meaning: attendee dots MUST show the exact
  `Person.color`, and a person colour MAY appear elsewhere only on something that
  stands for that person (for example a scene character for an attendee), never
  as decoration. Bar and scene colours come from palettes separate from the
  person palette.
- Every text and control MUST meet WCAG AA contrast against its actual
  background, and keyboard focus MUST stay clearly visible.
- Motion is optional: under `prefers-reduced-motion` nothing longer than 100 ms
  may move; micro-animations MUST end within 1 s and leave the final state
  unchanged; hover effects apply only to fine pointers.
- 3D scenes (ADR-0006) are decoration: hidden from assistive technologies, never
  blocking pointer input, loaded after first paint, paused when not visible, and
  the app MUST stay fully usable when WebGL is missing or lost.
- Phone at 375 px MUST stay fully usable with the new look and without horizontal
  scroll; scenes there are optional.

Rationale: the owner wants a warm, playful app, but colour still carries
information and the speed, accessibility and phone promises of feature 001 hold.

### VI. Spec as Authority

The feature spec (`specs/<NNN-feature>/spec.md`) is the authority on behavior.
Code, tests and documentation MUST follow it; when they disagree, the spec is
corrected first through spec-kit (`speckit-clarify`, `speckit-specify`), then the
code. Every task MUST trace to a story or requirement.

## Engineering Constraints

- Stack: Vite + React + TypeScript (strict), Tailwind CSS + shadcn/ui, FullCalendar 7
  via `@fullcalendar/react`, react-hook-form + zod, `three` for decorative scenes
  (bundled, lazy-loaded), fonts via `@fontsource` (no runtime network), design
  tokens in `src/index.css` mirrored by `src/domain/golden-hour.ts`.
- Domain logic and storage MUST stay free of React (`src/domain/`, `src/storage/`).
- Performance: with 50 festivals and 10 people, scrolling and opening a card MUST
  respond in under 1 s (SC-004, `npm run perf`), with 3D scenes on.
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

**Version**: 2.0.1 | **Ratified**: 2026-11-28 | **Last Amended**: 2026-11-28
