# Performance baseline: feature 003 (Golden Hour)

Reference numbers taken before any product change (tasks T001, T003, research R17).
SC-011 compares the "load to first bar" median of 5 measured after feature 003 with the
"Before" median below, on a comparable machine and load.

## Starting point (T001)

Checked on 2026-11-28, HEAD `3af8fbb`.

1. Every task in `specs/002-fullpage-edit-participants/tasks.md` is `[x]`.
2. Working tree clean at `3af8fbb`. The spec-kit artifacts and constitution v2.0.1 were already
   committed in `3af8fbb` ("003: spec, plan, research, contracts and tasks for the Golden Hour
   design; constitution 2.0.1"), so T001 needed no extra commit. One worktree, empty stash.
3. **Deviation**: the repo was not idle. Feature 003 runs as an orchestrated workflow, so other
   agent sessions were working on the machine during the setup wave. The herdr pane check was
   not done. The orchestrator confirmed that 002 was committed and that no other session was
   changing this tree.
4. **Deviation**: port 5173 was held by a Vite dev server
   (`vite --host 127.0.0.1 --port 5173 --strictPort`) started by another agent session. It
   serves this same working tree, so `npm run e2e` reused it, which `reuseExistingServer`
   allows. It was not stopped because it does not belong to this wave. Port 4173 was free and
   `npm run perf` used it.
5. `npm run typecheck` green. `npm run test` green (143) and `npm run e2e` green (126 passed,
   26 skipped) at `3af8fbb`, per the orchestrator. They were rerun green after T002 to T005:
   143 unit and 126 e2e passed.

## Before (T003)

- Machine: Intel i9-13900H (20 threads), Linux 6.12.118 (Debian), Node 24.21.0.
- Date: 2026-11-28. Commit: `3af8fbb` plus the T003 change to `tests/e2e/perf.spec.ts` only.
- Command: `npm run perf` (production build served on 4173, one worker). Result: 3 passed,
  1 skipped (the drag test runs on desktop only).
- Load caveat: other agent sessions and a dev server were loading the machine during the run.
  That explains why the load medians (about 850 to 900 ms) are well above the "~300 ms" estimate
  in research R17. Compare SC-011 on a machine under the same load, or re-measure both
  sides on a quiet machine.

| Measure | desktop (1280×800) | phone (375×812) |
|---|---|---|
| Load to first bar, 5 samples (ms) | 969 / 868 / 850 / 854 / 841 | 956 / 863 / 920 / 862 / 899 |
| **Load to first bar, median (ms)** | **854** | **899** |
| Scroll steps, 13 × one week (ms) | 88 / 83 / 80 / 86 / 81 / 103 / 83 / 81 / 79 / 94 / 95 / 83 / 76 | 81 / 74 / 88 / 95 / 97 / 86 / 79 / 91 / 77 / 96 / 94 / 124 / 76 |
| Slowest scroll step (ms) | 103 | 124 |
| Open card (ms) | 285 | 221 |
| Toggle attendance (ms) | 211 | 213 |
| Slowest drag step (ms) | 158 | n/a |
| Drop to painted toast (ms) | 294 | n/a |
| Slowest resize step (ms) | 144 | n/a |
| Resize release to toast (ms) | 225 | n/a |

T061 uses `BASELINE_MEDIAN` = 854 ms (desktop), or 854 / 899 ms per project.
