# Contract: Supabase database (SQL tables, functions, HTTP calls)

Implemented by `supabase/migrations/20261129000000_fft_sync.sql`, proven by `tests/sql/*.test.ts`
(`npm run test:sql`, research R15) and mirrored by `tests/support/fake-supabase.ts` (research R14).
Decisions: research R2–R7, R16. A change to this contract updates all three in the same change set.

## Prerequisites (in the migration)

```sql
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
```

Every function: `language plpgsql security definer set search_path = ''`, fully qualified names.

## Tables

| Table | Columns (type, constraint) |
|---|---|
| `public.groups` | `id uuid pk default gen_random_uuid()`, `code_hash text not null`, `created_at timestamptz not null default now()`, `code_changed_at timestamptz not null default now()`; at most one row (unique index on `(true)`) |
| `public.festivals` | `group_id uuid not null references groups on delete cascade`, `id uuid not null`, `data jsonb null`, `updated_at timestamptz not null`, `deleted_at timestamptz null`, `synced_at timestamptz not null`, pk `(group_id, id)`, check `(deleted_at is null) = (data is not null)`, check `data is null or (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32768)`, index `(group_id, synced_at)` |
| `public.people` | same columns and checks as `festivals` |
| `public.attendance` | `group_id uuid not null references groups on delete cascade`, `festival_id uuid not null`, `person_id uuid not null`, `coming boolean not null`, `updated_at`, `deleted_at`, `synced_at` as above, pk `(group_id, festival_id, person_id)`, index `(group_id, synced_at)`; no FK to festivals / people |
| `public.device_tokens` | `token_hash bytea pk`, `group_id uuid not null references groups on delete cascade`, `created_at timestamptz not null default now()`, `last_used_at timestamptz null` |
| `public.check_failures` | `client text pk`, `failures int not null`, `window_started_at timestamptz not null`, `lock_count int not null default 0`, `locked_until timestamptz null`, `last_failure_at timestamptz not null` |
| `public.check_brake` | `id int pk check (id = 1)`, `window_started_at timestamptz not null`, `failures int not null`, `locked_until timestamptz null` |

- Trigger `fft_touch_synced_at` (`before insert or update`) on `festivals`, `people`, `attendance`:
  `new.synced_at := clock_timestamp()`.
- Every table: `alter table … enable row level security;` no policy;
  `revoke all on table … from public, anon, authenticated;`.

## Constants (top of the migration, tunable)

The constants are returned by `public.fft_limits()`, an immutable SQL function at the top of the
migration that is revoked from the API roles. `LIMITS` in `tests/support/fake-supabase.ts`
mirrors them.

| Name | Value |
|---|---|
| per-client failures before lock | 5 |
| per-client failure window | 15 minutes |
| first lock | 15 minutes, doubled per `lock_count`, cap 24 hours |
| per-client reset | success, or 24 hours since `last_failure_at` |
| global brake | 100 failures in a fixed 1-hour window → all checks locked 15 minutes |
| minimum code length | 8 characters |
| bcrypt cost | `gen_salt('bf', 10)` |
| future save-time cap | `now() + interval '5 minutes'` |
| max changes per push | 200 |

## Functions

### `public.fft_set_code(p_code text) returns void` — owner only

- `length(btrim(p_code)) < 8` → `raise exception 'fft: code must be at least 8 characters'`.
- Upsert the single `groups` row with `code_hash = extensions.crypt(btrim(p_code), extensions.gen_salt('bf', 10))`,
  `code_changed_at = now()`.
- `delete from public.device_tokens;` (every device must type the new code, FR-024).
- Not granted to anyone: `revoke execute … from public, anon, authenticated`. Run from the
  Supabase SQL editor (role `postgres`): `select fft_set_code('…');`.

### `public.fft_check(p_code text) returns jsonb` — granted to `anon`

