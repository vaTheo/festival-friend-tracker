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

## With scenes (T061)

### Method changes, and the baseline re-measured with them

The first `npm run perf` after T061 failed SC-011 on both projects (desktop 970 > 939 ms, phone
999 > 988 ms), phone included, where scenes never run. Three measurement faults made the numbers
unfit for a 10 % comparison:

1. `expect(bar).toBeVisible()` re-polls at 100 / 250 / 500 ms, so a 50 ms change could move a
   sample a whole step. The page now stamps the frame where the bar becomes visible (rAF loop +
   `page.exposeFunction`, node-side clock, because `page.clock` fakes the page's).
2. The config's `trace: 'retain-on-failure'` snapshots the DOM at every action. It added ~150 ms
   per load and grew with the node count. `perf.spec.ts` now sets `trace: 'off'`.
3. The T003 numbers came from a different machine load.

So the "Before" side was re-measured with the same code as above (`24b4d16`, T003 code, the new
measuring function copied in) in a throwaway worktree, alternating with this tree under the same
load (`E2E_PREVIEW=1`, one worker, `--trace off`). Five runs of the median of 5:

| Run | desktop (ms) | phone (ms) |
|---|---|---|
| 1 | 631 | 658 |
| 2 | 642 | 683 |
| 3 | 622 | 661 |
| 4 | 612 | 647 |
| 5 | 638 | 649 |
| **Median (new `BASELINE_MEDIAN`)** | **631** | **658** |

SC-011 budgets: desktop 631 × 1.10 = 694 ms, phone 658 × 1.10 = 724 ms. The 10 % margin did not
change, and neither did the method on either side.

### What made 003 slower at load, and the fixes

Measured with the frame-stamped probe, warm context, 9 samples each: 003 was +7.6 % on desktop
and +9.5 % on phone with motion allowed, and +15 % with reduced motion.

- Reduced motion: `animation-*: … !important` on `*` made Chrome set up animation style for all
  ~8,700 nodes (+55 ms style recalc). Now scoped to `[class*='animate-']`, the only source of CSS
  animations (`src/index.css`).
- Font swap: Bricolage arrived after the first render and relaid out the whole calendar. Now
  preloaded from `index.html` (−37 ms; desktop +11 % → +5 %, phone +10 % → +4 % in the probe).
- Day chips: the 735 `<span>` chips of the UI contract cost ~23 ms. Kept: removing them changes
  `contracts/ui-delta.md`, and an `inline-block` chip measured the same as `inline-flex`.

### Scroll and drag with scenes animated (desktop, SwiftShader)

The `< 1000 ms` budgets failed with scenes running (one scroll step at 1 109 to 1 171 ms, one
drag step at 1 159 to 1 202 ms). Causes and fixes (book: architecture "Scene Overlay"):

- The governor timed only the main-thread draw, while SwiftShader rasterises in the GPU process:
  draws stayed under 12 ms while frames came 70 ms apart, so the scenes stayed at level 1 forever.
  It now also counts lateness (`gapMs - frameMs`) and counts a long frame for the periods it
  covered. A streak averaging over 48 ms goes straight to still mode, because the level-1
  rebuild of every scene was itself a ~440 ms frame.
- The switch to still mode filled ~10 still targets in one frame (~0.9 s). Now at most 2 per
  draw, the rest drawn directly.
- A kind first scrolled into view compiled its shaders mid-scroll. The engine now prewarms one
  stage per kind, for the canvas and for still targets.
- The drag test started while the engine was still booting, so its first builds and compiles
  landed mid-drag. It now waits for `running` and `data-scenes-ready`, like the scroll loop.

### Timings (2026-11-28, `npm run perf`, i9-13900H, load average ~3.5)

The following two `@perf` runs also passed: desktop load medians 663 / 651 ms, slowest scroll
steps 789 / 856 ms, slowest drag steps 829 / 671 ms; phone 670 / 670 ms.

| Measure | desktop (1280×800) | phone (375×812) |
|---|---|---|
| Load to first bar, 5 samples (ms) | 702 / 686 / 727 / 630 / 632 | 744 / 700 / 661 / 656 / 667 |
| **Load to first bar, median (ms)** (budget 694 / 724) | **686** | **667** |
| Scroll steps, 13 × one week (ms) | 743 / 564 / 854 / 28 / 44 / 43 / 31 / 48 / 56 / 36 / 40 / 31 / 167 | 29 / 31 / 36 / 37 / 49 / 35 / 40 / 36 / 35 / 150 / 24 / 44 / 139 |
| Slowest scroll step (ms) | 854 | 150 |
| Open card (ms) | 308 | 180 |
| Toggle attendance (ms) | 485 | 243 |
| Slowest drag step (ms) | 754 | n/a |
| Drop to painted toast (ms) | 455 | n/a |
| Slowest resize step (ms) | 142 | n/a |
| Resize release to toast (ms) | 264 | n/a |

The margins are thin. The desktop load median is 686 against a 694 ms budget. The first three
desktop scroll steps (animated scenes, before the governor reaches still mode) take up to 856 ms
against 1 000 ms. Under SwiftShader, 003 scenes cost as much as the governor lets them. On a GPU
these steps take what the phone steps take.

### With the card stage (T073, 2026-11-28, `npm run perf`)

Story 5 adds the card stage (second engine, created after the sheet's open animation) and the
gags. The card-opening time is reported only (no cut, owner decision 2026-11-28).

| Measure | desktop (1280×800) | phone (375×812) |
|---|---|---|
| Load to first bar, median of 5 (ms) (budget 694 / 724) | 680 (722 / 722 / 680 / 654 / 634) | 689 (711 / 752 / 670 / 689 / 676) |
| Slowest scroll step (ms) | 862 | 148 |
| **Open card (ms)** | **326** (308 before) | **196** (180 before) |
| Toggle attendance (ms) | 759 | 192 |
| Slowest drag step (ms) | 825 | n/a |
| Drop to painted toast (ms) | 482 | n/a |

The card scene starts after the measured card paint, so the open-card time barely moves. Toggle
attendance on desktop rose (485 → 759 ms, under the 1 s budget), probably because the attendee
change now also rebuilds the card scene (one run, not isolated); T079 re-measures on the final tree.
