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

## Final tree (T079, 2026-11-28)

Two `npm run perf` runs back to back at HEAD `d114e5c` (working tree clean, T074 to T077
included), i9-13900H, load average 8.6 then 6.8 (other agent sessions running). Both runs:
bundle check OK (three and the scene engine reached only through dynamic imports;
`scene-engine` chunk 624 kB / 162 kB gzip, entry 819 kB / 249 kB gzip), 3 passed, 1 skipped
(the drag test runs on desktop only).

| Measure | desktop run 1 | desktop run 2 | phone run 1 | phone run 2 |
|---|---|---|---|---|
| Load to first bar, 5 samples (ms) | 731 / 668 / 642 / 631 / 639 | 750 / 682 / 657 / 646 / 634 | 722 / 714 / 666 / 660 / 661 | 741 / 667 / 680 / 674 / 676 |
| **Load to first bar, median (ms)** (budget 694 / 724) | **642** | **657** | **666** | **676** |
| Scroll steps, 13 × one week (ms) | 746 / 563 / 853 / 47 / 269 / 175 / 43 / 49 / 151 / 169 / 55 / 37 / 40 | 782 / 674 / 790 / 43 / 31 / 44 / 40 / 147 / 63 / 59 / 58 / 95 / 149 | 27 / 23 / 35 / 35 / 48 / 137 / 25 / 39 / 146 / 26 / 32 / 148 / 24 | 25 / 146 / 26 / 34 / 33 / 140 / 25 / 35 / 39 / 34 / 36 / 44 / 26 |
| Slowest scroll step (ms) | 853 | 790 | 148 | 146 |
| Open card (ms) | 337 | 356 | 183 | 180 |
| **Toggle attendance (ms)** | **973** | **851** | 358 | 194 |
| Slowest drag step (ms) | 684 | 774 | n/a | n/a |
| Drop to painted toast (ms) | 477 | 482 | n/a | n/a |
| Slowest resize step (ms) | 181 | 168 | n/a | n/a |
| Resize release to painted toast (ms) | 289 | 280 | n/a | n/a |

Verdict:

- **SC-011 met**: desktop medians 642 / 657 ms against 694 ms (+1.7 % / +4.1 % over the 631 ms
  baseline), phone 666 / 676 ms against 724 ms (+1.2 % / +2.7 % over 658 ms).
- **SC-004 met** with scenes animated: every measured interaction is under 1 000 ms.
- **Bundle split met**: `scripts/check-bundle.mjs` OK in both runs.
- **Thin margin, to watch**: desktop toggle attendance is the closest to the budget, 973 ms in
  run 1 (27 ms of margin) and 851 ms in run 2. It was 211 ms before 003, 485 ms with scenes
  (T061) and 759 ms with the card stage (T073). The likely cause is the one noted at T073: an
  attendee change rebuilds the card scene and the calendar scenes on the SwiftShader canvas
  in the same frames. It passes but may fail on a busier machine; deferring the card-scene
  rebuild after the toggle paint (for example in an idle callback) would restore the margin.
  Not changed here (T079 only measures).
- The first three desktop scroll steps (790 to 853 ms) are unchanged from T061 / T073: animated
  scenes before the governor reaches still mode, under SwiftShader.

### Run 3, after the T078 fixes (2026-11-28)

T078 changed two engine files (`scene-engine.ts`: a `paused` engine now clears the canvas instead
of leaving the last scenes over empty weeks; `circus.ts`: festoon poles inside the sky window), so
`npm run perf` ran once more on that tree (load average 7.9): bundle check OK (`scene-engine`
624 kB / 162 kB gzip, entry 819 kB / 249 kB gzip), 3 passed, 1 skipped.

| Measure | desktop | phone |
|---|---|---|
| **Load to first bar, median (ms)** (budget 694 / 724) | **657** (+4.1 %) | **684** (+4.0 %) |
| Slowest scroll step (ms) | 736 | 145 |
| Open card (ms) | 344 | 187 |
| **Toggle attendance (ms)** | **743** | 386 |
| Slowest drag step (ms) | 711 | n/a |
| Drop to painted toast (ms) | 472 | n/a |
| Slowest resize step / release to toast (ms) | 175 / 281 | n/a |

