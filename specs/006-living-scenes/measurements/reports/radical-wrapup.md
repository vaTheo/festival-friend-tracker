# Bolder ideas, tested small: wrap-up report

Wrap-up for the "Bolder ideas, tested small" family (radical). Worktree /home/tvincent/code/festival-friend-tracker-opt-radical, branch opt/radical.

## What I did
- I mined the stopped agent's transcript. The extract is in /tmp/ratatouille/bootstrap-fft-t/opt/radical/wrapup/transcript-notes.txt
- I reverted commit 218bd0e ("TEMPORARY: harness flip on by default"). It broke the "off by default" rule. The revert is commit f044570; I checked the worktree and the branch before committing. Nothing else was pending.
- Typecheck passes: `npx tsc -b` and `npx tsc -p spike/tsconfig.json --noEmit`.
- I ran no new timed benchmark and no new golden run. Golden runs already existed for all three techniques. Suite results already existed for 5 scenes with flip on.
- I ran one short live check with no timing: flip on, in camp and dance-circle, 6 live runs in total. Result: /tmp/ratatouille/bootstrap-fft-t/opt/radical/wrapup/livecheck.txt (script livecheck.mjs in the same folder).
- The dev server on port 5940 is stopped. No process of mine is left.

## Where the numbers come from
All timings are on the real Intel GPU (hw), 16 scenes on the wall, 12 of them animating (ambient12). Each run had 2 repeats. The bench files are in /tmp/ratatouille/bootstrap-fft-t/opt/radical/bench/:
- Before: hw-wall-base.md, and a second run hw-wall-base2.md.
- Run-to-run spread, measured on the two "before" runs:
  - main thread busy: 15.87 % vs 14.21 % (range 12.1 to 16.3 %)
  - GPU process CPU: 22.55 % vs 23.5 %
  - So differences under about 2 to 3 points mean nothing.

## 1. Flip-book (flip)
- **What it is:** each animated scene records a 2-second loop once (24 pictures at 12 fps), then replays the pictures instead of drawing 3D. Hovering a scene switches back to live drawing.
- **Switch:** wall `opt=flip`, harness `opt=flip`. Off by default.
- **Commits:**
  - 8857792: the flip-book itself
  - bca2cb0: seam probe
  - 5edf422: picture layers placed under the festival bars
- **Gain, with everything animating** (hw-wall-base.md → hw-wall-flip.md):

| Measure | Before | After |
|---|---|---|
| Main thread busy | 15.87 % | 4.31 % |
| GPU process CPU | 22.55 % | 9.35 % |
| Page process CPU | 23.4 % | 9.85 % |
| Draw calls per second | 4,080 | 0 |
| Memory (heap) | 60.5 MB | 42 MB |

- **Gain while one scene is hovered:** main thread busy 16.06 % → 8.6 %.
- **Start-up cost of recording the loops:** not measured.
- **Memory of the recorded pictures:** about 143 MB for 14 scenes, between 5.5 and 38.6 MB per scene. This is the sum of the "MB" column in /tmp/ratatouille/bootstrap-fft-t/opt/radical/seam.json. I did not check whether this sits in GPU memory or in normal memory.
- **Pictures:** /tmp/ratatouille/bootstrap-fft-t/opt/radical/golden/flip-compare.txt
  - 84 of 86 pictures differ, but only in the bottom water strip (rows 192 to 221).
  - The largest difference is 15 out of 255. It cannot be seen: compare the two halves of /tmp/ratatouille/bootstrap-fft-t/opt/radical/zoom-flip-bottom.png.
  - The two 16-scene wall pictures are identical.
- **Loop seam:** at the end of each loop, the picture jumps back to the start (seam.json).
  - That jump changes 2 to 3 times more pixels than a normal step.
  - Worst cases: parade, 23 to 25 % of pixels at the jump vs 7 to 10 % per normal step; living-festival with 12 people, 22 % vs 13 %.
  - So a visible pop every 2 seconds is likely in busy scenes. Acts longer than 2 seconds get cut and repeat.
- **Tests:** with flip on, 15 of 16 pass in each of 5 scenes: dance-circle, spin-jam, camp, games and living-festival (/tmp/ratatouille/bootstrap-fft-t/opt/radical/suite.log). The swim run had not finished.
  - The failing test is always test 13. Its live part waits for the scene clock to reach 2 seconds, but the replayed clock loops from 0 to 1.97 seconds and never reaches 2.
  - My live check confirmed this for camp and dance-circle: no page or console error, the right number of characters, and the clock stays between 0 and 1.97 seconds.
  - So the failure comes from the test, not from a crash. But the test would need a change.
