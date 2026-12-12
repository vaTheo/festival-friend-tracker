---
description: "Task list for feature 004: multi-device sync with a shared group code (Supabase, offline queue, latest save wins per item)"
---

# Tasks: Multi-device sync with a shared group code

**Input**: [design.md](./design.md) (owner-approved, binding), [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/storage.md](./contracts/storage.md), [contracts/supabase-api.md](./contracts/supabase-api.md), [contracts/ui.md](./contracts/ui.md), [quickstart.md](./quickstart.md).

**Tests**: Included (constitution III). Every task that adds behaviour starts from a failing Vitest, SQL or Playwright test written in an earlier task of the same batch and seen to fail for the expected reason (red before green). Each story has e2e coverage at desktop (1280×800) and phone (375×812). Every UI batch ends with the Playwright verification loop (AGENTS.md, `tests/AGENTS.md`, `.agents/skills/e2e-test-execution/SKILL.md`): `npm run e2e`, `npm run screenshots`, open every new or touched capture at 1280×800, 1920×1080 and 375×812, fix, repeat until clean.

**Green rule**: after every task `npm run typecheck`, `npm run test` and the 001–003 e2e specs stay green; from Batch 2 on, `npm run test:sql` too. New tests written ahead of their implementation are the only allowed red, and only until the implementing task of the same batch lands.

**Hard rules for every implementer**: never call a real Supabase project (unit tests use the fake transport, e2e use `page.route`); never create a `docs/` directory (documentation goes to `book/src/specs/**` and `book/src/SUMMARY.md`); never use port 5432 or the `armtek-postgres` container (SQL tests use the throwaway container `fft-sql-test`, `postgres:17`, host port 54329); never put a group code, a `.env.local` or a secret key in the repository; `src/storage/store.ts` stays the only module touching `localStorage`; no `any`. Playwright's dev and preview ports come from `FFT_DEV_PORT` (default 5173) and `FFT_PREVIEW_PORT` (default 4173); in this worktree always run e2e, screenshots and perf with `FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183`, after checking they are free (`ss -ltnp | grep -E ':5183|:4183'`): another worktree's server on the same port would be silently reused by Playwright; if taken, stop and report.

**Execution**: one batch = one implementer subagent run + one review, in the order below. Commit after each task or small `[P]` group on branch `004-multi-device-sync`, subject prefixed with the task ID (`T012: ...`), ticking the task here in the same commit. Do not push.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task of the batch)
- **[Story]**: US1–US5 of [spec.md](./spec.md); Setup, Foundational and Polish tasks have no label

## Batch table

| Batch | Phase | Tasks | Goal | Exit check |
|---|---|---|---|---|
| 1 | Setup | T001–T007 | Constitution v3.0.0, AGENTS.md, glossary, ADR-0008, env hygiene, SQL test harness | `npm run test:sql` runs the harness smoke test; e2e unchanged |
| 2 | Foundational | T008–T014 | SQL migration proven by SQL tests; fake server proven by the same scenarios | `npm run test:sql` + scenario unit test green |
| 3 | Foundational | T015–T018 | `fft:data` version 2, migration from 1, stamps; all existing tests on v2 | `npm run test`, `npm run e2e` green |
| 4 | Foundational | T019–T029 | Pure core: diff, queue, merge, config, transport; store queueing and `fft:sync` | `npm run test` green |
| 5 | Foundational | T030–T033 | Sync engine and join / rejoin / refuse flows on the fake | `npm run test` green |
| 6 | US1 (P1) MVP | T034–T039 | Code screen, gate, first join; e2e mock infra; screenshots 40–44 | e2e + screenshot loop clean |
| 7 | US2 + US3 (P1) | T040–T044 | Sync indicator, live wiring, two-device sync, offline queue; screenshots 46–47 | e2e + screenshot loop clean |
| 8 | US4 + US5 (P2) | T045–T050 | Code changed flow; owner guide, CI variables, secret scan; screenshot 45 | e2e + screenshot loop clean; CI file valid |
| 9 | Polish | T051–T061 | Contracts applied to 001, book pages, test guides, full verification | every command of quickstart green |

---

## Batch 1 — Phase 1: Setup (governance, environment, SQL harness)

