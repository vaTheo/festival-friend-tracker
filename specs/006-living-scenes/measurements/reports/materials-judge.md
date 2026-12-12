# Lighter characters and decor with the same look: judge verdict

## Check of the "materials" family (opt/materials, HEAD 5b0c3d6)

I followed the new rules: no lock, no timed benchmark, one test run on two scenes. I did not run golden again. The "all switches" golden set was made at 5b0c3d6, which is the current commit, so I re-used it. I changed no code and made no commit. My only process, the dev server on port 6040, is stopped. The suite's own server on port 6045 closed by itself. Ports 6040 and 6045 are both free now.

Everything I made is in /tmp/ratatouille/bootstrap-fft-t/opt/materials/judge/ :
- side-by-side pictures: `*-css.png`, `*-zoom.png`, `dance-circle-p8-t8-face4x.png`
- motion check: `motion/` (24 frames with switches off, 24 with switches on, and the `strip-*.png` strips)
- test log: `tests-camp-dance.log`

| Technique | Switch | Claimed gain, and do the files support it? | Pictures | Tests | Hidden costs / bugs | FINAL VERDICT |
|---|---|---|---|---|---|---|
| Shadows and cheek blush drawn in one go | `instblend` | Draw calls per frame drop: camp 35 → 21, swim 23 → 19 (bench/hw-quick-instblend.md), wall 25.5 → 18.3 per frame (computed from calls per second ÷ frames per second in the same file). **Supported.** My frames: dance-circle with 8 people, 31 → 17 calls (all switches on, judge/motion/on.json). No time gain: batchC.json shows 40 / 41.8 % before and 42.7 / 41.5 % after. | Same: 0 of 86 differ (golden/instblend-compare.txt). In the 24 frames: no flicker and no wrong overlap. | Camp + dance-circle pass with it on | Each frame sorts the instances by distance. That is very little work. The code matches the report and is off by default. | **Accept.** Fewer draw calls for certain, no visible change. Any time gain is for the final measurement. |
| Lighter character shapes on calm stages | `lod` | Triangles per frame: camp 25,869 → 20,349; swim 29,938 → 26,614; wall about 15,800 → 12,100 (bench/hw-quick-lod.md). **Supported.** My frames: dance-circle 15,455 → 9,935 (−36 %). On the real graphics card, GPU-process CPU went 14.35 → 14.2 % (hw-quick-base.md vs hw-quick-lod.md). That is within noise, as the report says. | Invisible difference. 79 of 86 pictures differ, worst is 3 % of pixels (golden/all-compare.txt). I opened games, dance-circle, camp and wall16 at CSS size and at 2× zoom. They look the same at CSS size. At 4× zoom, the outlines move by about 1 pixel and the cheek blush is a little stronger on dance-circle. | Pass | **Bug: the report says "the hovered stage keeps the full set", but this does not happen live.** The choice between full and light shapes (`detail`) is read only when the characters are built, and `set()` rebuilds only when the size, the people or the still picture change (spike/shared/stage.ts:866). So hovering a stage never switches it to the full shapes. On the single-scene page the full shapes are never asked for, so even big cards use the light shapes. | **Accept for calm (not hovered) stages only.** It looks the same and lowers triangles, but the switch to full shapes on hover must be built in the app. The gain is for the final measurement. |
| Lighting from a lookup table | `ramp` | No gain (batchC.json, hw-quick-ramp.md) | Every picture changes, a whole-picture tint, largest pixel difference 28 | not run | none | **Reject.** It changes every picture for no gain. |
| One colour encoding for still and live pictures | `onecs` | Shader programs 229 → 209. **Supported** (batchA.json). | Colour shift on every picture, largest pixel difference 80 | not run | none | **Reject.** Visible colour shift, and its small start-up gain is mostly covered by asynccompile. |
| Shaders prepared in parallel before the first picture | `asynccompile` | First draw 2,522–2,622 → 2,077–2,182 ms; time to paint all still pictures 789–843 → 385–408 ms; longest blocking task 219–229 → 120–125 ms (batchA.json, same batch, 3 repeats). **Supported, and larger than the spread.** | Same. Note: frozen pictures skip this path (`freeze()` marks the stage ready at once), so golden cannot show a difference here. The live path is covered by the tests. | Pass | The report cites bench/wall-async3.log for "asynccompile alone drew nothing while idle", but **that log holds only its header line: there is no data.** I counted it myself (frames, not time): idle wall of 16 stages, 8 s after ready, 2 repeats each for all off, all kept switches on, and asynccompile alone: **0 extra frames in every run.** So the 2–12 fps idle result in hw-quick-all.md did not come back. Risk: the wait uses `Promise.all(...).then(...)` with no error handler. If compiling fails, the stage stays blank for good. | **Accept.** Clear start-up win, checked side by side. Add an error fallback when moving it to the app. |
| Change of people rebuilds only the characters | `keepdecor` | People change on 8 stages: build time 141–168 → 9.8–11.9 ms; longest blocking task 312–347 ms → none (batchA.json "people"). **Supported.** | Not measured for a change of people (quick/diff-pc has no recovered numbers). Frozen frames do not use this path. | Pass. The tests include joins, goodbyes and clicks. | Lower risk than the report says: the decor building code is never given the list of people (`DecorContext` in spike/shared/types.ts), so the decor cannot depend on who comes. | **Accept.** The largest and clearest win of the family. |
| Free the backdrop's graphics memory once the still is painted | `freedecor` | The report said "not measured". **I measured it (bytes, not time): 24,198,426 bytes (about 24.2 MB) released across the 16 wall stages, the same in both runs.** The page reports this count itself (`freedBytes`), read with my script /tmp/claude-1000/s/502067865927/scratchpad/idle.mjs. | Same: 0 of 86 differ (golden/freedecor-compare.txt) | Pass | Only the graphics memory is released. The copies in browser memory stay. The data is sent to the graphics card again whenever the still is redrawn: after a resize, or when the moving accents switch between frozen and live (0 ↔ some people). That is about 1.5 MB per stage each time. | **Accept.** Far above the report's own bar of 1 MB per 16 stages, at no picture cost. |

