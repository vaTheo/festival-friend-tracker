# Contract: Browser storage

## Key `fft:data` — version 4

The stored version is `DATA_VERSION` = 4 (`src/domain/types.ts`); the shape below is version 2, the base, and each later
version only adds one optional field:

| Version | Feature | Change | Contract |
|---|---|---|---|
| 1 | 001 | people and attendance rows without `updatedAt` (history, read and migrated, see below) | this file |
| 2 | 004 | `updatedAt` on every person and attendance row, the "latest save" time used to merge devices | [004 contracts/storage.md](../../004-multi-device-sync/contracts/storage.md) |
| 3 | 006 | optional `Festival.scene` (absent = Automatique) | [006 contracts/storage.md](../../006-living-scenes/contracts/storage.md), [data-model](../../006-living-scenes/data-model.md) |
| 4 | 007 | optional `Person.outfit` (`shirt`, `item`, and the extra keys `skin`, `hair` of features 012 and 019, kept as unknown outfit keys without a new version) | [007 contracts/storage.md](../../007-character-outfits/contracts/storage.md), [data-model](../../007-character-outfits/data-model.md); 009 reads the same shape ([009 contracts/storage.md](../../009-shirt-dot-colour/contracts/storage.md)); 012, 019: [design 012](../../012-skin-tone/design.md), [design 019](../../019-hair-colour/design.md) |

Versions 2 and 3 are read as version 4 without any scene or outfit (`src/storage/read.ts`, `readData`): nothing is rewritten on
load, the next save writes version 4.

```json
{
  "version": 4,
  "festivals": [
    {
      "id": "3f2c…",
      "name": "Hellfest",
      "startDate": "2027-06-18",
      "endDate": "2027-06-21",
      "startTime": "14:00",
      "endTime": null,
      "camping": true,
      "musicStyle": "Metal",
      "volunteering": false,
      "eventUrl": "https://hellfest.fr",
      "ticketUrl": null,
      "notes": "",
      "createdAt": "2026-11-27T10:00:00.000Z",
      "updatedAt": "2026-11-27T10:00:00.000Z"
    }
  ],
  "people": [{ "id": "a1b2…", "name": "Théo", "color": "#2563EB", "updatedAt": "2026-11-27T10:00:00.000Z" }],
  "attendance": [{ "festivalId": "3f2c…", "personId": "a1b2…", "updatedAt": "2026-11-27T10:05:00.000Z" }]
}
```

Rules:
- Validated against the zod schema on load. Unknown fields are dropped, except the extra string keys of an `outfit` (007: kept so an older device does not erase a newer choice).
- Missing key → empty document `{ "version": 4, "festivals": [], "people": [], "attendance": [] }`.
- **Version 1** document (before feature 004) → read, every person and attendance row gets `"updatedAt": "1970-01-01T00:00:00.000Z"` (older than any real save, so any stamped change wins in a merge), used as version 2 in memory; nothing is written on load, the next save writes the current version (4). No backup (nothing is lost).
- Unreadable JSON or failed validation → the app opens empty, shows "Données illisibles, le calendrier repart de zéro", and keeps the raw value under `fft:data:backup-<timestamp>` so nothing is lost.
- Attendance rows that point to a missing festival or person are dropped on load.
- A higher `version` than the app knows (`version > 4`, `DATA_VERSION`) → read-only mode with a message, no overwrite.
- Every store action stamps `updatedAt` with its `now` on each festival, person or attendance row it creates or changes: `addFestival` / `updateFestival` / `moveFestivalDates` on the festival, `addPerson` / `updatePerson` on the person, `toggleAttendance` / `markComing` / `setAttendees` on each new pair (a pair kept by `setAttendees` keeps its `updatedAt`).
- A failed write (quota or storage blocked) → message "Impossible d'enregistrer : le stockage du navigateur est indisponible", and the change is rolled back in the UI.

## Key `fft:me`

A person id string, or absent. If it points to a missing person, it is cleared on load. Per device, never synced (feature 004); also cleared when its person disappears through a pulled deletion.

## Key `fft:sync` (feature 004, only written when the build is configured)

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
- Shape and field meaning: [004 data-model.md](../../004-multi-device-sync/data-model.md) "Sync state". Validated by a zod schema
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

## Cross-tab (feature 004 addition)

The existing `storage` listener also reloads on `fft:sync` (status, code screen, queue count in
every tab). Pulled merges write `fft:data` once, which updates other tabs through the existing
listener (design: "others pick up the result through the existing cross-tab storage event").

## Store API additions (feature 004, `src/storage/store.ts`; the `AppState` and `AppStore` types are in `src/storage/keys.ts`)

| Member | Contract |
|---|---|
| `createAppStore(storage?, now?, options?: { sync?: boolean })` | `sync: true` turns on `fft:sync` reading, queueing in `update()`, and the methods below |
| `AppState.sync: SyncState \| null` | `null` when not configured |
| `applySync(change: (data: AppData, sync: SyncState) => { data: AppData; sync: SyncState }, options?: { backup?: boolean }): boolean` | re-reads both keys, applies `change`, takes the `fft:data:backup-<ISO>` copy first when `backup` and the stored document holds a festival or person (whether or not `change` alters it), writes `fft:data` first, only when `data` changed (`shareUnchanged` identity), then `fft:sync`, restoring `fft:data` (and removing the backup copy) if the `fft:sync` write fails; clears `fft:me` when its person is gone; never enqueues; false and nothing written on failure, read-only, or a store created without `sync: true`; a failed write shows the 001 "Impossible d'enregistrer" message (the storage, not the network, is at fault); an exception thrown by `change` propagates to the caller with nothing written |
| `update(change)` | unchanged contract; with `sync: true` also queues `diffChanges(fresh, next, now)` |
| `subscribeEdits(listener)` | called after an action of this tab queued changes (sync on); never for reloads or sync results; arms the engine's 2 s debounce (batch 7) |
| `applySync` writing nothing | a `change` returning the `sync` it was given and the same document writes nothing and does not notify (batch 7: no `fft:sync` rewrite every 30 s) |