- [x] T001 Amend `.specify/memory/constitution.md` to **v3.0.0** (MAJOR, principle redefined; Last Amended 2026-11-29): rename principle I to "Static Frontend, Browser Storage, One Sync Endpoint" and rewrite it: static files, no account; the UI reads its local copy in `localStorage` (`fft:data` versioned, `fft:me`, `fft:sync`); the **only** network endpoint allowed at run time is the app's own Supabase project, reached only through its database functions, and only in a build configured with `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY`; without that configuration no network call at all; no analytics, telemetry, CDN or any other call; only the publishable key is built in, the group code and any secret key never enter the repository or the bundle; the app MUST stay fully usable offline; version bump and backup rules kept. Add to Engineering Constraints: Supabase (Postgres 17) via SQL migrations in `supabase/migrations/`, tested by `npm run test:sql` on a throwaway container. Add to Delivery gates: `npm run test:sql` before a commit touching `supabase/` or `tests/sql/`. Replace the Sync Impact Report (version change 2.0.1 → 3.0.0, modified principle I, templates checked, follow-up "ADR-0008" ✅ in T004, the old TODO "Amend principle I when the backend step is specified" resolved) (FR-030, plan Complexity Tracking)
- [x] T002 [P] Update `AGENTS.md` (keep `CLAUDE.md` a symlink to it): Project Structure gains `src/sync/` (pure sync layer, no React, no storage), `src/features/sync/`, `supabase/migrations/`, `tests/sql/`, `tests/support/`; Build commands gain `npm run test:sql  # SQL tests, postgres:17 container on port 54329`; "Security & Configuration Tips" rewritten: the only network endpoint is the app's Supabase project when `VITE_SUPABASE_*` are set (constitution I v3.0.0), no analytics; `.env.local` is untracked and only for manual tests; the group code is set with `fft_set_code` in the Supabase SQL editor and never written in the repository; tests never call a real project. Keep French and the existing style
- [x] T003 [P] Update `.specify/memory/glossary.md`: product vision now "un calendrier partagé entre les appareils du groupe via un code commun, utilisable hors ligne"; add entities **Code du groupe**, **Jeton d'appareil**, **Modification en attente**, **Synchronisation**, **Indicateur de synchronisation** (French bodies, per spec Key Entities); add Gherkin rules: deletion wins over a later offline edit; latest save wins per item; different items edited offline are both kept; code changed → code screen, local data and waiting changes kept
- [x] T004 [P] Write `book/src/specs/architecture/700-adr/ADR-0008-supabase-sync.md` (format of ADR-0007; Status Accepted): context (design intent, D17–D24, constitution I amendment), decision (approach A, `security definer` functions only, RLS without policy, device token, lockout scope on `fft_check`, server-time cursor with advisory locks, LWW per item with final tombstones and 5-minute clock cap, local copy + `fft:sync` queue from store diffs, plain `fetch`, dev-only config override), consequences (free-plan pause = offline, clock skew accepted, duplicates manual, possible later hardening: private schema). Add its row to `book/src/specs/architecture/700-adr/README.md` and its line under ADRs in `book/src/SUMMARY.md` (research R1–R16)
- [x] T005 [P] Add `.env.local` and `*.local` to `.gitignore`; create `.env.example` with `VITE_SUPABASE_URL=` and `VITE_SUPABASE_KEY=` (empty values, one comment line pointing to `book/src/specs/dev-guide/004-supabase-setup.md`) (research R19, FR-028)
- [x] T006 In `playwright.config.ts` give the `webServer` an `env` with `VITE_SUPABASE_URL: ''` and `VITE_SUPABASE_KEY: ''` (merged with `process.env`; one-line comment: process env wins over `.env.local`, so e2e never points at a real project, research R13); create `src/vite-env.d.ts` typing `ImportMetaEnv` (`VITE_SUPABASE_URL?: string`, `VITE_SUPABASE_KEY?: string`) and `Window.__FFT_SYNC_CONFIG__?: { url: string; key: string }`; run `npm run typecheck` and `npx playwright test tests/e2e/shell.spec.ts` to confirm nothing changed
- [x] T007 SQL test harness (research R15): add dev dependencies `pg` and `@types/pg` (`npm install`, lockfile updated); script `"test:sql": "vitest run --config vitest.sql.config.ts"` in `package.json`; `vitest.sql.config.ts` (node environment, `include: ['tests/sql/**/*.test.ts']`, `globalSetup: 'tests/sql/global-setup.ts'`, `fileParallelism: false`, alias `@` like `vite.config.ts`); `tests/sql/global-setup.ts` (refuse to run and explain if host port 54329 is taken; `docker rm -f fft-sql-test` only for that exact name; `docker run -d --rm --name fft-sql-test -p 127.0.0.1:54329:5432 -e POSTGRES_PASSWORD=fft postgres:17`; wait for `docker exec fft-sql-test pg_isready -U postgres` with a bounded number of attempts; create roles `anon` and `authenticated` `nologin` if missing; teardown `docker stop fft-sql-test`); `tests/sql/bootstrap.sql` (`create schema if not exists extensions;`); `tests/sql/db.ts` (`freshDatabase()` creates a uniquely named database, runs `bootstrap.sql` then every `supabase/migrations/*.sql` in name order, returns a `pg.Client` plus `asAnon(client, ip, fn)` that runs `fn` after `set role anon` and `set_config('request.headers', json, false)` and resets the role, and `drop()`); `tests/sql/harness.test.ts` (connects, `anon` exists, `extensions` schema exists) green with an empty `supabase/migrations/` (`.gitkeep`). Add `tests/sql` and `vitest.sql.config.ts` to `tsconfig.node.json` `include` (node types) and `tests/support` to the `include` of `tsconfig.app.json` and `tsconfig.e2e.json`; `npm run typecheck` green; `docker ps -a | grep fft-sql-test` empty after the run

**Checkpoint**: principle I amended, ADR-0008 published in the book, `.env.local` ignored, e2e protected from a developer's `.env.local`, `npm run test:sql` starts and removes its own container.

---

## Batch 2 — Phase 2: Foundational — server (SQL migration and fake server)

Traces FR-022–FR-027, FR-011, FR-016, US5 scenarios 2–5. Contract: [contracts/supabase-api.md](./contracts/supabase-api.md).

- [x] T008 [P] Write failing `tests/sql/access.test.ts`: as `anon`, `select`, `insert`, `update`, `delete` on `groups`, `festivals`, `people`, `attendance`, `device_tokens`, `check_failures`, `check_brake` all fail with a permission error; `anon` cannot execute `fft_set_code` and can execute `fft_check`, `fft_pull`, `fft_push`; `fft_set_code('1234567')` raises, `fft_set_code('12345678')` works; `groups.code_hash` is not the code and starts with `$2`; spaces around the code are trimmed; a second `fft_set_code` deletes every `device_tokens` row and an old token then gets `{ status: 'rejected' }` from `fft_pull`; RLS is enabled on every table (`pg_class.relrowsecurity`) with zero policies (`pg_policies`)
- [x] T009 [P] Write failing `tests/sql/check-lockout.test.ts` (client ip via `asAnon`): right code → `status 'ok'` and a 64-hex token whose sha256 is stored, wrong → `wrong`, no group yet → `wrong`; client A: 4 wrong → `wrong`, the 5th wrong → `locked` with `retryAfterS` between 890 and 900, then the right code is still `locked`, client B still gets `ok`; lock moved into the past as superuser → right code `ok` and the client row is gone; a second lock lasts ≈ 1800 s (`lock_count` doubling), cap 24 h after many locks; `last_failure_at` older than 24 h resets the client; 100 wrong from 100 different ips → every client `locked` ≈ 900 s; during both locks a valid token still pulls and pushes; no failure is counted while locked (constants of the contract table)
- [x] T010 [P] Write failing `tests/sql/pull-push.test.ts`: `fft_pull(token, null)` returns all rows including tombstones with `cursor`; a second pull with that cursor returns nothing and the same cursor; a push after a pull is returned by the next pull; push festival insert accepted; newer update accepted; equal and older `updatedAt` refused with `current` = stored row; person likewise; delete festival → tombstone (`data` null, `deleted_at` set) and every attendance row of it `coming = false` with `deleted_at`; delete person cascades likewise; edit after delete refused with the tombstone as `current`; delete of an unknown id inserts a tombstone; attendance on a tombstoned parent refused; attendance `coming` true then false ordered by `updatedAt`; `updatedAt` one day ahead stored as ≤ `now() + 5 min`; 201 changes raise; malformed change (bad uuid) refused without `current`; revoked token → `rejected` for pull and push; `updatedAt` in results uses `YYYY-MM-DDTHH:MM:SS.mmmZ`; cursor safety (FR-026, research R6): with two `pg` clients, a pull started while the other client's `fft_push` transaction is still open waits for it and the next pull from the returned cursor contains that push's rows (no change is skipped)
- [x] T011 Write `src/sync/types.ts` (`Change`, `PulledFestival`, `PulledPerson`, `PulledAttendance`, `PullPayload`, `PushResult`, `CheckResult`, `TransportResult<T>` union with `offline`, `Transport` interface `check(code)`, `pull(token, since)`, `push(token, changes)`, exactly per [data-model.md](./data-model.md) "Change" and "Pulled row" and contracts/supabase-api.md) and `tests/support/sync-scenarios.ts` (a typed table of scenarios: name, list of steps `setCode` / `check(ip, code)` / `push(device, changes)` / `pull(device)` with expected results; at least: LWW same festival, different festivals both kept, deletion wins over later edit, cascade, attendance toggle ordering, clock cap, code change revokes, lockout 5 then right code refused) plus failing `tests/sql/scenarios.test.ts` running every scenario against the SQL
- [x] T012 Write `supabase/migrations/20261129000000_fft_sync.sql` exactly per [contracts/supabase-api.md](./contracts/supabase-api.md) and research R3–R7, R16 (extensions schema + pgcrypto, tables and checks, `synced_at` trigger with `clock_timestamp()`, RLS without policy, revokes, constants, `fft_set_code`, `fft_check`, `fft_pull` with shared advisory lock, `fft_push` with exclusive advisory lock, grants; `security definer set search_path = ''`, fully qualified names; a short header comment on purpose and how the owner runs it) until T008–T011 SQL tests pass; `npm run test:sql` green
- [x] T013 Write failing `tests/unit/sync-fake-scenarios.test.ts` running every scenario of `tests/support/sync-scenarios.ts` against `tests/support/fake-supabase.ts` (module not written yet)
- [x] T014 Write `tests/support/fake-supabase.ts`: in-memory `FakeSupabase` with the same rules as the SQL (LWW strictly newer, final tombstones, cascade, 5-minute cap against an injectable clock, lockout constants, token issue and revocation, cursor as an increasing zero-padded counter string), test switches `offline`, `lockFor(seconds)`, `changeCode(code)`, `issueToken()` and a `calls` log; `handle(fn, body)` returns the jsonb-shaped answer; until T013 passes (research R14)

