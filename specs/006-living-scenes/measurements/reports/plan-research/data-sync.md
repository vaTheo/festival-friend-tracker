# 006 per-festival scene choice (FR-027..FR-030): data, migration, sync, SQL, old clients, festival form

## Current state (repo festival-friend-tracker-006, src identical to main)

- `Festival` type: `src/domain/types.ts:6-23`, with no scene field. `DATA_VERSION = 2` at `src/domain/types.ts:41`.
- Stored festival zod schema: `festivalSchema` at `src/domain/schema.ts:119-136`. It is a plain `z.object` (zod ^4.6.7, `package.json:37`), so unknown keys are **stripped** by default. The contract says the same: "Unknown fields are dropped" (`specs/001-festival-calendar-ui/contracts/storage.md:35`, `schema.ts:182`).
- Form schema: `festivalFormSchema` at `src/domain/schema.ts:99-113`. Its input uses `''` for empty and its output uses `null`. Types are at `schema.ts:115-116`.
- Document schemas: `appDataSchema` at `schema.ts:186-191` and `appDataV1Schema` at `schema.ts:194-197`.
- Read path: `readData` at `src/storage/store.ts:187-227`.
  - `version > DATA_VERSION` opens read-only (`:205-213`).
  - `version === 1` goes through `migrateV1` (`:65-72`, `:215-220`).
  - Anything else must equal `DATA_VERSION`, otherwise `backUpUnreadable` runs (`:222-225`).
  - **Trap:** once `DATA_VERSION` becomes 3, a v2 document fails `:223` and gets backed up and emptied. A v2 branch is therefore mandatory.
- Festival writers:
  - `addFestival` spreads the form values (`store.ts:81-84`).
  - `updateFestival` rebuilds from the values (`store.ts:87-94`). It keeps id and createdAt only, so a field missing from the form values is lost.
  - `moveFestivalDates` re-parses the festival through `festivalSchema` (`store.ts:160`). It keeps every field the schema knows.
- Every save re-reads and re-parses the stored document (`store.ts:457`, `:464`), then diffs (`:475`) and writes the in-memory result (`:487`).
- Record sharing: `sameRecord` compares the number of own keys (`src/domain/document.ts:23-27`). A key holding `undefined` is not the same as an absent key.

## Sync: how festival fields travel

- Wire type: `FestivalData = Omit<Festival,'id'|'updatedAt'>` (`src/sync/types.ts:4`, file line 118 in the concatenated read). Any new `Festival` field is included automatically.
- Diff: `festivalChange` does `const { id, updatedAt, ...data } = f` (`src/sync/diff.ts:9-12`). The whole festival goes in `data` with no field list. A change is detected through `sameRecord` (`diff.ts:35`).
- Wire validation: pulled and queued festival `data` is only checked to be an object, `z.custom(isObject)` (`src/sync/schema.ts:21-22`, `:30`, `:85`).
- Merge: `mergeItems` → `parseFestival` → `festivalSchema.safeParse` (`src/sync/merge.ts:108`, `:114-117`). An invalid row is skipped whole (FR-015).
- Pulled rows are never queued. `applySync` (`store.ts:499-545`) writes the merged data without calling `diffChanges`.

## SQL: no change needed (proof)

- Column `festivals.data jsonb`, with only `check (data is null or (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32768))` (`supabase/migrations/20261129000000_fft_sync.sql:48`, `:54`).
- `fft_apply` checks only that `data` is an object of at most 32 KB (`sql:309-311`). It then passes `p_change -> 'data'` through unchanged (`sql:313-316`).
- `fft_apply_item` stores it as is: insert at `sql:240-241`. Update at `sql:247-248` is `set data = $3`. That is a **whole-object replace**, with last write winning on `updated_at` (`sql:242`).
- Pull returns the stored `data` as is through `fft_item_json` (`sql:146-149`, `sql:461-463`).
- There is no key whitelist and no per-key check. A `"scene":"living-festival"` adds about 30 bytes, far under 32 KB.
- Contract wording matches: `specs/004-multi-device-sync/contracts/supabase-api.md:21`, `:109`, `:119-120`.

## Exact steps to add optional `scene`

