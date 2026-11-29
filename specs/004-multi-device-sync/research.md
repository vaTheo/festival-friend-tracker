# Research: Multi-device sync with a shared group code

Phase 0 decisions for [plan.md](./plan.md). Every point the design leaves to "Claude's call" is
settled here. Format: Decision / Rationale / Alternatives considered. The design
([design.md](./design.md)) is binding; nothing below contradicts it.

## R1. Plain `fetch` to PostgREST RPC, no `@supabase/supabase-js`

- **Decision**: a ~100-line transport (`src/sync/transport.ts`) that POSTs JSON to
  `${VITE_SUPABASE_URL}/rest/v1/rpc/fft_check|fft_pull|fft_push`. Headers: `apikey: <key>`,
  `Content-Type: application/json`; `Authorization: Bearer <key>` is added **only** when the key is
  a legacy JWT (starts with `eyJ`). New publishable keys (`sb_publishable_…`) are not JWTs and the
  gateway rejects them in `Authorization`; with `apikey` alone the request runs as role `anon`.
  Each call has a 10 s `AbortController` timeout (spec clarification).
- **Rationale**: three RPCs, no auth, no realtime, no storage: the client library would add tens of
  KB to the entry chunk for nothing (perf budget, `scripts/check-bundle.mjs`), and a plain `fetch`
  is trivial to mock with `page.route` and with a fake `fetch` in Vitest.
- **Alternatives**: `@supabase/supabase-js` `rpc()` (rejected: bundle size, hidden retries and
  headers, harder to mock); `postgrest-js` alone (rejected: still a dependency for three POSTs).