- **Risks:**
  - memory (about 143 MB)
  - a visible pop every 2 seconds
  - acts longer than 2 seconds are cut short
  - recording time at start-up is unknown
- **Effort in the real app:** medium.
- **Verdict:** keep, with conditions:
  - a loop length that matches each scene's real cycle, or a seam check per scene
  - a memory cap (record smaller pictures, or only for visible scenes)
  - test 13 adapted to the looping clock
  - The combine run must measure start-up and memory.

## 2. Cross-fade (xfade)
- **What it is:** ambient pictures are drawn at half rate, and the browser blends each new picture over the previous one.
- **Switch:** wall `opt=xfade`, harness `opt=xfade`.
- **Commit:** 49136fe.
- **Gain: negative.** With everything animating (hw-wall-base.md → hw-wall-xfade.md):

| Measure | Before | After |
|---|---|---|
| Main thread busy | 15.87 % | 57.36 % |
| GPU process CPU | 22.55 % | 178.65 % |
| Page process CPU | 23.4 % | 108.9 % |

- **Pictures: fail.** /tmp/ratatouille/bootstrap-fft-t/opt/radical/golden/xfade-compare.txt
  - Characters show double, like ghosts.
  - Up to 13.9 % of pixels differ, with differences up to 249 out of 255.
  - See /tmp/ratatouille/bootstrap-fft-t/opt/radical/zoom-xfade-camp-days7.png: the bottom half shows ghosted characters.
- **Tests:** not run.
- **Verdict:** drop. It is both slower and visibly different.

## 3. Worker with OffscreenCanvas (worker)
- **What it is:** all wall scenes are drawn in one background worker instead of on the page's main thread.
- **Switch:** wall `opt=worker`.
- **Commits:**
  - 8a7ed0b: the worker
  - 3c08437: probe that counts the worker's frame callbacks
  - a3b936a: worker paced at 60 Hz
- **Gain, paced version, with everything animating** (hw-wall-base.md → hw-wall-worker-paced.md):

| Measure | Before | After |
|---|---|---|
| Main thread busy | 15.87 % | 1.96 % |
| Page process CPU | 23.4 % | 19.65 % |
| GPU process CPU | 22.55 % | 47.8 % (worse) |
| Time to first picture | 1,348 ms | 3,145 ms (worse) |

- Start-up comes from hw-startup-base3.md (before) and hw-wall-worker-paced.md (after).
- The unpaced version is worse: GPU process CPU 60.6 %, because the worker ran about 13,500 frame callbacks per second (transcript-notes.txt).
- Draw calls per second fell from 4,080 to 1,227, but I do not know why. They may be under-counted.
- **Pictures:** 0 of 86 differ (transcript-notes.txt, golden/worker run).
- **Tests:** the Playwright suite was not run with the worker on.
- **Risks:**
  - WebGL in a worker needs Safari 17 or later, and on Mac only macOS 14 or later (web research in the transcript).
  - Hover, click and the speech bubbles must be forwarded from the page to the worker.
- **Effort in the real app:** large.
- **Verdict:** not proven. The main thread is freed, but the total CPU and the start-up time get worse.
  - One measurement would settle it: total CPU (page + GPU process + worker) and start-up, paced worker against the "before" run, in the same quiet session, ideally also on a phone.

## Web research conclusions (from the transcript)
- **WebGPU:** dead end for now.
  - Supported: Chrome Android 121+ (Android 12+), Safari 26 / iOS 26.
  - Firefox on Linux and on Android is still in progress.
  - It would not remove our cost, which comes from the number of scenes and draws.
- **Impostors** (flat pictures standing in for 3D objects): dead end. They suit far-away crowds; our characters are close and large. The flip-book is in effect a whole-scene impostor.
- **Vertex animation textures:** mentioned only from general knowledge, not sourced, not tried.
- **OffscreenCanvas in a worker:** feasible, but needs a fallback to drawing on the page. Tested above as "worker".

## Best combination of this family
Flip-book alone. The worker draws nothing while flip replays, so it adds nothing on top of flip.

## What did not work
- Cross-fade: slower and ghosted.
- Worker: no clear gain, more total CPU, slower start-up.
- WebGPU and impostors: dead ends.

## Switches for the combine agent
- Turn on wall `opt=flip` (and harness `opt=flip` for picture checks). Leave `opt=xfade` and `opt=worker` off.
- In that run, measure start-up and memory, and check the loop pop on parade and living-festival.
- In the full suite, expect test 13 to fail on the clock wait. That comes from the test, not from the scene (see above).