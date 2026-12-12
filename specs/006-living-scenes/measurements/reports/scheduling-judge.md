# Smart frame scheduling: judge verdict

CHECK OF "SMART FRAME SCHEDULING" (key: scheduling)
Worktree: /home/tvincent/code/festival-friend-tracker-opt-scheduling. Branch: opt/scheduling. HEAD: e9cf5a8.
I committed nothing, pushed nothing and did not touch the main checkout.

How I checked, within the owner's rules
- No lock. No new timed benchmark.
- Pictures: I re-used an existing reference-picture run. It was made with every kept switch on, at 10:21, after the last commit (09:00), so it matches the current code. The run used sched, nap, ramp, offscreen, gov, rmotion and rr. It is in /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/judge/golden/on, and the comparison is in golden-on-compare.log in the same judge folder. I did not run golden again.
- Tests: one suite run, two scenes (camp and dance-circle), switches on. It used a copy where the switches are on by default: /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/judge/suite-wt. Settings were SPIKE_PORT 6005 and SPIKE_RUN judge-scheduling. Result: 32 of 32 passed. Log: /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/judge/suite.log
- Motion: one live capture of the 16-stage wall with a mouse hovering stage 7 (dance-circle), switches off at 12 fps and on at 8 fps. I used software graphics, no lock, on port 6100. Port 6000 is blocked by Chrome as an "unsafe port", so I moved up by 100. Output: /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/judge/motion2/ and the sheets in /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/judge/look/
- All my processes are stopped. Nothing listens on ports 6000, 6005, 6100 or 6105.

KEY FINDINGS
1. Pictures: identical. The comparison found 0 of 86 pictures different, at tolerance 0, largest difference 0.
   - I opened the side-by-side sheets at CSS size (wall-pair-css.png and pairs-css.png in the judge golden folder).
   - I opened three crops at 2x zoom (dance-circle with 8 people at 3.5 s, camp-click, wall16 at 8 s) in /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/judge/look/
   - They are the same to the eye. There is no "worst picture", since nothing differs.
   - This is expected: the switches change only WHEN a stage draws, never WHAT it draws at a given time.
2. Most of the saving comes from the lower rate, not from the new scheduler.
   - Today's own loop at 8 fps costs about the same as the scheduler at 8 fps: 11.22 % main thread (hw-final2.md) against 10.99 % (hw-final1.md).
   - The builder's report says this honestly.
3. The "nap" switch (sleep on a timer between pictures) is NOT confirmed as cost-free.
   - A previous judge run, started before the owner stopped the agents, found it costs MORE.
   - At 12 fps, main thread: 6.24 % (spread 5.14–7.71) → 8.48 % (7.47–9.06). GPU process: 12.3 % → 19.6 %. Source: judge/bench/j-nap.md
   - The same run without the per-frame probe: main 6.5 % (5.23–7.36) → 9.6 % (7.68–12.9). At 8 fps: 5.0 % → 6.1 %. Source: judge/bench/np-rate.json
   - Part of this is drawing the exact rate: 12.0 pictures per second per stage instead of 10.8 (about 11 % more pictures). That does not explain all of it.
   - These judge runs ran while the machine was busy (load average 1.7 to 6 on 20 cores), so they are a warning, not a verdict.
   - The builder's runs (hw-nap1.md, hw-final1.md) showed about the same cost.
   - Conclusion: the shared loop plus nap has no proven benefit, and it may cost 10–40 %.
4. Two report statements are not in the code:
   - The report recommends "a governor that turns on turn-taking when frames come late". The code does not do this. Turn-taking (rr) is a fixed switch, and the governor only lowers the ambient rate.
   - The report advises "keep the floor at 8". The code's floor is 6 (GOVERNOR_LEVELS in spike/shared/scheduler.ts:64).
5. Governor fragility, from reading the code (not measured).
   - With nap, a 1-second window holds only about 10–30 browser frames, so a single late frame (about 8 %) is enough to step the rate down. Stepping back up needs 3 calm seconds. One scroll hitch can therefore lower the ambient rate for several seconds.
   - In my capture on a very busy machine (load average 31 to 41), the governor went from 8 to 6 fps. That is expected under that load.
   - The 2-second stall the builder saw (hw-final-throttle4.md, longest gap 2138 ms) is still unexplained.