- **Checked 2026-11-29**: Supabase's API keys guide says to "send publishable and secret keys on
  the `apikey` header, not on `Authorization: Bearer`". A publishable key is not a JWT, and a
  request carrying it with no signed-in user runs as role `anon`
  (<https://supabase.com/docs/guides/api/api-keys>).

## R2. Result mapping: every server answer is a status, never an exception

- **Decision**: the functions return `jsonb` with a `status` field: `fft_check` →
  `ok` (+ `token`) | `wrong` | `locked` (+ `retryAfterS`); `fft_pull` / `fft_push` → `ok` (+ data) |
  `rejected` (token unknown or revoked). The transport maps the HTTP layer to the same union:
  network error, timeout, any non-2xx (5xx, 540 paused project, 404 function missing, 401 bad key)
  → `offline`. Unparsable 200 body → `offline`.
- **Rationale**: one discriminated union (`TransportResult`) for the engine and the code screen;
  failed attempts are recorded by `fft_check` and must not be rolled back by a raised error.
  "Paused project behaves as offline" (design constraint) falls out of the mapping.
- **Alternatives**: raise SQL exceptions (`raise exception using errcode`) and map PostgREST error
  codes (rejected: rolls back the failure counter, more brittle mapping).

## R3. Device token (design D24 note)

- **Decision**: `fft_check` with the right code returns a token: 32 random bytes from
  `extensions.gen_random_bytes(32)`, hex-encoded (64 chars). The server stores only
  `sha256(token)` (`extensions.digest`) in `device_tokens` with `group_id`, `created_at`,
  `last_used_at`. `fft_pull` / `fft_push` take `p_token`. `fft_set_code` deletes every row of
  `device_tokens`. The device stores the token in `fft:sync`, **never the code** (FR-004).
  Tokens do not expire otherwise.
- **Rationale**: bcrypt stays off the 30 s poll; 256-bit random tokens cannot be guessed, so token
  calls need no lockout and a fast hash is enough. Storing the token instead of the code means a
  leaked device leaks a revocable access, not the code.
- **Alternatives**: pass the code to every call (design's first sketch, replaced by its own D24
  note); JWTs signed by the database (rejected: key management for no gain).

## R4. Lockout numbers and client identity (design D24)

- **Decision** (constants at the top of the migration, tunable): per client 5 failures within a
  15-minute window → locked 15 min × 2^(lock_count) capped at 24 h; a success or 24 h without
  failure resets the client row. Global brake: a fixed one-hour window counter; ≥ 100 failures in
  the window → every `fft_check` refused for 15 min. During any lock `fft_check` returns `locked`
  with `retryAfterS` without running bcrypt and without counting a new failure. Client id: first
  non-empty of `cf-connecting-ip`, the first entry of `x-forwarded-for`, `x-real-ip` from
  `current_setting('request.headers', true)::json`, else `'unknown'`.
- **Lockout scope**: `fft_check` only. Token calls (`fft_pull`, `fft_push`) are never locked, so
  joined devices keep syncing while a bot hammers the code check (spec clarification; design: "the
  owner accepts that a bot can also lock friends out for a while", which now only concerns devices
  that need to type the code).
- **Rationale**: matches the design's numbers; a fixed window is simpler than a sliding log and the
  design says "~100 failures in an hour". Not counting failures during a lock stops the doubling from
  running away under a flood.
- **Alternatives**: sliding-window log table (rejected: more rows and cleanup for no user-visible
  gain); lockout on token calls too (rejected: punishes joined friends for a bot's guesses).
- **Checked 2026-11-29**:
  - **Header format.** PostgREST stores the request headers as JSON in the transaction setting
    `request.headers`, with lowercased names: `current_setting('request.headers', true)::json->>'user-agent'`
    (<https://docs.postgrest.org/en/stable/references/transactions.html>).
  - **Which header to trust.** A Supabase community test shows that `x-forwarded-for` keeps a
    client-supplied first entry and appends the real address (`spoofed,68.65.164.215`), while
    `cf-connecting-ip` held the real address (<https://github.com/orgs/supabase/discussions/34647>).
    Supabase's edge is Cloudflare, which overwrites `cf-connecting-ip`, so that header comes
    first. The first `x-forwarded-for` entry stays only as a fallback for other hosts, and it is
    spoofable: on such a host a bot could rotate it to dodge the per-client lock, but not the
    global brake.
  - **Implementation.** `public.fft_client()` in the migration. `tests/sql/check-lockout.test.ts`
    covers the header order.

## R5. Server tables: typed metadata, `jsonb` payload

- **Decision**: `festivals(group_id, id uuid, data jsonb null, updated_at, deleted_at, synced_at)`,
  `people(...same...)`, `attendance(group_id, festival_id uuid, person_id uuid, coming boolean,
  updated_at, deleted_at, synced_at)`, primary keys `(group_id, id)` and
  `(group_id, festival_id, person_id)`. `data` holds the domain fields except `id` and `updatedAt`
  (festival: name, dates, times, camping, musicStyle, volunteering, URLs, notes, createdAt; person:
  name, color); `null` only on a tombstone (CHECK). `octet_length(data::text) <= 32768` (5,000
  notes characters × 4 UTF-8 bytes fits). No foreign key from `attendance` to its parents.
- **Rationale**: the client validates every pulled row with the existing zod schemas
  (`festivalSchema`, the stored person schema), so typed columns would duplicate validation and
  force a migration for every new festival field. The metadata columns the design names stay typed,
  because LWW, tombstones and the cursor are evaluated in SQL. No FK because a batch may carry an
  attendance before its parent reaches the server, and the client already drops orphan pairs.
- **Alternatives**: one column per field with CHECKs mirroring zod (rejected: double source of
  truth, more mapping code); one row with the whole document (approach B, rejected by D21).

## R6. Pull cursor that never misses a change (FR-026)

- **Decision**: a `before insert or update` trigger sets `synced_at = clock_timestamp()` on the
  three tables. `fft_push` takes `pg_advisory_xact_lock(<fft key>)` (exclusive) and `fft_pull`
  takes `pg_advisory_xact_lock_shared(<fft key>)`, so pushes are serialised and no push commits
  while a pull reads. `fft_pull(p_token, p_since)` returns every row with `synced_at > p_since`
  (all rows, tombstones included, when `p_since` is null) and `cursor` = the greatest `synced_at`
  returned, or `p_since` unchanged when nothing is returned. The cursor is an opaque string on the
  client: stored and sent back verbatim, **never parsed into a JS `Date`** (microseconds would be
  lost and rows re-fetched or skipped).
- **Rationale**: server time decides what is fetched (design); serialising pushes makes
  `synced_at` order equal commit order, which removes the classic "lower timestamp commits later"
  hole; the shared lock makes the three table reads of a pull one consistent picture even under
  `read committed`. Volumes are tiny (one group of ~10 friends), so the lock costs nothing.
- **Alternatives**: `now()` (rejected: transaction start time, ties within a push and out-of-order
  commits); a global sequence (same commit-order hole); pagination (rejected: a full pull of 50
  festivals, 10 people and a few hundred attendance rows is well under 100 KB).
- **Implemented cursor format**: the greatest `synced_at` returned, as
  `YYYY-MM-DDTHH:MM:SS.ffffffZ` (UTC, microseconds). It does not depend on the session
  `TimeZone` / `DateStyle`, and it compares exactly with `synced_at`. Clients still treat it as
  opaque.

## R7. Push semantics (LWW, tombstones, cascade, clock cap)

- **Decision**: `fft_push(p_token, p_changes jsonb)` applies changes in array order, at most 200
  per call (the client sends batches of 100). For each change, with `t = least(change.updatedAt,
  now() + interval '5 minutes')`:
  - festival / person, not deleted: no row → insert; row is a tombstone → refuse; stored
    `updated_at >= t` → refuse; else update `data`, `updated_at = t`.
  - festival / person, deleted: always accepted (deletion is final, spec clarification): set
    `deleted_at = now()`, `data = null`, `updated_at = greatest(stored, t)`; insert a tombstone when
    the row is unknown; then set `coming = false, deleted_at = now()` on every attendance row of that
    festival or person (cascade, design "settled after builder check").
  - attendance: its festival or person is a tombstone → refuse; stored `updated_at >= t` → refuse;
    else upsert `coming`, `updated_at = t`.
  Result: `{ status: 'ok', results: [{ key, accepted, current? }] }`, `current` = the stored row
  (same shape as a pulled row) for every refused change. `key` = `festival:<id>`, `person:<id>`,
  `attendance:<festivalId>:<personId>` (same as the client queue key).
- **Rationale**: per-item LWW (D18, D21) with strict "newer than" (design); tombstones cannot be
  undone (design); returning `current` lets the client converge immediately even if its cursor is
  past that row (FR-016); the 5-minute cap stops a far-future clock from winning for ever.
- **Alternatives**: delete obeys LWW too (rejected: a stale edit would revive a deleted festival on
  other devices, an anti-goal of the design); per-field merge (rejected: the design settles per item).

## R8. Client storage: `fft:data` version 2 and the `fft:sync` key

- **Decision**: `DATA_VERSION = 2`. `Person` and `Attendance` gain `updatedAt` (ISO, like
  `Festival.updatedAt`). Version 1 documents are migrated on read with `updatedAt =
  '1970-01-01T00:00:00.000Z'` on every person and attendance row (deterministic, and older than any
  real edit) and written as version 2 on the next save; a document with `version > 2` stays
  read-only. Sync state lives in a separate key `fft:sync` (design), JSON validated by zod, written
  only by `src/storage/store.ts`. Local attendance keeps only "coming" pairs; "not coming" exists
  only in the queue and on the server. Details: [data-model.md](./data-model.md),
  [contracts/storage.md](./contracts/storage.md).
- **Rationale**: the design says v2 "adds the row metadata needed for sync": every synced row now
  carries its LWW time, so a queued change is a plain snapshot of the row. Keeping "not coming"
  pairs out of the document leaves every 001–003 reader (dots, cards, scenes) unchanged.
- **Alternatives**: store `deletedAt` tombstones locally (rejected: the queue already carries
  local deletions and the server keeps tombstones); migrate with `updatedAt = now` (rejected:
  non-deterministic across reads before the first save).

## R9. Queue from diffs, inside the store's single write path

- **Decision**: `createAppStore(storage, now, { sync: true })` (only when configured). In
  `update()`, after `change(fresh.data)` succeeds, the store computes
  `diffChanges(fresh.data, next, stamp)` (pure, `src/sync/diff.ts`), merges it into the fresh
  `fft:sync` queue with `enqueue` (pure, `src/sync/queue.ts`, one entry per key, newest wins), and
  writes `fft:sync` then `fft:data`; if the `fft:data` write fails, the previous `fft:sync` value is
  written back. Store actions stamp `updatedAt` on every person and attendance row they create or
  change (festivals already are). Reloads, cross-tab events and pulled merges never enqueue.
- **Rationale**: design "store actions stay pure; after each saved change the sync layer diffs
  previous vs next; no UI component knows about sync"; `store.ts` stays the only module touching
  `localStorage` (AGENTS.md). Diffing against the freshly read document (not the React state) means
  a change from another tab is never re-sent as ours.
- **Alternatives**: React effect diffing renders (rejected: misses fast successive saves, couples
  UI to sync); queue built inside each action (rejected: 11 actions to keep in step).

## R10. Merge rules (pull and refused pushes)

- **Decision**: `mergePulled(data, pulled, queue)` (pure, `src/sync/merge.ts`): apply people and
  festivals first, then attendance. A pulled row is skipped when the queue holds a change for the
  same key whose `updatedAt` is newer and the pulled row is not a tombstone (the local change will
  win on the server). Tombstone → remove the item and its pairs. Festival / person → validated with
  the stored zod schema (`{ ...data, id, updatedAt }`), replace or insert; invalid → skipped
  (FR-015). Attendance `coming` → add the pair with its `updatedAt`; `coming = false` or tombstone →
  remove the pair. Then the existing `cleanAttendance`. The store's existing identity rule clears
  `fft:me` when its person is gone (FR-013). An empty pull writes nothing (no storage event, no
  re-render, SC-009). `current` rows from refused pushes go through the same function with the queue
  entry already removed, so they always apply.
- **Rationale**: one function for both paths; no clock comparison except against the device's own
  pending changes; idempotent, so re-fetching a row is harmless.
- **Alternatives**: compare `updatedAt` of local rows with pulled rows (rejected: the server already
  decided LWW; only local unsent changes may override it).

## R11. Sync engine: triggers, debounce, single tab, status

- **Decision**: `createSyncEngine({ store, transport, now, timers, locks, target })`
  (`src/sync/engine.ts`, no React). A cycle = push the queue in batches of 100, apply results, then
  pull since the cursor and merge. Triggers: start, `visibilitychange` to visible, `focus`,
  `online`, 2 s after the last local edit (debounced; batch 7: through `store.subscribeEdits`, so
  only the tab that edited arms it), and a 30 s interval while `document.visibilityState === 'visible'`. Only one cycle at a
  time per tab (in-flight flag; a trigger during a cycle schedules one more). Across tabs:
  `navigator.locks.request('fft-sync', { ifAvailable: true }, …)`; when the lock is taken, skip (the
  holder's write reaches this tab through the storage event; with changes waiting in this tab, the
  2 s debounce is armed again, since the holder may have read its queue before them; batch 9: at most 3 such retries in a row, reset by a local edit or an obtained lock); when `navigator.locks` is missing,
  run anyway (LWW makes duplicate pushes harmless). Outcomes persisted in `fft:sync.lastOutcome`:
  `ok` | `offline` | `rejected`. Status shown: `offline` when `lastOutcome = 'offline'` or the
  store is read-only; else `syncing` while the queue is not empty; else `synced`. A background pull
  with an empty queue does not change the status, so the indicator does not flicker every 30 s and
  screen readers are not told about it. No sync while the store is read-only (FR-021).
- **Rationale**: matches the design loop; Web Locks are in every current browser and in Playwright's
  Chromium; showing "syncing" for a non-empty online queue avoids a misleading "synced" during the
  2 s debounce, while quiet background pulls keep the header still.
- **Alternatives**: lease in `localStorage` (rejected: clock-based expiry, more code); exponential
  backoff (rejected: the 30 s interval already bounds the load; free-plan volumes are tiny).

## R12. Join, rejoin and code-rejected flows

- **Decision**: `fft:sync` has `joined` (ever joined on this device), `token`, `notice`.
  - Code screen shown when configured and `token === null`; `notice = 'code-changed'` adds the
    "code changed" message.
  - First join (`joined === false`) after `ok`: back up `fft:data` to `fft:data:backup-<ISO>` when it
    holds ≥ 1 festival or person, replace the document with an empty v2 document, clear the queue and
    the cursor, store the token, set `joined = true`, then run a cycle (full pull). Nothing local is
    sent (D19, FR-005).
  - Server answers `rejected` to pull or push: `token = null`, `notice = 'code-changed'`,
    `lastOutcome = 'rejected'`; document, queue and cursor kept (FR-006).
  - Rejoin (`joined === true`) after `ok`: back up `fft:data` (same rule) before the first pull,
    store the token, clear `notice`, run a cycle (push the kept queue, then pull from the kept
    cursor: same group, same calendar, design "settled after the builder check").
  - Code answers map to `submitCode` results `empty` (no call), `wrong`, `offline`,
    `locked` (minutes = `ceil(retryAfterS / 60)`, at least 1) and, added in Batch 5, `storage`
    when the token cannot be stored (read-only store: no call; or a failed write).
  - Unreadable `fft:sync`: raw value kept under `fft:sync:backup-<ISO>`, state reset to defaults
    (`joined = false`); the first-join path then backs up `fft:data` too, so nothing is lost.
- **Rationale**: exactly the design's "Code rejected or changed" rules; `joined` is what tells
  "first join" (replace) from "rejoin" (keep).
- **Alternatives**: store the code to retry silently (rejected: FR-004, and a changed code needs the
  friend anyway).

## R13. Configuration and the dev-only test override

- **Decision**: `readSyncConfig(env, override, isDev)` (pure, `src/sync/config.ts`) returns
  `{ url, key }` when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are non-empty, else `null`
  (local-only, FR-007). In dev builds only (`import.meta.env.DEV`), a
  `window.__FFT_SYNC_CONFIG__ = { url, key }` set by a Playwright init script takes precedence; the
  production bundle ignores it (the branch is removed with `import.meta.env.DEV`, unit-tested
  through `isDev = false`). Playwright's dev `webServer` sets `VITE_SUPABASE_URL=''` and
  `VITE_SUPABASE_KEY=''` (process env wins over `.env.local` in Vite), so a developer's
  `.env.local` can never point the e2e suite at a real project.
- **Rationale**: one dev server and the two existing projects keep running every spec, including
  the new sync screenshots in `tests/e2e/screenshots.spec.ts`; specs that do not opt in stay
  local-only, so 001–003 e2e are untouched (SC-008).
- **Alternatives**: a second dev server on another port with fake env plus `sync-desktop` /
  `sync-phone` projects (rejected: doubles infrastructure and the screenshot loop would be split
  across two specs); a runtime config file fetched at start (rejected: an extra network request in
  local-only builds).

## R14. Tests without the real network

- **Decision**:
  - `tests/support/fake-supabase.ts`: a pure TypeScript fake of the three functions with the same
    rules as the SQL (LWW, tombstones, cascade, clock cap, lockout, token revocation, cursor as an
    increasing counter string), plus switches `offline`, `lockFor(seconds)`, `changeCode(code)` and a
    call log. Shared by unit tests (a fake `fetch` / fake transport over it) and e2e.
  - `tests/e2e/supabase-mock.ts`: `mockSupabase(target: Page | BrowserContext, fake)` routes
    `https://fft-e2e.supabase.test/rest/v1/rpc/*` to the fake, `route.abort('internetdisconnected')`
    when `fake.offline`; `enableSync(page)` adds the `__FFT_SYNC_CONFIG__` init script. Two devices =
    two `browser.newContext()` sharing one fake. The 30 s interval is driven with
    `seed(page, { clock: 'install' })` + `page.clock.runFor`; network return is
    `page.evaluate(() => dispatchEvent(new Event('online')))`. Every f4 spec also fails on any
    request to another non-origin host (guard in `mockSupabase`).
  - SQL integration tests (R15) prove the real functions; a shared scenario table
    (`tests/support/sync-scenarios.ts`) is run against both the fake (Vitest) and the SQL
    (`npm run test:sql`) so the fake cannot drift from the migration.
- **Rationale**: constitution III (tests first, deterministic, no sleeps), design constraint "tests
  never call the real Supabase".
- **Alternatives**: `context.setOffline(true)` (kept out: route handlers and offline emulation
  interact inconsistently across Playwright versions; an explicit switch is deterministic).

## R15. SQL integration tests on a throwaway Postgres 17

- **Decision**: `npm run test:sql` = `vitest run --config vitest.sql.config.ts` over
  `tests/sql/**/*.test.ts`, node environment, files run one after another. Global setup
  (`tests/sql/global-setup.ts`): remove a stale container named `fft-sql-test` (that name only),
  `docker run -d --rm --name fft-sql-test -p 127.0.0.1:54329:5432 -e POSTGRES_PASSWORD=fft
  postgres:17`, wait for `pg_isready` inside it (bounded attempts), create roles `anon` and
  `authenticated` (`nologin`, as on Supabase); teardown `docker stop fft-sql-test`. Each test file
  creates its own database, runs `tests/sql/bootstrap.sql` (`create schema extensions`) then every
  file of `supabase/migrations/` in name order, and drops the database at the end. Calls as the
  public role use `set role anon` and `set_config('request.headers', '{"x-forwarded-for": "…"}',
  false)`; time-based lock expiry is tested by moving the stored lock times back as superuser.
  Client: `pg` (+ `@types/pg`) dev dependencies. Never port 5432, never the `armtek-postgres`
  container.
- **Rationale**: the closest local stand-in for Supabase's Postgres 17 with nothing installed on
  the laptop; one container per run keeps it fast; per-file databases keep tests independent.
- **Alternatives**: pgTAP (rejected: not in the stock image); Supabase CLI local stack (rejected:
  heavy, many containers, needs login for some commands); testcontainers (rejected: extra dependency
  for one container).

## R16. Migration shape for Supabase

- **Decision**: one file `supabase/migrations/20261129000000_fft_sync.sql`, idempotent where cheap
  (`create schema if not exists extensions; create extension if not exists pgcrypto with schema
  extensions;`), every function `security definer set search_path = ''` with fully qualified names
  (`public.festivals`, `extensions.crypt`), RLS enabled on every table with no policy,
  `revoke all on <tables> from anon, authenticated, public`, `revoke execute on all fft functions
  from public, anon, authenticated`, then `grant execute on function fft_check, fft_pull, fft_push to
  anon`. `fft_set_code` is never granted (run from the SQL editor as `postgres`). bcrypt via
  `extensions.crypt(code, extensions.gen_salt('bf', 10))`.
- **Rationale**: Supabase installs pgcrypto in `extensions` and grants default privileges on new
  public functions and tables to `anon`, so explicit revokes are required; empty `search_path` is
  Supabase's own linter rule for security definer functions. The same file runs unchanged on the
  stock Postgres 17 of R15 after the bootstrap.
- **Alternatives**: tables in a private schema not exposed to the Data API (stronger, but the design
  fixes "RLS enabled with no policies"; kept as a possible later hardening in ADR-0008).
- **Checked 2026-11-29**:
  - **Default execute grant.** Supabase's troubleshooting guide: "All functions access is PUBLIC
    by default", so revoke from `public` and then from `anon`
    (<https://supabase.com/docs/guides/troubleshooting/how-can-i-revoke-execution-of-a-postgresql-function-2GYb0A>).
    Supabase's default privileges also grant `anon`, `authenticated` and `service_role` on
    functions created in `public`, so revoking from `public` alone is not enough.
  - **Tables no longer exposed by default.** Since 2026-10-30, existing projects stop granting
    table privileges to the API roles by default
    (<https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically>).
    The changelog is unclear about function `EXECUTE`. The migration therefore revokes
    explicitly, from `public, anon, authenticated`, on every table and every `fft_*` function,
    then grants only `fft_check`, `fft_pull` and `fft_push` to `anon`.
  - **Test fidelity.** `tests/sql/bootstrap.sql` reproduces the old, permissive default
    privileges, so a missing revoke fails `access.test.ts`.
  - **`where true`.** This is a precaution and has not been checked against a source. Supabase is
    known to load `pg-safeupdate` for API sessions, and that extension rejects an `update` or
    `delete` without a `where` clause. `fft_set_code` therefore writes `where true` on its two
    unqualified statements; this costs nothing.

## R17. Status indicator, code screen and screenshots

- **Decision**: `SyncStatus` sits in the header right after the identity picker (batch 7: first
  planned before "Personnes", which did not fit the phone's button row; the offline sentence takes
  its own line under the buttons on a phone): lucide `CloudCheck` (synced),
  `RefreshCw` (syncing, `motion-safe:animate-spin`), `CloudOff` + text (offline). Code screen: full
  page on the dusk header background of feature 003 with the title "Festivals entre amis" in
  Shrikhand, a sand card with the field, the eye toggle (`Eye` / `EyeOff`, `aria-pressed`, names
  "Afficher le code" / "Masquer le code") and the tangerine "Entrer". Tokens only (constitution V).
  New captures `40`–`47` in `tests/e2e/screenshots.spec.ts` at 1280×800 (+1920×1080 copy) and
  375×812 ([contracts/ui.md](./contracts/ui.md)).
- **Rationale**: discreet in sync, explicit when it matters (design "small discreet indicator");
  reuses the existing shell look so the code screen feels like the same app.
- **Alternatives**: a toast on each sync (rejected: noisy every 30 s); a banner when offline
  (rejected: takes calendar height on phone).

## R18. Performance (SC-009)

- **Decision**: no change to `npm run perf` (local-only build). SC-009 is covered by (a) a Vitest
  benchmark-style test: `diffChanges` + `mergePulled` on `bigData()` (50 festivals, 10 people)
  under 16 ms median of 20 runs in jsdom; (b) an e2e check that an empty pull writes nothing to
  `fft:data` and does not re-render the calendar (no storage event); (c) the owner's manual check on
  the deployed build (quickstart). `scripts/check-bundle.mjs` also fails when `dist/` contains
  `sb_secret_` or `service_role` (SC-010).
- **Rationale**: a sync cycle every 30 s only touches the DOM when data changed; measuring a
  configured production build would need a second build and preview server for one number.
- **Alternatives**: a `perf:sync` script with a second build (rejected for now: cost; can be added if
  the owner sees jank).

## R19. CI and secrets

- **Decision**: in `.github/workflows/ci.yml`, the deploy job's build step gets
  `env: { VITE_SUPABASE_URL: ${{ vars.VITE_SUPABASE_URL }}, VITE_SUPABASE_KEY: ${{ vars.VITE_SUPABASE_KEY }} }`
  (repository **variables**, not secrets: both values are public by nature, design). The check job
  adds `npm run test:sql` (Docker is available on `ubuntu-latest`). `.gitignore` gains `.env.local`
  and `*.local`; `.env.example` lists the two names with empty values. Until the owner sets the
  variables, the deployed site stays local-only (FR-007).
- **Rationale**: design owner step 4; the group code never enters CI.
- **Alternatives**: GitHub secrets (rejected: values are public; variables are visible to the owner
  for checking).
