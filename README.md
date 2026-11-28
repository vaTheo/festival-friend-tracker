# festival-friend-tracker (fft)

Track which friends are where during a festival.

A French web app for a small group of friends: a rolling calendar that scrolls week by
week, multi-day festivals with a card (dates, camping, music style, links, notes), and a
"Je viens" button that puts each friend's coloured dot under the festival name. No
server and no account: everything is stored in the browser (`localStorage`).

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
| `npm run e2e` | Playwright tests, desktop and phone |
| `npm run screenshots` | Screenshot loop into `test-results/screenshots/` |
| `npm run perf` | Production build + performance check |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve `dist/` on port 4173 |

## Project structure

```text
src/            React app: domain/, storage/, features/, components/ui/
tests/          unit/ (Vitest) and e2e/ (Playwright)
specs/          spec-kit folders per feature (spec, plan, tasks, contracts)
book/           official documentation (mdBook layout)
.agents/skills/ reusable agent procedures (.claude/skills links here)
.specify/       spec-kit constitution, glossary, templates
```

## Documentation

- [Documentation home](book/src/specs/README.md): [architecture](book/src/specs/architecture/README.md), [dev guide](book/src/specs/dev-guide/README.md), [implementation](book/src/specs/implementation/README.md)
- [AGENTS.md](AGENTS.md): rules for contributors and AI agents (`CLAUDE.md` links to it)
- [tests/AGENTS.md](tests/AGENTS.md): testing rules
- [Constitution](.specify/memory/constitution.md) and [glossary](.specify/memory/glossary.md)
- [Feature 001 spec](specs/001-festival-calendar-ui/spec.md)
