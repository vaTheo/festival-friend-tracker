# Design: multi-device sync with Supabase (feature 004)

Date: 2026-11-29 · Status: draft for owner approval · Next step: spec-kit `specify` from this design.

## Intent and why

Friends use the calendar on several phones and laptops. Today each browser keeps its own
copy (`fft:data` in `localStorage`), so nobody sees what the others added. The owner wants
everyone to see the same festivals, people and "Je viens" marks on every device, with no
account, backed by a free Supabase project.

## Goals

- One shared calendar (festivals, people, attendance) across all devices of the group.
- Access with a shared group code, typed once per device, in a masked field with a show
  button (D17). No account, no email, no login.
- Works offline: the device keeps a local copy, edits are queued and sent when the signal
  returns (D18). Usable on a festival site with poor signal.
- Conflicts are settled per item, latest save wins (approach A, D21): two friends editing
  two different festivals offline both keep their change.
- Other devices see changes within about 30 seconds while the app is open.

## Non-goals

- Accounts, per-person permissions, several groups in the UI.
- Live push updates (Supabase Realtime): poor fit with a code check and no auth.
- Uploading the festivals already saved in browsers (D19: test data only).
- Merging duplicates automatically (two "Théo" created offline on two phones).
- An admin screen to change the group code (done in the Supabase SQL editor).

## Anti-goals (a failure even if it technically works)

- The app becomes unusable without network.
- An edit is lost silently when two friends changed **different** items.
- Anything touches the owner's Spotify Supabase project.
- The group code appears in the repo or in the published bundle.
- The app shows any shared data before the right code is entered.

## Constraints

- New, separate Supabase project on the Free plan (D20): 2 active projects per account;
  it pauses after a week of low activity and is restored from the dashboard. While paused,
  the app behaves as offline.
- The app stays static files on GitHub Pages. The Supabase URL and the **publishable**
  (anon) key are public by nature and are injected at build time (`VITE_SUPABASE_URL`,
  `VITE_SUPABASE_KEY`, from GitHub repository variables). The group code is never built in.
- Constitution principle I ("no network call") is amended by this feature: Supabase becomes
  the one allowed network endpoint; still no analytics or other calls. New ADR-0008.
- French UI, Golden Hour tokens, contract labels in `contracts/ui.md` (constitution II, V).
- Business logic stays out of React: pure transforms in `src/storage/` or `src/domain/`,
  unit-tested; `src/storage/store.ts` stays the only module touching `localStorage`.
- Stored format change bumps `DATA_VERSION` and reads version 1 documents.
- Tests never call the real Supabase: unit tests use a fake transport, Playwright mocks the
  HTTP endpoints with `page.route`.

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | One row per festival, person and attendance; access only through database functions that check the group code; local copy + queue of edits; latest save wins per item | Most work (sync layer, queue, merge tests) | **Chosen** (D21): only option that keeps offline edits of different items |
| B | One row holding the whole `fft:data` document | Very little code | Rejected: latest save wins for the whole calendar, so concurrent edits of different festivals are lost silently, worse with offline |
| C | Direct table access with row-level security reading the code from a request header, plus Realtime | Live updates | Rejected: Realtime does not carry the header to the policy; brute force and policy mistakes harder to contain |

## Decided by the owner

- D17 Shared group code, typed once per device, masked field with a show (eye) button.
- D18 Local copy plus sync; latest save wins on conflicting edits.
- D19 Shared calendar starts empty; existing local data kept as a local backup only.
- D20 New dedicated Supabase project, not `myOwnSPotifyProject`.
- D21 Approach A, one row per item.

## Design

### Server (Supabase, SQL migrations in `supabase/migrations/`)

- Tables `groups(id, code_hash)`, `festivals`, `people`, `attendance`, all with `group_id`.
  Every synced row carries `updated_at` (client time of the edit, used for latest-save-wins),
  `deleted_at` (tombstone, so an offline device cannot bring a deleted item back) and
  `synced_at` (server time set by trigger, used as the pull cursor so client clocks never
  decide what is fetched).
- `attendance` keyed by `(group_id, festival_id, person_id)` with a `coming` boolean, so
  "Je viens" / "Je ne viens plus" is an update that latest-save-wins can order.
- Row-level security enabled with **no policies**: the anon key cannot read or write tables.
- Three `security definer` functions granted to `anon`, each checking the code against
  `code_hash` (bcrypt via `pgcrypto`, slow on purpose against guessing):
  - `fft_check(code) → boolean` for the code screen;
  - `fft_pull(code, since) → rows changed after cursor + new cursor`;
  - `fft_push(code, changes) → accepted`, applying each change only when its `updated_at`
    is newer than the stored one.
