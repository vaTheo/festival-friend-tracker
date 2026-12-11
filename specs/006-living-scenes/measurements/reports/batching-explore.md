FEWER DRAWING OPERATIONS: REPORT (branch opt/batching, worktree /home/tvincent/code/festival-friend-tracker-opt-batching)

IN SHORT
- With all my switches on, a stage with 8 people now takes 7 to 9 draw calls (three.js count). It took 25 to 36 before. All 7 scenes meet the target of under 10.
- The picture did not change at all. Every reference picture is pixel-identical (0 differing pixels out of 86), the files are byte-identical, and 14 extra pictures shot on the real graphics card are also identical.
- The scene suite passes: 112 of 112 tests, with the flags on.
- The cost gain is real but modest, and it shows only on the wall (many stages at once):
  - main thread and JavaScript: about 10 to 30 % less
  - page process: about 15 to 30 % less
  - GPU process: 5 to 24 % less, mostly inside the noise
  - one scene alone: no measurable gain
- For battery this means the normal wall goes from about 0.45 to about 0.40 of a core in the slower machine state. Smoothness was already perfect (0 long frames) and stays so.
- Only the combination counts. Each technique alone gave no measurable gain.

WHAT I EXPECTED FIRST (written before measuring, so the miss is visible)
- I guessed that cutting 20+ draws per stage would save 15 to 25 % of the wall's main thread, 10 to 20 % of JS per picture, and 10 to 30 % of the GPU process.
- Reality: each technique alone gave nothing. Only the full combination gave a gain, at the low end of my guess.
- Why: in the baseline profile, the per-draw work is only about 15 % of the main thread (setProgram, uniforms, bindings, renderBufferDirect). The bigger costs remain: updating every part's matrix, the scenario's posing, and the per-frame scene walk. On top of that, my copy step adds a little JS each frame.

HOW TO TOGGLE
- Add `opt=` to the harness page or the bench wall, for example `spike/index.html?only=camp&people=8&opt=fxinst,batchall` or `wall.html?...&opt=fxinst,batchall`.
- All switches are off by default, and the code path with them off is unchanged.
- `VITE_SPIKE_OPT=fxinst,batchall` in the dev server's environment turns them on for a whole server. The test suite uses this.
- `opt=drawlog` lists every drawn object (inventory).
- Code: spike/shared/batching.ts (new), wired in spike/shared/stage.ts (syncInstances), flags listed in spike/bench/wall.ts.

THE TECHNIQUES

1. fxinst: shadows and blush as instances
- What: the two see-through parts of every character (ground shadow, cheek blush) are drawn as one instanced draw each, re-sorted back to front every frame the way three.js sorts them.
- Switch: `opt=fxinst`. Commit 49e740e.
- Draw calls at 8 people: 25-36 → 16-22.
- Gain alone (real GPU, quick set, 2 repeats): none.
  - wall at 12 fps: main thread 15.1 → 16.1 %, JS 0.80 → 0.87 ms per picture
  - camp single: 7.7 → 7.8 %
  - All differences are inside the spread (wall main thread varies by up to 13 %).
- Quality: 0 of 86 pictures differ. Folder /tmp/ratatouille/bootstrap-fft-t/opt/batching/golden/fxinst
- Tests: run only as part of the combination (see below).
- Risk: low.
  - Where a shadow of one character and a blush of another overlap on screen, the blending order could differ. This never happened in 86 pictures.
- Real-app effort: small. Add a "transparent" class with a sort to src/features/scenes/engine/instancing.ts, about 80 lines.
- Verdict: keep only as part of the combination.

2. batch: opaque character parts in one BatchedMesh per material
- What: every plain opaque character part, held props included, goes into one BatchedMesh per material. That is one multi-draw for all toon parts and one for all ink parts, instead of one InstancedMesh per part shape.
- Switch: `opt=batch`. Commit 42931d5.
- Draw calls at 8 people: 17-28.
- Gain alone: none.
  - wall at 12 fps: 15.1 → 15.6 %, JS 0.80 → 0.81 ms
  - start-up: 2.88 → 3.08 s, +7 %, which is also about the noise.
- Quality: 0 of 86 pictures differ. Folder /tmp/ratatouille/bootstrap-fft-t/opt/batching/golden/batch
- Verdict: replaced by technique 4.