1. **Keys.** Create `src/domain/scenes.ts` (or reuse `src/domain/scene-spec.ts`) with `SCENE_KEYS = ['dance-circle','spin-jam','camp','games','living-festival','swim','parade'] as const` and the French names. The names and folders come from `specs/006-living-scenes/scenes.md:100-108`.
2. **Type.** Add `scene?: SceneKey` to `Festival` (`types.ts:6-23`). Absent means "Automatique". Set `DATA_VERSION = 3` (`types.ts:41`).
3. **Stored schema.** Add `scene: z.enum(SCENE_KEYS).optional()` to the object in `festivalSchema` (`schema.ts:119-136`). Decide what an unknown key does: a plain enum rejects the **whole festival**, which merge then skips (`merge.ts:108-109`) and a local read then backs up (`store.ts:223`). Prefer `.catch(undefined)` so an unknown scene becomes "Automatique" and the festival is kept (robust to a future 8th scene). Update the comment at `schema.ts:181-185` to say version 3.
4. **Reader for old documents.**
   - In `readData`, keep the v1 branch (`store.ts:215-220`). `migrateV1` already sets `version: DATA_VERSION` (`store.ts:68`), so v1 lands directly on v3, and festivals without `scene` parse fine.
   - Add a v2 branch: `if (version === 2)` → `appDataSchema.safeParse(json)` → `{ ...parsed.data, version: DATA_VERSION }`. This is in memory only; the next save writes v3, the same rule as `store.ts:218`.
   - Or relax `:223` to accept `version === 2 || version === DATA_VERSION` and normalise the version.
   - `version > 3` keeps read-only through `:205`.
5. **Form schema.** Add `scene` to `festivalFormSchema` (`schema.ts:99-113`), for example `z.union([z.literal(''), z.enum(SCENE_KEYS)])` with `''` meaning "Automatique". Map it to "absent" (not `null`).
6. **Writers.**
   - `addFestival` (`store.ts:81-84`) and `updateFestival` (`store.ts:87-94`) must **omit the key** when the choice is automatic rather than write `scene: undefined`. Otherwise `sameRecord` (`document.ts:26`) sees 15 keys against 14 after the re-parse (`store.ts:457/464`): a needless new identity and re-render on every save.
   - Watch zod 4: an input carrying `scene: undefined` keeps the key in the output. Strip it explicitly.
   - `moveFestivalDates` (`store.ts:160`) keeps `scene` once it is in `festivalSchema`. Nothing to do there.
7. **Sync.** No code change. `diff.ts:10` spreads all fields, `JSON.stringify` drops an undefined key, and `merge.ts:108` parses with the updated `festivalSchema`. Add tests in `tests/unit/sync-diff.test.ts` (an edit of only `scene` queues one change) and `tests/unit/sync-merge.test.ts` (a pulled `scene` is kept, an unknown scene does not drop the festival).
8. **SQL.** None. Optional: one `tests/sql/pull-push.test.ts` case showing that a `data` carrying `scene` round-trips (existing pattern at `pull-push.test.ts:68`, `:101`).
9. **Tests to update for the version bump.**
   - `tests/unit/store-v2.test.ts:72-160` must become v3. The "version 3 is read-only" test at `:150` becomes version 4.
   - The "newer" fixtures in `tests/unit/store.test.ts:109`, `:287`, `:351`, `:373` use `version: 3` and must become 4, otherwise they turn green-for-the-wrong-reason or fail.
   - Add "a v2 document loads as v3, every festival Automatique, not rewritten on load" and "the next save writes v3".
   - Many fixtures write `version: 2` (for example `tests/e2e/fixtures.ts`, `tests/support/big-data.ts`, `tests/unit/sync-merge.test.ts`, `schema.test.ts`). They keep working only if step 4 accepts v2. If not, they must all be bumped.
10. **Docs and contracts.**
    - `specs/001-festival-calendar-ui/data-model.md:3`, `:17` and `:46` need a scene row and the v2→v3 rule.
    - `specs/001-festival-calendar-ui/contracts/storage.md:3`, `:10`, `:35-40` need version 3, the example, and `version > 3` read-only.
    - The same applies to `specs/004-multi-device-sync/contracts/storage.md:7`, `:11`, `:28-32`.
    - `supabase-api.md` is unchanged.

## What an OLD (v2) client does with a festival carrying `scene`

- **Local document:** an old tab that reads a v3 `fft:data` goes read-only with the "newer version" message (`store.ts:205-213`) and never overwrites it. This is existing behaviour, tested at `store.test.ts:370-374`.
- **Pull:** `mergePulled` → `festivalSchema.safeParse` strips the unknown `scene` (`merge.ts:115`). The old device stores the festival **without** the choice. Nothing is pushed back: pulled rows are not queued (`store.ts:499-545`), and the stripped copy equals the local one, so there is no diff.
- **Erase case:** if the old client then **edits that festival** (form save `store.ts:559-568`, or a drag through `moveFestivalDates`), `festivalChange` sends the full `data` without `scene` and a newer `updatedAt` (`diff.ts:10-11`). The server replaces the whole object (`sql:247`), every device pulls it, and the **choice is erased for the group**, back to Automatique. Edits of other festivals, people or attendance do not touch it.
- **Exposure is small:** there is no service worker (`public/` holds only `favicon.svg`, and `src` has no `serviceWorker`). An old client is only a tab left open across a deploy, until it is reloaded.

