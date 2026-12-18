# Multi-device Sync

Feature 004 keeps the calendar of a group of friends the same on all their devices. Each device
keeps its own copy in `localStorage` and works offline. When the build is configured, it exchanges
changes with the group's Supabase project, and the latest save of each item wins. This page shows
the whole picture. The details are in [Sync Server](060-sync-server.md) (SQL migration, lockout,
device token) and [Sync Client](065-sync-client.md) (diff, queue, merge, engine, code screen). The
decision is [ADR-0008](700-adr/ADR-0008-supabase-sync.md), and the owner's setup is
[Mettre en place la synchronisation](../dev-guide/004-supabase-setup.md).

Contracts: `specs/004-multi-device-sync/contracts/supabase-api.md` (server functions),
`contracts/storage.md` (`fft:data`, `fft:sync`, store API; written when `fft:data` was at version 2, now 4) and `contracts/ui.md` (code screen,
indicator), all applied to the 001 contracts. Data model: `specs/004-multi-device-sync/data-model.md`.

## Two builds

- **Local-only** (no `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY`): no engine, no `fft:sync`, no network
  call at all. The app is exactly the 001–003 app (FR-007, constitution I).
- **Configured**: the publishable key and the project URL are built in. The only network calls go
  to the three database functions of that project. The group code and any secret key never enter
  the repository or the bundle (`scripts/check-bundle.mjs` checks `dist/`).

## Layers

```text
React       src/App.tsx ── useSync ── CodeScreen | CalendarApp chunk, fetched after the gate (header SyncStatus + calendar)
              │  (reads the store with useSyncExternalStore; no sync rule here)
Engine      src/sync/engine.ts   triggers, one cycle per tab, one syncing tab (navigator.locks)
              │  pure helpers: diff.ts, queue.ts, merge.ts, join.ts, schema.ts, config.ts
Store       src/storage/store.ts the only localStorage module: fft:data v4, fft:me, fft:sync,
              │  queues each save's diff, applies sync results with applySync
Transport   src/sync/transport.ts  plain fetch: POST /rest/v1/rpc/fft_check | fft_pull | fft_push
              │
Server      supabase/migrations/20261129000000_fft_sync.sql
            private tables (RLS, no policy), three security definer functions for anon
```

## Data flow: push, then pull, then merge

```text
local edit ─► store.update ─► diffChanges(prev, next, now) ─► queue in fft:sync (written first)
                                                              └► fft:data written
                    2 s later, or focus / visible / online / every 30 s while visible
cycle:  queue snapshot ─► fft_push in batches of 100
           accepted  ─► leaves the queue
           refused   ─► leaves the queue; the server's row (`current`) is merged at once (FR-016)
        fft_pull(token, cursor) ─► rows changed since the cursor (tombstones included)
           mergePulled(data, rows, queue): per item, the newer updatedAt wins;
           a waiting local change of the same item is kept; tombstones are final
        applySync ─► fft:data (only if changed) + fft:sync (cursor, outcome)
                 ─► other tabs reload through the storage event
```

- The cursor is the server's time of the last row returned, sent back verbatim. Advisory locks make
  a pull wait for pushes in progress, so no change is skipped (FR-026).
- Clocks: a device's `updatedAt` more than 5 minutes ahead of the server is capped to server time
  plus 5 minutes. A smaller clock skew is accepted (see [Limits](800-limits-roadmap.md)).
- A person's data carries their outfit (feature 007): `{ name, color, outfit? }`. The latest save wins on the whole person, as for name and colour, and the server needs no change.
- Deletions are tombstones. A deleted festival or person also ends its attendance rows, and an edit
  made later offline does not bring it back.

## States of a device

From `data-model.md` "State transitions of a device":

```text
(not configured) ── local-only, as before ──────────────────────────────

configured:
  [never joined] --right code--> backup* + empty doc + token --> [joined, syncing]
  [joined] --cycle ok--> [synced] --edit--> [syncing] --server unreachable--> [offline]
  [offline] --online / focus / 30 s / reopen--> [syncing]
  [joined] --server refuses token--> [code screen "code changé"] (doc + queue kept)
  [code screen "code changé"] --right code--> backup* + token --> [syncing] (queue pushed)
  * backup only when the document holds at least one festival or person
```

The header indicator shows `synced`, `syncing` (changes waiting) or `offline` ("Hors ligne · N
modifications en attente"). A background pull with nothing to send never changes it.

## Security in one paragraph

The browser holds only the publishable key and, after the right code, a random device token whose
SHA-256 is stored on the server. `fft_check` turns the code into a token and is the only function
with a lockout (5 wrong codes per client lock it 15 minutes, doubling up to 24 h). A device that
holds a token keeps syncing during a lockout. The owner sets or changes the code with `fft_set_code`
in the Supabase SQL editor; changing it revokes every token, and each device shows the code screen
again with its data and waiting changes kept.

## Tests map

| What | Where |
|---|---|
| SQL migration: access, lockout, pull and push, re-run of the file | `tests/sql/*.test.ts` (`npm run test:sql`, container `fft-sql-test` on 54329) |
| Fake server equals the SQL | `tests/support/sync-scenarios.ts`, run by `tests/sql/scenarios.test.ts` and `tests/unit/sync-fake-scenarios.test.ts` |
| `fft:data` (version 4 today) and `fft:sync` in the store | `tests/unit/store-v2.test.ts`, `tests/unit/store-sync.test.ts` |
| Diff, queue, merge, config, transport | `tests/unit/sync-diff.test.ts`, `sync-queue`, `sync-merge`, `sync-config`, `sync-transport` |
| Engine: cycle, triggers, lock, two devices | `tests/unit/sync-engine.test.ts` |
| Join, rejoin, refusal | `tests/unit/sync-join.test.ts` |
| Code screen, indicator, `useSync` | `tests/unit/code-screen.test.tsx`, `sync-status.test.tsx`, `use-sync.test.tsx`, `use-sync-storage.test.tsx`, `app.test.tsx` |
| Browser, desktop and phone | `tests/e2e/f4-code-screen`, `f4-sync`, `f4-offline`, `f4-code-changed`, `f4-local-only` (`.spec.ts`), over `tests/e2e/supabase-mock.ts` |
| Captures 40–47b | `tests/e2e/screenshots.spec.ts` ([Tests et captures](../dev-guide/003-testing.md)) |

No test calls a real Supabase project: unit tests use `FakeSupabase` through
`tests/support/fake-transport.ts`, and e2e tests answer every request with `page.route`.
