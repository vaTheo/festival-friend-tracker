<!--
Sync Impact Report
- Version change: 3.3.0 -> 3.4.0
  - 3.4.0 (MINOR): the commit gate of "Delivery Workflow & Quality Gates" changes:
    before a commit touching `src/` or `tests/`, `npm run quick` (type check, related
    unit tests, e2e specs linked to the changed files) MUST pass; the full
    `npm run typecheck`, `npm run test`, `npm run e2e` and green CI MUST pass before a
    pull request is opened or merged (feature 018-quick-tests, owner decision of
    2026-12-16: "a quick run before each commit; the full run still gates the merge")
- Modified principles:
  - None (section "Delivery Workflow & Quality Gates" only)
- Rationale: the full e2e (10+ min on the laptop) no longer fits between commits.
  Nothing reaches `main` without the full suite: it moves from each commit to the PR,
  where CI already runs it on every pull request. MINOR, not PATCH: a MUST gate is
  redefined, not reworded; not MAJOR: no principle is removed or redefined and the
  merge is guarded as before.
- Added sections:
  - None
- Removed sections:
  - None
- Templates requiring updates:
  - ✅ `.specify/templates/plan-template.md` (generic "Constitution Check" gate; no change needed)
  - ✅ `.specify/templates/spec-template.md` (no change needed)
  - ✅ `.specify/templates/tasks-template.md` (no change needed)
  - ✅ `AGENTS.md` (CLAUDE.md symlink): commit rule already names `npm run quick` (018 T2)
- Follow-up TODOs:
  - None. Plans from 018 on name the quick gate; specs 006-017 are history.

Previous report (3.3.0, feature 016-pwa-offline-install):
- Version change: 3.2.0 -> 3.3.0
  - 3.3.0 (MINOR): principle I materially expanded: the app MAY keep its own built
    files on the device through a service worker so it installs and opens offline
    (feature 016-pwa-offline-install, research R8, owner decision B of 2026-12-14)
- Modified principles:
  - I. Static Frontend, Browser Storage, One Sync Endpoint (a service worker that
    serves only the app's own same-origin files is allowed; it never touches the
    Supabase project)
- Rationale: an installable app that opens with no network needs its files kept on
  the device. The worker adds no endpoint and no data: it precaches the build, has no
  runtime route, and a Supabase call behaves exactly as with no worker, so "one sync
  endpoint" and "no call without configuration" stay true. Nothing is removed, hence
  MINOR.
- Added sections:
  - None
- Removed sections:
  - None
- Templates requiring updates:
  - ✅ `.specify/templates/plan-template.md` (generic "Constitution Check" gate; no change needed)
  - ✅ `.specify/templates/spec-template.md` (no change needed)
  - ✅ `.specify/templates/tasks-template.md` (no change needed)
  - ✅ `AGENTS.md` (CLAUDE.md symlink): no principle text copied there; no change needed
- Follow-up TODOs:
  - None. Architecture page `070-offline-install.md` and ADR-0012 record the how.

Previous report (3.2.0, feature 009-shirt-dot-colour):
- Version change: 3.1.0 -> 3.2.0
  - 3.2.0 (MINOR): first rule of principle V rewritten: a person colour MAY appear
    only on something that stands for that person or on the swatches that choose it;
    the scene character's shirt and the person's dot are one setting and MUST show
    the same colour; a topless person's dot is white with a visible outline
    (feature 009-shirt-dot-colour, owner decisions D88, D89)
- Modified principles:
  - V. Golden Hour Design, Meaningful Colour, Optional Motion (first rule: the 3.1.0
    shirt exception is withdrawn and replaced by the shirt = dot colour rule and the
    topless exception)
- Rationale: the shirt colour becomes the dot colour (FR-002, FR-003), so a person
  colour no longer sits on another person's character; the swatches that choose a
  colour (People palette, outfit picker) are named because they show every person
  colour as a choice. Version: MINOR because the principle keeps its purpose and
  returns close to its 3.0.0 meaning with one stated exception, although it takes
  back a freedom 3.1.0 granted (research R16 records MAJOR 4.0.0 as the alternative;
  owner decision D91 keeps 3.2.0).
- Added sections:
  - None
- Removed sections:
  - None
- Templates requiring updates:
  - ✅ `.specify/templates/plan-template.md` (generic "Constitution Check" gate; no change needed)
  - ✅ `.specify/templates/spec-template.md` (no change needed)
  - ✅ `.specify/templates/tasks-template.md` (no change needed)
  - ✅ `AGENTS.md` (CLAUDE.md symlink): no principle text copied there; no change needed
- Follow-up TODOs:
  - None. Code, tests and contracts follow in tasks T170 onward of feature 009.

