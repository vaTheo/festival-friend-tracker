# Data and Storage

The field tables and the full JSON example live in the spec folder; this page gives the
shape and the guarantees. Sources: [data-model.md](../../../../specs/001-festival-calendar-ui/data-model.md),
[contracts/storage.md](../../../../specs/001-festival-calendar-ui/contracts/storage.md); version 3 delta:
[006 contracts/storage.md](../../../../specs/006-living-scenes/contracts/storage.md); version 4 delta:
[007 contracts/storage.md](../../../../specs/007-character-outfits/contracts/storage.md).

## Entities

- **Festival**: name, `startDate` / `endDate` (`YYYY-MM-DD`, inclusive), optional times (card only), camping, music style, volunteering, event and ticket links, notes, optional `scene` (feature 006: one of the seven scene keys, absent = Automatique), timestamps.
- **Person**: name (unique, case-insensitive), one of 21 colours (the 20 of feature 009, then Chartreuse `#7FFF00` added after it; the dot and shirt colour, [ADR-0011](700-adr/ADR-0011-shirt-colour-is-dot-colour.md)), optional `outfit` (feature 007: `{ shirt, item }`, one shirt choice and one of 18 items; absent = plain character in the person's own colour), `updatedAt`.
- **Attendance**: a unique (festivalId, personId) pair with its `updatedAt`: a festival has `0..*` attendances, a person has `0..*` attendances, each attendance has exactly one festival and one person.
- **Identity**: the person id chosen in this browser; not part of the shared document.

Vocabulary: `.specify/memory/glossary.md`.

## Keys

| Key | Content |
|-----|---------|
| `fft:data` | `{ version: 4, festivals, people, attendance }`, validated with zod on load |
| `fft:me` | person id of the identity, or absent |
| `fft:data:backup-<timestamp>` | raw value kept when `fft:data` could not be read, or before a sync join replaces a non-empty document |
| `fft:sync` | sync state (feature 004, only in a configured build): token, cursor, waiting queue, last outcome; see [Sync Client](065-sync-client.md) |
| `fft:sync:backup-<timestamp>` | raw value kept when `fft:sync` could not be read |

## Guarantees

- Every change writes the whole document (the data is tiny: tens of festivals).
- Missing key: empty document. Unknown fields are dropped. Attendance rows pointing to a missing festival or person are dropped on load.
- Unreadable JSON or failed validation: the app opens empty, shows "Données illisibles, le calendrier repart de zéro", and keeps the raw value as a backup.
- A `version` higher than the app knows: read-only mode with a message, nothing is overwritten.
- Version 1 (before feature 004) still opens: people and attendance rows get `updatedAt = 1970-01-01T00:00:00.000Z` in memory, older than any real save so any stamped change wins once devices merge; nothing is written on load and the next save stores the current version (no backup, nothing is lost). The v1 zod schema (`appDataV1Schema`) exists only for this migration.
- Version 2 (before feature 006) is version 3 without any `scene`: read as is (every festival Automatique), nothing written on load, the next save stores version 3.
- Version 3 (before feature 007) is version 4 without any `outfit`: every person reads as a plain character, nothing written on load, the next save stores version 4. A version 2 document reads the same way.
- `Person.outfit` is tolerant ([ADR-0010](700-adr/ADR-0010-outfit-items-in-scene-engine.md)): a non-object reads as absent; a non-string `shirt` or `item` reads as `own` / `none`; an item this app does not know (a newer app) is kept in the data and shown as "Rien"; extra keys (strings up to 40 characters, at most 16) are carried through a save; the `skin` extra (feature 012) is one of `SCENE_SKIN`, read case-insensitively, and anything else reads as the seeded tone; the `hair` extra (feature 019) is one of the eleven `SCENE_HAIR_CHOICES`, read case-insensitively, anything else reads as the seeded hair, with no document version bump and kept by `keepOutfitExtras` like `skin`. An outfit never invalidates a person, never backs up the document and never makes a pulled person be skipped. `setOutfit` writes both known keys, stores `own` or `bare` only (feature 009: a palette hex shirt is a legacy value read as `Person.color` by `shirtAsColour` at the end of `personSchema`, never written, nothing written at load), and writes nothing when the outfit is unchanged. `updatePerson` keeps the outfit. Saving the plain look counts as choosing (it ends the invitation). The resolved outfit and the look key are derived (`src/domain/outfit.ts`), never stored.
- `Festival.scene` is tolerant: an unknown value (a newer app, a typo) reads as absent, never invalidates the festival or backs up the document. Automatique is stored as no key: the zod schema and the festival writers drop an explicit `scene: undefined` (zod 4 keeps it), so a record read back stays `sameRecord` with the one written and the sync diff queues nothing for it.
- Every action stamps `updatedAt` with its `now` on each festival, person or pair it creates or changes; a pair that `setAttendees` keeps keeps its stamp. These stamps are the "latest save" time of each item for the sync of feature 004 ([ADR-0008](700-adr/ADR-0008-supabase-sync.md)).
- A save re-reads and re-parses the stored document; `shareUnchanged` gives back the previous objects for every unchanged festival, person and row (T092), so a "Je viens" only renews the attendance array.
- A failed write (quota or storage blocked): "Impossible d'enregistrer : le stockage du navigateur est indisponible", and the change is rolled back in the UI.
- `fft:me` pointing to a missing person is cleared on load.

## State changes

- The add form pre-ticks the chosen identity in "Qui vient"; saving sets exactly the ticked people as coming (feature 002, `setAttendees`). The store never marks anyone implicitly.
- Dragging or stretching a bar (desktop) changes only `startDate` / `endDate` through `moveFestivalDates`; times, people and the rest stay. "Annuler" puts the old dates back only if the festival still has the moved dates (another tab may have changed it).
- Deleting a festival removes its attendance; deleting a person removes their attendance and clears the identity if it was them.
- Renaming or recolouring a person updates every dot, since dots read from the person (`dotColour`: the colour, or white while topless).

## Implementation

| Module | Job |
|---|---|
| `src/domain/edits.ts` | the pure edits `(data, …) => AppData` (`addFestival`, `setAttendees`, `setOutfit`…) and `emptyData` |
| `src/domain/schema.ts` | the zod schemas, the v1 schema used only for migration |
| `src/storage/keys.ts` | key names, the banner messages, `StorageLike`, `AppState` and `AppStore` |
| `src/storage/read.ts` | read, migrate, back up and restore over an injected storage; loading never writes a valid document |
| `src/storage/store.ts` | the live store: `createAppStore`, `getAppStore`, `browserStorage()` (the only place naming `localStorage`), the write order and rollback, the cross-tab listener |
| `src/features/shell/use-app-data.ts` | `useAppData()`, the React hook over the store |

`src/storage/` imports no React; `src/sync/` imports nothing from it (the engine declares the store port it needs). Why localStorage and how tabs stay in sync: [ADR-0002](700-adr/ADR-0002-localstorage-and-cross-tab-sync.md).