SC-004, SC-011 and the bundle split stay met. The clear on `paused` costs one `clear()` per measure
pass while no stage is visible and nothing otherwise. The thin desktop toggle-attendance margin is
an accepted risk (owner decision 2026-11-28: a failing `@perf` budget is reported, not blocking);
deferring the card-scene rebuild is listed as optional follow-up T083 in `tasks.md`.

### Run 4, after the owner follow-ups T081 and T082 (2026-11-28)

T081 adds bigger crowds: up to 28 dancers, 11 circus acts and 13 campers per week row, and a
16-dancer card stage. T082 adds the desktop page loader. One `npm run perf` ran on that tree at
load average about 8. The bundle check passed (`scene-engine` 625 kB / 162 kB gzip, entry
823 kB / 251 kB gzip): 3 passed, 1 skipped.

| Measure | desktop | phone |
|---|---|---|
| Load to first bar, 5 samples (ms) | 711 / 705 / 670 / 677 / 642 | 744 / 685 / 692 / 689 / 695 |
| **Load to first bar, median (ms)** (budget 694 / 724) | **677** (+7.3 %) | **692** (+5.2 %) |
| Slowest scroll step (ms) | 531 | 159 |
| Open card (ms) | 338 | 185 |
| **Toggle attendance (ms)** | **946** | 248 |
| Slowest drag step (ms) | 243 | n/a |
| Drop to painted toast (ms) | 396 | n/a |
| Slowest resize step / release to toast (ms) | 204 / 301 | n/a |

SC-004, SC-011 and the bundle split are still met. The loader covers the bars but does not delay
them: the calendar renders under it in the same commit, so "load to first bar" still measures the
bars. The desktop toggle-attendance margin is still thin (946 ms, 54 ms under budget), because an
attendee change rebuilds the card scene, which now has up to 16 dancers. The optional follow-up is
still T083. This is reported, not blocking, per the owner decision. The slowest scroll and drag steps
improved over runs 1 to 3, most likely from machine-load noise (one run only).

## Three.js optimisation pass (T084–T088, 2026-11-29)

Owner request: a full Three.js optimisation pass, with the scenes looking the same. Measured with
the report-only scene bench `tests/e2e/perf-scenes.spec.ts` (`npm run bench`: production build,
desktop, one worker, SwiftShader), 3 runs each side, medians; "before" is HEAD `a22b02f`. The
animated-frame windows pin the governor at level 0 (rAF time advances 34 ms per real frame), so
they measure the cost of what the owner sees at full detail. i9-13900H, load average 4 to 10
(other sessions running).

### Scene bench, animated frames (governor pinned at level 0)

| Scenario | Metric | Before | After |
|---|---|---|---|
| 50 festivals (9 stages, 46 characters) | draw calls / frame | 1329 | 459 (−65 %) |
| | triangles / frame | 182k | 172k (−6 %) |
| | uniform calls / frame | 2639 | 776 (−71 %) |
| | `useProgram` / frame | 139 | 148 |
| | rAF CPU avg / p90 (ms) | 18.0 / 25.1 | 5.6 / 6.7 (−69 %) |
| | frame gap avg (ms) / fps | 114 / 8.9 | 76 / 13.2 (+48 % fps) |
| | renderer + GPU process CPU per frame (ms) | 1285 | 1042 (−19 %) |
| | instance matrix upload / frame | 1 KB | 38 KB |
| June fixture (5 stages, 28 characters) | draw calls / frame | 1017 | 336 (−67 %) |
| | rAF CPU avg / p90 (ms) | 14.0 / 19.0 | 3.9 / 4.6 |
| | fps | 10.0 | 15.9 |
| Hadra week (1 stage, 20 characters) | draw calls / frame | 436 | 100 (−77 %) |
| | triangles / frame | 51k | 44k |
| | rAF CPU avg / p90 (ms) | 5.7 / 7.3 | 1.8 / 2.0 |
| | fps | 22.9 | 35.8 |
| Card stage (card open) | draw calls / frame | 219 | 72 (−67 %) |
| | uniform calls / frame | 426 | 100 |

The GPU process (SwiftShader raster) stays the bottleneck: its CPU per second rose (11.0 s →
13.5 s) because it now draws 48 % more frames per second; per frame it costs 19 % less.

### Scene bench, load, toggle, scroll and memory

