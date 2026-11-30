# Data Model: Multi-device sync

Builds on [001 data-model](../001-festival-calendar-ui/data-model.md). Browser keys:
[contracts/storage.md](./contracts/storage.md). Server tables and functions:
[contracts/supabase-api.md](./contracts/supabase-api.md). Decisions: [research.md](./research.md).

## Browser document `fft:data`, version 2

`DATA_VERSION` goes from 1 to 2 (research R8). Only `Person` and `Attendance` change.

### Festival (unchanged)

All fields of 001. `updatedAt` (ISO) is now also the LWW time of the festival: every store
action that changes a festival sets it to the action's `now` (already true for add, edit and
move).

### Person

| Field | Type | Rules |
|-------|------|-------|
| id | string (UUID) | unchanged |
| name | string | unchanged (1–40, unique case-insensitive **for new names typed on this device**; a merge may bring a duplicate, spec edge case) |
| color | `#RRGGBB` | unchanged |
| updatedAt | ISO timestamp | **new**; set to `now` by `addPerson` and `updatePerson`; `1970-01-01T00:00:00.000Z` for rows migrated from version 1 |

### Attendance

| Field | Type | Rules |
|-------|------|-------|
| festivalId | string | unchanged |
| personId | string | unchanged |
| updatedAt | ISO timestamp | **new**; set to `now` for every pair created by `toggleAttendance`, `markComing`, `setAttendees` (a pair kept by `setAttendees` keeps its old `updatedAt`); `1970-01-01T00:00:00.000Z` when migrated |

Only "coming" pairs are stored locally; the pair stays unique. "Je ne viens plus" removes the
pair locally and queues a `coming: false` change.

### Migration 1 → 2

- On read, a valid version 1 document gets `updatedAt = '1970-01-01T00:00:00.000Z'` on every
  person and attendance row and `version = 2`, in memory; it is written as version 2 by the next
  successful `update()`. Validation, `cleanAttendance` and the unreadable-backup rule are unchanged.
- `version > 2` → read-only, as today for "newer version".

## Sync state `fft:sync` (only when the build is configured)

| Field | Type | Rules |
|-------|------|-------|
| version | `1` | sync-state format version |
| joined | boolean | `true` once this device has joined at least once; never reset by a refused token |
| token | string (64 hex) or null | device token from `fft_check`; `null` → code screen |
| notice | `'code-changed'` or null | set when the server refused the token; cleared by the next accepted code |
| cursor | string or null | opaque server cursor from `fft_pull`; `null` = full pull; never parsed |
| queue | `Change[]` | waiting changes, at most one per `key`, in first-queued order |
| lastOutcome | `'ok'` \| `'offline'` \| `'rejected'` \| null | outcome of the last cycle in any tab |
| lastSyncAt | ISO or null | time of the last `ok` cycle that changed the stored state (an unchanged pull writes nothing, so other tabs are not woken every 30 s) |

Defaults (key missing): `{ version: 1, joined: false, token: null, notice: null, cursor: null,
queue: [], lastOutcome: null, lastSyncAt: null }`.

### Change (queue entry and push payload item)

```ts
type Change =
  | { kind: 'festival'; key: `festival:${string}`; id: string; updatedAt: string; deleted: false; data: FestivalData }
  | { kind: 'festival'; key: `festival:${string}`; id: string; updatedAt: string; deleted: true }
  | { kind: 'person'; key: `person:${string}`; id: string; updatedAt: string; deleted: false; data: PersonData }
  | { kind: 'person'; key: `person:${string}`; id: string; updatedAt: string; deleted: true }
  | { kind: 'attendance'; key: `attendance:${string}:${string}`; festivalId: string; personId: string; updatedAt: string; coming: boolean }
// FestivalData = Festival without id and updatedAt; PersonData = { name, color }
```