Previous report (3.1.0, feature 007-character-outfits):
- Version change: 3.0.0 -> 3.1.0
  - 3.1.0 (MINOR): principle V materially expanded: a person MAY dress their own
    scene character's shirt in any colour of the person palette (feature
    007-character-outfits, owner decisions D81 and D82)
- Modified principles:
  - V. Golden Hour Design, Meaningful Colour, Optional Motion (first rule: shirt
    exception to "a person colour only on something that stands for that person")
- Rationale: FR-002 lets each person choose the shirt of their character among the 12
  app colours, so friend A's colour can sit on friend B's character. Identification
  never relies on the shirt (SC-006): dots, bars and name bubbles keep the exact
  `Person.color`.
- Added sections:
  - None
- Removed sections:
  - None
- Templates requiring updates:
  - ✅ `.specify/templates/plan-template.md` (generic "Constitution Check" gate; no change needed)
  - ✅ `.specify/templates/spec-template.md` (no change needed)
  - ✅ `.specify/templates/tasks-template.md` (no change needed)
  - ✅ `AGENTS.md` (CLAUDE.md symlink): no principle text copied there; no change needed
- Follow-up TODOs:
  - None. The 007 plan "Constitution Check" row for principle V is resolved by this amendment.

Previous report (3.0.0, feature 004-multi-device-sync):
- Version change: 2.0.1 -> 3.0.0
  - 3.0.0 (MAJOR): principle I redefined; the app is no longer network-free: it MAY
    reach exactly one endpoint, its own Supabase project, through its database
    functions only and only in a configured build (feature 004-multi-device-sync)
- Modified principles:
  - I. Frontend Only, Browser Storage -> I. Static Frontend, Browser Storage, One Sync
    Endpoint
- Rationale: feature 004 shares one calendar between the group's devices through a
  common group code (design.md D17-D24); the backend step this principle waited for.
  The local copy stays the source the UI reads, so the app remains fully usable offline.
-->

# Festival Friend Tracker Constitution

## Core Principles

### I. Static Frontend, Browser Storage, One Sync Endpoint

The app MUST run as static files with no account. The UI MUST read its local
copy in the browser's `localStorage`: one versioned JSON document under
`fft:data`, the chosen identity under `fft:me` and the sync state under
`fft:sync` (`specs/001-festival-calendar-ui/contracts/storage.md`,
`specs/004-multi-device-sync/contracts/storage.md`). The only network endpoint
allowed at run time is the app's own Supabase project, reached only through its
database functions, and only in a build configured with `VITE_SUPABASE_URL` and
`VITE_SUPABASE_KEY`; without that configuration the app MUST make no network call
at all. No analytics, telemetry, CDN or any other call. Only the publishable key
is built in; the group code and any secret key MUST NEVER enter the repository or
the bundle. The app MUST stay fully usable offline. The app MAY keep its own built files on
the device through a service worker, so that it installs and launches offline; the
worker MUST only serve those same-origin files and MUST NOT cache, answer, delay or
replay any request to the Supabase project. This adds no endpoint. Every change to the stored
format MUST bump `version` and keep older documents readable; unreadable data
MUST be backed up, never overwritten.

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

- Person colour keeps its meaning: a person colour MAY appear only on something that
  stands for that person or on the swatches that choose it, never as decoration:
  their attendee dots and their own scene character, whose shirt and dot are one
  setting and MUST show the same colour. One exception: while a person is topless,
  their dot is white (the `WHITE` token) with an outline visible on every
  background, and their colour is kept for when they wear a shirt again. Bar and
  scene colours come from palettes separate from the person palette. Two people MAY
  share a colour; a name, never a colour alone, identifies a person.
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
- Backend: Supabase (Postgres 17) defined only by SQL migrations in
  `supabase/migrations/`, tested by `npm run test:sql` on a throwaway container.
- Official documentation lives only in the mdBook `book/`; no `docs/` folder.

## Delivery Workflow & Quality Gates

- Order: `spec.md` -> `plan.md` -> `tasks.md` -> implementation, each task committed
  with its id (`T0NN: ...`) and ticked in `tasks.md`.
- Before a commit touching `src/` or `tests/`: `npm run quick` MUST pass (type check,
  related unit tests, e2e specs linked to the changed files).
- Before a pull request is opened or merged: `npm run typecheck`, `npm run test`, the
  full `npm run e2e` and CI MUST pass; `npm run build` MUST pass before a feature is closed.
- Before a commit touching `supabase/` or `tests/sql/`: `npm run test:sql` MUST pass.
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

**Version**: 3.4.0 | **Ratified**: 2026-11-28 | **Last Amended**: 2026-12-16