| Metric | Before | After |
|---|---|---|
| Navigation to `data-scenes-ready` (median of 3 × 3) | 1334 ms | 1215 ms |
| CPU per frame at full detail before the governor steps down | 30.1 ms | 7.8 ms |
| Ready to governor still | 2357 ms (0 → 2) | 4510 ms (0 → 1 → 2) |
| GL programs after load | 26 | 43 (instanced, vertex-colour and target variants) |
| "Je viens" with the card open, click to painted label (median / max of 6) | 520 / 722 ms | 357 / 707 ms |
| Long tasks during the 6 toggles | 24, 2578 ms | 18, 1626 ms |
| Scroll step, 6 months and back (avg / p90 / max) | 1622 / 2260 / 2417 ms | 795 / 978 / 1134 ms |
| Scroll frame CPU p90 | 38.3 ms | 10.4 ms |
| Long tasks during the scroll | 33, 5135 ms | 28, 2527 ms |
| JS heap growth after the scroll round trip | 1.29 MB | 1.20 MB |
| GL objects growth after the round trip: Texture / Buffer / VAO / Program | +18 / +41 / +13 / +2 | +17 / +44 / +19 / 0 |
| Live GL objects in the calendar context: Buffer / VAO | 176 / 55 | 489 / 168 |

- No program is compiled mid-scroll any more (Program growth 0): the prewarm samples now cover
  every program variant (`tests/unit/scene-prewarm.test.ts`).
- Each `InstancedMesh` has its own buffers and VAO, hence more live GL objects; all are freed on
  dispose (unit-tested). The Texture, Buffer and VAO growth after the round trip is not attributed
  (shared caches filled on first use: mapped fabrics, geometry VAOs); a bench with two round trips
  would tell whether it keeps growing.

### Visual check

Captures 24–27 and 31–33 at 1280×800 and 1920×1080 against the "before" set (header band masked,
it is the CSS mandala animation): 27 and 33 identical; scene images 0.09 % to 0.96 % of pixels
differ at threshold 0, 0.004 % to 0.022 % at threshold 24, all single pixels on sub-pixel facets
(eyes, smiles, festoon bulbs) and anti-aliasing of dunes and silhouettes. Every scene crop was
compared by eye: same crowds, poses, props, colours. A second capture of the final tree equals
the first one within the noise floor (25 at 1280: 0.035 % in the Download stage; 31: the card
stage animation phase).

### `npm run perf` on the final tree

Bundle check OK; `scene-engine` 639 kB / 167 kB gzip (625 / 162 before), entry 827 kB / 252 kB
gzip (823 / 251). Desktop runs alternated with HEAD under the same load:

| Measure (desktop) | HEAD run 1 / 2 | Final run 1 / 2 / 3 |
|---|---|---|
| Load to first bar, median of 5 | 666 / 663 ms | 664 / 691 / 666 ms |
| Slowest scroll step | 922 / 1104 ms | 1338 / 1217 / 734 ms |
| Open card | 349 / – ms | – / – / 361 ms |
| Toggle attendance | 863 / – ms | – / – / 986 ms |
| **Slowest drag step** | **247 / 239 ms** | **1036 / 1189 / 981 ms** |
| Drop to painted toast | 389 / 386 ms | 467 / 482 / 491 ms |
| Slowest resize step / release to toast | 178–187 / 289–295 ms | 115–194 / 290–301 ms |

("–": the test stopped at an earlier failing assertion.) Phone: load median 701 ms, slowest scroll
step 145 ms, open card 192 ms, toggle 366 ms.

- **SC-004 desktop fails on the drag step** (budget 1 s), and the first scroll step fails in some
  runs, as it already did at HEAD under this load. Reported, not blocking (owner decision
  2026-11-28).
- Cause of the drag regression: the test starts the drag right after `data-scenes-ready`. At HEAD
  the governor had already turned the scenes still by then (0 → 2 at ~2.4 s), so the drag ran on
  cached still pictures. Frames are now cheap enough that full detail lasts ~4.5 s, so the drag
  start lands on the governor's step down under SwiftShader: a full rebuild of every stage with 3
  characters, now heavier (instance buffers per batch), plus the still-target fills. On a real
  GPU the governor does not step down. A first fix in the pass removed one cause: compiling the
  still-target variants at idle put a blocking compile on that first drag step (1.2 s), so without
  parallel linking they are compiled in the boot again (T088).