**Checkpoint**: the migration is proven on Postgres 17; the fake used by unit and e2e tests answers the same scenarios as the SQL.

---

## Batch 3 — Phase 2: Foundational — `fft:data` version 2

Traces FR-031, research R8, [contracts/storage.md](./contracts/storage.md) "Key fft:data — version 2".

- [x] T015 [P] Write failing `tests/unit/store-v2.test.ts` (`createAppStore(new FakeStorage(...), now)`): a valid version 1 document loads as version 2 with `updatedAt = '1970-01-01T00:00:00.000Z'` on every person and attendance row (data-model.md `Person.updatedAt`, `Attendance.updatedAt`), is not rewritten on load, and is saved as version 2 by the next action; a `version: 3` document is read-only with the newer-version message; `addPerson` / `updatePerson` stamp `Person.updatedAt` with `now`; `toggleAttendance`, `markComing`, `setAttendees` stamp new pairs with `now` and `setAttendees` keeps the `updatedAt` of a pair that stays; festival actions still stamp `Festival.updatedAt`; an empty store is `{ version: 2, festivals: [], people: [], attendance: [] }`
- [x] T016 Bring every existing test to version 2 so it fails only for the missing implementation: `tests/e2e/fixtures.ts` (`seedData`, `bigData()`, `emptyData`: `version: 2`, `updatedAt` on people and attendance), every `AppData` literal in `tests/unit/*.test.ts(x)` and `tests/e2e/*.spec.ts` (`us2-add`, `f2-participants`, ...), and every "newer version" literal `version: 2` → `version: 3` (`store`, `app`, `move-dates`, `attendees`, `festival-edit` tests); add one e2e test in a new `tests/e2e/f4-local-only.spec.ts` that seeds a raw version 1 document (`seed(page, { rawData })`) and checks the bars show and the stored document becomes version 2 after "Je viens" (desktop + phone)
- [x] T017 Implement version 2 per data-model.md `Person.updatedAt`, `Attendance.updatedAt` and `Festival.updatedAt` (stamping rules and epoch migration value): `DATA_VERSION = 2`, the two new fields in `src/domain/types.ts`; stored schemas v2 plus a v1 schema used only for migration in `src/domain/schema.ts`; in `src/storage/store.ts` migrate v1 on read (epoch stamps, comment on why epoch), stamp people and attendance in the pure actions (pass `now` where needed; actions keep the `(data, …) => AppData` shape) until T015 and T016 pass; `npm run test` and `npm run e2e` green
- [x] T018 Apply the version 2 part of [contracts/storage.md](./contracts/storage.md) to `specs/001-festival-calendar-ui/contracts/storage.md` and `specs/001-festival-calendar-ui/data-model.md` (fields and migration rule; link to feature 004)

**Checkpoint**: the app stores version 2, reads version 1, behaves exactly as before; every suite green.

---

## Batch 4 — Phase 2: Foundational — pure sync core and store queueing

Traces FR-008, FR-010–FR-018, FR-020, FR-021, research R1, R2, R9, R10, R13. No React, no `localStorage` outside `store.ts`.

