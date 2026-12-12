# One drawing surface for all scenes: judge verdict

## Check of the "One drawing surface for all scenes" family (one-canvas)

I checked branch opt/one-canvas at commit 9b7682e. There were no uncommitted changes. I committed nothing, ran no timed benchmark and took no lock. All my outputs are in /tmp/ratatouille/bootstrap-fft-t/opt/one-canvas/judge/. All my processes are stopped and ports 6020 and 6025 are free. I saw other agents' Playwright runs (materials, radical, runtime) still running and left them alone.

### Problems I found (not in the report)

1. **alignticks is only switched on in the bench wall page, not on the test page.**
   - `alignticks` is set only in `spike/bench/wall.ts` (the `FLAGS` table, line 34).
   - `spike/main.ts` reads `opt` / `VITE_SPIKE_OPT` only to look for `onecanvas` and `sharedlights`. It never sets `align`.
   - So the 32/32 suite "with alignticks on" never ran alignticks, and neither did the scene reference pictures. The report presents alignticks as tested; it is not.
   - Only the wall bench and the wall pictures used it. Those wall pictures are frozen, so the drawing timing does not matter there.
   - In code, it is a 4-line rule in `spike/shared/stage.ts` (around line 587), and it looks correct.
2. **The real app already has one canvas.**
   - ADR-0006 (`book/src/specs/architecture/700-adr/ADR-0006-webgl-scene-overlay.md`, lines 22-27 and 75) says the app already draws every stage on one canvas, one stage box at a time. That canvas is the size of the scrolling area. Only the card stage has a second context.
   - So the "40-stage loss" exists only in the spike's baseline. The app does not have it.
   - The report's "effort medium: needs one canvas layer over the calendar" is wrong: that layer already exists.
3. **The spike's version is built differently from the app's.**
   - In `spike/shared/surface.ts`, the canvas covers the whole content and scrolls with it. Its picture is kept between frames, and it is never redrawn on scroll.
   - The app's canvas covers only the visible window and redraws on scroll.
   - If the spike's way were moved to the app, canvas memory would grow with the length of the calendar. Very tall canvases also hit graphics-chip size limits, often 16384 px, earlier on phones.
   - Keeping the picture between frames also has a cost of its own on the graphics side. That probably explains why onecanvas alone costs more.
   - On the 16-stage wall, the canvas memory figure is 19.3 MB with 16 canvases and 20.5 MB with the shared canvas (B/hw-quick-off.md vs B/hw-quick-onecanvas.md).
4. **The start-up gains are suspect.**
   - Time to first picture also halves with alignticks alone: 3038 ms to 1503 ms (B/hw-w-off.md vs B/hw-w-align.md). alignticks has no reason to change start-up.
   - So start-up timing follows how loaded the machine was. Load average was 8.75 before hw-w-off and 6.05 before hw-quick-off, against 1.75 to 3.1 for the other runs (headers of those files).
   - The "3083 to 1468 ms" and "860 to 229 ms" start-up gains need the final clean measurement.

### What I checked

- **Numbers:** every timing number quoted in the report is in the cited files and matches them.
  - The running-wall gaps are larger than the spread between repeats. Example: main thread 15.16 % (14.8-15.51) with everything off against 5.53 % (4.77-6.29) with the combination (B/hw-w-off.md, B/hw-w-combo.md).
  - Each switch setting was run at a different time on a shared machine, not interleaved with the others, so the gaps are probably real but their exact size is not certain.
  - Contexts drop from 16 to 1 in the files.
  - Draw calls per second stay about the same: 4102 off, 4289 combination.
  - Pictures drawn per second: 160.9 off, 168.7 combination, 170 with alignticks alone.
- **Pictures:** I re-used the existing golden run with all three switches (folder `onecanvas+sharedlights+alignticks`, written at 10:16, after the last code commit at 08:36). It covers 86 pictures and all differ at tolerance 0.
  - Scene pictures: 15-29 % of pixels touched, each by at most 16 levels out of 255.
  - Worst case, wall16-t5: 284 pixels, up to 118 levels, on one thin line.
  - I opened the wall16-t5 diff, plus side-by-sides of swim-p8-t3.5, parade-p8-t3.5 and spin-jam-p8-t8 at about CSS size.
  - I made zoomed crops: swim and parade at 2x, the wall16 line at 3x (judge/zoom/).
  - At CSS size I see no difference. At 3x, the wall16 line shows as a faint, slightly lighter line at the top of one band. Verdict: invisible difference.
