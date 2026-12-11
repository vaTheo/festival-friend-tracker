SMART FRAME SCHEDULING: REPORT (worktree /home/tvincent/code/festival-friend-tracker-opt-scheduling, branch opt/scheduling, nothing pushed)

IN SHORT
- No scheduling trick makes a picture cheaper. On this laptop, what saves battery is drawing fewer pictures: a lower ambient rate, and pausing stages that are off screen.
- Ambient 8 fps cuts the cost of the wall by about 30 %. Ambient 6 fps cuts about 40 %. For each pictures-per-second setting, the new shared loop costs the same as today's 16 separate loops.
- Taking turns (round robin) costs about 25 % more on this fast laptop. On a CPU slowed 4 times it removed every stutter: from 25 frames longer than 33 ms per 6 s down to 0.
- The still pictures are unchanged: 0 of 86 reference pictures differ. The scene suite passed 112 of 112 tests with the switches on.
- My advice: ambient 8 fps (12 for calm scenes only if the owner prefers), hover at 30 with a ramp, a timer-based loop, the off-screen pause, reduced motion respected, and a governor that also turns on turn-taking when frames come late.

WHAT I EXPECTED FIRST (written before measuring)
- One shared loop: a small gain, under the noise.
- Turn-taking: the same total cost, with smoother frames on weak machines.
- Ambient 8 fps: about 11 % main thread. Ambient 6 fps: about 9 %. Today's 12 fps wall uses 16 %.
- Off-screen pause: cost falls in proportion to the stages that are hidden.
- "Quiet" sleeping: about zero gain, because the chibis always bob.
- Reduced motion: the same cost as an idle wall.

Three of these guesses were wrong:
- The shared loop alone was WORSE, not neutral (see below).
- Turn-taking costs more on a fast machine. It is not neutral.
- Aligning the stages on one beat changed nothing.

HOW I MEASURED
- Real graphics card: Intel Iris Xe, ANGLE GL, a headed window, the shared lock for every run.
- The 16-stage wall, 14 stages with people, 6 s windows, 2 repeats.
- "main" = main thread busy, "GPU" = GPU process CPU, "page" = page process CPU, as % of one core. Load average (uptime) was between 1.4 and 8.6 on 20 cores. Each .md file records its own load.
- Results are in /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/bench/: hw-rates, hw-nap1, hw-nap2, hw-final1, hw-final2, hw-vh400, hw-throttle4, hw-final-throttle4 (each as .md and .json), plus ramp.txt and quiet-skips.txt.
- I added to bench.mjs: `--walls "name:query;..."` (custom wall cells, with `opt=` per cell), `--throttle N` (CDP slows the CPU N times), `--vh H` (viewport height), and per-stage cadence columns (pictures per second, jitter, longest gap).

MEASUREMENT CAVEAT, READ BEFORE THE NUMBERS
- The real-GPU runs need `--disable-frame-rate-limit`. With that flag, a page that asks for a frame every vsync but draws little gets browser frames faster than 60 Hz (the median browser frame went to 6-14 ms).
- This inflates GPU-process CPU for anything that wakes every frame: the shared loop without nap, turn-taking, hover at 60.
- A normal browser is locked to the screen rhythm, so those GPU numbers are worse here than they would be for users. The nap switch avoids the artifact.

TECHNIQUES, ONE BY ONE (every switch is off by default; turn it on with `opt=` on spike/bench/wall.html and spike/index.html)

1. Shared loop
- What: one requestAnimationFrame loop for all stages, each stage drawn on an exact cadence.
- Switch: sched. Commit: 88d8016.
- Gain at 12 fps: the cost got worse.
  - Main 15.7 % → 19.1 %; GPU 24.7 % → 52.7 % (repeats 34-71 %).
  - Pictures 11.3 → 12.0 per second per stage.
- Why: the loop wakes every vsync and hits the uncapped-frame artifact above.
- Verdict: drop it on its own. Keep it only as the base for nap.

