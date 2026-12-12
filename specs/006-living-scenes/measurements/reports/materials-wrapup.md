# Lighter characters and decor with the same look: wrap-up report

WRAP-UP: family "materials" (lighter characters and decor with the same look)
Branch: opt/materials, in the worktree /home/tvincent/code/festival-friend-tracker-opt-materials. It has 10 commits on top of spike/scene-scenarios. The working tree is clean, so there was nothing to commit. Typecheck (`npx tsc -b`) passes with exit code 0. I changed no code.

I ran no new benchmark, no golden run and no tests. The stopped agent had already done all of these:
- reference pictures for each technique and for the combination;
- the full suite on all 7 scenes with the combined switches on.

Transcript extract: /tmp/ratatouille/bootstrap-fft-t/opt/materials/wrapup/transcript-notes.txt
No processes are left running (checked ports 5440-5445 and 5920, and the agent's scripts).

The two extra worktrees are not deleted. They are frozen copies made only for measuring, so the agent could keep editing the main worktree while measurements ran:
- /home/tvincent/code/festival-friend-tracker-opt-materials-bench is a detached copy at e4d612e. It was used for batch 2: start-up, change of people, single-scene cells.
- /home/tvincent/code/festival-friend-tracker-opt-materials-bench2 is a detached copy at 5b0c3d6 (HEAD). It was used for the golden runs of freedecor, onecs and "all", the combined bench and the 7-scene test runs.

A warning about the timing numbers: two runs with every switch off gave very different results on this machine:
- hw-quick-base.md: camp main thread 7.66 % busy;
- hw-quick-base2.md: camp main thread 3.92 % busy.
Load was different between them. So only these numbers are trustworthy:
- comparisons made side by side in the same batch (batchA.json, batchC.json);
- counters that do not depend on timing (draw calls, triangles, number of shader programs).
All files named below are in /tmp/ratatouille/bootstrap-fft-t/opt/materials/ unless the path is given in full.

Picture checks compare 86 reference pictures against the baseline set (/tmp/ratatouille/bootstrap-fft-t/opt/golden/baseline/).

PER TECHNIQUE

1. instblend: chibi ground shadows and cheek blush are drawn as instances, one draw per part kind for the whole stage.
- Switch: opt=instblend. Commit: e1eea63.
- Gain:
  - camp, 8 people: 35 → 21 draw calls per frame;
  - swim, 4 people: 23 → 19 draw calls per frame;
  - wall of 16 stages, ambient: 25.5 → 18.3 draw calls per frame;
  - all from bench/hw-quick-base.md vs bench/hw-quick-instblend.md.
  - Timing shows no measurable change. In the same batch (batchC.json, software GPU), camp main thread was 40 / 41.8 % busy before and 42.7 / 41.5 % after.
- Pictures: 0 of 86 differ (golden/instblend-compare.txt).
- Tests: passed as part of the combination (see below).
- Risk: low.
- Effort in the real app: small. The app already instances the opaque parts.
- Verdict: KEEP. The fewer draw calls are certain; the time gain is not proven. The combine agent's clean timed run settles it.

2. lod: lighter part geometries (fewer triangles) for the chibis on ambient stages; the hovered stage keeps the full set.
- Switch: opt=lod. Commit: fbdd303.
- Gain:
  - triangles per frame: camp 8 people 25,869 → 20,349 (−21 %); swim 29,938 → 26,614 (−11 %); wall ambient 15,800 → 12,100 (−23 %). Source: bench/hw-quick-lod.md.
  - GPU-process CPU on the software renderer, same batch (batchC.json): camp 449.7 / 461.9 % → 412.8 / 413.4 % (about −9 %); swim 147.5 / 145.1 % → 140.3 / 139.1 % (about −4 %).
  - On the real GPU the change is within noise: camp 14.4 % → 14.2 % (bench/hw-quick-lod.md).
- Pictures: 79 of 86 differ (golden/lod-compare.txt):
  - largest single-pixel difference: 247;
  - at most 3 % of pixels (games-p8-t8), about 2 % on the wall pictures;
  - the differing pixels are only on the edges of the characters.
- I opened crops/lod-games-p8-t8-css.png and crops/lod-games-p8-t8-zoom.png. At CSS size the two pictures look the same to me. Zoomed in, only the outline pixels of heads and bodies move by a pixel.
- Tests: passed as part of the combination.
- Risk: medium. The silhouettes are slightly coarser, and switching between the light and full set on hover could show a small pop.
- Effort in the real app: medium. It needs a second geometry table and a switch on hover.
- Verdict: KEEP WITH A CONDITION. The owner should look at one side-by-side at CSS size (the crop above) and accept it. Its gain matters mostly with a software GPU.

3. ramp: the toon lighting is computed once into a lookup table, instead of being calculated for every pixel.
- Switch: opt=ramp. Commit: 1e7e6ab.
- Gain: none measured.
  - batchC.json: camp GPU-process CPU 451.2 / 454.7 % against base 449.7 / 461.9 %;
  - bench/hw-quick-ramp.md: wall ambient GPU 22.8 → 25.1 %, which is noise or slightly worse.
- Pictures: 86 of 86 differ, largest single-pixel difference 28, a tint over the whole picture (golden/ramp-compare.txt).
- Tests: not run with this switch.
- Verdict: DROP. It changes every picture for no gain.

4. onecs: the still picture is drawn with the screen's colour encoding, so the still and live frames can share shader programs.
- Switch: opt=onecs. Commit: bf3a16a.
- Gain: start-up shader programs 229 → 209 (−9 %). Wall first draw: base 2,522 / 2,611 / 2,622 ms, onecs 2,396 / 2,499 / 2,480 ms (batchA.json, same batch).
- Pictures: 86 of 86 differ, largest single-pixel difference 80, a colour shift over the whole picture (golden/onecs-compare.txt; the camp8 check in quick/ also differs).
- Tests: not run with this switch.
- Verdict: DROP. It shifts colours everywhere, and its small gain is already covered by asynccompile.

5. asynccompile: the shader programs for the first picture are compiled in parallel (KHR_parallel_shader_compile) before it is drawn.
- Switch: opt=asynccompile. Commit: 6612c92.
- Gain, wall of 16 stages, 3 repeats each, same batch (batchA.json):
  - first draw: 2,522 / 2,611 / 2,622 ms → 2,077 / 2,159 / 2,182 ms (about −17 %, about −450 ms);
  - time to paint all still pictures: 789 / 806 / 843 ms → 385 / 390 / 408 ms (about −51 %);
  - longest blocking task: 219-229 ms → 120-125 ms;
  - total time of long tasks: about 1,900-2,020 ms → 913-1,061 ms.
- Pictures: frozen pictures are unchanged. It is included in golden/all-compare.txt, whose rows are identical to golden/lod-compare.txt, so it adds no difference.
- Tests: passed as part of the combination.
- Risk:
  - drivers without the extension fall back to the normal path;
  - in bench/hw-quick-all.md (all switches on), the idle wall drew frames: 2 and 12 frames per second in 2 repeats, against 0 for base. A re-run of the same combination gave 0 fps idle (bench/wall-all3.log and bench/hw-wall-all3.md), as did a run with asynccompile alone (bench/wall-async3.log). So this was most likely a late compile finishing inside the idle window, but it is not proven.
- Effort in the real app: small to medium. The app already has a prewarm path, so this is a change to it.
- Verdict: KEEP. Condition: the combine run must check that the idle wall still draws 0 frames per second.

6. keepdecor: a change of people rebuilds only the characters; background, backdrop, accents and still picture stay.
- Switch: opt=keepdecor. Commit: a7e7ccc.
- Gain, people change on 8 stages, 2 repeats (batchA.json "people"):
  - build time: 141-168 ms → 9.8-11.9 ms (about −93 %);
  - longest blocking task: 312-347 ms → 0 ms (no long task).
  - An earlier probe in the transcript agrees: build sum 289-359 → 188-193 ms; longest task 513-664 → 177-356 ms.
- Pictures: the golden set does not cover a change of people. The quick check pc-base against pc-keep is in quick/diff-pc, but its numbers were not recovered: not measured.
- Tests: passed as part of the combination. Each scene's tests include people changes and clicks.
- Risk: low to medium. A scenario whose decor depends on the people would go stale. The tests did not catch any such case.
- Effort in the real app: medium. The cast and the decor must be built separately.
- Verdict: KEEP. This is the largest and clearest win of the family.

7. freedecor: the graphics buffers of the merged backdrop are freed once the still picture is painted, and uploaded again only if the still is redrawn.
- Switch: opt=freedecor. Commit: 5b0c3d6. The measuring probe (opt=probe) is commit 467e64a.
- Gain: GPU memory. The number of bytes freed was not recovered from the files or the transcript: not measured. I expect no frame-time gain.
- Pictures: 0 of 86 differ (golden/freedecor-compare.txt).
- Tests: passed as part of the combination.
- Risk: low. When the still is redrawn (resize, recolour) the buffers must be uploaded again, which costs a little.
- Effort in the real app: small.
- Verdict: NOT PROVEN. One measurement settles it: run the wall with opt=probe, then opt=probe,freedecor, and read the background geometry bytes still held. This counter does not depend on timing, so it can be measured at any time. Keep it if it frees more than about 1 MB per 16 stages.

Bench support commits (not techniques):
- 2a1e341: probes and the switch module src/features/scenes/engine/opt.ts.
- e4d612e: single-scene cells carry --opt too.

BEST COMBINATION
opt=instblend,lod,asynccompile,keepdecor,freedecor (the same list goes in VITE_SPIKE_OPT for the test suite)
- Pictures: 79 of 86 differ, all because of lod. The rows are identical to lod alone (golden/all-compare.txt against golden/lod-compare.txt).
- Tests: 16 of 16 passed on all 7 scenes (tests-dance-circle.log, tests-spin-jam.log, tests-camp.log, tests-games.log, tests-living-festival.log, tests-swim.log, tests-parade.log).
- Counters:
  - camp 8 people: 35 → 21 calls and 25,869 → 20,349 triangles;
  - swim: 23 → 19 calls and 29,938 → 26,614 triangles;
  - wall ambient: 25.4 → 18.3 calls and 15,800 → 12,100 triangles;
  - wall with one stage hovered: 26.2 → 18.5 calls and 16,700 → 13,600 triangles;
  - sources: bench/hw-quick-all.md and bench/hw-wall-all3.md.
- Start-up, from runs taken about 20 minutes apart and so less reliable (bench/hw-quick-base2.md vs bench/hw-quick-all.md):
  - first draw 1,474 → 1,152 ms;
  - still pictures 418 → 146 ms.
- Frame timing: no clear change; the GPU-process spread in bench/hw-wall-all3.md was 11-99 %. Left to the combine agent's clean run.

WHAT DID NOT WORK
- ramp: every picture changes, with no gain.
- onecs: colour shift on every picture, with only a small start-up gain that asynccompile already covers.
- Timing comparisons between separate runs: machine load made them swing about 2×.

SWITCHES FOR THE COMBINE AGENT
- Turn on: opt=instblend,lod,asynccompile,keepdecor
  - lod is conditional on the owner accepting it after looking at /tmp/ratatouille/bootstrap-fft-t/opt/materials/crops/lod-games-p8-t8-css.png.
  - Without that approval, use opt=instblend,asynccompile,keepdecor. The pictures are then identical to the baseline (0 of 86 differ expected; instblend alone and freedecor alone are each 0 of 86).
- Add freedecor only if the opt=probe bytes measurement shows a real memory saving.
- In the clean timed run, also check that the idle wall draws 0 frames per second.

done 5/5 · next: combine agent's clean timed run · waiting on: owner's eye check of lod