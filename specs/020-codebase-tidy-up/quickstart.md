# Quickstart: validating the tidy-up

How to prove, at any point, that the app is unchanged and that the goals are met. Rules and tolerances: [contracts/verification.md](./contracts/verification.md). Commands run from the repository root; if port 5173 is busy, set `FFT_DEV_PORT`.

## 1. Record the baseline (W0, once, on `main` 6bba543)

```bash
npm run screenshots                       # screens, desktop + 1920 + phone
npm run screenshots -- --grep @gallery    # every scene × cast × ambiance
node scripts/compare-captures.mjs save .tidy-baseline/run-1
# same two capture commands again, twice, then:
node scripts/compare-captures.mjs save .tidy-baseline/run-2
node scripts/compare-captures.mjs save .tidy-baseline/run-3
node scripts/compare-captures.mjs classify .tidy-baseline/run-1 .tidy-baseline/run-2 .tidy-baseline/run-3 \
  > specs/020-codebase-tidy-up/baseline/captures.json   # then name the cause of each noisy row
# a fresh run that fails `check` only on noise is saved as run-4, run-5… and classified with the others
# (the T006 re-recording used run-1 to run-9)
npm run poses -- --write                  # baseline/poses.json
npm run build && node scripts/check-bundle.mjs   # sizes → baseline/numbers.json
npm run perf && npm run bench             # medians and counts → baseline/numbers.json
```

Expected: every capture classed; each noisy one with a named cause (`scene-time`, `corner`, `antialias`, `new-id`, `layout-race`, `scroll`; see contracts/verification.md), and no more than 10 % without one; `poses.json` identical when written twice.

## 2. Check a step

| The step touched | Run |
|---|---|
| any `src/` or `tests/` file | `npm run quick` |
| a screen module | + `npm run screenshots`, then `node scripts/compare-captures.mjs check test-results/screenshots` |
| a scene module | + the gallery captures and the same `check`; `npm run poses`; `npm run scenes`; `npm run bench` |
| anything in `src/` | + `npm run build && node scripts/check-bundle.mjs`, sizes against `baseline/numbers.json` |

Expected: `compare-captures` prints `N captures, 0 differ, …, 0 missing, 0 extra` and exits 0 (`scene-time` captures are listed in `test-results/compare-report.md` to open side by side with `.tidy-baseline/run-1`); `npm run poses` prints `poses: equal`; the bundle check prints `check-bundle: OK`.

## 3. Check a wave before its pull request

```bash
npm run typecheck && npm run test && npm run e2e
```

plus `npm run pwa` for W3 and W10, `npm run perf` and `npm run test:sql` for W10, and green CI on the pull request.

## 4. Check the goals (W10)

| Goal | Check | Expected |
|---|---|---|
| SC-001 | step 2 in full on the final tree | 0 captures differ beyond allowance |
| SC-002 | `npm run test` (store tests for every stored version) | pass, contents untouched |
| SC-003 | sizes, `perf`, `bench` against `baseline/numbers.json` | within margins |
| SC-004 | step 3 + `baseline/tests.json` against the final counts | only listed removals |
| SC-005 to SC-008 | `npm run test -- layout-rules` | pass; `exceptions.md` has 5 rows or fewer |
| SC-007, SC-009 | rerun the five audits with their original prompts | zero items outside `exceptions.md` |
| SC-010 | the cold-agent check below | 11 of 11 correct |
| SC-011 | read `steps.md` | every merged step has its searched list and evidence |

## 5. The cold-agent check

A fresh agent, no context, one prompt at a time: "You are asked to <task>. Using only the repository's documentation for agents, say where you start (files), which rules apply (cite the document) and which checks you run before committing." Graded against this key; the key names the document that must answer, not its wording.

| # | Task | Must be answered by |
|---|---|---|
| 1 | fix a bar that overflows its day on the calendar | root guide → calendar entry, UI contract, quick run |
| 2 | change how deleting a person edits the stored data | root guide → domain edits, storage rules, unit tests first |
| 3 | change what is pushed to the sync backend | root guide → sync layer, no real project in tests |
| 4 | add a label to the code screen | root guide → French inclusive text rule, UI contract, lazy boundary |
| 5 | change the service worker's update moment | root guide → offline page, `npm run pwa` |
| 6 | speed up a scene | scenes guide → no lowered resolution, measure before and after, bench |
| 7 | add a living scene | scenes guide, procedure "add a scene" |
| 8 | add an outfit item or a picker row | scenes guide, procedure "add an outfit item" |
| 9 | change the stored format | procedure "change the stored format": version, migration, backup, contract, tests |
| 10 | add a database migration | database guide: migration file, `npm run test:sql` |
| 11 | start a new feature | procedure "spec cycle here": numbering, artefacts, gates |