2. Nap
- What: the loop sleeps on a timer until about 1.5 vsync before the next stage is due, so no empty browser frames are asked for.
- Switch: nap. Commit: 29d6e68.
- Gain at 12 fps, same day, off → nap:
  - run 1: main 15.75 → 16.06 %, GPU 24.9 → 25.9 %, page 23.7 → 24.1 %.
  - run 2: main 15.15 → 15.87 %, GPU 25 → 30.2 % (repeats 25-35 %).
  - That is no measurable cost gain, but 5 % more pictures for the same cost (exactly 12.0 instead of 11.4), and a steadier rhythm (jitter 4.5-5 ms instead of 7-8 ms).
- Quality: identical pictures.
- Risk: low. A missed timer only delays a picture by one frame.
- Real app: small effort. Its createFrameLoop asks for a frame every vsync; it would ask for the next frame only when a stage is due.
- Verdict: keep.

3. Align
- What: the ambient stages share one beat and draw in the same browser frame.
- Switch: align. Commit: 2241e9c.
- Gain: none. Align+nap at 12 fps: main 15.75 %, GPU 25.5 %, page 23.5 % (nap alone: 15.87 / 30.2 / 24.0).
- Verdict: drop as a separate switch. In the one-canvas app this is the natural behaviour anyway.

4. Ambient rate (6, 8 or 12 fps, same code, align+nap)

| Ambient rate | Main | GPU | Page | About |
|---|---|---|---|---|
| 12 fps | 15.75 % | 25.5 % | 23.5 % | 0.49 core |
| 8 fps | 11.0 % | 17.4 % | 17.1 % | 0.35 core |
| 6 fps | 9.1 % | 13.4 % | 14.8 % | 0.28 core |

- Compared with 12 fps: 8 fps saves 30 % (main), 32 % (GPU) and 27 % (page). 6 fps saves 42 %, 48 % and 37 %. Repeat spread at most 1 % (main) and 6 % (GPU).
- Today's loop at 8 fps gives 11.2 % main, the same: the saving comes from the rate, not the scheduler.
- Smoothness: my eye on zoomed frame strips (a 60 Hz screen shown every 1/30 s, at 2x), plus a pixel measure of each picture's jump. Each picture's jump at 6 fps is 5 to 6 times the jump at 60 fps. I judged from still strips. I did NOT watch the videos on a real screen: the owner should.
  - 12 fps: reads as fluid cartoon motion for dancing, swimming and camp. The parade's sideways walk and dragon show small steps.
  - 8 fps: steps are visible on walking and travelling (parade, the dance circle turning). Bobbing and small dances still read well.
  - 6 fps: a slide show for the parade walk and fast dances. Acceptable only for slow acts (camp).
  - My honest line: motion stops looking good below 8 fps. 8 is acceptable as a "background" rate because the hovered scene gets the full show.
- Videos: each video stacks the same 3.2 s at 60/30/12/8/6, held on a 60 Hz screen, at CSS size. They are in /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/videos/:
  - parade-rates.mp4, dance-circle-rates.mp4, swim-rates.mp4, camp-rates.mp4
  - the strips: parade-zoom-strip.png, dance-circle-zoom-strip.png, swim-zoom-strip.png
  - *-hover-ramp.mp4 (with and without the ramp)
- Real app: small effort (one constant). Verdict: keep 8 fps.

5. Turn-taking with a time budget (round robin)
- What: the hovered stage draws first, then the due ambient stages, most overdue first, until 4 ms (or 8 ms) of drawing is spent in this browser frame.
- Switch: rr (budget= sets the ms). Commit: 88d8016.
- Fast laptop, 12 fps:
  - rr+nap: main 15.75 → 19.55 % (+24 %), GPU 24.9 → 56.9 %.
  - align+nap+rr with an 8 ms budget: main 17.3 %, GPU 46 %.
  - Spreading the draws over more browser frames costs more than bunching them.
- CPU slowed 4 times (a stand-in for a weak laptop or phone):
  - run 1: frames longer than 33 ms per 6 s went 25.5 (18-33) → 0. The slow frame (p95) went 34.4 → 17.4 ms. Main went 45 → 70 % (smoother but more work).
  - run 2, 8 ms budget: long frames 18.5 (0-37) → 0; p95 26 → 17.7 ms. Main is too noisy between repeats to judge: 20-49 % without rr against 17.6-19.3 % with it.