- `key` identifies the item: `festival:<id>`, `person:<id>`, `attendance:<festivalId>:<personId>`.
- `enqueue(queue, changes)`: a change replaces the queued entry with the same key in place (newest
  snapshot wins, position kept); new keys are appended. The pending count shown to the user
  (`N modifications en attente`) is `queue.length`.
- `settle(queue, sent, results)` → `{ queue, current: PulledRows }`: an answered entry leaves the
  queue only while its queued `updatedAt` equals the sent one; the `current` rows of refusals come
  back grouped by kind (`PulledRows = { festivals, people, attendance }`), the result key telling a
  festival row from a person row since both share one shape (implementation precision, batch 4).
- `batches(queue, 100)`: consecutive pushes in queue order.

### Diff rules (`diffChanges(prev, next, now)`)

| Situation in `prev` → `next` | Change |
|---|---|
| festival id new, or any field differs | festival, `deleted: false`, `data` from `next`, `updatedAt = festival.updatedAt` |
| festival id gone | festival, `deleted: true`, `updatedAt = now` |
| person id new, or name/colour differs | person, `deleted: false`, `updatedAt = person.updatedAt` |
| person id gone | person, `deleted: true`, `updatedAt = now` |
| pair new | attendance, `coming: true`, `updatedAt = pair.updatedAt` |
| pair gone, its festival and person still in `next` | attendance, `coming: false`, `updatedAt = now` |
| pair gone with its festival or person | none (the server cascades the parent deletion) |
| nothing differs | none (an empty diff leaves `fft:sync` untouched) |

### Pulled row (from `fft_pull` and `current` of a refused push)

```ts
type PulledFestival = { id: string; updatedAt: string; deleted: boolean; data: FestivalData | null }
type PulledPerson = { id: string; updatedAt: string; deleted: boolean; data: PersonData | null }
type PulledAttendance = { festivalId: string; personId: string; updatedAt: string; coming: boolean; deleted: boolean }
```

### Merge rules (`mergePulled(data, pulled, queue)`)

1. People, then festivals, then attendance.
2. Skip a non-tombstone pulled row when `queue` has the same key with a strictly newer `updatedAt`
   (compared as instants, not strings).
3. Tombstone festival / person → remove it and its pairs.
4. Festival / person row → parse `{ ...data, id, updatedAt }` with the stored zod schema; on
   failure (or `data: null` on a non-tombstone) skip the row (FR-015); else replace by id or append.
5. Attendance `coming && !deleted` → add the pair `{ festivalId, personId, updatedAt }` (replace
   if present); else remove the pair.
6. `cleanAttendance` (drops pairs whose festival or person is missing).
7. Return the same object when nothing changed, so the store writes nothing (through
   `shareUnchanged`, `src/domain/document.ts`, shared with the store).

### State transitions of a device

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

## Server entities (summary; full SQL contract in [contracts/supabase-api.md](./contracts/supabase-api.md))

| Table | Key | Columns | Notes |
|---|---|---|---|
| `groups` | `id uuid` | `code_hash text`, `created_at`, `code_changed_at` | one row; bcrypt hash |
| `festivals` | `(group_id, id)` | `data jsonb null`, `updated_at`, `deleted_at`, `synced_at` | `data` null only on tombstones |
| `people` | `(group_id, id)` | same as festivals | |
| `attendance` | `(group_id, festival_id, person_id)` | `coming bool`, `updated_at`, `deleted_at`, `synced_at` | no FK to parents |
| `device_tokens` | `token_hash bytea` | `group_id`, `created_at`, `last_used_at` | sha256 of the token |
| `check_failures` | `client text` | `failures`, `window_started_at`, `lock_count`, `locked_until`, `last_failure_at` | per-client lockout; a row with no failure for 24 h and no running lock is pruned by the next failure |
| `check_brake` | `id = 1` | `window_started_at`, `failures`, `locked_until` | global brake |

All tables: RLS enabled, no policy, no grant to `anon` / `authenticated`.
