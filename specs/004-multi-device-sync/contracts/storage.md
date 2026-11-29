# Contract delta: Browser storage (vs 001 contracts/storage.md)

Apply to [../../001-festival-calendar-ui/contracts/storage.md](../../001-festival-calendar-ui/contracts/storage.md)
in the same change set (it stays the storage source of truth, AGENTS.md). `src/storage/store.ts`
remains the only module that reads or writes `localStorage`.

## Key `fft:data` — version 2

```json
{
  "version": 2,
  "festivals": [
    {
      "id": "3f2c…", "name": "Hellfest",
      "startDate": "2027-06-18", "endDate": "2027-06-21",
      "startTime": "14:00", "endTime": null,
      "camping": true, "musicStyle": "Metal", "volunteering": false,
      "eventUrl": "https://hellfest.fr", "ticketUrl": null, "notes": "",
      "createdAt": "2026-11-27T10:00:00.000Z", "updatedAt": "2026-11-27T10:00:00.000Z"
    }
  ],
  "people": [{ "id": "a1b2…", "name": "Théo", "color": "#2563EB", "updatedAt": "2026-11-27T10:00:00.000Z" }],
  "attendance": [{ "festivalId": "3f2c…", "personId": "a1b2…", "updatedAt": "2026-11-27T10:05:00.000Z" }]
}
```

Rules (001 rules kept unless stated):
- Missing key → `{ "version": 2, "festivals": [], "people": [], "attendance": [] }`.
- **Version 1** document → read, every person and attendance row gets
  `"updatedAt": "1970-01-01T00:00:00.000Z"`, used as version 2; written as version 2 on the next
  save. No backup (nothing is lost).
- `version > 2` → read-only with the existing "newer version" message.
- Unreadable JSON or failed validation → unchanged rule (backup `fft:data:backup-<ISO>`, start empty,
  "Données illisibles, le calendrier repart de zéro").
- Every store action stamps `updatedAt` with its `now` on each festival, person or attendance row it
  creates or changes.
- When a pulled merge or refused-push correction changes nothing, nothing is written.
- First join or rejoin (feature 004): when the document holds at least one festival or person, its raw
  value is copied to `fft:data:backup-<ISO>` before the document is replaced (first join) or before
  the first pull (rejoin). Ruling (final review, 2026-11-29): the rejoin backup stays (design
  "Settled after the builder check": a backup before the first pull under a newly entered code), but
  it is skipped when the most recent `fft:data:backup-*` key already holds exactly the same raw
  value, so re-entering the code with an unchanged calendar does not pile up identical copies.

## Key `fft:me` — unchanged

Per device, never synced. Cleared when its person disappears, including through a pulled deletion.

## Key `fft:sync` — new, only written when the build is configured

```json
{
  "version": 1,
  "joined": true,
  "token": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
  "notice": null,
  "cursor": "2026-11-29 10:00:00.123456+00",
  "queue": [
    { "kind": "attendance", "key": "attendance:3f2c…:a1b2…", "festivalId": "3f2c…", "personId": "a1b2…",
      "updatedAt": "2026-11-29T10:01:00.000Z", "coming": false }
  ],
  "lastOutcome": "offline",
  "lastSyncAt": "2026-11-29T09:59:30.000Z"
}
```

Rules:
- Shape and field meaning: [data-model.md](../data-model.md) "Sync state". Validated by a zod schema
  on read; unknown fields dropped.
- Missing key → defaults (`joined: false`, `token: null`, empty queue, `cursor: null`).
- Unreadable or invalid → raw value kept under `fft:sync:backup-<ISO>`, the key removed, defaults
  used (if the backup cannot be written the raw value is left in place). `token`, when set, must be
  64 lowercase hex characters. With `joined: false` the next accepted code takes the first-join
  path, which backs up `fft:data` too.
- `cursor` is stored and sent back verbatim; it is never parsed as a date.
- Never contains the group code.
- Write order in a local change: `fft:sync` (queue) first, then `fft:data`; if the `fft:data` write
  fails, the previous `fft:sync` value is written back (the key removed when it did not exist) and
  the 001 "Impossible d'enregistrer" rule applies. A failing `fft:sync` write fails the save the
  same way. A save whose diff is empty does not write `fft:sync`.
- Build without `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY`: the key is never read nor written, even if
  present from an earlier configured build.

## Cross-tab

The existing `storage` listener also reloads on `fft:sync` (status, code screen, queue count in
every tab). Pulled merges write `fft:data` once, which updates other tabs through the existing
listener (design: "others pick up the result through the existing cross-tab storage event").

## Store API additions (`src/storage/store.ts`)

| Member | Contract |
|---|---|
| `createAppStore(storage?, now?, options?: { sync?: boolean })` | `sync: true` turns on `fft:sync` reading, queueing in `update()`, and the methods below |
| `AppState.sync: SyncState \| null` | `null` when not configured |
| `applySync(change: (data: AppData, sync: SyncState) => { data: AppData; sync: SyncState }, options?: { backup?: boolean }): boolean` | re-reads both keys, applies `change`, takes the `fft:data:backup-<ISO>` copy first when `backup` and the stored document holds a festival or person (whether or not `change` alters it) and differs from the latest `fft:data:backup-*` value, writes `fft:data` only when `data` changed (`shareUnchanged` identity), then `fft:sync`, restoring `fft:data` and removing the backup if the `fft:sync` write fails (the cursor never points past rows the document lacks); just before that write it re-reads `fft:sync` and appends the queue entries (by `key` + `updatedAt`) another tab added since the state handed to `change`, while entries `change` settled stay dropped; clears `fft:me` when its person is gone; never enqueues; false and nothing written on failure, read-only, or a store created without `sync: true`; a failed write shows the 001 "Impossible d'enregistrer" message (the storage, not the network, is at fault); an exception thrown by `change` propagates to the caller with nothing written |
| `update(change)` | unchanged contract; with `sync: true` also queues `diffChanges(fresh, next, now)` |
| `subscribeEdits(listener)` | called after an action of this tab queued changes (sync on); never for reloads or sync results; arms the engine's 2 s debounce (batch 7) |
| `applySync` writing nothing | a `change` returning the `sync` it was given and the same document writes nothing and does not notify (batch 7: no `fft:sync` rewrite every 30 s) |
