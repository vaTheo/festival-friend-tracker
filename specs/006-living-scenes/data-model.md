# Data model: Living scenes (feature 006)

Stored data changes by one optional field. Everything else is derived at run time and never stored.

## Stored (document `fft:data`, version 2 → 3)

### Festival (changed)

| Field | Type | Rule |
|---|---|---|
| `scene` | `SceneKey`, optional | Absent = "Automatique" (FR-027/028). Never `null`, never an explicit `undefined` key. Unknown value on read → treated as absent (tolerant, R14). |
| other fields | unchanged | see `specs/001-festival-calendar-ui/data-model.md` |

`SceneKey` = `'dance-circle' | 'spin-jam' | 'camp' | 'games' | 'living-festival' | 'swim' | 'parade'`.
French names: Le cercle, Le spin jam, Le camp, La récré, Le festival vivant, La baignade, La parade.

- **Version**: `DATA_VERSION` 3. A version-2 document is read as is (no `scene` anywhere = all
  Automatique) and written as version 3 on the next save; no data is rewritten on load. A document
  newer than 3 is read-only, as today.
- **Sync**: the field travels inside the festival's `data` record like every other field; the server
  stores `data` as opaque JSON (no SQL change, R14). Latest save wins per festival, as today.

## Derived (never stored)

### Ambiance
`'before' | 'during' | 'after'`. `ambianceFor(festival, today)`: `before` when `today < start`,
`during` when `start ≤ today ≤ end`, `after` when `today > end` (local dates, as the calendar).
A viewer override (`Map<festivalId, Ambiance>`) lives in page memory only (FR-026).

### Effective scene
`festival.scene ?? pickScene(festival)`; `pickScene` applies FR-028 in order on name, music style,
notes, camping and length (days = end − start + 1), ignoring case and accents.

### Cast
For one festival: the attendees, in attendance order, each as `{ personId, colour, name }`. No cap.
Characters are keyed by `personId`; looks (hair, accessory) are seeded by `personId`.

### Cast change (`PeopleChange`)
Computed by diffing the previous and next cast by `personId`: `joined: personId[]`, `left: personId[]`,
`at` (scene time). A leaver stays drawn for `FAREWELL_S` (about 2 s) after `at`. A change during a
running change chains, never cuts.

### Stage
One per festival per visible week row, measured from the DOM (`stageSpans`):
`{ festivalId, segment, box, freeHeight, widthClass, castHere }`.
- `widthClass`: `narrow` (< 260 px), `medium` (< 700 px), `wide`.
- Stages under `MIN_DECOR_WIDTH` (40 px) are not drawn.
- `castHere`: true on exactly one segment per festival, `castSegmentOf(festival, dayWidth, today)` (R12):
  among all its week rows (in view or not) ≥ `MIN_CAST_WIDTH` (90 px), the one holding today during
  the festival, else the one with the most days, first on a tie; if none, no segment (cast only in
  the card stage). A row in view that is not that one shows decor only.
- The card stage is one more stage: `segment = -1`, the whole cast, larger pick radius.

### Scenario input (pure)
`(time, festivalId seed, cast, castChange, clicks, ambiance, bounds)` → poses. Same input, same
picture (FR-014). Clicks: `{ personId, time }`, latest wins, kept for 9 s at most.

## State transitions

- Attendance: `none → joined` (walk-in, others wave) → `left` (wave, walk-off, removed after
  `FAREWELL_S`). Under reduced motion: instant swap.
- Ambiance: `derived` ↔ `overridden` (card switch); reload → `derived`. Every change cross-fades about 0.3 s.
- Engine state (unchanged names): `off | loading | running | still | paused | lost | unsupported`.
  Graphics loss: 1st → restore as is; 2nd within 60 s → restore without antialias; 3rd → `unsupported`.
