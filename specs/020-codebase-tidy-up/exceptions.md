# Exceptions: Whole-codebase tidy-up

What the tidy-up keeps on purpose, each row with its reason (data-model.md, Exception list).

## Files over 400 lines kept

At most 5 rows.

| File | Lines | The single job it does | Why a split would read worse |
|---|---|---|---|
| `src/features/scenes/engine/scene-engine.ts` | over 550 | `createSceneEngine`: one closure (about 380 lines) that owns the canvas, the stage map, the frame loop, hover and context loss, plus the public types of the engine | The closure's functions share its state (stages, timers, hover, loss history); split, each piece would take that state as parameters and the call shapes would change. Moving out only the types and the warm-up samples leaves the file over 400. Its path is a `check-bundle.mjs` literal |
| `src/features/scenes/engine/living-stage.ts` | over 550 | `Living`: one class (about 400 lines) that builds, poses, paints and frees one festival stage, with its interface | Its methods share the private fields (cast, leavers, farewells, drawer, accents, clicks); the class alone is over 400 lines, so moving the interface and the small helpers out would not bring it under the limit and would split one job |

## Spec references kept in shipped text

| Where | Kept | Why |
|---|---|---|
| `src/features/scenes/engine/shaders.ts`, the sky fragment shader's moon comment | "(T3)" | The comment sits inside the GLSL template string, so it is part of the shipped shader text; editing it changes the bundle and the compiled program source, which a tidy-up does not do |

## Code used only by tests kept

| Symbol | The rule or guard it serves |
|---|---|
| `DOT_EDGE` (`src/domain/golden-hour.ts`) | Token mirror guard: `tests/unit/contrast.test.ts` pins the dot edge to `INK` and its contrast on every background (constitution V, ADR-0005) |
| `CSS_TOKENS` (`src/domain/golden-hour.ts`) | Token mirror guard: `tests/unit/tokens.test.ts` checks each entry against `:root` in `src/index.css`, `tests/unit/bar-colors.test.ts` reads it too (constitution V, ADR-0005) |
| `swayingFlower` (`src/features/scenes/engine/accent-living.ts`) | Planned work: the swim `SCENE.md` lists "A swaying flower as a moving part" under "Ideas not used yet"; its cases in `tests/unit/scene-decor.test.ts` (`accents`) stay |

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
| `lightBeam` case in `accents` › `pure in time` and `one draw each` (tests kept) | `tests/unit/scene-decor.test.ts` | `lightBeam` removed (T025); dance-circle draws its own beams in `decor.ts` |
| `flowerBorder` call in the `backdrop()` helper (tests kept) | `tests/unit/scene-decor.test.ts` | `flowerBorder` removed (T025); the backdrop keeps two `flowerPatch` rows so the colour and merge tests still see flowers |
