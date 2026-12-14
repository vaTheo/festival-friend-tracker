# Research notes: data and sync (feature 007, character outfits)

Scope: how an outfit is stored on a person, read from old and newer data, saved, and shared
through the 004 sync. Paths are relative to the worktree root. Line numbers are at branch
`007-character-outfits` as created on 2026-12-11.

## Q1. The Outfit shape on Person

- **Decision**: one optional nested object on `Person`, absent = surprise look.

  ```ts
  /** Stable ASCII keys, never the French labels (labels may change). */
  export interface Outfit {
    shirt: string   // 'own' (Ma couleur) | 'bare' (Torse nu) | a palette '#RRGGBB'
    head: string    // item key or 'none'
    face: string
    hand: string
    back: string
    waist: string
    wrists: string
    // plus any unknown string-valued place written by a newer app, kept as is (Q3)
  }
  interface Person { id; name; color; updatedAt; outfit?: Outfit }
  ```

  - New pure module `src/domain/outfit.ts`: the catalogue (18 items: key, place, French label),
    `OUTFIT_PLACES`, the zod `outfitSchema`, `surpriseOutfit(personId)`, and
    `resolveOutfit(person)` (shirt colour or null for bare, unknown keys mapped to `'none'`).
  - Item keys: `elf-hat`, `mushroom-hat`, `bucket-hat`, `flower-crown`, `led-cat-ears`,
    `alien-antennae`, `top-hat`, `bandana`, `kaleido-glasses`, `totem`, `poi`, `chai`,
    `didgeridoo`, `wings`, `unicorn-backpack`, `flamingo-ring`, `glow-bracelets`, `star-beanie`.
  - Shirt colour stored as the palette hex (same form as `Person.color`, `src/domain/palette.ts:5-18`),
    so `isPaletteColor` (`palette.ts:38`) can check it.
  - When present, all seven known keys are written. Writers never store an explicit
    `outfit: undefined` key (same rule as `scene`, see Q2).
  - The surprise look is NOT stored. It is computed from the person id with the existing
    seeded helpers `fnv1a` / `mulberry32` / `pick` (`src/domain/seed.ts:8,18,29`), seed
    `person:<id>:outfit`, shirt `'own'`. Same on every device and every reload (FR-012).
    This is the same technique the 006 characters already use for accessories
    (`src/features/scenes/engine/characters.ts:369`).
- **Rationale**:
  - The spec makes the outfit a property of the person, absent until first save
    (spec "Key Entities"; US4-2). An optional key gives exactly that: old data has no key and
    nothing is rewritten.
  - Keys instead of French names keep stored data valid if a label is reworded (FR-003 labels
    live in the catalogue only).
  - A nested object reads well and maps 1:1 to the picker rows (FR-001, FR-004).
- **Alternatives considered**:
  - Seven flat fields on `Person` (`outfitHead`, ...). Keeps `sameRecord` flat (see Risks) but
    clutters `Person`, the form and the sync payload; "absent outfit" becomes seven checks.
  - One encoded string (`"own|elf-hat|none|..."`). Flat, but opaque, brittle to extend, and
    unknown parts are hard to keep.
  - Store the surprise look on first load. Rejected: it rewrites old data on load, which the
    store never does (`src/storage/store.ts:219`, US4-2).
  - Shirt as palette name (`'Vert'`) instead of hex. Rejected: `Person.color` is hex; one form.
