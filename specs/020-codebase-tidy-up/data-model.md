# Data model: Whole-codebase tidy-up

The app's stored data does not change (`fft:data` stays at version 4, `fft:me` and `fft:sync` unchanged). The entities below are the working records of the feature itself. All live under `specs/020-codebase-tidy-up/` except the baseline images.

## Baseline

Recorded once in W0 on `main` 6bba543. Never edited afterwards except to class a capture as noisy (with a note in `steps.md`).

| File | Content |
|---|---|
| `baseline/captures.json` | one row per capture: `file`, `project`, `sha256`, `class` (`stable` or `noisy`), `allowance` (`pixels`, `maxDelta`, and for noisy ones `box`) and for noisy ones the `cause` (`scene-time`, `corner`, `antialias`, `new-id`, `layout-race` or `scroll`) |
| `baseline/poses.json` | per scene × cast size (1, 2, 5, 8) × ambiance × time: each character's position, rotation and limb angles rounded to 1e-4; per stage the mesh and triangle counts |
| `baseline/numbers.json` | sizes (total JS, total CSS, entry chunk; raw and gzip; list of chunks statically reached from the entry), `perf` medians (load, scroll, card open, toggle; desktop and phone), `bench` counts per scene (draw calls, triangles, GL objects), frame times (informative) |
| `baseline/tests.json` | per suite (unit, e2e desktop, e2e phone, scenes, sql): number of tests, and the list of titles (the format of `specs/017-faster-tests/baseline-e2e.json`) |
| `.tidy-baseline/` (git-ignored) | the capture images themselves, two runs |

Rule: a capture is `stable` when the three runs on unchanged `main` are byte-identical.

## Step

One row of work, numbered as a task (`T0NN`), recorded in `steps.md` in the format of [contracts/verification.md](./contracts/verification.md).

| Field | Meaning |
|---|---|
| class | D, T, S, U or G: decides the evidence required |
| searched | the patterns run and what they found, before any edit |
| changed | what was done |
| kept as is | what the search found but the step left, with the reason |
| evidence | the result of each required check |
| removed tests | none, or each with its justification |

States: `planned` → `searched` → `changed` → `verified` → `merged`; or → `dropped` with the reason. A step never goes from `changed` to `merged`.

## Exception list

`exceptions.md`, two tables:

- **Files over 400 lines kept**: file, lines, the single job it does, why a split would read worse. At most 5 rows.
- **Code used only by tests kept**: symbol, the rule or guard it serves.

## Wave

A group of steps delivered as one pull request from a short-lived branch `020-wN-<name>` off `main`. A wave is merged when all its steps are `verified` or `dropped`, the pull-request gate passes and CI is green.

## Audit

The five checks of 2026-12-17 (dead code, duplicates, layout, documentation against code, agent documentation), rerun in W10 with the same prompts. Their first results are Part 2 of [research.md](./research.md); the rerun results are appended to `steps.md` as the closing evidence. Target: zero items outside the exception list.