## Festival form and UI contract

- Form: `src/features/festival/FestivalForm.tsx`.
  - `emptyFestivalForm` at `:13-25` and `festivalToForm` at `:28-42` both need `scene` (`festival.scene ?? ''`).
  - `useForm` + `zodResolver(festivalFormSchema)` at `:72-75`.
  - Helpers: `text()` at `:77-91`, `toggle()` at `:93-106`. `TextField` at `:57` excludes only `camping` and `volunteering`, so add `scene` to that exclusion.
  - Fields in order (`:111-135`): Nom, Date de début/fin, Heure de début/fin, Camping (Switch), Style de musique, Cherche des bénévoles (Switch), Lien du festival, Lien de la billetterie, Informations supplémentaires (Textarea), then "Qui vient" (`:136-139`), then Annuler/Enregistrer (`:140-145`).
  - The live "Automatique: <scene>" preview can use `form.watch` on name, musicStyle, camping, dates and notes (FR-027/FR-028).
- `src/components/ui/` has no `select` (only button, checkbox, dialog, form, input, label, popover, sheet, sonner, switch, textarea). Options: a native `<select>` styled with tokens, a radio group, or adding the shadcn `select` through the CLI.
- Callers: `App.tsx:313` (add), `App.tsx:325` (`festivalToForm(viewed)`), `App.tsx:329` (update). The store wrappers are at `store.ts:549-569`.
- UI contract: form mode is listed at `specs/001-festival-calendar-ui/contracts/ui.md:100` and read mode at `ui.md:98`. Add the "Scène" field there with "Automatique" plus the 7 French names (FR-027). The read mode may show the scene too, but the spec does not require it.

## Decisions
- Store scene as an optional key, absent meaning Automatique; never write null or undefined — FR-030 says old festivals read as Automatique with no rewrite. An absent key keeps sameRecord (document.ts:26) and the diff stable after the re-parse on every save (store.ts:457-475). JSON.stringify would drop undefined on disk anyway, but in memory it adds one key and breaks sharing. (alt: scene: SceneKey | null with a default null (needs a migration that adds null to every festival, plus changes to the fixtures); scene always filled with the computed automatic value (loses the 'follows details' behaviour of FR-028 acceptance 2))
- Bump DATA_VERSION 2 to 3 and add a v2 read branch, an in-memory version normalise with no write on load — FR-030 and constitution I demand the bump. Without a v2 branch, store.ts:223 would back up and empty every existing v2 document. Keeping v2 readable also keeps the many version:2 test fixtures valid. (alt: No bump (an optional field is technically backward compatible, but FR-030 requires the bump); bump with a full migrateV2 function (the migration is the identity, so only the version changes))
- Make the zod scene field tolerant (.catch(undefined)) rather than a strict enum — A strict enum makes the whole festival invalid on an unknown key. mergePulled then skips the row (merge.ts:108-109) and readData backs up the whole document (store.ts:223). A future 8th scene from a newer client would make festivals vanish on this client. (alt: Strict z.enum(...).optional(), which is simpler but fragile across versions)
- No SQL migration — festivals.data is opaque jsonb with only an object-type check and a 32 KB check (sql:54, sql:309-311). It is stored and returned as is (sql:240-248, sql:461-463). (alt: Server-side key whitelist, which does not exist today and is not needed)

## Risks
- An old client still open (a stale tab across the deploy) that edits or drags a festival pushes data without scene. The server replaces the whole data (sql:247) and the choice is erased for the whole group. There is no fix on the old code; the exposure is small because there is no service worker, only stale tabs.
- An old tab in the same browser goes read-only once a new tab writes v3 (store.ts:205). This is existing and accepted behaviour, but users with an old tab open will see the 'newer version' banner until reload.
- The version-3 'newer document' fixtures in store.test.ts:109, :287, :351, :373 and store-v2.test.ts:150 silently stop testing read-only after the bump unless they move to version 4.
- zod 4 keeps an explicit `scene: undefined` key from the form output. If the writers spread it into Festival, sameRecord breaks sharing on every save (perf T092 regression).
- A strict enum on scene would drop whole festivals or back up the whole document when it meets an unknown key from a future version.

## Open
- Should the festival card read mode (contracts/ui.md:98) show the chosen or automatic scene, or only the form (FR-027 names only the form)?
- Which picker: add the shadcn `select` via the CLI, a native select, or a radio group of 8 options (phone width 375 px)?
- Accept v2 by relaxing store.ts:223, or add an explicit migrateV2 that only rewrites the version? Both are equivalent; the choice is about readability.
- Should an unknown scene key read as Automatique (tolerant) or invalidate the festival (strict)? This research recommends tolerant.