1. Client id = first non-empty of `cf-connecting-ip`, first entry of `x-forwarded-for`,
   `x-real-ip` in `current_setting('request.headers', true)::json`, else `'unknown'`.
   Then `pg_advisory_xact_lock(hashtext('fft_check'), hashtext(<client>))`: one client's checks run
   one at a time, so a guess sent before the locking failure commits still sees the lock; `now`
   below is `clock_timestamp()` read after that wait.
2. Global brake row `locked_until > now()` or client row `locked_until > now()` →
   `{ "status": "locked", "retryAfterS": <ceil seconds to the later lock end> }`; nothing counted,
   no bcrypt.
3. No group row, or `code_hash <> extensions.crypt(btrim(p_code), code_hash)` → first delete every
   `check_failures` row with `last_failure_at` older than 24 h and no running lock (`for update skip
   locked`, so the table holds one day at most), then record a failure (reset the client row when its window is older than 15 min or `last_failure_at` older than 24 h;
   `failures + 1`; at 5: `lock_count + 1`, `locked_until = now() + least(15 min × 2^(lock_count−1), 24 h)`,
   `failures = 0`; global window reset when older than 1 h; global `failures + 1`; at 100:
   `locked_until = now() + 15 min`, `failures = 0`, window restarted) → `{ "status": "wrong" }`, or
   `locked` with the later `retryAfterS` when this failure just locked the client or the brake.
4. Right code → delete the client's `check_failures` row; insert a token: `t = encode(extensions.gen_random_bytes(32), 'hex')`,
   store `extensions.digest(t, 'sha256')` → `{ "status": "ok", "token": "<t>" }`.

### `public.fft_pull(p_token text, p_since text) returns jsonb` — granted to `anon`

1. `perform pg_advisory_xact_lock_shared(<fft key>)`.
2. Token hash unknown → `{ "status": "rejected" }`. Else update `last_used_at`.
3. `since := p_since::timestamptz` (null → all rows, tombstones included).
4. Return
   ```json
   {
     "status": "ok",
     "cursor": "<greatest synced_at returned as YYYY-MM-DDTHH:MM:SS.ffffffZ (UTC, microseconds); p_since when nothing returned>",
     "festivals":  [{ "id": "…", "updatedAt": "…", "deleted": false, "data": { … } }],
     "people":     [{ "id": "…", "updatedAt": "…", "deleted": true,  "data": null }],
     "attendance": [{ "festivalId": "…", "personId": "…", "updatedAt": "…", "coming": true, "deleted": false }]
   }
   ```
   rows with `synced_at > since`, ordered by `synced_at`. `updatedAt` is ISO 8601 UTC with
   milliseconds (`to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`).

### `public.fft_push(p_token text, p_changes jsonb) returns jsonb` — granted to `anon`

1. `perform pg_advisory_xact_lock(<fft key>)`.
2. Token hash unknown → `{ "status": "rejected" }`.
3. `jsonb_typeof(p_changes) <> 'array'` or more than 200 items → `raise exception` (HTTP 400; the
   client never sends more than 100).
4. For each change in order (shapes: [data-model.md](../data-model.md) "Change"), with
   `t := least(change.updatedAt::timestamptz, now() + interval '5 minutes')`:
   - festival / person, `deleted: false`: no row → insert (`updated_at = t`); tombstone → refuse;
     stored `updated_at >= t` → refuse; else update `data`, `updated_at = t`.
   - festival / person, `deleted: true`: accept always; row → `deleted_at = coalesce(deleted_at, now())`,
     `data = null`, `updated_at = greatest(updated_at, t)`; no row → insert a tombstone; then every
     `attendance` row with that `festival_id` (or `person_id`) → `coming = false`,
     `deleted_at = coalesce(deleted_at, now())` (rows already `coming = false` and deleted are left
     alone, so a repeated delete does not re-send them).
   - attendance: festival or person row is a tombstone → refuse (with `current` only when the
     attendance row exists); stored `updated_at >= t` → refuse; else upsert `coming`,
     `updated_at = t`, `deleted_at = null`.
   - malformed change → refuse with no `current`. Malformed means: not an object, unknown `kind`,
     missing id or bad uuid, `deleted` / `coming` not a boolean, `data` not an object or over
     32 KB, or `updatedAt` not an ISO date-time. The time must start `YYYY-MM-DDTHH:MM`, so
     `now`, `infinity` and the like are refused. The key is built from the raw fields, or the
     change's own `key` when the kind is unknown.
