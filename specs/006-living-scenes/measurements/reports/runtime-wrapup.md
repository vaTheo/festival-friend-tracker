# Less work in JavaScript and faster start: wrap-up report

WRAP-UP: family "runtime" (less work in JavaScript and faster start)
Worktree /home/tvincent/code/festival-friend-tracker-opt-runtime, branch opt/runtime. I took no lock and ran no new timed benchmark.

WHAT I DID
- The branch typechecks with no errors: `npx tsc -p spike/tsconfig.json --noEmit` and `npx tsc -b` (main app).
- One file was uncommitted: spike/bench/lib.mjs. It adds the BENCH_LOCK_HELD=1 way to skip the lock, so it belongs to the work. Committed as 89be314.
- The stopped agent's notes are extracted to /tmp/ratatouille/bootstrap-fft-t/opt/runtime/wrapup/transcript-notes.txt
- farfree was the only switch with no picture check, so I ran one (not timed, port 5930). The wall was frozen at t=5 in a 200 px tall window. I scrolled to the bottom: stages 0 to 2 freed their still picture. I scrolled back and shot all 16 stages, with and without farfree. Result: 16 pictures, 0 pixels differ, no page errors. Pictures: /tmp/ratatouille/bootstrap-fft-t/opt/runtime/wrapup/farfree-pics/ . The server is stopped and nothing of mine or the old agent's is still running.
- No other golden run or test run was needed: they already existed.

HOW FAR TO TRUST THE TIMINGS
- Two runs of the same unchanged page (base) were not stable. In the 09:17 turn the base dropped from about 15.4 % to 6.8 % of the main thread busy; the reason was not found.
- The "final" turn started at load 14, while another agent's tests were running. Its two base runs differ: 8.42 % vs 9.26 % (hw-final-base1.md, hw-final-base2.md).
- So only compare runs from the same turn. All bench files are under /tmp/ratatouille/bootstrap-fft-t/opt/runtime/bench/ .

PICTURES AND TESTS (shared by all techniques)
- Golden pictures: 86 pictures per switch. lean, asyncbuild, mwvisible and statics (after its fix): 0 pixels differ. mwonce: 84 the same plus 2 re-shot, 0 differ. "all" (mwonce, statics, lean, offscreen, asyncbuild, mwvisible, prefetch): 0 differ. Source: chain1.log and chain3.log in /tmp/ratatouille/bootstrap-fft-t/opt/runtime/.
- Scene tests with VITE_SPIKE_OPT=mwonce,statics,lean,offscreen,asyncbuild,mwvisible,farfree: 32/32 passed on dance-circle and spin-jam, 32/32 on camp and games, so 64/64 (chain6.log).
- living-festival, swim and parade were stopped before they finished, so they are not tested with these switches.

PER TECHNIQUE

1. lean. The draw loop stops creating new objects on every picture, writes the on-screen readout only when it is on the page, and updates data-* attributes only when they change.
- Switch: `lean`. Commit: 48b4a46.
- Gain on a wall of 16 scenes (12 live): main thread busy 6.79 % → 5.94 %, JS time per picture 0.38 → 0.32 ms. Source: hw-quick-base-r3.md and hw-quick-lean-r.md, same turn. The ranges overlap a little (base 5.94-7.64 %).
- Second turn: 8.84 % (average of base1 and base2) → 7.81 %, JS time 0.49 → 0.42 ms. Source: hw-final-base1.md, hw-final-base2.md, hw-final-lean.md.
- So about 10 to 12 % less main-thread work, seen in two turns.
- Pictures: 0 differ. Tests: passed. Risk: low. Effort in the real app: small.
- Verdict: KEEP.