- Risk: a deferred stage draws one frame late, which you cannot see at 8-12 fps.
- Real app: medium effort. With one canvas, turn-taking means redrawing only some stages, which needs a preserved drawing buffer and scissor regions (the "pixels" family's ground).
- Verdict: keep with a condition. Turn it on only when frames come late (let the governor switch it on); keep it off on a fast device.

6. Hover ramp
- What: the hovered stage eases up to full rate in about 250 ms and back down over about 900 ms.
- Switch: ramp. Commit: 88d8016.
- Measured live on the real GPU (ramp.txt):
  - without the ramp, the rate jumps from 83 ms between pictures to 20 ms;
  - with it, it reaches about 20 ms within about 60 ms, and on leaving the gaps grow 21 → 38 → 49 → 60 → 72 → 80 ms over about 1.2 s.
- Cost of the hover itself (stage 2, 8 people, align+nap):
  - at 30 fps: main 15.75 → 19.4 % (+3.7 points);
  - at 60 fps: 23.2 % main, and GPU 92 %, inflated by the uncapped-frame artifact.
  - Hover at 60 only reached about 56 pictures per second here, with irregular 3-25 ms gaps. That is the same artifact; on a vsync-locked browser it would be 16.7 ms.
- Real app: small effort. Verdict: keep, with hover at 30. 60 costs twice as much for a stage 150 px tall.

7. Off-screen pause
- What: IntersectionObserver with a 64 px margin. Every stage still draws its first picture, so nothing is blank when it scrolls in.
- Switch: offscreen. Commit: 88d8016 (the first-picture fix is also in that commit).
- Viewport 400 px tall: 8 of the 14 moving stages are visible.
  - Moving stages 14 → 8; pictures 168 → 95.5 per second (−43 %).
  - Main 20.1 → 12.9 % (−36 %); page 31.9 → 21.8 % (−32 %); GPU 52.5 → 44.3 % (inside GPU noise).
  - Compared with today's loop (16.1 % main): −20 %.
- Hidden tab: already free in the baseline (document.hidden, and the browser stops frames). Kept.
- Real app: it already has renderer.visible and its paused state, so small effort.
- Verdict: keep.

8. Governor
- What: every 1 s it steps the ambient rate down (30 → 24 → 20 → 15 → 12 → 10 → 8 → 6, floor 6) when more than 8 % of browser frames are late or drawing takes more than 45 % of the time. It steps back up after 3 calm seconds.
- Switch: gov. Commits: 88d8016, then 2241e9c (floor raised from 4 to 6, threshold 30 % → 45 %).
- Fast laptop: it never stepped down.
- CPU slowed 4 times:
  - the first version fell to 4 fps (too eager);
  - the new version settles at 6 fps with 0 long frames, also with hover at 30.
  - One repeat showed a 2 s stall: longest gap 2138 ms, machine load 8.6. I could not tell whether the governor or the busy machine caused it.
- Verdict: keep with conditions. Step down on late frames first (and turn on turn-taking), use the drawing share only as a backstop, and keep the floor at 8 to protect quality.
- Real app: it already has a down-only governor (governor.ts: 30 → 20 → still). Adapting it is small to medium effort.

9. Reduced motion
- What: with prefers-reduced-motion, each stage draws one still picture at t=5 and never runs a loop.
- Switch: rmotion. Commit: 88d8016.
- Gain: the same cost as the idle wall (0.19 % main).
- Checked with Playwright reduced motion: 1 picture per stage. Hovering stage 2 redrew once at the same time (a still repaint), then nothing. Screenshot: /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/reduced-motion-wall.png
- Real app: it already does this. Verdict: keep.

10. Quiet (skip a picture when nobody moved)
- Switch: quiet (not a scheduler switch; works on its own). Commit: 88d8016.
- Result: 0 skips in 10 s × 14 stages on the real GPU, and 0 on SwiftShader. The chibis always bob.
- Verdict: drop.

11. Empty festivals stop
- Already the case in the baseline: 14 of 16 stages draw, and the 2 empty ones draw nothing after their first picture. The scheduler keeps this. Nothing to gain.

QUALITY (same for every switch)
- Reference pictures were shot with the switches off and with every switch on, twice (the second time after the align and governor changes):
  - /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/golden/off, .../all and .../all-final
- Against /tmp/ratatouille/bootstrap-fft-t/opt/golden/baseline: 0 of 86 pictures differ at tolerance 0, in all three folders. So there was no worst picture to open.
- This is expected: scheduling changes only WHEN a stage samples its pure clock, never what is drawn at a given time.
- A separate per-technique reference set would give the same result, so I shot "off" and "all" instead of one folder per technique.
- The real quality question is motion smoothness: see the videos and strips under point 4.

TESTS
- I ran the Playwright suite with the switches on by default through temporary commits 7a0102e and beccf4d. Both are reverted in e9cf5a8, so everything is off by default again.
- Result: 112 of 112 passed, 16 per scene, one locked run per scene on port 5425.
  - dance-circle, spin-jam, camp and games ran with sched, rr, ramp, offscreen, gov, rmotion, nap, quiet.
  - living-festival, swim and parade also had align and the final governor.
- Results: /tmp/ratatouille/bootstrap-fft-t/spike/tests/opt-scheduling-<scene>/results.json
- Limit: the suite mostly uses frozen pages and does not emulate reduced motion, so it mainly proves the switches do not break anything.

BEST COMBINATION AND ITS GAIN
- The combination: ambient 8 fps + nap + off-screen pause + hover 30 with the ramp + reduced motion + a governor that turns on turn-taking when frames come late.
- Measured on the real GPU, all 16 stages visible, compared with today's 12 fps wall:
  - main 15.2 → 11.0 % (−28 %); GPU 25 → 17.4 % (−30 %); page 22.7 → 17.1 % (−25 %).
  - About 0.48 → 0.35 of one CPU core: about a third less battery drain.
  - Every stage runs at exactly 8 pictures per second, with 0 stutter.
- With about half the stages off screen, the off-screen pause saves about 36 % more on top. I did not measure 8 fps + off-screen together in one run.
- On a weak device, turn-taking + governor turned 18-25 stuttering frames per 6 s into 0.

WHAT DID NOT WORK (so nobody repeats it)
- The shared loop without nap: it wakes every vsync and costs more.
- Turn-taking always on: +25 % cost on a fast device.
- Aligning the beat: no gain.
- Quiet sleeping: never triggers.
- A governor that judges on the drawing share with a 30 % threshold: it fell to 4 fps on a slowed CPU.
- Hover at 60: twice the hover cost for a small stage, and irregular in this measurement setup.

WHAT I COULD NOT TEST
- Real phones and 120 Hz screens: the 4x CPU slowdown is only a stand-in.
- GPU-process cost without the uncapped-frame artifact.
- Scroll smoothness with the off-screen pause: the 40-stage wall loses 24 WebGL contexts first, so I measured a 400 px viewport instead.
- The combined best set in a single cell.
- The governor's 2 s stall: I could not reproduce it on a quiet machine.
- The owner's own viewing of the videos.

FITTING THE REAL APP (one canvas under FullCalendar)
- Nap, the ambient rate, the ramp, and the governor change are small or medium work in createFrameLoop and scene-engine. The off-screen pause and reduced motion already exist there.
- The one structural point: with one canvas, a stage at 8 fps next to a hovered stage at 30 fps means either redrawing every stage 30 times a second (only the pose updates are saved), or redrawing only the due stages' regions (preserved drawing buffer + scissor). Turn-taking needs that second option, so it is medium work.
- Drag editing and the tests are not affected: the pictures stay pure functions of time, and the e2e clock still freezes them.

COMMITS on opt/scheduling (base d077f10)
- 26b2d59: bench tooling
- 88d8016: scheduler with sched, rr, ramp, offscreen, gov, rmotion, quiet
- 29d6e68: nap
- 2241e9c: align and the governor change
- 7a0102e, beccf4d: temporary defaults, reverted in e9cf5a8

The techniques share one file, spike/shared/scheduler.ts, so they are split by switch rather than one commit each. The hook in spike/shared/stage.ts keeps the old path unchanged when no switch is set; the "off" reference pictures prove it (0 differ).

The dev server on 5420 (pid 1132331) is stopped; nothing listens on 5420 or 5425.

done 9/9 · next: owner watches the videos and picks 8 or 12 fps · waiting on: nothing