3. inkmerge: the unlit ink parts join the toon batch
- What: with `batch`, the unlit ink parts (eyes, smile, flat props) join the toon batch. Each one is marked unlit by a negative alpha in its batch colour, and the shader then outputs the plain colour exactly as the basic material does.
- Switch: `opt=batch,inkmerge`. Commit 918d717.
- Draw calls at 8 people: 16-27.
- Gain: none (wall 15.1 → 14.6 %, JS 0.80 → 0.79 ms).
- Quality: 0 of 86 pictures differ. Folder /tmp/ratatouille/bootstrap-fft-t/opt/batching/golden/inkmerge
- Verdict: folded into technique 4.

4. batchall: one BatchedMesh for the whole stage
- What: one BatchedMesh per stage holds every plain opaque thing under the stage root:
  - characters, held and thrown props
  - the scenario's merged vertex-colour meshes
  - its rim-toon and unlit InstancedMeshes (one batch entry per instance)
  - Unlit parts are marked as in inkmerge.
  - Hidden instances (zero-scale swarm slots) are not drawn at all.
- Switch: `opt=batchall`. Commit 372160c. The VITE_SPIKE_OPT and BENCH_LOCK_HELD helpers are in commit ad008e8.
- Draw calls at 8 people:
  - with fxinst: dance-circle 7, spin-jam 7, camp 9, games 8, living-festival 7, swim 7-8, parade 8
  - alone: about 15
  - The count no longer grows with people: 12 people also give 7-8.
- Triangles drop as a side effect, because hidden parts are skipped: swim 37.5k → 15.0k, spin-jam 24.4k → 16.2k per picture.
- Quality, combination fxinst + batchall:
  - 0 of 86 reference pictures differ.
  - 14 real-GPU pictures (7 scenes, 8 people, t=3.5 and 8) are identical on and off.
  - I opened parade, swim and camp: characters, faces, shadows and props are all there.
  - Folders: /tmp/ratatouille/bootstrap-fft-t/opt/batching/golden/all and /tmp/ratatouille/bootstrap-fft-t/opt/batching/hwshots/{off,on}
- Tests: 112 of 112 passed with the server forced to fxinst,batchall (runs opt-batching-dance-circle, opt-batching-spin-jam-camp-games and opt-batching-living-festival-swim-parade under /tmp/ratatouille/bootstrap-fft-t/spike/tests/). The suite's own cost test recorded 7-8 calls, which proves the flags were on. No test was changed.
- Risk: medium.
  1. renderer.info counts a multi-draw as 1 call. The driver may still split it, so "7 calls" is the three.js count.
  2. Phones: BatchedMesh needs WEBGL_multi_draw. Without it, three.js loops one draw per part. The picture is the same, but the calls are not saved there. I could not test a phone.
  3. The shader patches (exact normals, unlit mark) depend on three.js chunk names. The normal patch throws an error if three changes. The unlit patch would silently light the ink. This is a 1-line guard to add.
  4. BatchedMesh does not support negative scale. Neither did the existing instancing, so this is not a new risk.
  5. The three.js download grows by about 17 KB raw / 4.6 KB gzipped (BatchedMesh is now imported).
- Real-app effort: medium, about 1 to 2 days.
  - The app already builds one createCharacterInstances per stage in build-scene.ts and draws all stages in one canvas with a scissor per stage. One BatchedMesh per stage drops in at the same place.
  - FullCalendar scrolling is not affected.
  - Drag editing changes people, which rebuilds the batch. Start-up of 16 stages did not get slower: 2.88/3.03 s off, 2.82 s on.
  - Pictures stay deterministic (pixel-identical), so the app's picture tests keep working.
  - Needs a phone check of WEBGL_multi_draw.
- Verdict: keep, with the conditions: fxinst on together with it, a phone check, and the shader-patch guard.

MEASURED GAIN OF THE BEST COMBINATION (fxinst + batchall), REAL GRAPHICS CARD
- Machine: 20 cores, Intel Iris Xe, load average 1 to 3 during the runs.
- Reading guide: off → on, mean of 2 repeats, with the (min-max) spread.

Turn A, full wall part, one lock turn, back to back, 08:42-08:45 (load 1.1-2.0):

| Case | Main thread busy | JS per picture | GPU process | Page process |
|---|---|---|---|---|
| All at 12 fps | 15.0 (14.7-15.2) → 12.8 (12.5-13.0) %, -15 % | 0.80 → 0.70 ms, -13 % | 22.6 → 21.1 %, noise | 22.4 → 19.0 %, -15 % |
| One hovered at 30 | 18.8 → 16.6 %, -12 % | 0.91 → 0.78 ms, -15 % | 40.6 → 39.0 %, noise | 29.6 → 26.4 %, -11 % |
| All at 30 (worst) | 29.4 → 23.4 %, -20 % | 0.81 → 0.65 ms, -20 % | 50.6 → 42.0 %, -17 % | 42.0 → 33.3 %, -21 % |

