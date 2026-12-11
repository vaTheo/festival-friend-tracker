# One drawing surface for all scenes: wrap-up report

WRAP-UP: family "One drawing surface for all scenes" (key one-canvas)
Worktree /home/tvincent/code/festival-friend-tracker-opt-one-canvas, branch opt/one-canvas. Outputs in /tmp/ratatouille/bootstrap-fft-t/opt/one-canvas/ (B = bench/ in that folder). My files are in /tmp/ratatouille/bootstrap-fft-t/opt/one-canvas/wrapup/ (transcript-notes.txt, suite-camp-dance.log).

WHAT I DID
- Read the git log against spike/scene-scenarios. There are 5 commits and nothing was left uncommitted, so I committed nothing.
- Type check: `npx tsc -b` and `npx tsc -p spike/tsconfig.json --noEmit` both pass with 0 errors. Nothing needed fixing.
- No new timed benchmark. No new reference-picture run: the stopped agent had already run golden for the full combination.
- The two-scene suite had never run (the agent's run script, q4, was stopped before it started). I ran it once, with no lock: SPIKE_SCENE=camp,dance-circle and VITE_SPIKE_OPT=onecanvas,sharedlights,alignticks. Result: 32 passed, 0 failed, 2.2 min (log: wrapup/suite-camp-dance.log). No process is left running.

NOTE ON TIMINGS
All numbers below come from the stopped agent's runs on the real graphics chip (Intel Iris Xe): 2 repeats, 6 s each. Other agents were running at the same time, so the machine was shared. The baseline wall itself drifted between runs: main thread 12.6 % in B/hw-quick-off.md and 15.2 % in B/hw-w-off.md. Read every gain as roughly ±3 points.
All wall numbers are for 16 stages animating at 12 fps.
- "Main thread" = mainBusyPct, how busy the page's main thread is.
- "GPU process" = cpu.gpu, how much processor the browser's graphics process uses.

TECHNIQUE 1: onecanvas
- What it is: every stage draws into one shared canvas with one WebGL context. Each stage gets its own rectangle of that canvas. The baseline used one canvas per stage.
- Switch: opt=onecanvas. Commit 9426bdd (plus d9e99b8, which counts this canvas in the bench's drawing-buffer memory figure).
- Gain, alone:
  - Contexts: 16 down to 1 (B/hw-quick-onecanvas.md).
  - 40 stages: all 40 show. The baseline loses the top 24 stages to Chrome's limit of 16 WebGL contexts (baseline report, /tmp/claude-1000/s/502067865927/scratchpad/wf4/baseline.md lines 91-93). Proof: interact/wall40-full.png, which I opened (40 stages drawn), and interact/log.txt ("contexts 1 lost 0").
  - Time to first picture on the wall: 3083 ms down to 1468 ms (B/hw-quick-off.md vs B/hw-quick-onecanvas.md).
  - Main thread time spent drawing the still pictures, summed: 826 ms down to 281 ms (same two files).
- Cost, alone: running wall cost goes UP. Main thread 12.6 % to 18.0 %, GPU process 20.5 % to 32.4 % (spread 31.5-33.3).
- Cost on a single scene: camp main thread 4.9 % to 7.6 %, GPU process 12.5 % to 14.4 % (same two files).
- Pictures: all 86 reference pictures differ from the baseline at tolerance 0. Typically 15-28 % of pixels are touched, but each by at most 14-16 levels out of 255. The worst case is wall16-t5: 284 pixels (0.017 %) with delta up to 118, all on one thin line at the top of the first stage (golden/onecanvas-compare.md).
  - I opened the swim-p8 side-by-side and the wall16-t5 diff image. Both look identical to the eye.
  - Cause (transcript, notes line 438): the stage sits half a pixel off the whole-pixel grid. When it is placed on whole pixels, the result is 0 differing pixels (folder xp/).
- Tests: the 2-scene suite passed 32/32 with all three switches on. Interaction check passed (interact/log.txt): hover and click show the name bubble, scrolling moves stage 16 by 466 px with its stage, and the overview page redraws after a control changes.
- Risk: medium. It uses a kept drawing buffer plus a viewport and scissor per stage, so scrolling and resizing must re-place every stage. Alone it costs more on the running wall.
- Effort in the real app: medium. It needs one canvas layer over the calendar list and a rectangle per festival card.
- Verdict: KEEP, ON CONDITION that alignticks is on too. Alone it fixes the 40-stage loss and halves start-up time but makes the running wall more expensive.

TECHNIQUE 2: sharedlights
- What it is: with onecanvas, all stages share one lights scene. Three.js then stops switching shader programs as it moves from one stage to the next.
- Switch: opt=sharedlights (only does anything with onecanvas). Commit 8506180.
- Gain, onecanvas+sharedlights vs onecanvas alone (B/hw-quick-onecanvas-sharedlights.md vs B/hw-quick-onecanvas.md):
  - Main thread 18.0 % to 14.1 %. GPU process 32.4 % to 22.0 % (spread 16.7-27.3).
  - With hover: GPU process 31.6 % to 51.6 % (worse).
  - Single scene: no change.
  - The second run, B/hw-w-oc-sl.md, lost one of its 2 repeats, so it is not reliable.
- No run measured onecanvas+alignticks WITHOUT sharedlights, so its share of the combined gain is unknown.
- Pictures: same table as onecanvas alone (golden/onecanvas+sharedlights-compare.md is identical to onecanvas-compare.md).
- Tests: included in the 32/32 pass.
- Risk: low. Effort: small.
- Verdict: NOT PROVEN. One wall benchmark of onecanvas,alignticks vs onecanvas,sharedlights,alignticks would settle it. Harmless to leave on.

TECHNIQUE 3: alignticks
- What it is: all stages draw on a shared time grid (floor(now / period)). Every stage running at the same fps then draws in the same browser frame instead of in different frames.
- Switch: opt=alignticks. Commit ee65ded. Works with or without onecanvas.
- Gain, alone (16 canvases), B/hw-w-off.md vs B/hw-w-align.md:
  - Main thread 15.2 % (14.8-15.5) to 7.1 % (6.7-7.4).
  - GPU process 24.8 % to 10.4 % (10.1-10.6).
  - Graphics work done by the page's own process (cpu.renderer) 23.1 % to 13.0 %.
  - With hover: main thread 18.0 % to 11.8 %, GPU process 37.7 % to 18.7 %.
  - Time to first picture 3038 ms to 1503 ms.
  - This confirms the stopped agent's note (15 % to 7 %, 25 % to 10 %).
- Pictures: the full-combination golden equals onecanvas alone (golden/onecanvas+sharedlights+alignticks-compare.md), so alignticks adds no difference of its own. No golden of alignticks alone was run.
- Tests: included in the 32/32 pass.
- Risk: low. Animation stays on its own clock; only the moment each stage draws moves by up to one period.
- Effort in the real app: small (one scheduler rule).
- Verdict: KEEP. This is the biggest and safest win of the family.

BEST COMBINATION: onecanvas + sharedlights + alignticks
B/hw-w-combo.md vs B/hw-w-off.md, same session:
- Main thread 15.2 % to 5.5 % (4.8-6.3).
- GPU process 24.8 % to 6.5 % (5.8-7.1).
- Page's own graphics work (cpu.renderer) 23.1 % to 10.1 %.
- Main thread time per frame 0.79 ms to 0.27 ms.
- With hover: main thread 18.0 % to 7.5 %, GPU process 37.7 % to 11.8 %.
- Contexts 16 to 1.
- Time to first picture 3038 ms to 856 ms.
- Still pictures, summed main thread time: 860 ms to 229 ms.
- Draw calls and pictures per second: unchanged, within ±5 %.
- This confirms the note (5.5 % and 6.5 %).
- Pictures: same to the eye; every pixel difference comes from the half-pixel position (details under technique 1).
- Tests: 32/32 pass on camp and dance-circle. Interaction check OK.
- Not measured:
  - The full-set "hw-full-combo" run with the scroll part, which was stopped before it ran.
  - Single-scene numbers with alignticks.
  - Software rendering (no graphics chip).

WHAT DID NOT WORK
- onecanvas alone makes the running wall more expensive: main thread +5 points, GPU process +12 points. A single scene is also about 50 % more expensive on the main thread (camp 4.9 % to 7.6 %). Never ship it without alignticks.
- sharedlights made the GPU process worse with hover in the one clean run.
- One run had a failed repeat (B/hw-w-oc-sl.md); ignore its numbers.

SWITCHES FOR THE COMBINE AGENT
- opt=onecanvas,sharedlights,alignticks
- For the suite: VITE_SPIKE_OPT=onecanvas,sharedlights,alignticks (commit 9b7682e adds that variable).
- Suggested follow-up for the combine agent: place each stage rectangle on whole device pixels. The transcript showed this gives 0 differing pixels, but it was not committed.
- If combine wants to drop one switch: alignticks alone already gives most of the gain on the running wall (main thread 7.1 %, GPU process 10.4 %). It does not fix the 40-stage loss, which only onecanvas fixes.