2. offscreen. A scene that is out of the window pauses its animation loop and its clock.
- Switch: `offscreen`. Commit: 48a54bf.
- Gain while scrolling a 40-scene wall: main thread busy 19.56 % → 14.52 % (−26 %). CPU used by the browser's graphics process 45.1 % → 32.5 %. Pictures drawn per second 397 → 243 (paused scenes stop drawing). Pauses longer than 33 ms: 0 in both runs.
- Source: hw-scroll-base.md and hw-scroll-offscreen.md, same turn, 2 repeats each, spread under ±2 % for main-thread busy.
- Pictures: covered by the "all" golden, 0 differ. Tests: passed.
- Risk: low. It overlaps with the scheduling family's own `offscreen` switch; use only one of the two.
- Effort in the real app: small.
- Verdict: KEEP. If the scheduling family's offscreen is already in the combination, do not add this one.

3. farfree. A scene more than one screen away frees its still background picture and redraws it when it comes back. Turning it on also turns on offscreen.
- Switch: `farfree`. Commit: b9a88a4.
- Gain: still-picture memory 12.9 MB → 9.6 MB (−3.3 MB) for 16 scenes in a 200 px tall window. Source: the farmem.mjs output in the transcript (transcript-notes.txt, line about 830). Not timed.
- The saving grows with the number of festivals far off screen: about 0.8 MB per freed scene (12.9 MB / 16).
- Timing while scrolling: the same as offscreen (hw-scroll-farfree.md: busy 14.55 %).
- Cost: a redraw of 23 to 51 ms per scene when it comes back (stillMsMean in hw-startup-base.md and hw-startup-asyncbuild.md).
- Pictures: my check after freeing and redrawing, 16/16 the same, 0 pixels differ. Tests: passed (it was in VITE_SPIKE_OPT).
- Risk: medium (a scene redraws while the user scrolls). Effort in the real app: medium.
- Verdict: KEEP WITH A CONDITION. It is worth it only for long calendars on phones, where memory is tight.

4. asyncbuild. Graphics programs (shaders) compile in parallel before a scene's first picture, and the wall builds one scene per task.
- Switch: `asyncbuild`. Commit: 5f8c95b.
- Start of a 16-scene wall:
  - Time to build all still pictures: 813 ms → 371 ms.
  - Longest build of one picture: 134 ms → 40 ms.
  - Longest page freeze during load: about 340-369 ms → 198-209 ms.
  - Time to first full drawing: 2915 ms (range 2876-2971) → 2801 ms (range 2706-2979). The ranges overlap, so this is no real gain.
  - Sources: hw-startup-base.md and hw-startup-asyncbuild.md. The page-freeze numbers come from the JSON tuples quoted in the transcript (about line 818).