- SC-011 met: desktop medians 664–691 ms against 694 ms, phone 701 ms against 724 ms.

## Hover to animate (T089–T091, 2026-11-29)

T090 animates a calendar stage only while hovered (plus a 2.5 s intro, a new festival, a jump and
the card stage); T091 keeps built scenes and still pictures on a governor cap (rebuilt at idle only
when animated); the integrator added the intro `prefill` (an intro-only stage fills its missing
still picture unseen, same per-draw budget). "Before" is HEAD `6546ebe` (optimisation pass) built
in a separate worktree and run alternately with the final tree on the same machine (i9-13900H,
idle, SwiftShader, one worker).

### `npm run perf`

| Measure (desktop) | HEAD runs | Final tree runs (with prefill) |
|---|---|---|
| Load to first bar, median of 5 | 689 ms | 668 / 676 / 675 / 683 ms |
| Slowest scroll step | 557 / 575 / 726 ms | 341 / 1031 / 331 / 298 ms |
| Open card | 365 ms | 344–375 ms |
| Toggle attendance | 1150 / 1017 / 1031 ms | 1141 / 946 / 1090 ms |
| **Slowest drag step** | **1175 / 1076 / 1217 / 1027 ms** | **509 / 542 / 373 ms** (598 / 638 in two earlier runs) |
| Drop to painted toast | 485 ms | 409–467 ms |
| Slowest resize step / release to toast | 194 / 295 ms | 142–188 / 297–343 ms |

Phone: load median 679–697 ms, slowest scroll step 141–151 ms, open card 177–183 ms, toggle
192–362 ms.

- The drag step is about halved (T091 + T090: the drag no longer lands on a full rebuild of every
  stage), but stays above the ~300 ms target under SwiftShader. On a real GPU the governor does not
  step down and none of these paths run.
- Before the intro prefill the T090 tree's first scroll step was 834–1457 ms: the wheel ends the
  intro, and every stage then had to fill its still picture (none was cached while all were live).
  Profile: ~1.7 s of native time waiting on the GPU process for those renders and first-use program
  links. With the prefill it is back under HEAD, with one 1031 ms outlier in six runs (a governor
  step to still mode landing on the first wheel).
- SC-004 desktop still fails on the toggle (946–1141 ms, as at HEAD) and in some runs on one step;
  reported, not blocking (owner decision 2026-11-28). SC-011 met (median 668–683 ms).
- `perf.spec.ts`: on desktop the gesture starts once the hovered stage runs *or* the governor
  already stepped to still mode (level 2 under SwiftShader, where no hover animates); phone moves
  the pointer onto the calendar before the wheel loop (the T090 edit had dropped it, so phone wheels
  hit the header and nothing scrolled).

### `npm run bench`

| Measure | HEAD | Final tree |
|---|---|---|
| 50 festivals, animated: draw calls / frame | 459 | 143 |
| 50 festivals: triangles / frame | 172 k | 48 k |
| 50 festivals: process CPU / frame | 1088 ms | 406 ms |
| 50 festivals: fps (real clock) | 12.9 | 28.3 |
| June fixture: draw calls / frame, fps | 336, 15.3 | 144, 26.2 |
| Hadra week (one stage, hovered or not the same) | 100 calls, 36 fps | 100 calls, 35 fps |
| Load: goto to scenes ready (median) | 1208 ms | 1318 ms |
| Load: ready to still (median) | 4588 ms | 2232 ms |
| "Je viens" with card open: click to paint median / max | 319 / 435 ms | 169 / 290 ms |
| Toggle: long tasks | 20 (2268 ms) | 9 (641 ms) |
| 6-month scroll round trip: step avg / p90 / max | 757 / 893 / 1055 ms | 260 / 363 / 1150 ms |
| Scroll round trip: long tasks | 27 (2443 ms) | 2 (171 ms) |
| GL growth, first trip (Texture / Buffer / VAO) | +17 / +44 / +19 | +17 / +44 / −6 |
| GL growth, second trip (every type) | – | 0 |

The animated-frame windows run on the real clock with the governor pinned at level 0, so "50
festivals" now measures one live stage (the hovered or intro ones) over still blits. The second
round trip grows nothing: no GL leak (T091, open problem 4 closed). "Goto to scenes ready" is
~110 ms longer: the boot now also draws the intro's first fully live frame of every stage.