Quick set, same day (08:04 run), all at 12 fps: main thread 15.1 and 16.2 % (two off runs) → 13.4 %; JS 0.80/0.85 → 0.74 ms; GPU process 24.2/24.3 → 19.9 %. Hovered case: 18.4/18.1 → 16.1 %.

- Between 08:45 and 09:13 the machine became about twice as fast in every cell, the off runs included (wall main thread 15 % → 6.6-8.2 %). I do not know why. The screen was on, and the load stayed at 1-3.
- Inside those later lock turns the gain held:
  - Turn B, 12 fps wall: 6.6 → 5.7 %, JS 0.36 → 0.29 ms.
  - Turn C, 12 fps wall (off / batchall alone / fxinst+batch+inkmerge): 8.15 / 5.79 / 5.69 %, JS 0.45 / 0.31 / 0.31 ms.
  - Turn C hovered: 11.0 / 7.0 / 8.1 %. Worst case: 15.2 / 10.5 / 12.3 %. GPU process 12.2 / 10.6 / 9.7 %.
- Read the later turns as relative comparisons only.

One scene alone (camp 8 people at 30 fps, swim 4 people at 12 fps): no measurable gain. camp 7.7 → 7.5 % with JS 1.71 → 1.64 ms; swim 4.4 → 4.3 %. Two off runs of camp alone already differed by up to 25 % between repeats.

Idle: 0 before and after. Smoothness: 0 frames over 33 ms everywhere.

WHAT DID NOT WORK, SO NOBODY REPEATS IT
- Cutting draws per technique (fxinst alone, batch alone, batch + inkmerge) brings no measurable gain on this laptop. Per-draw overhead is too small a share of the frame. Gains appear only once nearly all per-object draws are gone (7-9 per stage).
- "One geometry for all accents" was not attempted. Accents are already 1 draw each (3-4 per stage), in a separate pass, mostly with texture maps or see-through materials. They are the bulk of what remains.

WHAT I COULD NOT TEST
- Phones (WEBGL_multi_draw support, mobile drivers where draw calls cost more).
- Whether ANGLE on this laptop really merges the multi-draw on the graphics card, or loops it inside the GPU process.
- The 40-stage scroll cell and the full single-scene grid with the flags on.
- The cause of the machine-state change between 08:45 and 09:13.
- Each flag alone was not run through the test suite (only the combination was), but each one passed the 86-picture check with 0 differences.

FILES
- Bench results (.json and .md for each run): /tmp/ratatouille/bootstrap-fft-t/opt/batching/bench/
  - quick set: hw-quick-off, hw-quick-fxinst, hw-quick-batch, hw-quick-batch-inkmerge, hw-quick-all, hw-quick-off2
  - full wall part: hw-wall-{off,all}-{a,b}, hw-wall-{batchall,fxbatchink,off}-c
  - lock and load logs: seq1.log, wall.log
- Reference pictures and diffs: /tmp/ratatouille/bootstrap-fft-t/opt/batching/golden/{fxinst,batch,inkmerge,all} with *-diff folders (empty, since nothing differs).
- Suite log: /tmp/ratatouille/bootstrap-fft-t/opt/batching/suite.log
- Scripts:
  - /tmp/claude-1000/s/502067865927/scratchpad/batch/inventory.mjs (draw inventory)
  - /tmp/claude-1000/s/502067865927/scratchpad/batch/hwshots.mjs (real-GPU pictures)
  - /tmp/claude-1000/s/502067865927/scratchpad/batch/wallturn.sh (back-to-back runs in one lock turn)
  - /tmp/claude-1000/s/502067865927/scratchpad/batch/summ.py (comparison tables)

HOUSEKEEPING
- The commits on opt/batching (all checked to be in that worktree and branch before committing):
  - 49e740e fxinst
  - 42931d5 batch (bench single cells now carry `opt` too)
  - 918d717 inkmerge
  - 372160c batchall
  - ad008e8 VITE_SPIKE_OPT env and BENCH_LOCK_HELD=1 in lib.mjs
- The inkmerge shader branch already sits in 42931d5, unused until 918d717 turns it on.
- Worktree is clean. The typecheck (`npx tsc -p spike/tsconfig.json --noEmit`) is clean.
- Nothing pushed. I did not touch the main checkout, -spike or -006.
- The dev server on 5410 (pid 1128765) and a temporary one on 5415 (pid 1438181) are stopped, and both ports are free.
- Every timed run and every test run used the shared lock. The lock queue was long, often 10-25 minutes per turn.

done 6/6 · next: none · waiting on: nothing