6. Smaller code points (spike/shared/scheduler.ts, spike/shared/stage.ts):
   - Off by default is true: with no opt= switch, schedulerFromFlags returns null and stage.ts keeps the old loop. The "off" reference pictures also show 0 differences.
   - Reduced motion is read once, when a stage is created (stage.ts sets clock = REDUCED_TIME). If the user changes the setting later, the still time is not refreshed. The loop does stop at once, because running() re-checks it.
   - REDUCED_TIME = 5 s is one fixed time for every act. "A calm moment of every act" is not checked.
   - On the spike page, the per-scenario "live 30 fps" sections are driven at the ambient rate once the scheduler is on: their fps option is ignored. This matters only for the spike page.
   - The frame loop builds two small lists on every browser frame. The cost is small, and I saw no memory or start-up cost. The one-canvas impact is in point 6 of the section below.
7. Claimed "0.19 % for reduced motion": that number is the idle wall's number (hw-nap2.md, row "idle"). No reduced-motion cell was benchmarked. The behaviour itself (1 picture per stage) was checked by the builder with Playwright and a screenshot.

TABLE (one line per technique the report keeps)

| Technique | Switch | Claimed gain / do the files support it? | Pictures | Tests | Hidden costs | FINAL VERDICT |
|---|---|---|---|---|---|---|
| Ambient rate 8 fps instead of 12 | fps=8 (a constant, not a switch) | About −30 % main / −32 % GPU. Supported: 15.75 % (15.73–15.76) → 10.99 % (10.97–11.01), pictures 168 → 112 per second (hw-final1.md). Today's loop at 8 fps gives the same (11.22 %, hw-final2.md). A busier judge run shows a smaller gain: 6.24 → 5.05 % with overlapping spread (judge/bench/j-nap.md). | Same per picture. Motion has fewer steps: visible on walks and turns according to the builder's videos (not watched by me on a real screen). | Two scenes 32/32 (on8 not used by the suite: it runs at the page fps) | None in code. Product cost: steppier motion. | accept for ambient scenes only: a real saving, but it is a motion-quality choice the owner must confirm by watching the videos. |
| Off-screen pause | offscreen | −43 % pictures and −20 to −36 % main when about half the stages are hidden. Supported: 160.95 → 95.5 pictures per second, 14 → 8 live stages, main 16.11 → 12.92 % (hw-vh400.md). Judge re-run: 148.8 → 96.2 pictures per second, 11.35 → 9.15 % (judge/bench/j-off400.md). | Same (0/86 differ) | 32/32 | Little. One IntersectionObserver. A returning stage shows its last picture for one frame. Scroll-in not looked at. | accept: real counters move as claimed, and the real app already has a visibility flag. |
| Hover at 30 fps with a ramp | ramp (+ hover rate 30) | Hover at 30 instead of 60 costs about half as much extra. Supported: 15.75 → 19.43 % (h30) against 23.24 % (h60) (hw-final1.md, hw-final2.md). The ramp curve is in ramp.txt: gaps 21 → 38 → 49 → 60 → 72 → 80 ms on leaving. | Same | 32/32 | None seen | accept: cheap, small code, smooth hand-over. |
| Reduced motion still | rmotion | "Same as idle wall". Only half supported: 0.19 % is the idle wall (hw-nap2.md); no reduced-motion cell exists. | Same | 32/32 (the suite does not emulate reduced motion) | Setting read once at stage creation; fixed time 5 s for every act | accept: the real app already does this; keep the app's own version. |
| Nap (timer sleep in a shared loop) | sched + nap | "No cost, 5 % more pictures, steadier rhythm". Pictures and rhythm supported (12.0 against 11.4 per second, hw-final1.md). "No cost" contradicted by the judge's runs: +36 % main at 12 fps, +55 % at 8 fps (j-nap.md); +48 % / +22 % without the probe (np-rate.json). Those runs were on a busy machine. | Same | 32/32 | More GPU-process work (12 → 20 %, j-nap.md). A whole new loop to maintain. | needs the final measurement: the evidence points both ways, and it brings no proven saving. |
| Turn-taking with a time budget | rr | On a 4x-slowed CPU: frames over 33 ms per 6 s 25.5 (18–33) → 0, p95 34.4 → 17.4 ms; main 45 → 70 % (hw-throttle4.md). Second run weaker: 18.5 (0–37) → 0, spread includes 0 (hw-final-throttle4.md). On a fast laptop +24 % main (hw-nap1.md: 16.06 → 19.55 %). | Same | 32/32 (it was on in the suite copy) | +25 % cost on fast devices. The "switch on only when late" logic does not exist. With one canvas it needs a kept drawing buffer and scissor regions (the pixels family). | needs the final measurement: helps only on slow devices, the trigger is not built, and one-canvas support depends on another family. |
| Governor | gov | Settles at 6 fps with 0 long frames on a slowed CPU. Supported: alignnaprrgov12h30 ambient 6.05, over33 0 (hw-final-throttle4.md); an earlier version fell to 4 (hw-throttle4.md). | Same | 32/32 | Floor 6, not the advised 8. Eager: one late frame in a window of about 12 frames steps down. Unexplained 2 s stall. Not wired to rr. | reject as written; rework it (floor 8, steps down on several late frames, switches on rr) and measure in the final run. The real app's own governor stays. |