## Post-merge follow-ups (T092, 2026-11-29)

### Profile (Chrome trace of the production build, desktop, SwiftShader)

The "Je viens" click, card already open and warm, scenes hovered as in `perf.spec`:

- **Click task at HEAD `35a3a91`**: 90–116 ms on a calm machine, 588 ms under load, almost all
  React: FullCalendar re-rendering every rendered week (~105) and every day cell (`formatToParts`,
  props comparisons), followed by a 394 ms compositor commit for the repainted grid.
- **Cause 1, the store**: every save re-reads and re-parses the stored document (another tab may
  have written since), so a toggle gave every festival, person and attendance row a new identity.
  `events`, `dayCellClass` (via `coveredDays(festivals)`) and the scene stage lookups all changed.
- **Cause 2, the calendar**: the attendee dots travelled inside `events[].extendedProps`, so an
  attendance change was a new `events` array (full FullCalendar re-render) even with stable
  festivals. Even with equal props, each parent render runs FullCalendar's option reducer and
  walks the whole tree (`Calendar` is not memoised).
- **Fix** (no visual change): `shareUnchanged` in `store.ts` keeps every unchanged festival,
  person, row and array of the previous state; the dots read an attendee board
  (`features/calendar/attendee-board.ts`, `useSyncExternalStore`) so only the toggled festival's
  bars re-render; `events` depends on `festivals` and `freshFestivalId` only; FullCalendar is
  wrapped in `memo` (all its props are stable). Unit tests: `tests/unit/store-sharing.test.ts`,
  `tests/unit/attendee-board.test.ts` (both red before the code).
- **Click task after**: 20–24 ms (67 ms in one loaded run). The later 394 ms commit is gone.

The first toggle after opening a card is slower than the next ones (both trees): the card stage
boots right after the sheet's open animation, while Playwright waits for the button to be stable,
and that boot compiles the card context's programs synchronously (SwiftShader has no
`KHR_parallel_shader_compile`: `getProgramInfoLog` ~175 ms of JS, then a ~760 ms commit while the
GPU process links and draws). It is not on the toggle path itself and has no fix without a visual
change or a second context kept alive (see research R22).

The drag step: per drag state change FullCalendar re-renders every week from inside its own
`flushSync` (~65–75 ms of JS, unchanged by the memo, which only stops parent renders), and when the
preview takes or frees cells of another stage, that stage's still picture is re-rendered at its new
box (~200 ms in the GPU process). Both are by design (preview owns its cells, 003 T053); deferring
the picture to idle would show a stretched or wrong scene under the preview, refused (beauty first).

### Timings

HEAD `35a3a91` and the T092 tree built side by side and run alternately (one worker, desktop
1280×800, SwiftShader) with a copy of `perf.spec.ts` that toggles five times in a row and skips the
SC-011 load assertion (the shared machine ran other agents' e2e suites: load average 7–26, so the
absolute numbers are higher than an idle `npm run perf`; compare columns, not with older sections).

| Measure (desktop) | HEAD runs | T092 runs |
|---|---|---|
| First toggle after opening the card | 1252 / 1879 / 1943 / 1815 / 1258 / 1196 ms, **median 1536** | 798 / 884 / 1787 / 1857 / 1021 / 975 ms, **median 998** |
| Toggles 2–5 (24 samples) | median 380 ms | median 284 ms |
| Click task (traced, card warm) | median 101 ms | median 22 ms |
| Open card | median ~450 ms | median ~440 ms |
| Slowest drag step (9 runs) | median 446 ms | median 435 ms |

Phone (one run each): toggles 353 / 167 / 144 / 137 / 134 ms at HEAD, 313 / 95 / 97 / 102 / 112 ms
after; scroll and open card unchanged (145 / 188 ms).

- SC-004 desktop toggle: under the 1 s budget in the median, still over it when the machine is
  loaded and the card boot overlaps the click (two of six runs). The drag step is unchanged and
  stays above the ~300 ms T091 target under SwiftShader; on a real GPU programs link in parallel and
  the governor does not step down.
### `npm run perf` at integration (calmer machine, load average 3–5)

