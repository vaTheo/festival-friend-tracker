# Sync Client

Feature 004 keeps a group's devices on one calendar. This page covers the browser side as it
exists today: the pure modules under `src/sync/` and the store's `fft:sync` key. The server is
described in [Sync Server](060-sync-server.md), and the choice of Supabase in
[ADR-0008](700-adr/ADR-0008-supabase-sync.md). Contracts: `specs/004-multi-device-sync/data-model.md`
("Sync state", "Diff rules", "Merge rules", "State transitions") and `contracts/storage.md` ("Key
fft:sync", "Store API additions"). Decisions: research R1, R2 and R9 to R13.

## Modules

Everything in `src/sync/` is pure: no React, no `localStorage` and no import from `src/storage/`. The engine
declares the `SyncStore` port it needs (state, listeners, `applySync`) and the app store fits it;
`src/storage/store.ts` is still the only module that names `localStorage`.

| Module | Role |
|---|---|
| `types.ts` | Wire types (`Change`, `Pulled*`, `PulledRows`, `PullPayload`, `PushResult`, `CheckResult`, `TransportResult`, `Transport`), plus `SyncState` and `SyncConfig`. |
| `config.ts` | `readSyncConfig(env, override, isDev)` returns `{ url, key }` when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are non-empty, otherwise `null`, which means local-only. Values are trimmed and the trailing `/` of the URL is removed. The `window.__FFT_SYNC_CONFIG__` override is read only when `isDev` is true. |
| `diff.ts` | `diffChanges(prev, next, now)`: one `Change` per changed item. |
| `queue.ts` | `enqueue`, `settle` and `batches`. |
| `merge.ts` | `mergePulled(data, pulled, queue)`. |
| `schema.ts` | Zod schemas for `fft:sync` (`syncStateSchema`, `changeSchema`, `defaultSyncState()`) and for the server's answers (`checkResultSchema`, `pullPayloadSchema`, `pushResultSchema`). |
| `transport.ts` | `createRpcTransport(config, fetch?, timers?)`. |
| `join.ts` | Access flows as pure `(data, sync) => { data, sync }` transforms: `firstJoin`, `rejoin`, `acceptToken`, `refuse`; `lockMinutes` and the `CodeResult` type. |
| `engine.ts` | `createSyncEngine(...)`: the cycle, its triggers, one cycle per tab, one syncing tab, `submitCode`, `syncView`. |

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
    `updatedAt`, stamped with the item's own `updatedAt`. A person's `data` is `{ name, color }` plus
    `outfit` only when the person has one (feature 007, `personData` in `diff.ts`), so a person without
    outfit sends the payload old devices always saw.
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
4. A festival or person row is parsed with the stored zod schema (`{ ...data, id, updatedAt }`). The wire
   schema only checks that a person's `outfit` is an object; this parse cleans it, and a junk outfit
   never rejects the row. The server stores `people.data` verbatim: no SQL change for outfits.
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
- **`applySync(change, { backup })`**: this is how the engine and the join flows store their
  results.
  - It re-reads both keys and calls `change(data, sync)`.
  - With `backup`, and when the stored document holds at least one festival or person, the raw
    `fft:data` is copied to `fft:data:backup-<ISO>` first, unless the most recent
    `fft:data:backup-*` already holds exactly that value (re-entering the code with an unchanged
    calendar adds no key).
  - It writes `fft:data` (only when the document changed) **then** `fft:sync`. If the `fft:sync`
    write fails, `fft:data` is written back and the backup copy removed. When `change` hands back the very sync state it was given and the
    same document (an unchanged pull, a repeated offline outcome), it writes nothing and notifies
    nobody: other tabs get no `storage` event and do not reload every 30 s (SC-009).
  - Why this order, the reverse of `update()`: each order protects the key written second.
    `applySync` must never leave the cursor past rows the document lacks; otherwise another tab
    saving between the two writes would build on the old document and the pulled rows would be
    lost on this device for good (the cursor no longer asks for them). A lost `fft:sync` write
    only means a re-pull, and merging the same rows twice changes nothing. `update()` writes the
    queue first so a saved edit can never be missing from the queue.
  - Edits queued by another tab while a result is computed are kept: just before writing
    `fft:sync`, `applySync` re-reads it and appends every queue entry (same `key` and `updatedAt`)
    that was not in the state handed to `change`. Entries that were in it and that `change` removed
    were settled by the push and stay dropped. If that tab also rewrote `fft:data` in the meantime,
    a pull merge may overwrite its edit in the document, but the edit stays queued, is pushed, and
    the next pull brings it back. `localStorage` has no cross-tab transaction, so what remains is
    the gap between that re-read and the `setItem` right after it.
  - It clears `fft:me` when that person is gone, and it never queues.
  - It returns false, writing nothing, when the store is read-only or sync is off.
  - A failed write shows the 001 "Impossible d'enregistrer" banner, like a failed local save: the
    browser storage is at fault, not the network, and the user's next save would fail the same
    way. The pulled rows are not shown (they were not stored) and come back at the next cycle.
  - An exception thrown by `change` is not caught: it reaches the caller with nothing written. A
    throwing sync transform is a bug, and hiding it would silently stop sync.
- **`subscribeEdits(listener)`**: called after an action of this tab queued changes, never for a
  reload or a sync result. The engine's 2 s debounce listens to it.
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

## Sync engine

`createSyncEngine({ store, transport, now?, timers?, locks?, target? })` (`src/sync/engine.ts`)
runs the loop. It has no React and never touches `localStorage`: every result goes through
`store.applySync`. `now`, the timers, `locks` (default `navigator.locks`, `null` for none) and
`target` (page events and visibility, default `browserTarget()`) can be injected, so the unit tests
drive it with Vitest fake timers, a fake lock and the in-memory server.

| Member | Role |
|---|---|
| `start()` / `stop()` | Add or remove the listeners, the edit subscription and the timers. `start()` runs a first cycle. After `stop()`, a cycle still in flight applies nothing (see below). |
| `syncNow()` | Runs a cycle, or schedules one more after the running one. Resolves when both are done. |
| `submitCode(code)` | The code screen's "Entrer" (see below). |
| `view()` + `subscribe(listener)` | `{ status, pending }` from the store state, the same object while that state does not change (`useSyncExternalStore`). |

### One cycle

```text
token = sync.token                   (none, or a read-only store: nothing to do, no call)
for each batch of 100 in a snapshot of the queue:
  fft_push(token, batch)
    offline  -> lastOutcome 'offline', stop (queue kept)
    rejected -> refuse: token null, notice 'code-changed', lastOutcome 'rejected', stop
    ok       -> applySync: settle(queue, batch, results); mergePulled(data, refused rows' current)
fft_pull(token, sync.cursor)
  offline / rejected -> same as above
  ok -> applySync: mergePulled(data, rows, queue); cursor = answer's cursor (verbatim);
        lastOutcome 'ok'; lastSyncAt = now
        (nothing new: same document, same cursor, already 'ok' -> nothing written)
```

- The queue is read once at the start. An edit saved during the cycle waits for the next one,
  which its debounce schedules.
- Each result is applied only while the stored token is still the one the call used. If another
  tab stored a new token in between (a rejoin), the old answer is dropped and nothing is written
  from it.
- An empty pull leaves `fft:data` alone, because `mergePulled` hands back the same document. If the
  cursor and the outcome did not change either, `fft:sync` is not written: `lastSyncAt` is the time
  of the last cycle that changed something, which nothing reads yet (the indicator does not need
  it). An `offline` outcome is written once, not on every failed cycle.
- `stop()` bumps an epoch. Results of a cycle started before it are dropped, like results of a
  replaced token, and the "one more cycle" flag is cleared. A StrictMode `start → stop → start`
  therefore loses nothing: the second `start()` asks for a cycle of its own.
- A refused push brings back the server's row in `current`. It goes through the same merge as a
  pull, so the device shows the stored version at once (FR-016).
- A pulled tombstone of the identity's person clears `fft:me` through the store (FR-013).

### Triggers

| Trigger | Rule |
|---|---|
| `start()` | one cycle |
| `visibilitychange` to visible | one cycle, and the 30 s interval starts again |
| `visibilitychange` to hidden | the interval stops, no cycle |
| `focus`, `online` | one cycle |
| local edit | one cycle 2 s after the last edit (debounce) |
| interval | one cycle every 30 s, only while the page is visible |

A local edit is noticed through `store.subscribeEdits`, which only this tab's actions call. A
change queued by another tab reaches this tab as a reload and schedules nothing here: the tab that
made it sends it. (Until batch 7, a queue signature on the general store subscription also armed
the debounce in every other tab, for a cycle the editing tab was already running.)

### One cycle per tab, one syncing tab

- **In a tab**: a running cycle is kept as a promise. Any trigger during it sets a flag, and
  exactly one more cycle runs after it, however many triggers arrived.
- **Across tabs**: each cycle runs inside `navigator.locks.request('fft-sync', { ifAvailable: true })`.
  When another tab holds the lock, this tab skips the cycle. The holder's writes reach this tab
  through the `storage` event. The holder read its queue when its cycle began, so it may have
  missed an edit just made here: a skipped cycle with changes waiting arms this tab's 2 s debounce
  again, and the next try pushes them (or finds them already sent). These retries stop after
  `LOCK_RETRIES` (3) skips in a row, so a tab that keeps the lock for long does not get a lock
  request every 2 s; the 30 s interval and the holder (which sends the shared queue) take over, and
  a new local edit or an obtained lock starts the count again. A skip with an empty queue is
  not retried. Without `navigator.locks`, the cycle runs anyway. Latest save wins makes a duplicate
  push harmless.

### Status

`syncView(sync, readOnly)` gives:

- `offline` when the last outcome is `offline` or the store is read-only (FR-021);
- otherwise `syncing` while the queue is not empty;
- otherwise `synced`.

A background pull with an empty queue never changes it, so the header does not flicker every 30 s
and screen readers are not told about it.

### Indicator in the header

`src/features/sync/SyncStatus.tsx` draws the status (contracts/ui.md "Sync indicator", FR-019):
a `role="status"` element with `data-sync-state` and `data-pending`.

| Status | Shows |
|---|---|
| `synced` | lucide `CloudCheck` alone, hidden text "Synchronisé" |
| `syncing` | `RefreshCw` turning only with motion allowed (`motion-safe:animate-spin`), hidden text "Synchronisation…" |
| `offline` | `CloudOff` + visible "Hors ligne", then " · 1 modification en attente" / " · N modifications en attente" |

- Sand text and icon on the dusk header, tokens only, 13 px semibold.
- Placed right after the identity picker ("Je suis : …"), before the action buttons, on every
  width. On a phone the icon alone fits on the title row; the offline sentence takes its own line
  under the buttons (`max-sm:order-last`), so it never pushes a button off screen or scrolls
  sideways. This is a documented deviation from the first contract wording ("before Personnes"):
  inside the phone's button row the icon squeezed "Personnes" and the sentence overlapped it.
- Rendered only by a configured build with a token: `useSync` exposes `view`
  (`useSyncExternalStore` over `engine.view()`) and `App` passes it to `CalendarApp`; a
  local-only build passes `null`.

## Join, rejoin and refusal

The access flows are the pure transforms of `src/sync/join.ts`, applied through `applySync`.
`submitCode(code)` returns a `CodeResult`:

| Situation | Result |
|---|---|
| empty after trimming | `{ error: 'empty' }`, no server call |
| store read-only | `{ error: 'storage' }`, no server call (the token could not be kept) |
| `wrong` | `{ error: 'wrong' }` |
| `locked` | `{ error: 'locked', minutes }`, minutes = `ceil(retryAfterS / 60)`, at least 1 |
| `offline` | `{ error: 'offline' }` |
| `ok` | token stored as below, then one cycle; `{ ok: true }` (`{ error: 'storage' }` if the write failed) |

- **First join** (`joined: false` in the stored state): `applySync(acceptToken(token), { backup: true })`.
  The store copies `fft:data` to `fft:data:backup-<ISO>` when it holds a festival or person. The
  document becomes an empty document of the current version (`DATA_VERSION`, 4). The queue and the cursor are cleared, the token is
  stored and `joined` becomes true. The cycle that follows has nothing to push and pulls everything
  (`since = null`). Nothing local reaches the server (D19, FR-005).
- **Refusal** (`rejected` from a push or a pull): `refuse` sets `token = null`,
  `notice = 'code-changed'` and `lastOutcome = 'rejected'`. The document, the queue, the cursor and
  `joined` are kept, and no more calls are made until a code is accepted.
- **Rejoin** (`joined: true`): the same `applySync` with `backup: true` takes the backup before the
  first pull (skipped when identical to the latest backup), stores the token and clears `notice`. The document, the queue and the cursor are
  kept. The cycle then pushes the kept queue and pulls from the kept cursor: same group, same
  calendar (FR-006).
- `joined` is read from the stored state inside `applySync`, not from React state.
- The code is trimmed and sent to `fft_check`, then dropped. Only the device token is stored
  (FR-004).

## App wiring and the code screen

```text
main.tsx   readSyncConfig(import.meta.env, window.__FFT_SYNC_CONFIG__, import.meta.env.DEV)
           createAppStore(storage, now, { sync: config !== null })
   │
   ▼
App        useSync(store, config) ── needsCode ──► CodeScreen (nothing else rendered)
   │                              └─ otherwise ──► CalendarApp (header, calendar, panels)
   ▼
useSync    one engine per app (createSyncEngine + createRpcTransport), start() on mount,
           stop() on unmount; token, notice and the indicator's view read with
           useSyncExternalStore
```

Live wiring: once mounted, the engine's own triggers (start, focus, visibility, online, the 2 s
debounce on `subscribeEdits`, the 30 s interval) keep the calendar in step; React only re-renders
from the store, which the engine's `applySync` updates. Pulled changes therefore show without a
reload, and an open card of a festival deleted elsewhere closes as for a deletion from another tab.

