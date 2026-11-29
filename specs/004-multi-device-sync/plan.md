# Implementation Plan: Multi-device sync with a shared group code

**Branch**: `004-multi-device-sync` | **Date**: 2026-11-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-multi-device-sync/spec.md`, derived from the
owner-approved [design.md](./design.md) (binding). Builds on features 001
([plan](../001-festival-calendar-ui/plan.md)), 002 and 003 ([plan](../003-golden-hour-design/plan.md)).

## Summary

The app stays static files on GitHub Pages; when built with `VITE_SUPABASE_URL` and
`VITE_SUPABASE_KEY`, it syncs one shared calendar through a new, dedicated Supabase project
(approach A, D21). Five layers:

1. **Server (SQL migration)**: tables `groups`, `festivals`, `people`, `attendance` with
   `updated_at` / `deleted_at` / `synced_at`, token and lockout tables, RLS on with no policy, and
   three `security definer` functions for `anon`: `fft_check` (bcrypt code check, lockout, device
   token), `fft_pull` (rows changed since a server-time cursor), `fft_push` (per-row LWW,
   tombstones, cascade). `fft_set_code` for the owner only (research R3–R7, R16). Proven by SQL
   integration tests on a throwaway `postgres:17` container on port 54329 (R15).
2. **Local data**: `fft:data` version 2 (`updatedAt` on people and attendance, migration from v1)
   and a new `fft:sync` key (token, cursor, queue, outcome); `store.ts` stays the only
   `localStorage` module and queues a diff of every saved change (R8, R9).
3. **Pure sync core** (`src/sync/`, no React, no storage): config, diff, queue, merge, transport
   over plain `fetch`, engine (triggers, debounce, Web Locks, status) (R1, R2, R10–R13).
4. **UI**: code screen with eye toggle and French errors (offline, wrong, lockout, code changed),
   header sync indicator; nothing else changes (R17).
5. **Governance and owner path**: constitution principle I amended (v3.0.0), ADR-0008, owner setup
   guide in the mdBook, CI passing the repository variables to the build, `.env.local` ignored
   (R19).

A build without the variables is exactly today's app (FR-007): no code screen, no indicator, no
network request, all 001–003 e2e unchanged.

## Technical Context

**Language/Version**: TypeScript (strict), Node 24 — unchanged; SQL for PostgreSQL 17 (Supabase)

**Primary Dependencies**: React 19, Vite 8, Tailwind 4, shadcn/ui, FullCalendar 7, zod, sonner,
lucide-react — unchanged. **No runtime dependency added** (plain `fetch`, R1). **New dev
dependencies**: `pg`, `@types/pg` (SQL tests, R15).

**Storage**: browser `localStorage` — `fft:data` **version 2** with migration from 1, `fft:me`
unchanged, new `fft:sync`; server: Supabase Postgres tables of [contracts/supabase-api.md](./contracts/supabase-api.md)

**Testing**: Vitest (diff, queue, merge, config, transport with fake `fetch`, engine with fake
transport and fake timers, store v2 + queueing, shared scenarios against the fake server);
`npm run test:sql` (Vitest + `pg` against `postgres:17` in Docker, port 54329); Playwright `f4-*`
specs with `page.route` mocks (desktop + phone), 001–003 specs unchanged; screenshot loop states
40–47

**Target Platform**: current desktop and mobile browsers (Web Locks, `fetch`, `AbortController`);
Supabase free plan; GitHub Pages

**Project Type**: single-page web app plus one SQL migration (no server code of our own)

**Performance Goals**: change visible on another open device ≤ 35 s (SC-001); join with 50
festivals ≤ 5 s (SC-005); diff + merge of `bigData()` < 16 ms median; empty pull writes nothing;
001 SC-004 budget unchanged (SC-009)

**Constraints**: Supabase is the only network endpoint and only when configured (constitution I
v3.0.0); no code in repo or bundle, no secret key in `dist/` (FR-028, SC-010); app fully usable
offline (FR-017); French UI, contract labels (II); tokens only (V); `store.ts` sole
`localStorage` module; tests never reach the real network (FR-033); never port 5432 nor the
`armtek-postgres` container

**Scale/Scope**: one group of ~10 friends, ≤ 50 festivals, ≤ a few hundred attendance rows; new
`src/sync/*`, `src/features/sync/*`, changes to `store.ts`, `types.ts`, `schema.ts`, `App.tsx`,
one migration, SQL tests, book pages, CI

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution **v2.0.1** today. This feature is the "own specified feature" principle I asks for
before a backend: it amends principle I to **v3.0.0** (MAJOR, principle redefined) in its first
task, with a Sync Impact Report, as the design requires.

| Principle | Check | Result |
|---|---|---|
| I. Frontend only, browser storage | Violated as written ("no network call"); justified and amended by this feature (design constraint, D20): Supabase becomes the single allowed endpoint, only when configured; no analytics or other call; local copy stays the UI's source; version bump 1 → 2 with v1 read; unreadable `fft:data` and `fft:sync` backed up | PASS after amendment (T001) |
| II. French UI | New texts listed in [contracts/ui.md](./contracts/ui.md), applied to 001 `contracts/ui.md`; tests select by them | PASS |
| III. Tests first | Every behaviour starts with a failing Vitest, SQL or Playwright test (tasks phases); each story has desktop + phone e2e; no sleeps (clock, `expect.poll`, mock switches) | PASS |
| IV. Screenshot review | States 40–47 at 1280×800, 1920×1080, 375×812 via `shoot()` | PASS |
| V. Golden Hour design | Code screen and indicator use existing tokens and the 003 shell look; `no-color-literals` covers `src/features/sync/` | PASS |
| VI. Spec as authority | Tasks trace to US1–US5 / FR / SC; Claude rulings recorded in spec Clarifications | PASS |
| Engineering constraints | Stack unchanged (no runtime dependency); `src/sync/` and `src/domain/` free of React and storage; docs only in `book/` (ADR-0008, setup guide, architecture page, SUMMARY.md); no `docs/` | PASS |

Post-design re-check (after research, data model and contracts): **PASS**. The only deviation is
principle I, resolved by its amendment in the same change set (see Complexity Tracking).

## Project Structure

### Documentation (this feature)

```text
specs/004-multi-device-sync/
├── design.md            # owner-approved design (input, binding)
├── spec.md              # stories, FR, SC, clarifications (Claude rulings)
├── plan.md              # this file
├── research.md          # R1–R19
├── data-model.md        # fft:data v2, fft:sync, Change, diff/merge rules, server entities
├── quickstart.md        # run and validate, owner checks
├── contracts/
│   ├── storage.md       # delta vs 001 storage contract (v2, fft:sync, store API)
│   ├── supabase-api.md  # tables, functions, grants, HTTP, SQL test obligations
│   └── ui.md            # delta vs 001 UI contract (code screen, indicator, screenshots 40–47)
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (files touched)

```text
.specify/memory/constitution.md          # principle I amended → v3.0.0 (Sync Impact Report)
.specify/memory/glossary.md              # code du groupe, synchronisation, modification en attente, jeton
AGENTS.md (CLAUDE.md symlink)            # Security section: Supabase only endpoint; test:sql command
.gitignore, .env.example                 # .env.local / *.local ignored; names without values
.github/workflows/ci.yml                 # test:sql in check; VITE_SUPABASE_* vars in deploy build
package.json                             # test:sql script; pg, @types/pg (dev)
vitest.sql.config.ts                     # NEW: node env, tests/sql, global setup
playwright.config.ts                     # webServer env blanks VITE_SUPABASE_* (R13)
scripts/check-bundle.mjs                 # + fail on sb_secret_ / service_role in dist (SC-010)
supabase/migrations/20261129000000_fft_sync.sql   # NEW (contracts/supabase-api.md)
src/
├── vite-env.d.ts                        # NEW: ImportMetaEnv VITE_SUPABASE_URL / _KEY, window.__FFT_SYNC_CONFIG__
├── domain/types.ts                      # DATA_VERSION 2; Person.updatedAt, Attendance.updatedAt
├── domain/schema.ts                     # v2 stored schemas, v1 schema for migration
├── storage/store.ts                     # migration v1→v2, stamps, fft:sync read/write, queue in
│                                        #   update(), applySync, storage listener on fft:sync
├── sync/                                # NEW, pure (no React, no localStorage)
│   ├── types.ts                         # Change, SyncState, Pulled*, TransportResult, Transport
│   ├── schema.ts                        # zod for SyncState and pulled payloads
│   ├── config.ts                        # readSyncConfig(env, override, isDev)
│   ├── diff.ts                          # diffChanges(prev, next, now)
│   ├── queue.ts                         # changeKey, enqueue, settle (accepted/refused results)
│   ├── merge.ts                         # mergePulled(data, pulled, queue)
│   ├── transport.ts                     # createRpcTransport(config, fetch): check/pull/push
│   ├── join.ts                          # firstJoin / rejoin / refuse transforms on (data, sync)
│   └── engine.ts                        # createSyncEngine: cycle, triggers, debounce, locks, status
├── features/sync/                       # NEW
│   ├── CodeScreen.tsx                   # code field, eye toggle, errors, notice
│   ├── SyncStatus.tsx                   # header indicator
│   └── useSync.ts                       # store + engine wiring, view state for App
├── App.tsx                              # code screen gate; SyncStatus in header
└── main.tsx                             # passes the config to the store and the engine
tests/
├── support/
│   ├── fake-supabase.ts                 # NEW: in-memory fake of the three functions (R14)
│   ├── sync-scenarios.ts                # NEW: scenarios run against fake and SQL
│   └── big-data.ts                      # bigData() moved from e2e fixtures (shared with unit timing)
├── unit/
│   ├── store-v2.test.ts                 # NEW: migration, stamps, version 3 read-only
│   ├── store-sync.test.ts               # NEW: queueing in update, applySync, backups, fft:sync
│   ├── sync-config.test.ts              # NEW
│   ├── sync-diff.test.ts                # NEW
│   ├── sync-queue.test.ts               # NEW
│   ├── sync-merge.test.ts               # NEW (+ bigData timing, SC-009)
│   ├── sync-transport.test.ts           # NEW: headers, timeout, status mapping (fake fetch)
│   ├── sync-engine.test.ts              # NEW: cycle, cursor, triggers, code rejected, lockout, locks
│   ├── sync-join.test.ts                # NEW: submitCode outcomes, first join, rejoin
│   ├── sync-fake-scenarios.test.ts      # NEW: shared scenarios on the fake
│   ├── code-screen.test.tsx             # NEW: Testing Library, eye toggle, messages
│   ├── sync-status.test.tsx             # NEW
│   └── (existing tests)                 # AppData literals → v2; "newer version" uses 3
├── sql/                                 # NEW
│   ├── global-setup.ts                  # docker postgres:17 on 127.0.0.1:54329, roles anon/authenticated
│   ├── db.ts                            # per-file database, bootstrap + migrations, asAnon helper
│   ├── bootstrap.sql                    # create schema extensions
│   ├── harness.test.ts                  # smoke: container, roles, schema
│   ├── access.test.ts                   # RLS / grants / set_code
│   ├── check-lockout.test.ts            # fft_check + lockout + brake
│   ├── pull-push.test.ts                # cursor, LWW, tombstones, cascade, clock cap
│   └── scenarios.test.ts                # shared scenarios on SQL
└── e2e/
    ├── fixtures.ts                      # seed data v2; seed() optional fft:sync
    ├── supabase-mock.ts                 # NEW: mockSupabase, enableSync, network guard
    ├── f4-code-screen.spec.ts           # NEW (US1)
    ├── f4-sync.spec.ts                  # NEW (US2, two contexts)
    ├── f4-offline.spec.ts               # NEW (US3)
    ├── f4-code-changed.spec.ts          # NEW (US4)
    ├── f4-local-only.spec.ts            # NEW (FR-007 guard)
    └── screenshots.spec.ts              # states 40–47
book/src/
├── SUMMARY.md                           # + ADR-0008, + 060 page, + dev-guide 004
├── specs/architecture/060-multi-device-sync.md   # NEW
├── specs/architecture/700-adr/ADR-0008-supabase-sync.md   # NEW (+ ADR README row)
├── specs/architecture/{001-overview,010-source-layout,020-data-and-storage,800-limits-roadmap}.md
├── specs/dev-guide/004-supabase-setup.md          # NEW: owner guide (French)
└── specs/dev-guide/003-testing.md                 # test:sql, f4 specs, mock rules
tests/AGENTS.md, .agents/skills/e2e-test-execution/SKILL.md   # f4 specs, mock, sync override
specs/001-festival-calendar-ui/contracts/{storage,ui}.md      # deltas applied
```

**Structure Decision**: single project as today. Pure sync logic gets its own `src/sync/` folder
(like `src/domain/`: no React, no storage) because it is a layer, not a UI feature; its React
wiring lives in `src/features/sync/`. SQL lives in `supabase/migrations/` (Supabase CLI layout, so
the owner can also use the CLI later).

## Execution notes for implementers

- Batches in [tasks.md](./tasks.md) are sequential; tasks marked `[P]` inside a batch touch
  different files.
- Before any e2e run: ports 5173 and 4173 free (`ss -ltnp | grep -E ':5173|:4173'`). Another
  worktree of this repository may run its own dev server on 5173; Playwright would reuse it
  (`reuseExistingServer`) and test the wrong code. Stop and report instead.
- Before `npm run test:sql`: Docker running; port 54329 free; never touch `armtek-postgres` or 5432.
- Never call a real Supabase project; no `.env.local` is needed for any test.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Principle I "no network call" | The owner's goal (one calendar on every device, D17–D21) needs a shared store; the design fixes Supabase | Manual export/import of the document: no live sharing, offline merges impossible; whole-document row (approach B): loses concurrent edits of different items |
| A sync layer (queue, merge, engine) | Offline edits of different items must all survive (design anti-goal) | Online-only writes: app unusable without signal (design anti-goal) |