- The owner sets the code from the SQL editor (`select fft_set_code('…')`, not granted to
  anon). Changing it locks out every device until friends type the new one.

### Client

- **Code screen** (new, before the calendar, only when Supabase is configured and no valid
  code is stored): title, "Code du groupe" field masked with an eye button, "Entrer" button,
  French error on a wrong code, offline message if the check cannot reach the server.
- **Local copy**: `fft:data` stays the cache the UI reads, version 2 adds the row metadata
  needed for sync. A separate key holds sync state: group code, pull cursor, queue of edits.
- **Queue from diffs**: store actions stay pure `(AppData) => AppData`; after each saved
  change the sync layer diffs previous vs next document and queues row-level changes. No
  UI component knows about sync.
- **Sync loop**: push the queue then pull, on app open, on tab focus, on `online` event,
  after a local edit (debounced) and every ~30 s while visible. One tab syncs at a time;
  others pick up the result through the existing cross-tab storage event.
- **Merge**: pulled rows replace local rows when newer; tombstones delete locally;
  attendance pointing to missing rows is dropped as today; `fft:me` cleared if its person
  was deleted elsewhere.
- **Status**: a small discreet indicator: synced, "Hors ligne · N modifications en attente",
  or code rejected (back to the code screen, local data kept).
- **First join**: current `fft:data` saved under `fft:data:backup-<timestamp>`, then the
  local copy is replaced by the server data (D19).
- **Not configured** (no `VITE_SUPABASE_*` at build): the app runs local-only exactly as
  today, no code screen. Keeps dev and the existing test suite unchanged.

### Owner steps outside the repo

Claude has no Supabase management access: the Spotify project only has `.env.example`
(`VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`, no values), and per-project keys cannot create or
reach another project. So the owner runs these steps; the builder delivers them ready to
paste (owner message 2026-11-29: "create information and SQL so I can use them"):

1. Create the Supabase project (dashboard, Free plan, region close to France).
2. Paste the migration SQL from `supabase/migrations/` into the SQL editor and run it.
3. Run `select fft_set_code('…')` with the chosen group code (12+ characters advised).
4. Copy the project URL and publishable key into GitHub repository variables
   `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY` (same names as the Spotify project) and into
   a local untracked `.env.local` for manual testing.
5. A short page in `book/src/specs/dev-guide/` holds these steps and how to change the code.

Any write to GitHub or Supabase done by Claude is shown to the owner first.

## Left to the builder (marked as Claude's calls)

- Plain `fetch` to PostgREST `/rest/v1/rpc/*` vs `@supabase/supabase-js` (prefer the
  smaller bundle if the perf budget is tight).
- Exact shape of the queue, debounce timings, single-syncing-tab mechanism (Web Locks or
  a lease in `localStorage`).
- Indicator placement and wording, within the Golden Hour tokens and the UI contract.
- Clock skew: latest-save-wins uses client time; accepted for a friends' app.
- Duplicate person names created offline: server accepts both, local uniqueness check
  unchanged; the owner deletes or renames one by hand.

## Guessing protection (D24, owner chose "own code plus lockout")

The owner picks a memorable code; the server limits guessing. The owner accepts that a bot
hammering the server can also lock friends out for a while (devices keep working offline).

- `fft_set_code` refuses codes shorter than 8 characters.
- Failed checks are counted in a table not exposed to anon. Per client (IP read from the
  request headers, best effort): after 5 failures, attempts are refused for 15 minutes,
  doubling on repeat. Global brake: past ~100 failures in an hour, every code check is
  refused for 15 minutes. Exact numbers are Claude's call, tunable in SQL.
- While locked, even the right code is refused (otherwise guessing continues); the code
  screen shows "Trop d'essais, réessaie dans N min", a syncing device shows offline.
- To keep bcrypt off every 30 s poll, `fft_check` returns a random device token (stored
  hashed, server-side); `fft_pull` / `fft_push` take the token, not the code. Changing the
  code revokes every token. (Claude's call; replaces passing the code to pull/push above.)

## Settled after the builder check (Claude's calls)

- **"Je ne viens plus"** is `coming = false` on the attendance row, never a tombstone.
  Deleting a festival or a person tombstones the parent row; `fft_push` tombstones its
  attendance rows server-side in the same call, so no orphan stays on the server. Ids are
  UUIDs, so a re-created person never revives old rows.
- **Code rejected or changed**: the queue and the local copy are both kept; a
  `fft:data:backup-<timestamp>` is taken before the first pull under the newly entered code;
  the queue is pushed once the new code is accepted (one group only, so it is the same
  calendar). Offline work is never dropped.