- **Local-only build** (`config === null`): no engine, the store is created without sync, so
  `fft:sync` is never read nor written and `needsCode` is always false. The app is exactly the
  001–003 app (FR-007). A stale `fft:sync` left by a configured build is ignored.
- **Gate** (FR-001): while there is no device token, `App` renders only
  `src/features/sync/CodeScreen.tsx`. The header, the calendar and the panels are not rendered at
  all, so neither local nor shared data is in the DOM. The engine is started anyway; its cycle does
  nothing without a token, so no pull or push happens before the right code (SC-004).
- **Gate split** (owner request 2026-12-07, "nothing load before code is written"): the calendar
  screen lives in `src/features/shell/CalendarApp.tsx`, its own chunk, fetched once by
  `src/features/shell/calendar-loader.ts`. A visitor without a device token downloads only the entry
  chunk (code screen, store, sync engine, styles); the calendar, FullCalendar, panels and scenes
  arrive once the right code is accepted, behind a plain page-coloured block. When the gate is already
  open at start-up (local-only build, or a device that joined), `main.tsx` awaits the chunk before
  the first render, so that render is the calendar itself, as before. No `React.lazy`: its Suspense
  reveal waits on a timer, which never fires under the e2e paused clock. `scripts/check-bundle.mjs`
  fails if `CalendarApp.tsx` re-enters the entry's static graph; `f4-code-screen` asserts that no
  calendar script is fetched before the right code.
  Feature 016 note (owner decision B, 2026-12-14): the production offline worker downloads the calendar
  and scene chunks in the background on the first visit, even at the code screen, so the app opens
  offline ([Offline Launch and Install](070-offline-install.md)). The import split and the
  `f4-code-screen` assertion still hold on the dev server, which has no worker. What the rule protects
  is group data: no pull or push before the code, tested by `@pwa` ("keeping the files starts no sync
  before the code").
- **Submit**: `useSync.submit` clears the previous error, sets `pending` and awaits
  `engine.submitCode`. The code screen maps the `CodeResult` to the texts of
  `contracts/ui.md`, including `storage` (the 001 "Impossible d'enregistrer" text, since the app's
  banner is not on this screen).
- **Busy until the first pull**: `needsCode` stays true while `pending`, so after `ok` the code
  screen stays (button busy) until `submitCode` has run its first cycle. The calendar then mounts
  once, with the group's data. Showing it as soon as the token is stored made the pull wait behind
  the render of an empty calendar (about 1 s on the dev server) and showed an empty calendar
  first (SC-005).
- The code lives only in the code screen's state: after `ok` the screen unmounts and the value is
  gone. Only the device token reaches `fft:sync` (FR-004).
- `CodeScreen` look (research R17, Golden Hour tokens only): dusk page with the page loader's
  magenta glow and string-art web, the title in Shrikhand, a sand card with the intro, the field and
  its eye toggle, the warm blush error, the tangerine "Entrer" and the sunset band at the foot.
- The eye is a plain `<button>` filling the field's right end (44×44, ink icon, focus ring inset),
  not the shadcn `Button`: its `hover-lift` sets `translate` and undid a translate centring. A mouse
  press is prevented so the caret stays in the field.
- After a refusal, focus returns to the field with its text selected ("Entrer" was disabled while
  pending, which drops the focus). The layout is top-anchored and the error line opens through a
  grid-rows transition (`--dur-rise`, instant under reduced motion), so the title and the field
  never move when it appears.
- `useSync.submit` resets `pending` in a `finally`: a throwing engine never leaves the screen busy.

## Tests

- `tests/unit/code-screen.test.tsx`: labels, roles, eye toggle, submit by button and Enter, busy
  state, every error text (storage included), the notice, the field keeping its text, focus and
  selection back in the field after a refusal, the 44 px eye.
- `tests/unit/use-sync.test.tsx`: busy state reset after a rejected `submitCode`, error exposed after
  a refusal. `tests/unit/use-sync-storage.test.tsx`: the real engine behind `useSync` on the fake
  server; a right code that cannot be stored shows the 001 storage text on the code screen, and goes
  through once storage works again.
- `tests/unit/app.test.tsx` ("sync gate"): code screen only without a token, calendar with a token,
  local-only build ignoring `fft:sync`.
- `tests/e2e/f4-code-screen.spec.ts` and `tests/e2e/f4-local-only.spec.ts`: the gate, the join and
  the local-only guard in the browser, over `tests/e2e/supabase-mock.ts`
  ([Tests et captures](../dev-guide/003-testing.md)).
- `tests/unit/sync-engine.test.ts`: the cycle, the triggers, single cycle and lock, the outcomes,
  the status, two devices on one fake server (SC-002, latest save wins, FR-013), and quiet cycles
  (no write when nothing changed), answers after `stop()`, lock-skip retry, no cycle for another
  tab's edit.
- `tests/unit/sync-status.test.tsx`: the indicator's roles, attributes, texts and icons.
- `tests/e2e/f4-sync.spec.ts` (US2) and `tests/e2e/f4-offline.spec.ts` (US3): two devices, two
  tabs, offline work, paused project, read-only storage, reduced motion.
- `tests/unit/sync-join.test.ts`: the pure transforms, and `submitCode` against the fake.
- Shared helpers: `tests/support/fake-transport.ts` (a `Transport` over `FakeSupabase`, with JSON
  round trips, a per-device call log and a `gate` to hold calls) and `tests/support/fake-browser.ts`
  (`FakeTarget`, `fakeLocks`, a recording storage, a `device(fake, options)` builder).