Dropped by the builder, and I agree: the shared loop without nap (costs more: 15.72 → 19.13 % main, hw-rates.md), align (no gain), quiet (0 skips, quiet-skips.txt).

MOTION CHECK
- 24 frames of stage 7 and its neighbours, switches on at 8 fps: /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/judge/look/motion-on8-sheet.png. The 12 fps switches-off sheet is next to it (motion-off12-sheet.png).
- I opened the switches-on sheet. There is no flicker, no blank stage, no tearing and no wrong depth order. Poses move on steadily.
- No tearing at region edges is possible here, because each stage still has its own canvas.
- Frozen-time frames would be identical by construction (the golden run proves it), so I captured live instead.
- The cadence in this capture means nothing as timing: the machine was overloaded (load average 31 to 41), and both setups got only about 5–7 pictures per second.
- In that capture, the hovered stage did not reach 30 fps. It drew with gaps of 26 to 202 ms, against 125 to 169 ms before the hover (judge/motion2/meta.json).

REAL APP FIT (one canvas under a scrolling calendar, drag editing, phones, reduced motion)
1. Off-screen pause: fits. With one canvas it becomes a "stage rectangle against the visible area" test, not an IntersectionObserver per canvas.
2. Ambient 8 fps and hover 30 with a ramp: one constant and a small easing in the real frame loop (createFrameLoop).
3. Reduced motion: already in the app.
4. Drag editing: not affected. Pictures stay a pure function of time, and the e2e tests freeze the clock.
5. Phones and 120 Hz screens: not tested. The scheduler's vsync estimate only ever goes down. That is fine on 120 Hz, but the governor thresholds were tuned on a 60 Hz laptop.
6. The structural point: with one canvas, stages at different rates mean either redrawing everything at the hover rate or redrawing only some regions. Partial redraws need a kept drawing buffer and scissor regions, which is the pixels family's work. Turn-taking and the mixed rates depend on it.

ORDERED LIST TO MERGE
1. offscreen
2. ramp, with hover at 30 fps
3. ambient rate 8 fps for ambient scenes, after the owner watches /tmp/ratatouille/bootstrap-fft-t/opt/scheduling/videos/*-rates.mp4. Until then keep 12 as the safe fallback.
4. rmotion: keep the real app's existing behaviour; the spike switch only confirms it.
Not to merge now: sched+nap and rr (both wait for the final measurement), and gov (rework first). align and quiet are dropped.

WHAT I COULD NOT CHECK
- Any timing of my own (forbidden). The machine was also heavily loaded during my session (load average up to 41).
- Whether the timer-sleep loop (nap) costs or saves on a quiet machine. The combine step's clean benchmark should compare: today's loop at 8 fps; sched+nap at 8 fps; both with offscreen at a 400 px viewport.
- Real phones, 120 Hz screens, the governor's 2 s stall, scroll-in of paused stages, and reduced motion inside the full suite (the suite does not emulate it).
- Watching the rate videos on a real screen (the owner's call).

done 6/6 · next: combine step measures nap and rr cleanly · waiting on: owner's choice of 8 or 12 fps