# Exceptions: Whole-codebase tidy-up

What the tidy-up keeps on purpose, each row with its reason (data-model.md, Exception list).

## Files over 400 lines kept

At most 5 rows.

| File | Lines | The single job it does | Why a split would read worse |
|---|---|---|---|

## Code used only by tests kept

| Symbol | The rule or guard it serves |
|---|---|

## Removed tests

Tests removed with the production code they alone exercised (T024, T025). None tested a behaviour still in the app.

| Test | File | Why |
|---|---|---|
| `ISO ↔ dd/MM/yyyy` › `parses a displayed date back to ISO` | `tests/unit/dates.test.ts` | `displayToIso` removed (no production caller) |
| `ISO ↔ dd/MM/yyyy` › `returns null for an unreadable or impossible date` | `tests/unit/dates.test.ts` | `displayToIso` removed |
| `visibleWeeks` › `is 4 on desktop and 3 on phone between the limits` | `tests/unit/rows.test.ts` | `visibleWeeks` removed; `computeRowHeight` keeps its own tests |
| `visibleWeeks` › `stays 4 in a tall window and follows the lower limit in a small one` | `tests/unit/rows.test.ts` | `visibleWeeks` removed |
| `isPsyStyle` › 9 cases (`%s is psy`, `"%s" is not psy`) | `tests/unit/scene-pick.test.ts` | `isPsyStyle` removed; `pickScene` matches styles with its own rules |
| `click timing` › `lastAnyClick ignores who was clicked` | `tests/unit/motion.test.ts` | `lastAnyClick` removed |
| `click timing` › `clickPhase is progress within the reaction, null outside it` | `tests/unit/motion.test.ts` | `clickPhase` removed |
| `click timing` › `clickCount escalates only with clicks already made` | `tests/unit/motion.test.ts` | `clickCount` removed |
| `width classes and games` › `narrow: 0, 3-5 and 13+ people` | `tests/unit/scenes/games.test.ts` | `gameOf` removed; the plan per group size is chosen in `reactions.ts` |
| assertions on `sinceChange` in `last leave to empty` and `no change means settled` (tests kept) | `tests/unit/scene-people.test.ts` | `sinceChange` removed |
| assertions on `gameOf` in `game per size and width` (now asserts `layout().roomy` per size), `wide, 15 people` and `narrow, 15 people` (tests kept) | `tests/unit/scenes/games.test.ts` | `gameOf` removed |