- Production build: local network, all scenes drawn 1442 / 1948 ms → 1372 / 1248 ms. Slow network: no gain, 3426 / 3788 ms → 3680 / 3816 ms. Source: bench/prod-startup.json, 2 repeats, load 4.5 at the start.
- Pictures: 0 differ. Tests: passed. Risk: low.
- Effort: small. The real app already compiles shaders with compileAsync (the agent's note in the transcript); only the "one scene per task" part is new.
- Verdict: KEEP. It makes start-up smoother: the longest freeze is about 40 % shorter. It does not make start-up faster.

5. prefetch. The wall asks for every scene's code at once instead of one after another.
- Switch: `prefetch` (only the wall uses it). Commit: 9b980fd.
- Production build, slow mobile network (150 ms latency, 1.6 Mbit/s):
  - All scenes drawn: 3426 / 3788 ms → 2564 / 2482 ms (about −30 %).
  - First scene drawn LATER: 1587 / 1606 ms → 1814 / 1793 ms (+about 200 ms).
- Local network: all scenes drawn 1442 / 1948 ms → 1165 / 1043 ms.
- Source: bench/prod-startup.json, 2 repeats, load 4.5.
- Pictures: in the "all" golden, 0 differ. Tests: not exercised (the suite does not use the wall).
- Risk: low to medium (the first picture comes later). Effort in the real app: small to medium; it depends on how the app splits scene code.
- Verdict: KEEP WITH A CONDITION. Accept about 200 ms later for the first scene in exchange for the whole calendar about 1 s sooner on a slow network.

6. mwvisible. Characters' world positions are recomputed only for parts that are visible.
- Switch: `mwvisible`. Commit: dc7154a.
- Wall: busy 6.79 % → 6.00 %, JS time 0.38 → 0.32 ms per picture (hw-quick-base-r3.md vs hw-quick-mwvisible-r.md, same unstable turn, overlapping ranges).
- Combined with mwonce and statics: 8.84 % → 8.52 %, which is inside the base spread (hw-final-matrix.md).
- Pictures: 0 differ. Tests: passed. Risk: medium; it replaces a core three.js routine.
- Effort in the real app: small.
- Verdict: NOT PROVEN. One measurement would settle it: in the combine agent's clean run, base vs mwvisible on "wall16 ambient12" interleaved, with at least 4 repeats.

7. mwonce. World positions are computed once per picture, not again inside each render.
- Switch: `mwonce`. Commit: f9227c9.
- Gain: none. Wall busy 15.38 % vs base 15.40 % in the same turn (hw-quick-mwonce-r.md, hw-quick-base-r2.md).
- The real app already does this (shared.matrixWorldAutoUpdate = false).
- Pictures: 0 differ. Tests: passed.
- Verdict: DROP (no gain, and already in the app).

8. statics. Body parts that no pose moves, and the stage lights, get a fixed position computed once.
- Switch: `statics`. Commits: 7ade82c, plus fix d9ee336.
- Gain: none. Wall busy 15.39 % vs 15.40 % (hw-quick-statics-r.md, hw-quick-base-r2.md).
- Pictures: 0 differ after the fix. Before the fix, 2 pictures differed by up to 236: dragon poles were drawn from the hand's old position.
- Tests: passed. Risk: medium (it already caused one hidden bug).
- Verdict: DROP.

ALL SWITCHES TOGETHER (no farfree)
- Wall busy 15.4-15.8 % → 13.83 %, JS time 0.81-0.84 → 0.74 ms. The ranges do not overlap. Source: hw-quick-all.md vs hw-quick-base.md and hw-quick-base-dup1..4.md, low load.
- In the noisy final turn: 8.84 % → 7.71 % (hw-final-all.md).
- Start of a 16-scene wall: first full drawing 2915 → 2648 ms; still-picture build 813 → 381 ms (hw-startup-all.md).

BEST COMBINATION FOR THIS FAMILY
lean + offscreen + farfree + asyncbuild + prefetch. farfree turns on offscreen by itself.

WHAT DID NOT WORK
- mwonce and statics: no measurable gain. statics also brought a bug that had to be fixed.
- mwvisible: unproven, and the noisy timings cannot settle it.
- asyncbuild: no faster start on a slow network, only fewer long freezes.
- The stopped agent's own tool to build a minimal three.js bundle failed: vite needs esbuild, which is not installed. So the "smallest possible three.js" size was not measured.

EXACT SWITCHES FOR THE COMBINE AGENT
- Pages and bench: `opt=lean,offscreen,farfree,asyncbuild,prefetch`
- Scene suite: `VITE_SPIKE_OPT=lean,offscreen,farfree,asyncbuild,prefetch`
- If the scheduling family's `offscreen` is also turned on, check that the two do not both pause the same loop.
- Optional: add `mwvisible` only after one clean base vs mwvisible run (wall16 ambient12, 4 or more interleaved repeats).

Files:
- /tmp/ratatouille/bootstrap-fft-t/opt/runtime/wrapup/transcript-notes.txt
- /tmp/ratatouille/bootstrap-fft-t/opt/runtime/wrapup/farcheck.mjs
- /tmp/ratatouille/bootstrap-fft-t/opt/runtime/wrapup/farfree-pics/
- /tmp/ratatouille/bootstrap-fft-t/opt/runtime/bench/
- /tmp/ratatouille/bootstrap-fft-t/opt/runtime/chain1.log … chain7.log