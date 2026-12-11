# Fewer pixels where the eye cannot tell: wrap-up report

WRAP-UP: family "Fewer pixels where the eye cannot tell" (key pixels)
Worktree /home/tvincent/code/festival-friend-tracker-opt-pixels, branch opt/pixels. Nothing was pushed. All my processes are stopped and port 5910 is free.

## Branch state
- The branch builds: `npx tsc -p spike/tsconfig.json` passes on the final head. The earlier type-check break (in spike/shared/pixels.ts) had already been fixed in commit 71c9143.
- The stopped agent left commit b17d07a, "TEMPORARY: scissor on by default". I used it once for the scene suite, then reverted it with a new commit, de17eae. Every switch is off by default again. Nothing else was pending.
- Switches are chosen with the `opt=` page setting, for example `opt=scissor,dpr1` (list in spike/shared/pixels.ts, PIXEL_FLAGS).

## Where the numbers come from
- Fast graphics chip (Intel Iris Xe): /tmp/ratatouille/bootstrap-fft-t/opt/pixels/bench/hw-*.md. Two baseline runs: hw-base.md and hw-base2.md.
- Software drawing, standing in for a weak phone or laptop: sw-base.md, sw-dpr1.md and sw-scissor.md in the same folder.
- Each run is 2 repeats. Values below are the average, with the low-high range in brackets.
- "Graphics CPU" means the CPU used by the browser's graphics process. "Main thread" means how busy the page's main thread is.
- The wall test shows 16 stages; 12 of them animate at 12 frames per second, so the target is 168 frames per second in total.
- No new timed runs were made in this wrap-up.

## Technique 1: scissor (redraw only what moved)
- **What it is:** each frame redraws only the box around the moving characters and effects; the rest of the canvas keeps its old pixels.
- **Switch:** `opt=scissor`
- **Commits:** 443eddc, then the fix 71c9143. The fix recomputes a shape's bounds when its points move; light beams were leaving 3 stray pixels.
- **Size of the box:** 6 to 60 % of a stage (/tmp/ratatouille/bootstrap-fft-t/opt/pixels/dirty.txt).
- **Gain, weak device (software drawing):**
  - Frames: 120 → 167 frames per second. The baseline cannot reach 168; with scissor it almost does.
  - Main thread: 100 % → 52 % (47-57).
  - Graphics CPU: 1292 % → 741 % (700-783), about −43 %.
  - Frames slower than 33 ms: 56 → 21. Frames slower than 50 ms: 56 → 4.
  - Sources: sw-base.md, sw-scissor.md.
- **Gain, fast chip:** within noise.
  - Graphics CPU, 12 stages animating: 24.0-24.3 % → 22.7 % (21.4-24.0).
  - All 16 stages at 30 frames per second: 50.1-52.5 % → 48.6 %.
  - Main thread, 12 stages animating: 15.3-15.6 % → 16.4 %.
  - Sources: hw-base.md, hw-base2.md, hw-scissor.md.
- **Pictures:**
  - Reference pictures: all 86 identical to the baseline (golden/scissor-diff/compare.json).
  - Animate, then freeze: before the fix, 1 stray pixel in 1 of 3 runs. After the fix, 0 differing pixels in 3 of 3 runs, after 4 s, 6 s and 8 s of animation. These are my runs, in /tmp/ratatouille/bootstrap-fft-t/opt/pixels/wrapup/live/.
- **Tests** (camp and dance-circle, scissor on): 28 passed, 4 failed (wrapup/suite-scissor.log).
  - All 4 failures are the same draw-call count. With nobody on the stage the test expects 1 draw call, and scissor makes 0 because nothing needs redrawing.
  - No picture check failed. The dance-circle "same picture" failure from before the fix is gone.
  - The test needs a small update: "at most 1 call" instead of "exactly 1".
- **Risk:**
  - Any shape whose bounds are not tracked leaves a trail on screen.
  - It needs the browser to keep the old picture between frames (preserveDrawingBuffer), which can cost something on some devices.
- **Effort in the real app:** medium.
- **Verdict:** keep, on condition that the test's call count is updated. The gain shows only on a weak device.

## Technique 2: dpr1 (lower resolution for stages nobody is pointing at)
- **What it is:** stages the mouse is not on draw at 1 screen pixel per CSS pixel instead of the full screen density; the stage under the mouse keeps full sharpness.
- **Switch:** `opt=dpr1`
- **Commit:** 61c30ff
- **Gain, weak device (software drawing):**
  - Frames: 120 → 169 frames per second, meeting the 168 target.
  - Main thread: 100 % → 44 % (41-47).
  - Graphics CPU: 1292 % → 656 % (624-687), about −49 %.
  - Frames slower than 33 ms: 56 → 7.5. Frames slower than 50 ms: 56 → 3.
  - Source: sw-dpr1.md. Note: the machine was busy during this run (load 6.95).
- **Gain, fast chip:**
  - Graphics CPU, 12 stages animating: 22.9 % against 24.0-24.3 %.
  - All 16 stages at 30 frames per second: 45.7 % (45.2-46.2) against 50.1-52.5 %, about −9 to −13 %.
  - Main thread, all 16 stages: 27.1 % against 28.7-32.6 %.
  - Source: hw-dpr1.md.
