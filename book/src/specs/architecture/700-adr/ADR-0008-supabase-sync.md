# ADR-0008 — Supabase Sync with a Shared Group Code

Status: Accepted

## Context

Until feature 003 every browser kept its own calendar in `localStorage` (ADR-0002) and the
constitution forbade any network call. Feature 004 shares one calendar between the devices of the
group of friends (`specs/004-multi-device-sync/design.md`, owner-approved). The owner decided: a
shared group code typed once per device, no account (D17); a local copy plus sync, latest save wins
on conflicting edits (D18); the shared calendar starts empty, existing local data kept only as a
backup (D19); a new dedicated Supabase project on the Free plan (D20); one row per item, approach A
(D21); the group's own code protected by a lockout against guessing (D24). Constitution principle I
was amended to v3.0.0 ("Static Frontend, Browser Storage, One Sync Endpoint") to allow exactly this
one endpoint. Details: `specs/004-multi-device-sync/research.md` R1–R16.

## Decision

- **Approach A, one row per item.** Tables `groups`, `festivals`, `people`, `attendance` and
  `device_tokens`; festival and person domain fields in a `jsonb` payload validated by the client's
  zod schemas; `updated_at`, `deleted_at`, `synced_at` typed, since LWW, tombstones and the cursor
  are evaluated in SQL (R5).
- **Database functions only.** The public key can only call `fft_check`, `fft_pull` and `fft_push`,
  all `security definer set search_path = ''`. RLS is enabled on every table with no policy and
  every table privilege is revoked from `anon` and `authenticated`, so no table is readable or
  writable directly. `fft_set_code` is never granted: the owner runs it from the SQL editor (R16).
- **Device token.** A right code returns 32 random bytes (hex); the server keeps only its
  SHA-256 and revokes every token when the code changes. The device stores the token in `fft:sync`,
  never the code (R3).
- **Lockout on `fft_check` only.** 5 failures in 15 minutes lock a client for 15 minutes, doubling up
  to 24 hours; 100 failures in an hour lock every check for 15 minutes. Token calls are never locked,
  so joined devices keep syncing while a bot hammers the code check (R4).
- **Server-time cursor.** A trigger sets `synced_at = clock_timestamp()`; pushes take an exclusive
  advisory lock and pulls a shared one, so `synced_at` order equals commit order and a pull never
  misses a change. The cursor is an opaque string on the client (R6).
- **Latest save wins per item, final tombstones.** A change is applied only when strictly newer than
  the stored one; a deletion is always accepted, cascades to attendance and can never be undone; save
  times are capped at server time plus 5 minutes; refused changes come back with the stored row (R7).
- **Local copy and queue.** The UI keeps reading `fft:data` (version 4 today, `DATA_VERSION`; `updatedAt` on every
  row since version 2, the version this ADR introduced). The store diffs each saved change against the freshly read document and queues it in
  `fft:sync` (one entry per item, newest wins), inside its single write path; no UI component knows
  about sync (R8–R10).
- **Plain `fetch`.** A small transport POSTs to the three RPCs and maps every failure (network,
  timeout, non-2xx, paused project) to `offline`; no `@supabase/supabase-js` (R1, R2).
- **Configuration.** Sync exists only when `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are set at
  build time; otherwise the app makes no network call. In dev builds only, a
  `window.__FFT_SYNC_CONFIG__` override lets the e2e suite point at a mocked endpoint; Playwright
  blanks the two variables so a developer's `.env.local` never reaches a real project (R13).

## Consequences

- A paused free-plan project, a missing function or a wrong key look like "offline": the app stays
  fully usable and the queue waits.
- Conflicts are decided by device clocks; clock skew between friends' phones is accepted, only a
  clock more than 5 minutes ahead is capped.
- Two friends creating the same festival offline get two festivals; duplicates are removed by hand.
- The fake server in `tests/support/` must follow the SQL rules; a shared scenario table runs against
  both (`npm run test` and `npm run test:sql`) so they cannot drift.
- Possible later hardening: move the tables to a private schema not exposed to the Data API.
