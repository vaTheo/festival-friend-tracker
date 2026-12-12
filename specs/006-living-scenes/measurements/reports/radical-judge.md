# Bolder ideas, tested small: judge verdict

## Independent check: the "Bolder ideas, tested small" family (radical)

Worktree: /home/tvincent/code/festival-friend-tracker-opt-radical, branch opt/radical, HEAD f044570. Clean at the end. I made no commit. I applied the temporary "flip on" change to `spike/main.ts` only for the test run, without committing it, then reverted it.

What I ran:
- No lock and no timed benchmark.
- No new golden run. The existing golden flip run (07:39) is newer than the last commit that touches the flip-book code (5edf422, 07:22), so I re-used it.
- One frozen-frame motion sequence: flip off and on, 24 frames each, for parade and living-festival with 12 people.
- One Playwright suite run for camp and dance-circle with flip on.
- The dev servers on ports 6060 and 6065 are stopped. No process of mine is left.

Outputs are in /tmp/ratatouille/bootstrap-fft-t/opt/radical/judge/ (`motion/`, `*-seam-css.png`, `*-offon-diff.png`, `golden-*-base-vs-flip.png`, `golden-*-bottom-2x.png`, `suite-flip.log`).

### Verdict table

| Technique | Switch | Claimed gain, and do the files support it? | Pictures | Tests | Hidden costs | FINAL VERDICT |
|---|---|---|---|---|---|---|
| Flip-book | wall `opt=flip`, harness `opt=flip` | Main thread busy 15.87 % → 4.31 %. GPU process CPU 22.55 % → 9.35 %. Page process CPU 23.4 % → 9.85 %. Draw calls 4,080/s → 0. With hover, main thread 16.06 % → 8.6 %. **All these numbers are in** bench/hw-wall-base.md and bench/hw-wall-flip.md. The gain is far larger than the spread between the two "before" runs (main thread 12.1 to 16.3 %, from hw-wall-base2.md). **Two caveats:** (a) The measured window starts after a 2-second settle, so the 2-second recording phase is never in the measurement. (b) The "memory 60.5 → 42 MB" is JavaScript memory only. The recorded pictures are not counted there. The number of WebGL contexts stays at 16. | **Still pictures: invisible difference.** Golden: 84 of 86 differ, only in the bottom strip, by at most 15 out of 255. I opened swim-p0, camp-days1, games-p8-t8 and parade-p8-t3.5 at CSS size and at 2x zoom: they are identical to the eye. **Motion: visible loss.** Every 2 seconds the scene jumps back. In my frames, parade at the jump changes 19.8 % of pixels against about 8 % per normal step. Living-festival changes 12.0 % against about 6.5 %. At CSS size the whole conga and the dragon visibly jump back to another place (parade-seam-css.png, living-festival-seam-css.png). Off against on at the same moment: only a 1-pixel difference along the rounded border, invisible (parade-corner-zoom4x.png). | camp and dance-circle with flip on: 30 passed, 2 failed. Both failures are test 13, a 90-second timeout. The test waits for the scene clock to reach 2 seconds (scenes.spec.ts:302), but the looping clock never passes 1.97 seconds. This confirms the report: a test-side issue, no page error. | **Memory:** about 143 MB of recorded pictures for 14 scenes (sum of the "MB" column in seam.json, checked: 143.1 MB). It grows with the square of the screen's pixel density, so on a phone with density 3 it would be several times more. It is probably in GPU memory (Chrome draws 2D canvases on the GPU), but not measured. **Recording:** every hover-out and every resize records the loop again, which costs 2 seconds of full live drawing. Drag editing (a resize on every move) would record again constantly and re-allocate the pictures. **Hover:** on hover the overlay hides at once, and live drawing can start up to one frame (about 83 ms at 12 fps) later. For that moment the last recorded picture may show (likely, not observed). **Real app:** the code needs one canvas per scene plus an overlay positioned once (`offsetLeft`/`offsetTop`). It does not fit the "one canvas under the calendar" plan without a rewrite. Reduced motion is safe: flip only runs in live mode. | **Accept for ambient scenes only, and needs the final measurement.** It is a large, real CPU saving and still pictures do not change. But the loop jump is clearly visible in busy scenes (parade, living-festival). So it needs a loop length matched to each scene's cycle or a per-scene seam check, a memory cap, and test 13 adapted. |
| Cross-fade | `opt=xfade` | Negative: main thread 15.87 % → 57.36 %, GPU process CPU 22.55 % → 178.65 % (hw-wall-xfade.md). The files support this. | Visible loss: characters show double (xfade-compare.txt). | Not run. | n/a | **Reject.** It is slower and the characters show double. |
| Worker (OffscreenCanvas) | wall `opt=worker` | Main thread 15.87 % → 1.96 %. But GPU process CPU goes 22.55 % → 47.8 % and start-up 1,348 → 3,145 ms (hw-wall-worker-paced.md, hw-startup-base3.md). The draw-call count (1,227/s) is doubtful. | 0 of 86 differ (golden/worker); I did not re-open them. | Not run (no suite with the worker on). | Large effort. Needs Safari 17 or later. Hover, click and the speech bubbles must be forwarded to the worker. | **Reject for now.** The main thread is freed, but total CPU and start-up time get worse. |

### Switches to merge, in order
1. `opt=flip` (wall), only for ambient scenes that are not hovered, and only after the combine run measures start-up and memory.
2. Leave `opt=xfade` and `opt=worker` off.

### Points for the combine agent
- Expect test 13 to fail when flip is on.
- Add a seam check for parade and living-festival. The loop jump is visible today.
- Measure the memory of the recorded pictures (GPU and process), not the JavaScript memory.

### What I could not check
- Start-up and recording cost (no timing allowed).
- Where the 143 MB really sits, and its size on a phone.
- The flash on hover hand-over: I did not observe it, I only read it from the code.
- Scrolling with flip on. The "scroll" benchmark case exists only in the full set, so there is no scroll measurement.
- Swim and the other scenes under the test suite with flip on.
- The doubtful draw-call count for the worker.
- I did not re-open the worker pictures.