Integration run of the T092 + T093 tree against HEAD `35a3a91` (a copy of HEAD, its own `dist/`),
alternately, desktop. The unmodified `npm run perf` on the tree passed 3 of 5 runs; HEAD passed none
of 3 because the SC-011 load-median gate (≤ 694 ms) failed first (HEAD 705–833 ms, tree 668–766 ms):
that gate sits at the noise floor of this machine on both trees. With the load gate off in the
scratch copies only (`tests/e2e/perf.spec.ts` is unchanged):

| Measure (desktop, one toggle) | HEAD | T092 tree |
|---|---|---|
| Toggle attendance | 944 / 1091 / 893 ms, **median 944** | 872 / 922 / 1020 / 880 / 897 ms, **median 897** |
| Slowest drag step | 179 / 245 / 339 / 275 / 365 / 394 ms | 256 / 259 / 474 / 184 / 131 / 254 ms |
| Open card | 404 / 359 / 371 ms | 360 / 399 / 365 / 345 / 362 ms |
| Phone toggle | — | 301 / 307 / 325 ms |

- The `npm run perf` toggle is the first toggle right after the card opens, so it still contains
  the card stage's synchronous shader link (SwiftShader, R22): under 1 s in 4 of 5 tree runs on a
  calm machine, one 1020 ms miss. The steady-state toggle cost (toggles 2–5, click task) is where
  T092 removed the work. SC-004 desktop toggle stays **partially met** under SwiftShader.
- The drag step is unchanged (noise-dominated, 131–474 ms on both trees), as stated above.

## Feature 004, local-only build (T055, 2026-11-29)

`npm run perf` on the 004 branch at the end of Batch 9 (local-only build: `VITE_SUPABASE_*` empty,
so no sync engine runs), i9-13900H, load average 4.8 (10.2 over 5 min, other sessions running),
ports 5183 / 4183. Bundle check OK (no secret key; three and the scene engine only through dynamic
imports). 3 passed, 1 skipped (drag is desktop only).

| Measure | desktop | phone |
|---|---|---|
| Load to first bar, 5 samples (ms) | 748 / 716 / 692 / 674 / 672 | 754 / 756 / 698 / 691 / 699 |
| **Load to first bar, median (ms)** (budget 694 / 724) | **692** | **699** |
| Slowest scroll step (ms) | 440 | 148 |
| Open card (ms) | 358 | 206 |
| Toggle attendance (ms) | 900 | 108 |
| Slowest drag step / drop to toast (ms) | 180 / 413 | n/a |
| Slowest resize step / release to toast (ms) | 185 / 305 | n/a |

- Bundle: entry `index` 852.6 kB / 260.1 kB gzip (819 kB / 249 kB at T079, about +11 kB gzip for
  the sync layer, code screen and indicator, which a local-only build ships but never runs);
  `scene-engine` 641.4 kB / 168.0 kB gzip.
- SC-011 met, desktop with 2 ms of margin (692 against 694 ms, the noise floor noted at T092) and
  phone 699 against 724 ms. Every other measure is within the ranges of the T092 / T093 runs: no
  regression found to investigate. SC-004 desktop toggle 900 ms, under 1 s in this run.

## Feature 004, final head re-run (T060, 2026-11-29)

`npm run perf` re-run on the final 004 head (after the final review fixes T058-T059: storage write
order, join backup dedupe; no rendering change), same machine, load average 9.6 at start (other
sessions running), ports 5183 / 4183. Bundle check OK. 3 passed, 1 skipped (drag is desktop only).

| Measure | desktop | phone |
|---|---|---|
| Load to first bar, 5 samples (ms) | 750 / 719 / 679 / 675 / 688 | 753 / 684 / 718 / 691 / 691 |
| **Load to first bar, median (ms)** (budget 694 / 724) | **688** | **691** |
| Slowest scroll step (ms) | 248 | 150 |
| Open card (ms) | 358 | 211 |
| Toggle attendance (ms) | 874 | 311 |
| Slowest drag step / drop to toast (ms) | 269 / 398 | n/a |
| Slowest resize step / release to toast (ms) | 180 / 306 | n/a |

- Bundle: entry `index` 852.8 kB / 260.2 kB gzip, `scene-engine` 641.4 kB / 168.0 kB gzip (same as T055).
- SC-011 met: desktop 688 against 694 ms (6 ms margin, still thin and within noise), phone 691
  against 724 ms. Every other measure is within the T055 / T092 ranges; SC-004 desktop toggle 874 ms.