- [x] T019 [P] Write failing `tests/unit/sync-diff.test.ts` for `diffChanges(prev, next, now)` covering every row of data-model.md "Diff rules": new / edited / deleted festival, new / renamed / recoloured / deleted person, pair added (`coming: true`, `updatedAt` = pair's), pair removed with both parents present (`coming: false`, `updatedAt = now`), pair removed with its festival or person (no change), unchanged document (empty array), `data` excludes `id` and `updatedAt`, keys `festival:<id>` / `person:<id>` / `attendance:<f>:<p>`
- [x] T020 [P] Write failing `tests/unit/sync-queue.test.ts`: `enqueue` replaces a same-key entry in place (newest snapshot, position kept) and appends new keys; `settle(queue, sent, results)` removes an accepted entry only when the queued `updatedAt` equals the sent one (a newer local edit made during the push stays), removes refused entries likewise and returns their `current` rows; `batches(queue, 100)` splits in order
- [x] T021 [P] Write failing `tests/unit/sync-merge.test.ts` for `mergePulled(data, pulled, queue)` per data-model.md "Merge rules": people then festivals then attendance; tombstone removes item and its pairs; invalid festival (end before start) skipped, others applied (FR-015); pending newer local change wins over a pulled non-tombstone row; a pulled tombstone wins over a pending edit; `coming: false` and `deleted` remove the pair; attendance for a parent arriving in the same pull is kept; orphan pair dropped; nothing changed → same object (identity); duplicate person name accepted; plus a timing case: `diffChanges` + `mergePulled` on `bigData()` (move `bigData()` to `tests/support/big-data.ts` and re-export it from `tests/e2e/fixtures.ts`, so unit tests do not import Playwright code) median of 20 runs < 16 ms (SC-009, research R18)
- [x] T022 [P] Write failing `tests/unit/sync-config.test.ts` for `readSyncConfig(env, override, isDev)`: both env values non-empty → config; either empty or missing → `null`; override used only when `isDev`; production ignores the override even when set; trailing slash of the URL removed
- [x] T023 [P] Write failing `tests/unit/sync-transport.test.ts` for `createRpcTransport(config, fetchImpl, timers)` with a fake `fetch`: POST to `{url}/rest/v1/rpc/fft_check|fft_pull|fft_push` with bodies `{ p_code }`, `{ p_token, p_since }`, `{ p_token, p_changes }`; `apikey` header always, `Authorization: Bearer` only for a key starting with `eyJ`, never for `sb_publishable_…`; check code trimmed; maps `ok` / `wrong` / `locked` (+ `retryAfterS`) / `rejected`; network error, 10 s timeout (fake timers, `AbortController`), HTTP 500, 540, 401, 404 and an unparsable body all → `offline`; pull payload validated with zod (invalid → `offline`); `cursor` passed through as the exact string
- [x] T024 Implement `src/sync/diff.ts` and `src/sync/queue.ts` (short module comments; named module functions, no nested function definitions) until T019 and T020 pass
- [x] T025 Implement `src/sync/merge.ts` reusing the stored zod schemas of `src/domain/schema.ts` and the existing attendance cleaning (export it from `store.ts` or move it to `src/domain/` without behaviour change) until T021 passes
- [x] T026 Implement `src/sync/config.ts` and `src/sync/schema.ts` (zod for `SyncState` per data-model.md `SyncState.version|joined|token|notice|cursor|queue|lastOutcome|lastSyncAt`, and for pulled payloads) until T022 passes
- [x] T027 Implement `src/sync/transport.ts` until T023 passes (research R1, R2)
- [x] T028 Write failing `tests/unit/store-sync.test.ts` per [contracts/storage.md](./contracts/storage.md) "Key fft:sync" and "Store API additions": with `{ sync: false }` (default) `fft:sync` is never read or written even when present; with `{ sync: true }` missing key → defaults in `state.sync`; every action queues exactly `diffChanges(fresh, next, now)` (a change written by another tab between two actions is not re-queued); write order `fft:sync` then `fft:data`, and a failing `fft:data` write restores the previous `fft:sync`; `reload()` and storage events never queue; unreadable `fft:sync` → raw kept under `fft:sync:backup-<ISO>` and defaults; `applySync` writes `fft:sync` always and `fft:data` only when it changed, takes `fft:data:backup-<ISO>` first when `backup` is set and the document holds a festival or person (not when empty), clears `fft:me` when its person disappeared, never queues, returns false and writes nothing when read-only; a `storage` event on `fft:sync` reloads `state.sync`; the group code never appears in any stored value
- [x] T029 Implement in `src/storage/store.ts` the `sync` option, `AppState.sync`, `fft:sync` read/validate/backup, queueing in `update()` with the write order and rollback, `applySync`, and the `fft:sync` storage listener, until T028 passes; existing store tests unchanged and green

**Checkpoint**: every pure piece of sync is unit-tested; the store queues local changes when configured and is untouched when not.

---

## Batch 5 — Phase 2: Foundational — sync engine and access flows

Traces FR-004–FR-006, FR-009, FR-013, FR-014, FR-016, FR-018–FR-021, research R11, R12. Fake transport = `tests/support/fake-supabase.ts` behind the `Transport` interface; fake timers; fake `navigator.locks`.

- [x] T030 [P] Write failing `tests/unit/sync-engine.test.ts` for `createSyncEngine({ store, transport, now, timers, locks, target })`: a cycle pushes the queue in batches of 100 then pulls; accepted entries leave the queue, refused ones apply `current` (FR-016); the cursor returned by the pull is stored verbatim and sent next time; an empty pull writes nothing to `fft:data`; triggers: `start()`, `visibilitychange` to visible, `focus`, `online`, 2 s after the last local edit (debounce: three edits 500 ms apart → one cycle 2 s after the last), a 30 s interval only while visible (none while hidden); one cycle at a time per tab, a trigger during a cycle runs exactly one more after it; with `locks.request` returning "not available" the tab skips, without `navigator.locks` it runs anyway; outcome `offline` sets `lastOutcome = 'offline'` and keeps the queue; `rejected` sets `token = null`, `notice = 'code-changed'`, `lastOutcome = 'rejected'`, keeps document, queue and cursor; read-only store → no transport call; `syncView(state, readOnly)` returns `offline` / `syncing` (queue not empty) / `synced` and a background pull with an empty queue never shows `syncing`; two devices on one fake editing different festivals both end with both edits (SC-002); same festival → the later save everywhere; a deleted festival pulled by a device whose identity's person was deleted clears `fft:me` (FR-013)
- [x] T031 [P] Write failing `tests/unit/sync-join.test.ts` for `src/sync/join.ts` and the engine's `submitCode(code)`: empty after trim → `{ error: 'empty' }` with no transport call; `wrong` → `{ error: 'wrong' }`; `locked` with `retryAfterS` 61 → `{ error: 'locked', minutes: 2 }` and 900 → 15; `offline` → `{ error: 'offline' }`; first join (`joined: false`): backup taken only when the document holds a festival or person, document replaced by an empty v2 document, queue and cursor cleared, `token` stored, `joined: true`, then a full pull (`since = null`); nothing local is pushed (D19, FR-005); rejoin (`joined: true`, `notice: 'code-changed'`): backup taken before the first pull, `notice` cleared, kept queue pushed then pull from the kept cursor (FR-006); the code is never written to storage (FR-004)
- [x] T032 Implement `src/sync/join.ts` (pure `(data, sync) => { data, sync }` transforms for first join, rejoin and refusal) until its part of T031 passes
- [x] T033 Implement `src/sync/engine.ts` (no React; `start()`, `stop()`, `submitCode()`, `syncNow()`, `view()` + `subscribe`; uses `store.applySync`, never `localStorage`) until T030 and T031 pass

**Checkpoint**: the whole sync behaviour runs headless against the fake: join, rejoin, offline, LWW, tombstones, lockout answers, code change.

---

## Batch 6 — Phase 3: User Story 1 — Join the shared calendar with the group code (P1) 🎯 MVP

**Goal**: configured build shows the code screen until a right code; first join backs up and shows only shared data; local-only build unchanged.
**Independent test**: [spec.md](./spec.md) US1 "Independent Test" with the mocked server.

- [x] T034 [P] [US1] E2E sync infrastructure (no product behaviour): `tests/e2e/supabase-mock.ts` with `enableSync(page | context)` (init script setting `window.__FFT_SYNC_CONFIG__ = { url: 'https://fft-e2e.supabase.test', key: 'sb_publishable_e2e' }`), `mockSupabase(target, fake)` routing `https://fft-e2e.supabase.test/rest/v1/rpc/*` to `FakeSupabase.handle` (abort with `internetdisconnected` when `fake.offline`) and failing the test on any request to another non-origin host, `newDevice(browser, testInfo)` (context with the project's `use` options: viewport, locale, timezone, reducedMotion, isMobile, hasTouch), `rpcCalls(fake, fn)`; extend `seed()` in `tests/e2e/fixtures.ts` with an optional `sync?: Partial<SyncState>` written to `fft:sync` (types from `src/sync/types.ts`); `npm run typecheck` green (research R14)
- [x] T035 [P] [US1] Write failing `tests/unit/code-screen.test.tsx` (Testing Library, per contracts/ui.md "Code screen"): heading "Festivals entre amis", intro text, field labelled "Code du groupe" of type `password`, eye button "Afficher le code" `aria-pressed="false"` → after click type `text`, "Masquer le code", `aria-pressed="true"`, focus stays in the field; "Entrer" calls `onSubmit` with the typed value, also on Enter; while pending the button is disabled with `aria-busy`; each error prop renders its exact text in `role="alert"` ("Le code est obligatoire", "Code incorrect", "Pas de connexion : impossible de vérifier le code. Réessaie quand le réseau revient.", "Trop d'essais, réessaie dans 15 min"); `notice="code-changed"` renders "Le code du groupe a changé : entre le nouveau code." in `role="status"`; field keeps its text after an error
- [x] T036 [P] [US1] Write failing `tests/e2e/f4-code-screen.spec.ts` (desktop + phone, `enableSync`, `mockSupabase`, fake holding two festivals and one person): code screen visible, no `[data-testid="calendar"]`, no festival name in the page, zero `fft_pull` / `fft_push` calls before `ok` (SC-004); eye toggle; empty, wrong, offline (`fake.offline = true`) and locked (`fake.lockFor(900)`) messages; right code → both festivals visible, `fft:sync.token` set, no code in any `localStorage` value; reload → calendar directly with no `fft_check` call; local data seeded before join is under a `fft:data:backup-*` key and not shown; Tab order field → eye → "Entrer" with the magenta focus ring; no horizontal scroll at 375 px; join speed (SC-005): with the fake holding `bigData()`, the 50 festivals' data is merged and the first bar is visible within 5 s of pressing "Entrer" (time taken in Node with `Date.now()`, asserted with `expect(...).toBeVisible({ timeout: 5000 })`, no sleep); intent blocks per `tests/AGENTS.md`
- [x] T037 [P] [US1] Extend `tests/e2e/f4-local-only.spec.ts` (FR-007, SC-008): without `enableSync`, no `code-screen`, no `sync-status`, no `fft:sync` written, no request off the origin, even with a stale `fft:sync` seeded; this guard passes before and after T038
- [x] T038 [US1] Implement `src/features/sync/CodeScreen.tsx` (tokens only, dusk page + sand card per research R17 and contracts/ui.md) and `src/features/sync/useSync.ts` (creates the engine once with `createRpcTransport`, exposes `{ configured, needsCode, notice, submit, error, pending }` through `useSyncExternalStore`); in `src/main.tsx` read `readSyncConfig(import.meta.env, window.__FFT_SYNC_CONFIG__, import.meta.env.DEV)` and create the store with `{ sync: config !== null }`; in `src/App.tsx` render `CodeScreen` instead of the whole app while `needsCode` (header, calendar and panels not rendered); until T035–T037 pass; existing e2e green
- [x] T039 [US1] Screenshots per contracts/ui.md: add states `40-code-screen`, `41-code-visible`, `42-code-wrong`, `43-code-offline`, `44-code-locked` to `tests/e2e/screenshots.spec.ts` (through `shoot()`, `enableSync` + `mockSupabase`); run `npm run e2e` and `npm run screenshots`; open every new image at 1280×800, 1920×1080 and 375×812; fix contrast, spacing, focus and wrapping; repeat until clean

**Checkpoint**: MVP — a configured build is private behind the code and joins the shared calendar; a local-only build is unchanged.

---

## Batch 7 — Phase 4: User Story 2 — Everyone sees the same calendar (P1) and Phase 5: User Story 3 — Keep working without signal (P1)

**Goal**: live sync between devices with per-item LWW; offline queue with a discreet indicator.
**Independent tests**: [spec.md](./spec.md) US2 and US3 "Independent Test".

- [x] T040 [P] [US3] Write failing `tests/unit/sync-status.test.tsx` per contracts/ui.md "Sync indicator": `data-testid="sync-status"`, `role="status"`, `data-sync-state`, `data-pending`; `synced` → hidden text "Synchronisé" only; `syncing` → hidden "Synchronisation…", icon `motion-safe:animate-spin`; `offline` with 0 → visible "Hors ligne"; with 1 → "Hors ligne · 1 modification en attente"; with 3 → "Hors ligne · 3 modifications en attente"; icons `aria-hidden`
- [x] T041 [P] [US2] Write failing `tests/e2e/f4-sync.spec.ts` (desktop + phone; two devices = `newDevice` ×2 on one `FakeSupabase`, both seeded joined with `fake.issueToken()`, `seed(page, { clock: 'install', sync })`): add, edit, move (desktop drag) and delete a festival on A → visible on B after `page.clock.runFor(30_000)` on B (SC-001) and at once after a `focus` on B; add, rename, recolour, delete a person; "Je viens", "Je ne viens plus" and "Qui vient" with several people → same dots on B; same festival edited on A then B → B's version on both after a cycle each; different festivals edited on A and B → both kept on both; B's identity person deleted on A → B shows "Qui es-tu ?"; open card on B of a festival deleted on A behaves as for a deletion from another tab; undo toast on A after B changed the same festival → "Impossible d'annuler"; two tabs of A → only one sends RPCs per trigger and both show the change
- [x] T042 [P] [US3] Write failing `tests/e2e/f4-offline.spec.ts` (desktop + phone): joined device, `fake.offline = true`, add a festival, mark "Je viens", rename a person → shown at once, still there after reload, indicator "Hors ligne · 3 modifications en attente" (after the first failed cycle); SC-003 breadth: while offline, each 001/002 story is exercised once and works (scroll and "Aujourd'hui", add with "Qui vient", open a card, edit, drag move on desktop, People add/rename/delete, delete a festival, identity picker); `fake.offline = false` + `online` event → indicator `synced`, fake holds the three changes; two devices offline editing different festivals → both kept after both reconnect (SC-002); festival deleted on A while B edits it offline → stays deleted on both and B's other offline edit is kept; empty pull leaves `fft:data` unwritten (no `storage` event in a second tab, SC-009); paused project (HTTP 540) → opens on local copy, indicator offline; read-only (newer-version document) → no RPC, indicator offline; reduced motion → syncing icon has no running animation
- [x] T043 [US2] [US3] Implement `src/features/sync/SyncStatus.tsx` (lucide `CloudCheck` / `RefreshCw` / `CloudOff`, sand on dusk, tokens only, wraps on phone without horizontal scroll) placed in the header of `src/App.tsx` before "Personnes" only when configured and joined; wire the engine triggers in `useSync.ts` (`start` on mount, `stop` on unmount, store subscription for the 2 s debounce) until T040–T042 pass; 001–003 e2e green
- [x] T044 [US2] [US3] Screenshots: add `46-sync-synced` and `47-sync-offline-pending` to `tests/e2e/screenshots.spec.ts`; run `npm run e2e` and `npm run screenshots`; open every new or touched header capture at 1280×800, 1920×1080 and 375×812 (header must not wrap badly or push buttons off screen at 375 px); fix and repeat until clean

**Checkpoint**: two devices share one calendar within one cycle; offline work is kept, counted and sent; different items edited offline all survive.

---

## Batch 8 — Phase 6: User Story 4 — The owner changes the code (P2) and Phase 7: User Story 5 — Owner setup and guessing limits (P2)

**Goal**: code change is safe (nothing lost); the owner can set everything up alone; CI builds the configured site; no secret ships.
**Playwright coverage of US5** (constitution III): scenario 4 by the locked message of `f4-code-screen` (T036), scenario 6 by `f4-local-only` (T016, T037); scenarios 2, 3 and 5 are server-only and proven by `npm run test:sql` (T008, T009).

- [x] T045 [P] [US4] Write failing `tests/e2e/f4-code-changed.spec.ts` (desktop + phone): joined device, offline, two changes; `fake.changeCode('nouveau-code-123')`; back online → code screen with "Le code du groupe a changé : entre le nouveau code.", no calendar in the DOM, `fft:data` and the two queued changes still stored; old code → "Code incorrect"; new code → a new `fft:data:backup-*` key exists, the fake received the two changes, the calendar shows shared data with them (SC-007)
- [x] T046 [US4] Wire the notice and rejoin path in `src/features/sync/useSync.ts` / `CodeScreen.tsx` / `App.tsx` (notice from `state.sync.notice`) until T045 passes; T036 and T041 still green
- [x] T047 [US4] Screenshot `45-code-changed` in `tests/e2e/screenshots.spec.ts`; run the loop on it at 1280×800, 1920×1080 and 375×812 until clean
- [x] T048 [P] [US5] Write the owner guide `book/src/specs/dev-guide/004-supabase-setup.md` (French, step by step, each with what success looks like): create a **new** Supabase project on the Free plan in a region close to France, never the existing Spotify project (D20); open SQL editor, paste the whole `supabase/migrations/20261129000000_fft_sync.sql`, run; `select fft_set_code('…');` with 12+ characters advised (refused under 8); find the project URL and the **publishable** key (never the secret key) in Project Settings → API; GitHub → Settings → Secrets and variables → Actions → **Variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`; push to `main` → deployed site shows the code screen; local manual test with an untracked `.env.local`; change the code later (`select fft_set_code('…');` → every device asks again, nothing lost); paused project after a quiet week → restore from the dashboard, the app behaves as offline meanwhile; lockout numbers and how to clear a lock (`delete from check_failures; update check_brake set locked_until = null;`); what Claude can and cannot do (no access to the owner's accounts; any write is shown to the owner first). Declare it in `book/src/SUMMARY.md` under Dev Guide and in `book/src/specs/dev-guide/README.md` (FR-029, SC-011)
- [x] T049 [P] [US5] Update `.github/workflows/ci.yml`: check job adds `- run: npm run test:sql` after `npm run test`; deploy job's build step gets `env: VITE_SUPABASE_URL: ${{ vars.VITE_SUPABASE_URL }}` and `VITE_SUPABASE_KEY: ${{ vars.VITE_SUPABASE_KEY }}` and is followed by `- run: node scripts/check-bundle.mjs` (research R19); validate the YAML by parsing it locally (for example `python3 -c "import sys, yaml; yaml.safe_load(open('.github/workflows/ci.yml'))"` when PyYAML is available, otherwise a careful review); do not push
- [x] T050 [US5] Extend `scripts/check-bundle.mjs` to also fail when any file under `dist/` contains `sb_secret_` or `service_role` (clear message, SC-010, FR-028); prove it red by building once with `VITE_SUPABASE_KEY=sb_secret_fake npm run build` then green with `VITE_SUPABASE_KEY=sb_publishable_fake npm run build` (both with a fake URL, never a real project) and with no variables

**Checkpoint**: code change is lossless; the owner has a ready-to-follow guide; CI builds with the repository variables and refuses a leaked secret key.

---

## Batch 9 — Phase 8: Polish and cross-cutting concerns

- [x] T051 [P] Apply [contracts/ui.md](./contracts/ui.md) to `specs/001-festival-calendar-ui/contracts/ui.md` (new sections "Code screen (feature 004)", "Sync indicator (feature 004)", note that a local-only build has neither) and the `fft:sync`, cross-tab and store-API parts of [contracts/storage.md](./contracts/storage.md) to `specs/001-festival-calendar-ui/contracts/storage.md`
- [x] T052 [P] Book pages: write `book/src/specs/architecture/060-multi-device-sync.md` (layers, data flow push → pull → merge, state diagram from data-model.md, tests map, links to ADR-0008 and contracts); update `001-overview.md`, `010-source-layout.md` (`src/sync/`, `src/features/sync/`, `supabase/`, `tests/sql/`, `tests/support/`), `020-data-and-storage.md` (v2, `fft:sync`, backups), `800-limits-roadmap.md` (free-plan pause, clock skew, duplicates, no live push, possible private-schema hardening); declare `060` in `book/src/SUMMARY.md`; no `docs/` directory
- [x] T053 [P] Update `tests/AGENTS.md` (folders `tests/sql/`, `tests/support/`; f4 specs; rules: sync only through `enableSync` + `mockSupabase`, never a real host; two devices with `newDevice`; offline with `fake.offline` and the `online` event; interval with installed clock; SQL tests only on `fft-sql-test` / 54329), `book/src/specs/dev-guide/003-testing.md` (`npm run test:sql`, Docker prerequisite, new screenshot states 40–47) and `.agents/skills/e2e-test-execution/SKILL.md` (sync override, port warning about another worktree's dev server on 5173)
- [x] T054 [P] `README.md`: one line pointing to the owner guide and to ADR-0008 (README stays an entry point, not a copy)
- [x] T055 Run `npm run perf` (local-only build) and report the numbers against `specs/003-golden-hour-design/perf-baseline.md`; any regression is investigated at its cause (a missed budget is reported with numbers, owner decision 2026-11-28, and does not block)
- [x] T056 Full verification: `npm run typecheck`, `npm run test`, `npm run test:sql` (container removed afterwards), `npm run e2e`, `npm run screenshots` (open every 40–47 image and every 01–34 image whose header changed, at all three sizes), `npm run build && node scripts/check-bundle.mjs`; walk the scenario table of [quickstart.md](./quickstart.md) and tick each proof; confirm `git ls-files | grep -E '(^|/)docs/|\.env\.local'` is empty
- [x] T057 Final consistency pass: every task above ticked in its own commit; spec FR-001–FR-033 and SC-001–SC-011 each traced to a passing test or a documented manual check (append the trace table to this file under "Traceability"); update `specs/004-multi-device-sync/checklists/requirements.md` notes if anything changed
- [x] T058 Final review fixes (store): `applySync` writes `fft:data` before `fft:sync` so the cursor never points past rows the document lacks (rollback restores `fft:data` and drops the backup); the join backup is skipped when identical to the latest `fft:data:backup-*` (ruling in contracts/storage.md); tests in `store-sync.test.ts` and `sync-join.test.ts`
- [x] T059 Final review fixes (docs, tests): global brake explained in plain French in `004-supabase-setup.md`; `build-scene.test.ts` colour test asserts at least 47 distinct colours
- [x] T060 Final head verification: typecheck, unit 651, SQL 59, e2e 302 and `npm run perf` re-run (SC-011 688 / 691 ms); perf numbers recorded in `specs/003-golden-hour-design/perf-baseline.md`
- [x] T061 `applySync` re-reads `fft:sync` before writing it and keeps the queue entries another tab added during the sync (settled entries stay dropped); tests in `store-sync.test.ts`
- [x] T062 Gate split (owner request 2026-12-07): calendar screen moved to `src/features/shell/CalendarApp.tsx`, fetched by `calendar-loader.ts` only once the gate is open (awaited before the first render when already open); `check-bundle.mjs` requires it out of the entry graph; tests `f4-code-screen` (no calendar script before the right code; joined device opens straight on the calendar), `app.test.tsx` preloads the chunk and renders through `act`

---

## Dependencies & Execution Order

- **Batch 1** first. T001 before any other governance edit; T002–T005 in parallel; T006, T007 after T005 (same `package.json`/config area, run in order).
- **Batch 2** needs T007 (harness). T008–T010 in parallel; T011 before T012; T012 makes T008–T011 green; T013 → T014 (needs T011 types and scenarios).
- **Batch 3** needs Batch 1 only (can follow Batch 2 directly). T015 and T016 before T017; T018 after T017.
- **Batch 4** needs Batch 3 (v2 types) and T011 (types). T019–T023 in parallel; T024 ← T019+T020; T025 ← T021+T024; T026 ← T022; T027 ← T023+T026; T028 ← T024+T026; T029 ← T028.
- **Batch 5** needs Batch 4 and T014 (fake). T030, T031 in parallel; T032 → T033.
- **Batch 6 (US1)** needs Batch 5. T034–T037 in parallel; T038 ← T034–T037; T039 last.
- **Batch 7 (US2+US3)** needs Batch 6 (gate, engine wiring). T040–T042 in parallel; T043 ← all three; T044 last.
- **Batch 8 (US4+US5)** needs Batch 7. T045 → T046 → T047; T048, T049 in parallel with them; T050 after T049.
- **Batch 9** needs everything; T051–T054 in parallel; T055, T056, T057 last, in order.

## Parallel Opportunities

- Batch 1: T002, T003, T004, T005.
- Batch 2: T008, T009, T010 (three SQL test files).
- Batch 4: T019, T020, T021, T022, T023 (five unit test files).
- Batch 6: T034, T035, T036, T037. Batch 7: T040, T041, T042. Batch 8: T048, T049 alongside T045–T047.
- Batch 9: T051, T052, T053, T054.

### Parallel example (Batch 4 tests)

```text
Lane A: T019 tests/unit/sync-diff.test.ts
Lane B: T020 tests/unit/sync-queue.test.ts
Lane C: T021 tests/unit/sync-merge.test.ts
Lane D: T022 tests/unit/sync-config.test.ts
Lane E: T023 tests/unit/sync-transport.test.ts
```

## Implementation Strategy

1. Governance first (Batch 1): the constitution allows the endpoint before any code uses it; the SQL harness exists before the SQL.
2. Server and its fake (Batch 2), proven against the same scenarios, so every later client test trusts the fake.
3. Local format v2 (Batch 3) with all existing suites green: a safe, shippable step even if sync stopped here.
4. Pure core and engine (Batches 4–5): all sync behaviour proven headless.
5. **MVP = US1** (Batch 6): private code screen and first join; then live sharing and offline (Batch 7); then code change, owner guide, CI (Batch 8).
6. Polish (Batch 9): contracts merged into 001, book pages, guides, full verification, traceability.
7. After merge, the owner follows the guide to create the project and set the variables; until then the deployed site stays local-only.

## Traceability

Batch 9 (T057). Every requirement and success criterion of [spec.md](./spec.md), traced to a test
that passes at the end of Batch 9 or to a documented manual check. Unit files are under
`tests/unit/`, SQL under `tests/sql/`, e2e under `tests/e2e/`.

| Id | Proof |
|---|---|
| FR-001 | `f4-code-screen` (no `fft_pull` / `fft_push` before the right code, nothing in the DOM), `app.test.tsx` "sync gate" |
| FR-002 | `code-screen.test.tsx` (title, hidden field, eye toggle, "Entrer"), `f4-code-screen` (keyboard order, 375 px), captures 40–41 |
| FR-003 | `code-screen.test.tsx` (every error text), `sync-transport.test.ts` ("10 s timeout aborts"), `f4-code-screen` (empty / wrong / offline / locked), captures 42–44 |
| FR-004 | `sync-join.test.ts` (token stored, code never stored), `f4-code-screen` (reload opens the calendar without the code), `f4-code-changed` |
| FR-005 | `sync-join.test.ts` (first join backs up a non-empty document, nothing pushed), `store-sync.test.ts` (backup), `f4-code-screen` (first join with local data) |
| FR-006 | `f4-code-changed` (notice, data and queue kept, backup then push after the new code), `sync-join.test.ts`, `sync-engine.test.ts` (`rejected`), capture 45 |
| FR-007 | `f4-local-only` (no code screen, indicator, `fft:sync` or off-origin request), `sync-config.test.ts`, `app.test.tsx` |
| FR-008 | `f4-sync` (festivals, people and dots shared; each device keeps its own « Je suis », A and B hold different identities); structural: `fft:me` is outside `AppData`, so `diffChanges` never emits it |
| FR-009 | `sync-engine.test.ts` (start, visibility, focus, online, 2 s debounce, 30 s interval only while visible), `f4-sync` (30 s timer, focus) |
| FR-010 | SQL `pull-push` (strictly newer wins, equal refused), `sync-merge.test.ts`, `f4-sync` (same festival / different festivals), shared scenarios |
| FR-011 | SQL `pull-push` (final tombstones, cascade), `sync-merge.test.ts`, `f4-offline` (deleted festival stays deleted), shared scenarios |
| FR-012 | `sync-diff.test.ts` / `sync-queue.test.ts` (`coming: false` change), SQL `pull-push` (attendance ordering), `f4-sync` ("Je ne viens plus") |
| FR-013 | `sync-merge.test.ts`, `sync-engine.test.ts`, `f4-sync` (identity person deleted on A: B shows "Qui es-tu ?") |
| FR-014 | `sync-engine.test.ts` (lock skip, bounded retries), `f4-sync` (two tabs, one sends the RPCs) |
| FR-015 | `sync-merge.test.ts` (invalid pulled row skipped, others applied) |
| FR-016 | SQL `pull-push` (`current` on refusal), `sync-engine.test.ts` (refused entry applies `current`) |
| FR-017 | `f4-offline` (three offline changes, reload, every 001–003 story offline), `store-sync.test.ts` |
| FR-018 | `sync-queue.test.ts` (latest per item, order), `sync-engine.test.ts` (batches of 100, refused dropped), `f4-offline` (queue survives reload) |
| FR-019 | `sync-status.test.tsx`, `sync-engine.test.ts` (`syncView`), `f4-offline` (count), captures 46, 47, 47b |
| FR-020 | `sync-transport.test.ts` (network / HTTP failures and 10 s timeout are offline), `f4-offline` (paused project, HTTP 540) |
| FR-021 | `sync-engine.test.ts` (read-only: no call), `f4-offline` (read-only storage: no RPC, indicator offline) |
| FR-022 | `supabase/migrations/20261129000000_fft_sync.sql`, SQL `access` (file runs twice without harm, no stale overload) |
| FR-023 | SQL `access` (no direct table access, anon executes exactly the three functions) |
| FR-024 | SQL `access` (bcrypt hash, 8 characters, new code revokes every token) |
| FR-025 | SQL `check-lockout` (5 → 900 s, doubling, 24 h cap, resets, brake at 100, tokens unaffected) |
| FR-026 | SQL `pull-push` (server-time cursor, pull waits for an open push and misses nothing) |
| FR-027 | SQL `pull-push` (clock cap), `sync-fake-scenarios.test.ts` / SQL `scenarios` |
| FR-028 | `.gitignore` (`.env.local`, `*.local`), `scripts/check-bundle.mjs` (no `sb_secret_` / `service_role` in `dist/`, run by CI and `npm run perf`); manual: `git ls-files \| grep -E '(^\|/)docs/\|\.env\.local'` empty (T056) |
| FR-029 | Manual: owner guide `book/src/specs/dev-guide/004-supabase-setup.md` (project, migration, code, keys, GitHub variables, `.env.local`, code change, pause) |
| FR-030 | Manual: constitution v3.0.0 principle I, ADR-0008 in the book |
| FR-031 | `store-v2.test.ts` (v1 read as v2, v3 read-only), `store.test.ts` (unreadable data backed up), `f4-local-only` (v1 document) |
| FR-032 | `npm run e2e`: every 001–003 spec green in the local-only build; `f4-offline` "every 001–003 story works offline" and `f4-sync` on joined devices |
| FR-033 | Unit: `FakeSupabase` through `fake-transport.ts` (`use-sync.test.tsx` stubs `fetch` to reject, `use-sync-storage.test.tsx` replaces the RPC transport); e2e: `mockSupabase` fails the test on any off-origin request; `playwright.config.ts` empties `VITE_SUPABASE_*` |
| SC-001 | `f4-sync` (B shows A's festival after its 30 s timer, installed clock) |
| SC-002 | `sync-engine.test.ts` (two devices on one fake), `f4-offline` (two devices offline, both kept) |
| SC-003 | `f4-offline` (every 001–003 story offline, changes after reload) |
| SC-004 | `f4-code-screen` (0 pull / push, no shared data and no calendar script before the right code), `app.test.tsx`, `check-bundle.mjs` (calendar chunk lazy, T062) |
| SC-005 | `f4-code-screen` (50 festivals shown within 5 s of "Entrer", measured from Node) |
| SC-006 | SQL `check-lockout` (right code refused while locked), `f4-code-screen` (lock message) |
| SC-007 | SQL `access` (old token rejected after `fft_set_code`), `f4-code-changed` (nothing lost) |
| SC-008 | `f4-local-only` (no request off the origin), `f3-offline`, all 001–003 e2e specs green |
| SC-009 | `sync-merge.test.ts` (diff + merge of `bigData()` under 16 ms), `f4-offline` (an unchanged cycle writes nothing), `npm run perf` (local-only build; T055 numbers in the Batch 9 report) |
| SC-010 | `scripts/check-bundle.mjs` (secret-key scan of `dist/`); the group code is never in the repository (set in the SQL editor only) |
| SC-011 | Manual (owner): first real setup from the guide alone; not provable by an automated test |
