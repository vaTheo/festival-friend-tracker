# festival-friend-tracker (fft)

Track which friends are where during a festival.

A French web app for a small group of friends: a rolling calendar that scrolls week by
week, multi-day festivals with a card (dates, camping, music style, links, notes), and a
"Je viens" button that puts each friend's coloured dot under the festival name. No
account: each browser keeps its copy in `localStorage` and works offline. A build configured
for the group's Supabase project syncs the calendar between devices behind a shared group code.
The site installs like an app on a laptop or phone (the browser's own install, or
"Sur l'écran d'accueil" on iPhone) and opens with no network after the first visit (feature 016).

## Table of contents

- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Project structure](#project-structure)
- [Documentation](#documentation)

## Prerequisites

- Node 24 and npm
- Playwright Chromium, once: `npx playwright install chromium`

## Quick start

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start the dev server and open http://localhost:5173:

   ```bash
   npm run dev
   ```

## Commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Vite dev server on port 5173 |
| `npm run typecheck` | TypeScript check (`tsc -b`) |
| `npm run test` | Vitest unit tests |
| `npm run test:sql` | SQL tests of the Supabase migration (Docker, throwaway `postgres:17` on port 54329) |
| `npm run quick` | Before a commit: type check, related unit tests (all of them on a full run), and the e2e specs linked to the files changed since `origin/main` (`npm run quick -- --list` prints the choice) |
| `npm run e2e` | Playwright tests on desktop; on phone only the tests tagged `@phone` |
| `npm run screenshots` | Screenshot loop into `test-results/screenshots/` |
| `npm run perf` | Production build + performance check |
| `npm run bench` | Production build + the `@bench` Playwright checks (desktop, one worker) |
| `npm run scenes` | The `@scenes` Playwright checks (desktop, one worker) |
| `npm run poses` | Compares the scenes' pose record and material order with the stored baseline (`-- --write` rewrites it) |
| `npm run pwa` | Production build + offline and install checks (`@pwa`) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve `dist/` on port 4173 |

CI (`.github/workflows/ci.yml`) runs the checks, the build and `npm run e2e` on 4 shards for every pull request and push to `main`; details in `book/src/specs/dev-guide/003-testing.md` (« CI »).

## Project structure

```text
src/
  domain/       pure types, schemas, dates, palettes, pure edits (no React, no storage)
  storage/      the stored document: the only code that touches localStorage
  sync/         pure multi-device sync layer (diff, queue, merge, transport, engine)
  lib/          small shared helpers (media queries, grid DOM reads, idle callback)
  components/   Mandala and the generated shadcn/ui components (ui/)
  features/     calendar/, festival/, people/, sync/, shell/, scenes/ (engine/, scenarios/, overlay/)
tests/          unit/ (Vitest), e2e/ (Playwright), sql/ (migration), support/ (fake server, shared tools)
scripts/        bundle check, quick test selection, poses baseline, icons, measuring tools
supabase/       SQL migration of the sync server
specs/          spec-kit folders per feature (spec, plan, tasks, contracts)
book/           official documentation (mdBook layout)
.agents/skills/ reusable agent procedures (.claude/skills links here)
.specify/       spec-kit constitution, glossary, templates
```

## Documentation

- [Documentation home](book/src/specs/README.md): [architecture](book/src/specs/architecture/README.md), [dev guide](book/src/specs/dev-guide/README.md), [implementation](book/src/specs/implementation/README.md)
- [AGENTS.md](AGENTS.md): rules for contributors and AI agents (`CLAUDE.md` links to it)
- [tests/AGENTS.md](tests/AGENTS.md): testing rules
- [Source layout](book/src/specs/architecture/010-source-layout.md): every folder and file group of `src/`
- [Constitution](.specify/memory/constitution.md) and [glossary](.specify/memory/glossary.md)
- [Feature 001 spec](specs/001-festival-calendar-ui/spec.md)
- Multi-device sync: [owner guide to set up Supabase](book/src/specs/dev-guide/004-supabase-setup.md) and the decision [ADR-0008](book/src/specs/architecture/700-adr/ADR-0008-supabase-sync.md)