**My tests:** camp + dance-circle, all kept switches on, 32 of 32 passed in 5.1 min (judge/tests-camp-dance.log). The earlier runs on all 7 scenes do show 16 passed each (tests-*.log). But the transcript extract does not show the command, so I cannot confirm those runs had the switches on.

**Small number errors in the report:**
- Swim triangles with all switches on are 26,642 (bench/hw-quick-all.md), not 26,614. The 26,614 figure is lod alone.
- The start-up figures 1,474 → 1,152 ms and 418 → 146 ms are in the files cited. But they come from runs about 20 minutes apart, so they are not reliable.

**Would it work in the real app?**
- instblend, keepdecor, freedecor: fit one canvas under a scrolling calendar. Nothing here depends on screen size.
- lod: needs the switch to full shapes on hover. Without it, there is no pop, but there is also no detail on hover. Phones gain the most, because their graphics are slow.
- asynccompile: devices without parallel shader compiling fall back to the normal path (three.js's `compileAsync`).
- Reduced motion: not affected, since frozen and idle stages draw nothing (0 extra frames measured).
- Drag editing: a drag changes the size, which redraws the still. With freedecor that sends about 1.5 MB per stage to the graphics card again.

**Switches to merge, in this order:**
1. `keepdecor`
2. `asynccompile`
3. `instblend`
4. `freedecor`
5. `lod`: only after the owner looks at one side-by-side, e.g. /tmp/ratatouille/bootstrap-fft-t/opt/materials/judge/games-p8-t8-css.png, and accepts it, and with the hover switch added.

Do not merge `ramp` or `onecs`.

**What I could not check:**
- Timing gains of instblend and lod (left to the combine agent's clean run).
- Pictures after a change of people with keepdecor.
- The real graphics card on a phone.
- Whether the earlier 7-scene test runs really had the switches on.
- Why the first all-switches run (hw-quick-all.md) showed idle frames. I could not make it happen again.

done 6/6 · next: combine agent's clean timed run · waiting on: owner's eye check of lod