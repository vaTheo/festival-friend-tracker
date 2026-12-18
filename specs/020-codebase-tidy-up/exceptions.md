# Exceptions: Whole-codebase tidy-up

What the tidy-up keeps on purpose, each row with its reason (data-model.md, Exception list). Rule (spec SC-007, SC-009): an item an audit finds is either fixed as a verified step or listed here; a row is added by the step that keeps the item and checked by that wave's review, and the final audits (T079) found nothing outside this page.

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
| `pickText` (`src/domain/contrast.ts`) | Contrast rule guard: `bar-colors.ts` fixes each pair's text colour in the table, and `tests/unit/bar-colors.test.ts` pins that table to `pickText` (ADR-0005, 003 data-model); `tests/unit/contrast.test.ts` tests the rule itself |
| `SCENE_DECOR_COLORS` (`src/domain/golden-hour.ts`) | The decor colour table: `tests/unit/scene-colors.test.ts` checks every decor, animal, flower and stone colour is in it and that no two of its colours sit too close |
| `SETTLED` (`src/features/scenes/engine/ambiance-acts.ts`) | The campers' still window of the "before" loop, written beside `BEFORE_LOOP`: `tests/unit/scenes/ambiances.test.ts` and `ambiance-outfits.test.ts` sample the loop against it, and the "before" captures are taken inside it |
| `ONE_HAND_ACTS` (`src/features/scenes/engine/ambiance-acts.ts`) | Act list checked against the scene book: `tests/unit/scenes/ambiance-outfits.test.ts` compares it with the "Outfit items" block of `specs/006-living-scenes/scenes.md` |
| `TWO_HAND_ACTS`, `ONE_HAND_ACTS` (`src/features/scenes/scenarios/dance-circle/pose.ts`) | Act lists the dance-circle `SCENE.md` names as checked by a unit test: `tests/unit/scenes/dance-circle.test.ts` compares them with the "Outfit items" lines and iterates them |
| `BUSY_HAND_ACTS` (`src/features/scenes/scenarios/games/acts.ts`) | Act list the games `SCENE.md` names as checked by the unit test: `tests/unit/scenes/games-outfits.test.ts` compares it with that list |
| `HAND_ACTS` (`src/features/scenes/scenarios/parade/index.ts`) | The parade `SCENE.md` "Busy hands" list: `tests/unit/scenes/parade-outfits.test.ts` compares it with that line |
| `TWO_HAND_ACTS` (`src/features/scenes/scenarios/spin-jam/index.ts`) | Act list checked against the scene's book: `tests/unit/scenes/spin-jam-outfits.test.ts` compares it with the "Outfit items" list of the spin-jam `SCENE.md` |
| `ANIMAL_KINDS` (`src/features/scenes/engine/animals.ts`) | A list the test iterates: `tests/unit/scene-decor.test.ts` builds every animal kind into its backdrop for the colour and determinism checks |
| `resetAmbianceOverrides` (`src/features/scenes/overlay/ambiance-store.ts`) | Test-only reset of the module's override map: `tests/unit/ambiance-store.test.ts` and `ambiance-switch.test.tsx` need it between tests (the store is a module singleton) |

## Copies not merged

| Where | The shared helper it repeats | Why it stays |
|---|---|---|
| `src/domain/scene-people.ts`, `changeProgress` (`Math.min(1, Math.max(0, …))`) | `clamp` in `src/domain/motion.ts` | `scene-people.ts` is reached statically from the calendar (`use-stages.ts`, `StageMarker.tsx`, `CardStage.tsx`, `OutfitPreview.tsx`), while `motion.ts` is reached only through the scene engine's `import()`; the import would pull `motion.ts` into the calendar's static graph |
| `src/features/calendar/dots.ts`, `visibleDotCount` (`Math.max(0, Math.min(count, …))`) | `clamp` in `src/domain/motion.ts` | The same chunk reason (calendar code), and the bounds are applied in the other order (`max` outside), so the two only agree while `count ≥ 0` |
| `src/features/scenes/scenarios/games/reactions.ts`, `offX` and `leaverSpot` | the kit's `goodbyeExit` and `goodbye` path | `offX` also places the newcomers' entry; `leaverSpot` walks the leaver towards `EXIT_Z` (the kit keeps its depth) and has no 0.1 s floor on the walk time, so it is another path, not a copy |
| `src/features/scenes/scenarios/parade/index.ts`, `GOODBYE_WAVE` (0.6 s) | the kit's `GOODBYE_WAVE_S` (0.7 s) | A different value: the dragon carriers' shorter wave, passed to the kit's `goodbye` as `waveS` and used by `frontExit` |
| `tests/e2e/cross-tab.spec.ts` and `tests/e2e/f2-edit-drag.spec.ts`, `writeFromOtherTab` | each other | The cross-tab copy first opens `about:blank` in the second tab; nothing proves that step is idle for the `storage` event both specs wait on, so the two are not merged |

## Generated folder left as is

`src/components/ui/` is generated by the shadcn CLI and outside the tidy-up (spec non-goal), so its unused or file-local exports stay: the ten never-imported exports of `sheet`, `popover`, `dialog` and `form`, and `buttonVariants`, `DialogOverlay`, `DialogPortal`, `useFormField` (used only in their own file).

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
| `circle puts angle 0 at the front (+z)` (`motion helpers`) | `tests/unit/motion.test.ts` | `circle` removed (T079): no production caller |
| `click timing` › `lastClick finds the latest click on a person at or before time` | `tests/unit/motion.test.ts` | `lastClick` removed (T079): no production caller |
| `rockWall`, `sail` and `totem` pieces in the `backdrop()` helper (tests kept) | `tests/unit/scene-decor.test.ts` | `rockWall`, `sail` (and the `lycraSail` prop only it used) and `totem` removed from the kit (T079); the scenes build their own cliff and totems |