5. Return `{ "status": "ok", "results": [{ "key": "festival:<id>", "accepted": true }, { "key": "attendance:<f>:<p>", "accepted": false, "current": { …pulled-row shape… } }] }`,
   one result per change, same order; `current` present for every refusal of an existing row.

## Grants (end of the migration)

The migration also defines owner-only helpers: `fft_limits`, `fft_touch_synced_at`, `fft_iso`,
`fft_cursor`, `fft_item_json`, `fft_attendance_json`, `fft_locked`, `fft_client`,
`fft_token_group`, `fft_parse_time`, `fft_apply`, `fft_apply_item` and `fft_apply_attendance`.
Every one is revoked from `public, anon, authenticated` in the same statement as the four below.
The SQL test checks that `anon` can execute exactly three functions, also after the file is run
a second time on a database migrated by an earlier version of it: a helper whose signature changed
is dropped by its old signature first (`drop function if exists public.fft_locked(timestamptz)`),
so no stale overload stays outside the revoke list.

```sql
revoke execute on function public.fft_set_code(text), public.fft_check(text),
  public.fft_pull(text, text), public.fft_push(text, jsonb) from public, anon, authenticated;
grant execute on function public.fft_check(text), public.fft_pull(text, text),
  public.fft_push(text, jsonb) to anon;
```

## HTTP (PostgREST) as used by the client

| Call | Request | Success body |
|---|---|---|
| check | `POST {url}/rest/v1/rpc/fft_check` `{"p_code": "…"}` | `fft_check` jsonb |
| pull | `POST {url}/rest/v1/rpc/fft_pull` `{"p_token": "…", "p_since": "…" \| null}` | `fft_pull` jsonb |
| push | `POST {url}/rest/v1/rpc/fft_push` `{"p_token": "…", "p_changes": [ … ]}` | `fft_push` jsonb |

Headers: `apikey: <VITE_SUPABASE_KEY>`, `Content-Type: application/json`; `Authorization: Bearer <key>`
only for a legacy JWT key (`eyJ…`). Timeout 10 s. Network error, timeout, non-2xx or unparsable
body → client outcome `offline` (research R2).

## SQL test obligations (`tests/sql/`)

- Direct `select` / `insert` / `update` / `delete` on every table as `anon` fails (permission).
- `anon` cannot execute `fft_set_code`; can execute the three others.
- `fft_set_code` refuses 7 characters, accepts 8; the stored hash is not the code; a second call
  revokes every token.
- `fft_check`: right → `ok` + 64-hex token, token works for pull; wrong → `wrong`; spaces around the
  code ignored.
- Lockout: 5 wrong from client A → `locked` (≈ 900 s) even with the right code; client B unaffected;
  lock moved into the past → right code `ok`; second lock ≈ 1800 s; 100 wrong from many clients →
  every client `locked`; tokens keep pulling and pushing during both locks; a right code sent while
  the 5th failure is still uncommitted waits and is `locked`; 10 simultaneous wrong codes from one
  client count 5 failures and one lock; rows older than 24 h (not locked) are pruned by the next failure.
- Pull: `null` since → everything; cursor round-trip returns only newer rows; empty pull keeps the
  cursor; a push after a pull is returned by the next pull.
- Push: insert, newer update accepted, equal or older refused with `current`; delete tombstones and
  cascades attendance; edit after delete refused with the tombstone as `current`; attendance on a
  deleted parent refused; far-future `updatedAt` stored as at most `now() + 5 min`; 201 changes
  raise; revoked token → `rejected`.
- The shared scenarios of `tests/support/sync-scenarios.ts` give the same results as
  `tests/support/fake-supabase.ts`.
