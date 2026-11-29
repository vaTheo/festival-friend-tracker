# Sync Server (Supabase)

Feature 004 shares one calendar between a group's devices through a Supabase project. The server
side is one SQL migration, `supabase/migrations/20261129000000_fft_sync.sql`. This page describes
what it does today. The contract is `specs/004-multi-device-sync/contracts/supabase-api.md`, the
decisions are research R3–R7 and R16, and the choice of Supabase is
[ADR-0008](700-adr/ADR-0008-supabase-sync.md).

## Shape

- The browser makes three PostgREST calls, `POST /rest/v1/rpc/fft_check | fft_pull | fft_push`,
  with only the publishable key in the `apikey` header. Supabase runs those calls as role `anon`.
- Every table is private: RLS is on with no policy, and `anon` / `authenticated` get no privilege
  on any table. Data is reached only through the three `security definer` functions, which have
  `search_path = ''` and use fully qualified names (`public.*`, `extensions.*`).
- `anon` can execute only `fft_check`, `fft_pull` and `fft_push`. Every other function
  (`fft_set_code`, the helpers and the constants) is revoked from `public`, `anon` and
  `authenticated`.

## Tables

| Table | Role |
|---|---|
| `groups` | The single group: bcrypt `code_hash` (cost 10), `code_changed_at`. A unique index on `(true)` keeps it to one row. |
| `festivals`, `people` | `(group_id, id)`, `data jsonb` (domain fields except `id` / `updatedAt`, ≤ 32 KB), `updated_at` (LWW time), `deleted_at` (tombstone, `data` null), `synced_at`. |
| `attendance` | `(group_id, festival_id, person_id)`, `coming`, the same three times. No FK to the parents. |
| `device_tokens` | `sha256(token)` → group, `last_used_at`. |
| `check_failures` | Per-client lockout state. |
| `check_brake` | Global brake, one row. |

A `before insert or update` trigger sets `synced_at = clock_timestamp()`.

## Functions

- **`fft_set_code(code)`**, owner only, run from the SQL editor. It trims the code, requires at
  least 8 characters, upserts the bcrypt hash and deletes every device token, so every device
  must type the new code.
- **`fft_check(code)`** returns `ok` + token, `wrong`, or `locked` + `retryAfterS`. A right code
  returns 32 random bytes as hex; only their sha256 is stored. The device keeps the token, never
  the code.
- **`fft_pull(token, since)`** returns every row with `synced_at > since` (everything when `since`
  is null), tombstones included, ordered by `synced_at`. The `cursor` is the greatest `synced_at`
  returned, as UTC ISO with microseconds, or `since` unchanged when nothing comes back. Clients
  treat it as opaque.
- **`fft_push(token, changes)`** takes at most 200 changes, applied in order, and returns one
  result per change.
  - Latest save wins per item: a change is accepted only when strictly newer than the stored row.
  - A deletion is always accepted and is final. It cascades `coming = false` to the item's
    attendance.
  - An edit of a tombstone, or attendance on a deleted parent, is refused.
  - `updatedAt` is capped at `now() + 5 min`.
  - A refused change on an existing row returns that row as `current`. A malformed change is
    refused with no `current`.
- An unknown or revoked token makes `fft_pull` and `fft_push` answer `rejected`.

## Cursor safety

`fft_push` holds an exclusive transaction advisory lock and `fft_pull` holds a shared one. Pushes
are therefore serialised, and no push can commit while a pull is reading. As a result,
`synced_at` order is commit order, and a pull's cursor never jumps past a row that commits later.
The SQL test "a pull during an open push waits and never skips its rows" proves this.

## Lockout

The lockout guards `fft_check` only. Devices that already hold a token keep syncing during a
lock.

- **Client id.** The function reads the PostgREST `request.headers` setting and takes the first
  non-empty value of: `cf-connecting-ip` (set by Supabase's Cloudflare edge), the first entry of
  `x-forwarded-for`, `x-real-ip`, else `'unknown'`.
- **Per client.** 5 failures within 15 minutes lock that client for 15 min × 2^(earlier locks),
  capped at 24 h. A right code, or 24 h without a failure, resets the client.
- **Global brake.** 100 failures in a fixed one-hour window lock every check for 15 minutes.
- **During any lock**, `fft_check` answers `locked` without running bcrypt and without counting the
  attempt, so a flood cannot extend the lock.
- **One guess at a time per client.** `fft_check` takes a transaction advisory lock keyed on the
  client id (two-int key, apart from the push/pull lock) before reading any state. A guess sent while
  the locking 5th failure is still running waits for it and sees the lock, so parallel requests
  cannot buy extra guesses.
- **Pruning.** Each recorded failure first deletes the rows with no failure for 24 h and no running
  lock (`for update skip locked`, never waiting on another client), so `check_failures` holds about
  one day of clients.

All the numbers live in `public.fft_limits()` at the top of the migration. They are mirrored in
`LIMITS` of `tests/support/fake-supabase.ts`.

## Tests

- **`npm run test:sql`** runs `tests/sql/*.test.ts` on a throwaway `postgres:17` container
  (`fft-sql-test`, `127.0.0.1:54329`). `tests/sql/bootstrap.sql` reproduces Supabase's
  `extensions` schema and its default grants to `anon` / `authenticated`, so a missing revoke
  fails a test. Running the migration file a second time keeps the code and the tokens, and still
  leaves `anon` exactly three executable functions: a helper whose signature changed
  (`fft_locked(timestamptz)` before batch 8) is dropped by its old signature first.
- **`FakeSupabase`** (`tests/support/fake-supabase.ts`) is an in-memory copy of the three
  functions, with an injectable clock and the test switches `offline`, `paused`, `lockFor`, `changeCode`,
  `issueToken`, `ageFailures`, `failureClients` and `calls`. Unit and e2e tests use it in place of the network.
- **Shared scenarios.** The table in `tests/support/sync-scenarios.ts` runs against both the SQL
  (`tests/sql/scenarios.test.ts`) and the fake (`tests/unit/sync-fake-scenarios.test.ts`), so the
  fake cannot drift from the migration.
