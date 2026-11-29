# Sync Client

Feature 004 keeps a group's devices on one calendar. This page covers the browser side as it
exists today: the pure modules under `src/sync/` and the store's `fft:sync` key. The server is
described in [Sync Server](060-sync-server.md), and the choice of Supabase in
[ADR-0008](700-adr/ADR-0008-supabase-sync.md). Contracts: `specs/004-multi-device-sync/data-model.md`
("Sync state", "Diff rules", "Merge rules") and `contracts/storage.md` ("Key fft:sync",
"Store API additions"). Decisions: research R1, R2, R9, R10 and R13.

Still to come (later batches): the sync engine (cycle, triggers, single tab), the join and
rejoin flows, the code screen and the status indicator.

## Modules

Everything in `src/sync/` is pure: no React, and no `localStorage`. `src/storage/store.ts` is still
the only module that touches storage.

| Module | Role |
|---|---|
| `types.ts` | Wire types (`Change`, `Pulled*`, `PulledRows`, `PullPayload`, `PushResult`, `CheckResult`, `TransportResult`, `Transport`), plus `SyncState` and `SyncConfig`. |
| `config.ts` | `readSyncConfig(env, override, isDev)` returns `{ url, key }` when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are non-empty, otherwise `null`, which means local-only. Values are trimmed and the trailing `/` of the URL is removed. The `window.__FFT_SYNC_CONFIG__` override is read only when `isDev` is true. |
| `diff.ts` | `diffChanges(prev, next, now)`: one `Change` per changed item. |
| `queue.ts` | `enqueue`, `settle` and `batches`. |
| `merge.ts` | `mergePulled(data, pulled, queue)`. |
| `schema.ts` | Zod schemas for `fft:sync` (`syncStateSchema`, `changeSchema`, `defaultSyncState()`) and for the server's answers (`checkResultSchema`, `pullPayloadSchema`, `pushResultSchema`). |
| `transport.ts` | `createRpcTransport(config, fetch?, timers?)`. |

`src/domain/document.ts` holds `cleanAttendance`, `sameRecord` and `shareUnchanged`, which the
store and the merge share. The store still re-exports `shareUnchanged`.

## From a local edit to the queue

```text
action ──> store.update(change)
             fresh = read fft:data           (another tab may have saved)
             next  = change(fresh)
             changes = diffChanges(fresh, next, now)
             queue   = enqueue(read fft:sync .queue, changes)
             write fft:sync, then fft:data   (if fft:data fails: fft:sync written back)
```

- The diff runs against the document read from storage, not against the React state, so a change
  saved by another tab is never queued again as this tab's change.
- Diff rules:
  - A new or changed festival or person gives an upsert whose `data` has no `id` and no
    `updatedAt`, stamped with the item's own `updatedAt`.
  - A removed festival or person gives a tombstone stamped `now`.
  - A new pair gives `coming: true` with the pair's `updatedAt`.
  - A pair removed while its festival and person both stay gives `coming: false` stamped `now`.
  - A pair removed together with its parent gives nothing, because the server cascades the
    deletion.
  - Changes come in this order: people, festivals, attendance.
- An empty diff leaves `fft:sync` alone. `reload()`, `storage` events and `applySync` never
  queue anything.
- `enqueue` keeps one entry per key (`festival:<id>`, `person:<id>`,
  `attendance:<festivalId>:<personId>`). A newer snapshot replaces the old one in place, and a new
  key goes to the end. `batches(queue, 100)` cuts the queue into pushes, keeping its order.
- `settle(queue, sent, results)` removes an answered entry only while its queued `updatedAt`
  still equals the one that was sent. An edit made during the push therefore stays queued. It
  returns the `current` rows of refused changes as `PulledRows`. Festival and person rows have
  the same shape, so the result key decides which group a row goes into.

## Merge rules

`mergePulled(data, pulled, queue)` is the only way server rows get into the document, both for a
pull and for the corrections that come back with a refused push.

1. People are applied first, then festivals, then attendance.
2. A pulled row that is not a tombstone is skipped when the queue holds the same key with a
   strictly newer `updatedAt`. Times are compared as instants (`Date.parse`), not as strings. A
   tombstone always wins.
3. A festival or person tombstone removes the item. `cleanAttendance` then drops its pairs.
4. A festival or person row is parsed with the stored zod schema (`{ ...data, id, updatedAt }`).
   An invalid row, or a row with `data: null`, is skipped (FR-015). Otherwise the row replaces the
   item with the same id, or is appended. Duplicate person names are accepted.
5. A pair with `coming && !deleted` is added or replaced. Any other pair row removes the pair.
6. `cleanAttendance` drops pairs whose parent is missing, then `shareUnchanged` hands back the
   very same `data` object when nothing changed. The store then writes nothing and React renders
   nothing again (SC-009).

`tests/unit/sync-merge.test.ts` times `diffChanges` + `mergePulled` on `bigData()` (50 festivals,
10 people). The median of 20 runs must stay under 16 ms.

## `fft:sync` in the store

`createAppStore(storage, now, { sync: true })` turns sync on, and only a configured build does
that. Without the option, `fft:sync` is never read or written, even when an earlier configured
build left it behind, and `AppState.sync` is `null`.

- **Read**: a missing key gives `defaultSyncState()`. An unreadable or invalid value is copied to
  `fft:sync:backup-<ISO>`, the key is removed, and the defaults are used. Unknown fields are
  dropped. The token must be 64 hex characters. `cursor` is kept as an opaque string and never
  parsed.
- **`update(change)`**: the queueing described above. If the `fft:sync` write fails, the save
  fails with the 001 "Impossible d'enregistrer" message.
- **`applySync(change, { backup })`**: this is how the coming engine and join flows store their
  results.
  - It re-reads both keys and calls `change(data, sync)`.
  - With `backup`, and when the stored document holds at least one festival or person, the raw
    `fft:data` is copied to `fft:data:backup-<ISO>` first.
  - It always writes `fft:sync`. It writes `fft:data` only when the document changed. If that
    write fails, `fft:sync` is written back.
  - It clears `fft:me` when that person is gone, and it never queues.
  - It returns false, writing nothing, when the store is read-only or sync is off.
- **Cross-tab**: a `storage` event on `fft:sync` reloads the state, so status and queue count
  stay current in every tab.
- The group code is never stored. Only the device token returned by `fft_check` is.

## Transport

`createRpcTransport` sends `POST {url}/rest/v1/rpc/fft_check | fft_pull | fft_push` with the
bodies `{ p_code }` (the code trimmed), `{ p_token, p_since }` and `{ p_token, p_changes }`.

- The `apikey` header is always sent. `Authorization: Bearer` is added only for a legacy JWT key
  (one starting with `eyJ`), never for an `sb_publishable_…` key.
- Every call has a 10 s `AbortController` timeout.
- Answers are validated with the zod schemas of `schema.ts`. A network error, a timeout, any
  non-2xx status (401, 404, 500, 540 for a paused project), an unparsable body or a payload that
  fails validation all give `{ status: 'offline' }`. The transport never throws.
- `fetch` and the timers can be injected. The unit test uses a fake `fetch` and Vitest's fake
  timers, and never reaches the network.