- **Risks**:
  - **`sameRecord` is flat by contract** (`src/domain/document.ts:19-27`: "a nested object or array
    field would never match and silently lose sharing"). Every save re-parses the stored document
    (`store.ts:450-453`), so every person with an outfit would get a new identity on each save
    and each sync pull. Effects: structural sharing lost (T092 perf regression on scenes and
    calendar), `applySync` writes and fires a storage event on every unchanged pull
    (`store.ts:513-515`), and `mergePulled` stops returning `data` itself (`merge.ts:73`).
    **Required fix**: `sameRecord` compares one nested level of plain objects (non-null,
    non-array values compared with `sameRecord`, everything else with `===`), and its comment is
    updated. Tests: see Q6.
  - Scenes compare casts by `personId` and `colour` only (`src/features/scenes/engine/living-stage.ts:150-152`).
    An outfit change would not rebuild characters (FR-008, 1 s). The cast must carry the
    outfit and `sameCast` must compare it. Same in `castOf` (`src/domain/scene-people.ts:40-46`)
    and `CardStage.tsx:52`. (Rendering lane owns this; flagged here because it is a data-flow gap.)

## Q2. Version 4 or not

- **Decision**: bump `DATA_VERSION` 3 → 4, exactly like 006 did for `Festival.scene`.
  - Readers accept 2, 3 and 4. A 2 or 3 document is read as is (no `outfit` anywhere) and is
    written as 4 by the next save. No load-time rewrite.
  - `> 4` stays read-only with the existing "newer version" banner (`store.ts:205-214`).
  - Change `store.ts:224` to accept `2 | 3 | DATA_VERSION`, and its comment at `store.ts:227`.
  - `emptyData` and the join reset use `DATA_VERSION` already (`store.ts:56`, `src/sync/join.ts:25`).
- **Rationale**:
  - Constitution I: "Every change to the stored format MUST bump `version` and keep older
    documents readable" (`.specify/memory/constitution.md:46-48`). AGENTS.md repeats it
    ("Tout changement du format stocké incrémente `version`"). An optional field is a format
    change: 006 R14 treated `scene?` the same way (`specs/006-living-scenes/research.md:179-185`,
    `specs/006-living-scenes/contracts/storage.md:6-7`).
  - The bump also protects data on one device. A stale 006 tab (version 3) that reads a
    version 4 document goes read-only (`store.ts:206`). Without the bump, that tab would parse
    the people with zod's default strip (`schema.ts:166`), drop every `outfit`, and write the
    stripped document back on its next save.
- **Alternatives considered**:
  - Keep version 3 because the field is optional and old readers ignore it. Rejected: breaks
    the constitution rule and lets a stale tab silently erase outfits (above).
- **Risks**:
  - The bump does not travel through sync: the server stores per-item jsonb, not the document
    version. A 006 device still syncing will (a) drop `outfit` on pull, because its
    `personData` schema strips unknown keys (`src/sync/schema.ts:23`), and (b) push a person
    without `outfit` when it renames or recolours someone, because `personChange` only sends
    `name` and `color` (`src/sync/diff.ts:15`). Latest save wins, so the outfit is erased for
    the group. Same accepted risk as 006 R14 ("a stale tab of the old version that saves a
    festival drops `scene`"). Mitigation: it is a static site, every device gets 007 on its next
    reload; mention it in the release note.

## Q3. Keeping unknown items (FR-015) through parse, save and sync

- **Decision**: tolerant schema that keeps values, not one that drops them.
  - Each slot: `z.string().max(40).catch('none')`. Any string is kept as is, including an item
    key this version does not know. Only a non-string (corrupt) value becomes `'none'`.
  - `shirt`: `z.string().max(40).catch('own')`.
  - Unknown places (a newer app adding, say, `feet`): kept if their value is a string ≤ 40
    chars, at most 16 extra keys; anything else is dropped. Implement as a small preprocess
    or `catchall` so extra keys never invalidate the outfit. Extra values are strings, so the
    one-level `sameRecord` (Q1) still sees equal records as equal.
  - The whole `outfit` field: `outfitSchema.optional().catch(undefined)`, so a malformed outfit
    reads as the surprise look and never invalidates the person. A person that fails parsing is
    skipped in a pull (`src/sync/merge.ts:40-41`) and backs up the whole local document
    (`store.ts:223-225`); neither may happen because of an outfit.
  - Because `.catch(undefined)` leaves an explicit `outfit: undefined` key (checked with zod
    4.6, see "Probe" below), the person schema ends with a `withoutAbsentOutfit` transform, the
    twin of `withoutAutoScene` (`src/domain/schema.ts:99-107, 150`).
  - Display: `resolveOutfit` maps any unknown key to `'none'` ("Rien") and an unknown shirt to
    `'own'`. Data is never changed by display.
  - Picker save: the picker starts from the stored values. A row the person did not touch keeps
    its stored value, even an unknown one, so "Enregistrer" never erases it. Only a row moved
    with an arrow or "Au hasard" gets a new key. (UI lane: the row shows "Rien" for an unknown
    key; first arrow press moves from "Rien".)
  - Sync: widen `PersonData` to `Pick<Person, 'name' | 'color' | 'outfit'>` (`src/sync/types.ts:7`)
    and send `outfit` in `personChange` only when present (`src/sync/diff.ts:15`). The wire
    schema `personData` (`src/sync/schema.ts:23`) must keep `outfit`. Simplest: let it pass as
    an opaque object (as `festivalData` already does, `schema.ts:22`) and let `mergePulled`
    validate with `personSchema` (`merge.ts:51-54`), as the module comment intends
    (`schema.ts:1-3`). The queue in `fft:sync` is parsed by the same `changeSchema`
    (`schema.ts:87`), so a queued outfit change also survives a reload.
- **Rationale**: FR-015 ("an unknown item MUST show as 'Rien' and be kept as it was in the data")
  and the 006 precedent of tolerant reads (R14). Strings are cheap and the server already caps a
  row at 32 KB (Q5).
- **Alternatives considered**:
  - `z.enum(ITEM_KEYS).catch('none')` per slot, like `scene`. Rejected: it replaces the unknown
    item with `'none'` on read, so the next save of that person erases it (violates FR-015).
  - `z.looseObject` with no limit on extra keys. Rejected: lets junk of any shape (nested
    objects, arrays) in from the server, which also breaks the flat `sameRecord` contract.
- **Risks**:
  - A person rename/recolour on a 007 device keeps the outfit only if `updatePerson` keeps it.
    Today it rebuilds the person from scratch: `{ id, name, color, updatedAt: now }`
    (`src/storage/store.ts:172-175`). **Must change to `{ ...p, name, color, updatedAt: now }`**,
    else every colour change on the People screen erases the outfit locally and group-wide.
  - Unknown top-level person keys are still dropped (existing behaviour, `schema.ts:166`). Out of
    scope; same as 006.

### Probe (zod 4.6, run once from the scratchpad against the main repo's `node_modules/zod`)

- `z.object({ outfit: s.optional() })` on `{}` → no `outfit` key.
- `.optional().catch(undefined)` on `{ outfit: 5 }` → `{ outfit: undefined }` (key present).
- A slot `z.string().catch('none')` keeps `'zzz-future'`; `face: 3` → `'none'`.
- `z.looseObject` keeps an extra `feet: 'boots'`.

## Q4. "Ma couleur" follows the person colour (FR-013)

- **Decision**: store the sentinel `'own'`, never the hex the person had at save time. Resolve
  at render time: `shirt === 'own'` → `person.color`; `'bare'` → no shirt; a hex → that hex.
  The default (no outfit, surprise look) is `'own'` too.
  - Dots, bars and name bubbles keep reading `Person.color` directly; they never read the
    outfit. `CastMember.colour` stays the person colour (`src/domain/scene-people.ts:7-11`) and
    a separate resolved outfit travels next to it.
- **Rationale**: US3-3 ("when they later change their person colour, the shirt follows"). A
  colour change already rebuilds characters because `sameCast` compares `colour`
  (`living-stage.ts:151`), so `'own'` follows with no extra work.
- **Alternatives considered**: copy the hex into `shirt` when "Ma couleur" is chosen. Rejected:
  it freezes the colour and breaks US3-3.
- **Risks**:
  - Constitution V: "a person colour MAY appear elsewhere only on something that stands for that
    person" (`constitution.md:89-92`). A shirt in another of the 12 person colours puts friend A's
    colour on friend B's character. The spec accepts this (US3) and keeps the name bubble in the
    owner's colour. The plan should record it in the Constitution Check and make sure no
    identification relies on the shirt alone (SC-006). Owner may revisit.

## Q5. No backend change (confirmed)

- **Decision**: no SQL migration, no SQL test change.
- **Rationale**:
  - `people.data` is `jsonb`, checked only as an object of at most 32 768 bytes
    (`supabase/migrations/20261129000000_fft_sync.sql:58-67`, constraint `people_data` at :67).
  - `fft_apply` checks only that `data` is an object and its size (`:309-311`), then stores it
    verbatim (`:240-248`). `fft_item_json` returns it verbatim on pull and refusal (`:146-149`).
  - Latest-save-wins is per row by `updatedAt` (`:209-250`), so FR-014 "same rule as name and
    colour" holds automatically: the outfit is in the same row.
  - Size: a full outfit adds under 200 bytes per person, far below 32 KB.
- **Alternatives considered**: a separate `outfits` table or column. Rejected: a separate
  timestamp would make outfit and name/colour race independently, against FR-014, and needs a
  migration and new RPC code.
- **Risks**: none server-side. Consequence of "one row": a name change on one device and an
  outfit change on another, both offline, resolve to one of the two whole persons (latest save
  wins on the whole person). This is what US4-3 asks for.

## Q6. Cross-tab and merge behaviour (no change needed beyond Q1-Q3)

- Cross-tab: every `update` re-reads `fft:data` before applying the change
  (`store.ts:443-453`); `diffChanges` is taken against that fresh document (`store.ts:462-464`),
  so another tab's outfit save is never queued twice. Works as is once `sameRecord` is nested-aware.
- Merge: `mergePulled` parses each person with `personSchema` (`merge.ts:40, 51-54`); a refused
  push returns the server row through `addCurrent` (`src/sync/queue.ts:21-27`) into the same
  merge. Works as is once `personSchema` and the wire `personData` keep `outfit`.
- New store transform: `setOutfit(data, personId, outfit, now)` in `src/storage/store.ts`, pure,
  stamped `now`; unknown id → `data` unchanged; outfit equal (`sameRecord`) to the stored one →
  `data` unchanged (no sync change queued for an "Enregistrer" with no change). Exposed as
  `store.setOutfit` and in `useAppData` (`store.ts:676-693`). Deleting a person while the picker
  is open: `setOutfit` on a missing id is a no-op, so the picker can simply close.

## Q7. Which tests must change or be added

Must change (newer-version fixtures move from 4 to 5, as 006 moved 3 to 4):

- `tests/unit/store.test.ts:128, 306, 370, 392, 420`
- `tests/unit/store-v2.test.ts:151`
- `tests/unit/store-sync.test.ts:415`
- `tests/unit/festival-edit.test.ts:114`
- `tests/unit/move-dates.test.ts:109`
- `tests/unit/attendees.test.ts:96`
- `tests/unit/app.test.tsx:50`
- `tests/unit/sync-join.test.ts:205`
- `tests/unit/sync-engine.test.ts:321`
- `tests/e2e/f4-offline.spec.ts:298`
- `tests/unit/store-v2.test.ts:217-` ("fft:data version 3" block): titles saying "loads as
  version 3" / "saved as version 3" now expect 4.

Must widen (helpers that build person wire data by hand, today `{ name, color }` only):

- `tests/unit/sync-merge.test.ts:40`, `tests/e2e/supabase-mock.ts:106`;
  `tests/support/fake-supabase.ts:6,119,277,294` follows the `PersonData` type.

New unit tests (red first, per `tests/AGENTS.md`):

- `tests/unit/outfit.test.ts` (new): catalogue has 18 items over six places with French labels;
  `surpriseOutfit` is stable for one id and varies across ids, uses only known keys, shirt
  `'own'`; `resolveOutfit` maps unknown item → `'none'`, unknown shirt → own colour, `'own'`
  follows `person.color`, `'bare'` → null.
- `tests/unit/schema.test.ts`: person without outfit parses with no `outfit` key; unknown item
  and unknown place kept; corrupt outfit (number, array) reads as absent with no key; corrupt
  slot reads as `'none'`; person never invalid because of an outfit.
- `tests/unit/store-v2.test.ts` (new "version 4" block, mirror of the 006 block): v2 and v3 load
  as 4 without rewrite and without outfits; next save writes 4; unknown item kept after a save
  of another person and after `setOutfit` on another slot; reload keeps structural sharing for
  a person with an outfit (guards the `sameRecord` change).
- `tests/unit/people.test.ts`: `updatePerson` (rename, recolour) keeps the outfit (regression
  for `store.ts:172-175`); `setOutfit` saves, stamps `updatedAt`, no-op on same outfit and on
  unknown id; `useAppData` exposes `setOutfit`.
- Unit test for `sameRecord` (in a document test or `store-v2`): equal nested outfits match,
  a different slot does not, arrays still never match.
- `tests/unit/sync-diff.test.ts`: outfit change queues one person change carrying `outfit`;
  re-parsed identical document queues nothing.
- `tests/unit/sync-merge.test.ts`: outfit survives a round trip (mirror of
  "scene survives a sync round trip", :192); unknown pulled item kept; same row pulled twice
  returns `data` itself (mirror of :216).
- `tests/unit/sync-queue.test.ts` or `store-sync.test.ts`: a queued person change with
  `outfit` survives `fft:sync` reload (`changeSchema`, `src/sync/schema.ts:87`); a pulled
  person with `outfit` keeps it through `pullPayloadSchema` (`tests/unit/sync-transport.test.ts:34`).
- `tests/unit/scene-people.test.ts` (rendering lane): `castOf` carries the outfit; a cast that
  differs only by outfit is not `sameCast`.

E2E (owned by the UI lane, listed for completeness): an outfit saved on device A appears on
device B after one sync through `page.route` (`tests/e2e/supabase-mock.ts`), and opening v3 data
shows everyone with their surprise look (SC-007).

SQL: no change (`tests/sql/` untouched, Q5).

## Docs to update in the same lot

- `specs/007-character-outfits/data-model.md` and `contracts/storage.md` (new), modelled on
  `specs/006-living-scenes/contracts/storage.md`.
- Book: `book/src/specs/architecture/020-data-and-storage.md` (version 4, Person.outfit),
  `065-sync-client.md` and `060-multi-device-sync.md` (person data now carries `outfit`).