- **Motion:** 24 frozen frames of dance-circle with 8 people (t = 4 to 6 s, 1/12 s apart), switches off and on (judge/motion/).
  - Off vs on: a steady 24.2-24.3 % of pixels differ, by 15-16 levels at most, in every frame.
  - Frame-to-frame motion is about the same size off and on (3.3-6.4 % vs 3.6-6.9 % of pixels), so nothing pops or flickers.
  - I opened a live 16-stage wall shot with everything on: no tearing, no empty box, no wrong layering. There were no page errors.
  - Not tested: the effect of alignticks over time, since frozen frames cannot show it.
- **Tests:** I re-ran the suite myself for camp and dance-circle with VITE_SPIKE_OPT=onecanvas,sharedlights,alignticks: 32 passed, 3.3 min (judge/suite-camp-dance.log). My motion script checked that the shared canvas really is on in that page. As said above, alignticks itself is not used there.

### Verdict per technique

| Technique | Switch | Claimed gain / do the files support it | Pictures | Tests | Hidden costs | FINAL VERDICT |
|---|---|---|---|---|---|---|
| One shared canvas | `opt=onecanvas` (9426bdd, d9e99b8), off by default: yes | Contexts 16 to 1: yes. 40 stages shown: yes, but the app already has this (ADR-0006). Faster start-up: in the files, but load-sensitive. Alone, running cost goes up: main thread 12.6 % to 18.0 %, graphics process 20.5 % to 32.4 % (B/hw-quick-*.md): yes | Invisible difference (half-pixel placement) | 32/32 on camp and dance-circle | Kept picture between frames costs graphics work; canvas the size of the whole content, so memory grows with the list; re-measures every box on any resize | **Accept, only together with alignticks, and copy the app's design (canvas the size of the visible window, redrawn on scroll), not the spike's.** The real point is parity with the app; alone it is a loss. |
| Shared lights | `opt=sharedlights` (8506180), off by default: yes | Ambient: main thread 18.0 % to 14.05 %, graphics process 32.4 % to 22.0 %: yes, but graphics spread is 16.7-27.3. With hover: graphics process 31.6 % to 51.6 %, worse, and the ranges do not overlap. Never measured with alignticks but without sharedlights | Same as onecanvas (compare files identical) | 32/32 | Lights scene does not update its own positions (fine today; accent positions are updated by hand); a trap for future code | **Needs the final measurement.** Mixed result (better at rest, worse with hover) and its share in the combination is unknown. |
| Shared time grid | `opt=alignticks` (ee65ded), off by default: yes, only in the wall bench page | Alone: main thread 15.2 % to 7.1 %, graphics process 24.8 % to 10.4 % (B/hw-w-off.md vs B/hw-w-align.md): yes, well above the spread. Start-up gain: not credible (alignticks does not touch start-up) | Not tested on the scene pages (not wired there); frozen pictures cannot show it anyway | Not run by the suite (not wired in spike/main.ts) | All stages draw in the same frame, so the work comes in bursts every 83 ms; long-frame counts stay 0 in the files. Very small code | **Accept for ambient scenes.** Biggest and simplest gain, but it must be wired into the test page and tested before merge. |
| Combination | `onecanvas,sharedlights,alignticks` | Main thread 15.2 % to 5.5 %, graphics process 24.8 % to 6.5 % (B/hw-w-combo.md): yes | Invisible difference | 32/32 (without alignticks really on) | As above | **Needs the final measurement**, mostly to see whether sharedlights adds anything. |

### Switches to merge, in order

1. `alignticks`, after adding it to `spike/main.ts` so the suite really runs it.
2. `onecanvas`, never without alignticks. For the app, keep ADR-0006's window-sized canvas.
3. `sharedlights`, only if the combine agent's clean benchmark shows a gain against `onecanvas,alignticks`, with hover included.

Optional: place each stage box on whole device pixels. The transcript says this gives 0 differing pixels; it is not committed.

### What I could not check

- No timing (owner's rules), so I could not confirm sharedlights' share or the start-up gains.
- alignticks on the scene pages and in the suite: it is not wired there.
- Scrolling of a tall wall: my live wall fit in the window (canvas 1860x918, page height 800), so the scroll path is not tested here beyond the earlier interaction log (stage 16 moved 466 px).
- Drag editing, phones and reduced motion: these exist only in the real app. ADR-0006 already covers them (engine not loaded below 768 px; still mode under reduced motion; stages hidden during a drag). The spike has none of these.
- Software rendering (no graphics chip).

Files are in /tmp/ratatouille/bootstrap-fft-t/opt/one-canvas/judge/:
- suite-camp-dance.log
- motion/ (frames off-*, on-*, wall-live-*)
- zoom/ (swim.png, parade.png, wall16-line.png)

Scripts: /tmp/claude-1000/s/502067865927/scratchpad/judge-oc/