- **Memory** (16-stage wall, not a timing number): drawing buffers 19.3 → 8.6 MB; still pictures 12.9 → 5.7 MB (hw-dpr1.md, start-up table).
- **Pictures:**
  - Reference pictures: all 86 differ, up to 71 % of pixels, because of resampling (golden/dpr1-diff/compare.json).
  - At 2x zoom, characters and edges are visibly softer (crops/dpr1-camp-p8-t8-x2.png).
  - At the size you see on screen, I cannot tell the two apart (crops/dpr1-camp-p8-t8-full.png).
- **Tests:** not run with dpr1.
- **Risk:** slight softness on high-density screens. It is only acceptable because the hovered stage stays sharp.
- **Effort in the real app:** small.
- **Verdict:** keep with a condition. The owner must check by eye, on a real high-density screen, that the wall at its normal size looks the same. That check settles it; if it fails, use dpr125.

## Technique 3: dpr125 (a middle resolution)
- **What it is:** the same idea as dpr1, but at 1.25 screen pixels per CSS pixel.
- **Switch:** `opt=dpr125`
- **Commit:** 61c30ff
- **Gain, fast chip:** graphics CPU for all 16 stages 47.7 % (46.8-48.6) against 50.1-52.5 % (hw-dpr125.md).
- **Gain, weak device:** not measured.
- **Memory:** drawing buffers 19.3 → 13.3 MB; still pictures 12.9 → 8.9 MB (hw-dpr125.md).
- **Pictures:** softer than full resolution, sharper than dpr1 (crops/dpr125-parade-p8-t8-x2.png). The reference-picture comparison was not made.
- **Tests:** not run.
- **Effort:** small.
- **Verdict:** keep as the fallback if dpr1 fails the eye check. Its gain on a weak device is unproven; one software-drawing benchmark run would settle it.

## Technique 4: depth16 (smaller depth memory for the still background)
- **What it is:** the background picture's depth information is stored in 16 bits instead of more.
- **Switch:** `opt=depth16`
- **Commit:** c28075f
- **Gain:**
  - Memory: still pictures 12.9 → 9.6 MB (hw-depth16.md).
  - Time: no change. Graphics CPU 24.75 % with 12 stages animating, 51.25 % with all 16 stages, against the baseline ranges above.
- **Pictures:**
  - All 86 differ slightly: at most 0.26 % of pixels, at character feet and contact shadows (golden/depth16-diff/compare.json).
  - No difference visible even at 4x zoom (crops/depth16-dance-circle-days1-feet-x4.png).
- **Tests:** not run.
- **Risk:** depth flicker on close shapes, which has not been seen.
- **Effort:** small.
- **Verdict:** not proven worth it. It saves 3.3 MB and no time. One owner eye check of the feet in dance-circle would settle it. Low priority.

## Technique 5: msaa (browser edge smoothing)
- **What it is:** turns on the browser's built-in edge smoothing. It improves quality; it does not save work.
- **Switch:** `opt=msaa`
- **Commit:** 376c057
- **Cost, fast chip:**
  - Graphics CPU, all 16 stages: 58.6 % against 50.1-52.5 %, about +12 to +17 %.
  - Graphics CPU, 12 stages animating: 26.6 % against 24.0-24.3 %.
  - Source: hw-msaa.md.
- **Pictures:** 79 of 86 differ, up to 13.6 % of pixels (golden/msaa-diff/compare.json).
- **Verdict:** drop. It costs time and changes the look.

## Best combination of this family
- **Combination:** scissor + dpr1, with dpr125 instead of dpr1 if the owner finds dpr1 too soft.
- **Fast chip** (hw-combo.md):
  - No gain. Graphics CPU with 12 stages animating was 24.1 %.
  - With all 16 stages it was 53.75 %, against 50.1-52.5 %, with a wide spread.
  - The main thread was busier with all 16 stages: 35.2 % (32.2-38.1).
  - On a fast chip this family gives no clear speed gain, only memory: buffers 8.6 MB and still pictures 5.7 MB, against 19.3 and 12.9 MB.
- **Weak device:** the combination was not measured; each technique alone roughly halves the work. Expect at least the larger single gain, not the sum.

## What did not work
- msaa: it costs time.
- depth16: memory only, and very little of it.
- scissor on a fast chip: within noise.
- scissor before fix 71c9143: it left stray pixels from light beams that change shape.

## For the combine agent
- Turn on `opt=scissor,dpr1`. Visual fallback: `opt=scissor,dpr125`.
- Leave depth16 and msaa off.
- Update the scene suite's draw-call checks (tests 10 and 14): a still stage with nobody on it may draw 0 calls when scissor is on.
- Measure the combination on software drawing (`--gpu sw`) as well as on the fast chip; the gain only shows on a weak device.

## Files
- Transcript notes: /tmp/ratatouille/bootstrap-fft-t/opt/pixels/wrapup/transcript-notes.txt
- Suite run: /tmp/ratatouille/bootstrap-fft-t/opt/pixels/wrapup/suite-scissor.log
- Live checks: /tmp/ratatouille/bootstrap-fft-t/opt/pixels/wrapup/live/
