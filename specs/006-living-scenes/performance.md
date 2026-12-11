# Living scenes: what they cost and how to make them cheaper (feature 006)

Status: optimisation study done on the prototypes; measured in the app by T132 (section "In the app") · 2026-12-11 · Owner: Theo

The decision drawn from this study is ADR-0009 (`book/src/specs/architecture/700-adr/ADR-0009-scene-quality-and-power.md`).

This page sums up the optimisation study of the scene prototypes, in plain words.
Every number says which file it comes from. "Not measured" means nobody measured it.

Words used on this page:
- **Ambient scene**: a scene the mouse is NOT over. It moves slowly in the background.
- **Hovered scene**: the scene under the mouse. It moves at full speed (30 pictures a second).
- **Main thread**: the part of the browser that runs the page's code. "6 % of one core" means
  the page keeps one processor core busy 6 % of the time.
- **Graphics process**: the part of the browser that talks to the graphics card.
- **Draw call**: one order sent to the graphics card ("draw this shape"). Fewer is better.
- **Drawing surface (WebGL context)**: one area where the browser lets 3D be drawn.

All timings were taken on the owner's laptop, with its real graphics card
(Intel Iris Xe), on a 16-scene test page called "the wall".

## What costs power in these scenes

- Most of the cost is the 3D library (three.js) keeping every small object up to date
  on every picture: about 50 % of the busy time. The scenes' own animation code is
  only about 8 %. Source: `specs/006-living-scenes/measurements/reports/00-baseline.md`,
  "Where time goes on the wall".
- The graphics card itself is not the limit on this laptop.
- So the cost grows with: how many scenes draw, how often they draw, and how many
  separate objects each scene sends to the card.
- A scene that does not move costs nothing (idle wall: 0.08 % of one core).

## The starting point (baseline)

Source: `specs/006-living-scenes/measurements/reports/00-baseline.md` (real graphics card, 2 repeats).

| Case (16 scenes) | Pictures a second | Main thread | Graphics process |
|---|---|---|---|
| All ambient at 12 a second | 162 | 16.2 % | 24 % |
| Same, one hovered at 30 | 175 | 19.1 % | 39 % |
| All at 30 (worst case) | 331 | 30.5 % | 49 % |
| Nothing moving | 0 | 0.08 % | 0 % |

- One scene alone at 30 a second: about 8 % main thread, 23 to 36 draw calls per picture.
- An "ambient 12" setting really gave only 10.8 pictures a second (a timing margin problem).
- Start-up of 16 scenes: everything drawn after about 2.9 s.
- Noise rule: on this laptop a difference under 10 % in main thread, or under 20 %
  in graphics process, is noise.

## The hard requirement: one drawing surface

- Browsers allow about **16 drawing surfaces per page**. The prototype wall uses one
  per scene. With 40 scenes, the browser takes away the 24 oldest ones: they turn into
  white boxes and never come back (baseline.md, "WebGL contexts: what breaks").
- On phones the limit is probably lower (about 8 on Android, not measured).
- The real app already draws every scene on **one shared surface** (ADR-0006,
  `book/src/specs/architecture/700-adr/ADR-0006-webgl-scene-overlay.md`). This must stay.
  Any new scene work must fit that one surface.

## The seven families of optimisation

Each family was tried by one agent and checked by a second one (the "judge").
Every technique is behind a switch that is off by default.

### 1. Smart frame scheduling (when a scene draws)
- **What it is:** draw ambient scenes less often, stop scenes that are off screen,
  ease the hovered scene from 30 back down, freeze scenes under "reduced motion".
- **Gain:** pausing off-screen scenes cut scrolling cost by about a third
  (40-scene scroll: main thread 15.0 % → 10.0 %, `specs/006-living-scenes/measurements/combined/hw-rest-*.md`).
  Ambient rate 8 instead of 12: about −13 %; 6 instead of 12: about −27 %
  (`specs/006-living-scenes/measurements/combined/hw-wall-dpr2-turn2.md`).
- **Picture:** identical (0 of 86 reference pictures differ). Only the motion has fewer steps.
- **Verdict:** keep off-screen pause, hover at 30 with a soft slow-down, and the ambient rate.
- **Effort in the app:** very small. The app already pauses hidden scenes and
  handles reduced motion. The rate is one constant.

### 2. Fewer drawing operations (batching)
- **What it is:** send each scene's shapes to the card in one batch, and draw all
  shadows and cheek blush in one go (switches `batchall` + `fxinst`).
- **Gain:** draw calls per scene 35 → 9 (camp, 8 people). On the wall, about 3 times
  fewer draw calls a second (4,905 → 1,436) and main thread 12.4 % → 11.1 %
  (`specs/006-living-scenes/measurements/combined/hw-wall-dpr2-turn2.md`).
- **Picture:** identical (0 of 86 differ).
- **Verdict:** keep.
- **Effort in the app:** medium. It needs a browser feature (WEBGL_multi_draw).
  Firefox lacks it and gets *worse* (draw calls 35 → 101), so the app must fall back
  to today's path when it is missing (`opt/batching/judge/firefox/ff.log`).

### 3. One drawing surface for all scenes (one-canvas)
- **What it is:** one surface for the whole wall, plus all scenes drawing on the same tick
  (`alignticks`), plus shared lights.
- **Gain:** the shared surface alone cost *more* in the prototype. `alignticks` gave every
  scene its full 12 pictures a second (wall 165 → 186 pictures a second) for no extra
  processor cost (`specs/006-living-scenes/measurements/reports/zz-combined.md`).
- **Picture:** invisible difference (half-pixel placement).
- **Verdict:** keep `alignticks`. The shared surface is not needed: the app already has it.
- **Effort in the app:** small for `alignticks`.

### 4. Fewer pixels (pixels)
- **What it is:** lower resolution for ambient scenes (`dpr1`, `dpr125`), redraw only the
  box around what moves (`scissor`), smooth edges (`msaa`).
- **Gain:** lower resolution saved real work on a weak device, but see the owner's
  decision below. `scissor` gave no gain on the real card (9.02 %, `hw-wall-dpr2.md`).
- **Verdict:** lower resolution **rejected by the owner**. `scissor` rejected.
  Edge smoothing turned into a quality setting (see below).

### 5. Lighter characters and decor (materials)
- **What it is:** prepare shaders in parallel at start-up, rebuild only the characters
  when people change (`keepdecor`), free the decor's graphics memory once its still
  picture is painted (`freedecor`), lighter shapes for calm scenes (`lod`).
- **Gain:** painting the still pictures at start-up about 3 times faster (571 → 192 ms);
  a change of people rebuilds in 10 to 12 ms instead of 141 to 168 ms
  (`opt/materials`, batchA.json); 24.2 MB of graphics memory freed on 16 scenes.
- **Picture:** identical for those three.
- **Verdict:** keep `keepdecor`, parallel start-up, `freedecor`.
- **Effort in the app:** small to medium. Add an error fallback if shader preparation fails.

### 6. Less work in JavaScript and faster start (runtime)
- **What it is:** a leaner draw loop, off-screen pause, freeing far still pictures,
  one scene per start-up task, loading all scene code at once.
- **Gain:** the off-screen pause (same as family 1). The rest was within the noise.
- **Verdict:** keep the start-up split (`asyncbuild`, smoother start). The app already has most of it.

### 7. Bolder ideas (radical)
- **What it is:** record 2 seconds of each ambient scene and replay it like a flip-book;
  cross-fade between pictures; draw in a background worker.
- **Gain:** the flip-book cut main thread by about 70 %, but see below.
- **Verdict:** all three rejected (reasons below).

## Rejected or useless: do not try again

| Technique | Why it was dropped | Source |
|---|---|---|
| Lower resolution (`dpr1`, `dpr125`) | Owner saw pixelation on a 2x screen | owner's eye check |
| Flip-book (`flip`) | The scene visibly jumps back every 2 s; 143 MB of recorded pictures | `specs/006-living-scenes/measurements/reports/radical-judge.md` |
| Cross-fade (`xfade`) | Slower (main thread 15.9 % → 57.4 %) and characters show double | `specs/006-living-scenes/measurements/radical/hw-wall-xfade.md` |
| Background worker (`worker`) | Main thread freed, but total cost and start-up worse (1.3 s → 3.1 s) | `specs/006-living-scenes/measurements/reports/radical-judge.md` |
| Shared timer loop with sleeps (`sched` + `nap`) | Costs more: 10.5 % against 6.5 % | `specs/006-living-scenes/measurements/combined/hw-wall-dpr2.md` |
| Turn-taking with a time budget (`rr`) | Costs more: 8.4 % | same |
| Redraw only what moves (`scissor`) | No gain on the real card | same |
| One surface in the prototype, shared lights | No gain (8.2 %, 7.2 %); the app already has one surface | same |
| Lean draw loop (`lean`) | No gain over the noise (6.54 % vs 6.51 %) | same |
| Lighter shapes (`lod`) | 26 % fewer triangles but no time gain; hovered scene never gets full shapes back | same |
| Lighting table (`ramp`), one colour encoding (`onecs`) | Visible colour change, no gain | `specs/006-living-scenes/measurements/reports/materials-judge.md` |
| Smaller depth memory (`depth16`) | Tiny memory saving, no time gain, flicker risk | `specs/006-living-scenes/measurements/reports/pixels-judge.md` |
| Matrix tricks (`mwonce`, `statics`, `mwvisible`) | No gain; `statics` caused a bug | `specs/006-living-scenes/measurements/reports/runtime-judge.md` |
| Self-adjusting rate (`gov`) | Steps down too eagerly; must be reworked first | `specs/006-living-scenes/measurements/reports/scheduling-judge.md` |
| Load all scene code at once (`prefetch`) | The app loads one file for all scenes anyway | `specs/006-living-scenes/measurements/reports/runtime-judge.md` |
| Free far still pictures (`farfree`) | Never measured on a long calendar | `specs/006-living-scenes/measurements/reports/runtime-judge.md` |

## Combined result, before and after

16 scenes, one hovered at 30, 2x screen, real graphics card. Two turns; the machine's
level changed between turns, so compare only within a turn.
Source: `specs/006-living-scenes/measurements/combined/hw-wall-dpr2.md` and `hw-wall-dpr2-turn2.md`.

| Measure | Before | After | Change |
|---|---|---|---|
| Pictures a second (whole wall) | 165.5 / 166.9 | 186.8 / 185.5 | +12 %: every scene really gets 12 |
| Draw calls a second | 4,336 / 4,371 | 1,464 / 1,436 | 3 times fewer |
| Main thread (% of one core) | 6.34 / 11.45 | 6.51 / 11.08 | the same |
| Graphics process | 12.2 / 20.25 | 13.7 / 19.5 | the same |

In plain words: the same power as today, but 12 % more pictures, 3 times fewer draw
calls, and smooth edges. Most of the saving comes from pausing off-screen scenes and
the slower ambient rate.

Other results (`specs/006-living-scenes/measurements/combined/hw-rest-*.md`):
- Scrolling 40 scenes: main thread 15.0 % → 10.0 %, a third less.
- One scene alone: draw calls per picture 35 → 9.
- Start-up: first full picture about 2.2 s → 2.3 s (no change); still pictures painted
  in 192 ms instead of 571 ms; longest freeze 461 → 406 ms.
- Download size: unchanged (275 KB compressed).

Tests: 110 of 112 passed with everything on; the 2 failures were pixel-counting edge
effects caused by smoothing, then given an allowance (`combined/suite-on.log`).

## Smooth edges: the owner's choice and its cost

- The owner **rejected lower resolution**: on a 2x screen the pixels were visible.
- Instead, the scenes now draw at full 2x and smooth their edges (`dpr2`, `stillmsaa`, `msaa`).
  Today's picture looked blurry; the new one is sharp and smooth
  (`/tmp/ratatouille/bootstrap-fft-t/opt/combined/edges/`).
- **Time cost:** too small to measure, at most about 2 points of graphics process.
- **Memory cost:** about +15 MB for the 2x pictures and about +91 MB for smoothing the
  characters, on 16 surfaces. That 91 MB is the benchmark's own estimate, not a browser reading.
- For the app's single surface at 2x, about 130 MB is estimated, **not measured**.
- A cheaper edge pass (FXAA) would remove most of that memory. Not built.

## Recommended settings

| Setting | Recommendation |
|---|---|
| Ambient rate (mouse not over the scene) | 12, 8 or 6 pictures a second: **owner's choice**. 8 saves about 13 %, 6 about 27 %. Watch `/tmp/ratatouille/bootstrap-fft-t/opt/combined/media/dance-circle-ambient-rates.mp4` to choose. |
| All ambient scenes | Draw on the same tick (`alignticks`) |
| Hovered scene | 30 pictures a second, with a soft slow-down when the mouse leaves |
| Off-screen scenes | Paused, nothing drawn (the app already does this) |
| Phones | Scenes on phones too, tap = click (owner decisions D49, D66); shipped without a real-phone measurement (owner accepted), to check after release. On repeated graphics loss, drop edge smoothing, then turn scenes off. |
| Reduced motion | One still picture, nothing moves (the app already does this) |
| Resolution | Full screen density (2x), never lower |
| Edges | Smoothed; owner to accept the memory cost |

## Still unknown

- Battery use: not measured.
- Real phones and 120 Hz screens: not tested.
- Safari: not tested (batching needs a feature Safari may lack).
- Firefox: batching must fall back, or it gets worse.
- Graphics memory as the browser really sees it: only estimates exist.
- The still background after a resize or a hover: not re-checked with everything on.

## In the app (T132, 2026-12-11)

What was measured: the real app (production build), one calendar page of 16 festivals over four
weeks, each with 1 to 8 friends, 1280 x 800 at 2x, the real Intel Iris Xe. Old engine = `main`
54a5a71 (before feature 006), new engine = this branch. Two repeats, interleaved (old, new, then new,
old), 25 s measured after 5 s of rest per case. Tool: `specs/006-living-scenes/measurements/app/appbench.mjs`
(it reuses the opt-combined `spike/bench/lib.mjs`: shared lock, CPU from /proc, CDP main-thread time).
Raw numbers: the `.log` and `.json` files next to it.

**How it differs from the prototype method:** the visible Chromium window (`--gpu hw`) was refused by
the session's safety check, so the real graphics card was reached **without a window**: headless
Chromium with ANGLE over EGL (`--use-angle=gl-egl`), renderer string
"ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL ES 3.2)" in every case, 60 Hz
animation frames (p95 16.7 ms). So the old and new engines are compared fairly, but these numbers are
not the same setting as the prototype tables above (visible window, 1.5x for the baseline).

"Main thread" and "graphics process" are % of one core, mean of the two repeats (both repeats within 3 %).

| Case (16 festivals, all on screen) | Pictures a second | Draw calls a picture | Main thread | Graphics process | Page process |
|---|---|---|---|---|---|
| Old engine, pointer away | 0 (old scenes do not move unless hovered) | - | 7.4 % | 9.1 % | 14.5 % |
| Old engine, one stage hovered | 30 | 67 | 13.1 % | 17.5 % | 23.5 % |
| New engine, pointer away (all 16 move at 12) | 12 | 121 | 15.8 % | 18.0 % | 29.8 % |
| New engine, one hovered, option a (all redrawn at 30) | 30 | 121 | 29.1 % | 33.0 % | 44.8 % |
| **New engine, one hovered, option b (shipped)** | 30 | 61.5 | **21.8 %** | **25.2 %** | 37.8 % |

- The page itself, with no scene moving, costs about 7.4 % of main thread here (the old engine's
  "pointer away" row: header animation, the measuring probe). Scenes come on top of that.
- **Option a** (R8: on every hovered frame, re-render the 15 other stages at their held 12 fps beat)
  cost 2.2 times the old engine while hovering. That is "clearly more", so **option b was built**:
  each ambient stage's part of the canvas is copied once per beat and copied back on the frames in
  between (`src/features/scenes/engine/beat-picture.ts`). Hovering then costs 21.8 % instead of 29.1 %
  (main thread -25 %), graphics process 25.2 % instead of 33.0 % (-24 %), half the draw calls.
  The copies exist only while a stage is hovered (one canvas-sized picture at most, about 16 MB at
  2x) and are freed when the canvas goes back to 12.
- Smooth: no animation frame over 50 ms in any case; at most one over 33 ms in a 25 s window.
- The hovered picture was checked by eye on the real card (`optb/egl-new-hover.png` in
  `/tmp/ratatouille/bootstrap-fft-t/006/t132/`): same colours and edges as the ambient one.

**Idle = 0 frames** (headless, software graphics, SC-005 second half). Software graphics is so slow
that the governor would turn every scene still and prove nothing, so these runs pin the page clock
like `tests/e2e/perf-scenes.spec.ts` does; the control rows show the scenes do move then.

| Case (new engine, 10 s window) | WebGL pictures | Main thread |
|---|---|---|
| 16 festivals, nobody comes | 0 | 0.14 % |
| same, pointer on a stage | 0 | 0.21 % |
| 16 festivals with friends, reduced motion | 0 | 0.00 % |
| same, pointer on a stage | 0 | 0.01 % |
| control: with friends, motion allowed | 39 (3.9 a second, software saturated) | 95 % |
| control: same, hovered | 69 | 99.9 % |

The ~21 % "graphics process" left with nobody coming is not the scenes (0 WebGL pictures): reduced
motion takes it to 0, so it is the page's own CSS animation drawn in software; the old engine shows
the same (20.8 %). For comparison the old engine animated an empty festival when hovered (22.6
pictures a second); the new one does not.

**Verdict, in plain words:** the new scenes make every festival with friends move, which the old
engine never did, so a full page costs more than before: about 16 % of one core with nothing
hovered, about 22 % with one hovered (the old engine: 7 % and 13 %). Option b removed most of the
extra cost of hovering. Against the prototype baseline of SC-005 (16 scenes, one hovered: 19.1 %
main thread, 39 % graphics process, `measurements/reports/00-baseline.md`) the app is at 21.8 % main
thread (+14 %, a little above the 10 % noise rule) and 25.2 % graphics process (-35 %); the two pages
and settings differ (one surface vs 16, 2x vs 1.5x, no window vs a window), so this is "about the
same processor, much less graphics", not a strict pass on the main thread. An idle page (nobody
coming, reduced motion) draws nothing. If the owner wants the main thread lower still, the next step
is the ambient rate (8 instead of 12, about -13 %, "If more optimisation is needed later").

Not done: the visible-window run of the prototype method (refused, see above), battery, phones.

## Where the code and the measurements are

- Prototype: worktree `../festival-friend-tracker-spike`, branch `spike/scene-scenarios`.
- One branch per family: `opt/one-canvas`, `opt/batching`, `opt/scheduling`, `opt/pixels`,
  `opt/materials`, `opt/runtime`, `opt/radical` (worktrees `../festival-friend-tracker-opt-<key>`).
- Everything merged, with presets: branch `opt/combined` (commit 63bb49f). Presets:
  `preset=on`, `hover`, `ambient`, `off`. Not merged into the prototype branch yet.
- Measurements and pictures: `/tmp/ratatouille/bootstrap-fft-t/opt/` (`baseline/`,
  `golden/baseline/`, one folder per family with its `judge/` check, and `combined/`).
- Baseline report: `specs/006-living-scenes/measurements/reports/00-baseline.md`.
- Every measurement report and every agent report (text only) is copied in this repo under
  `specs/006-living-scenes/measurements/`: one folder per family with its benchmark tables, and `reports/` with the baseline,
  each family's wrap-up and judge verdict, and the combined result (`zz-combined.md`).
- Pictures, videos and raw JSON stay in `/tmp/ratatouille/bootstrap-fft-t/opt/`, which a reboot
  can wipe. The branches above are local only: nothing is pushed yet.

## How to measure again

The tools live on the prototype branches, in `spike/bench/` (read `spike/bench/README.md` first).

1. Start the prototype page: in the prototype worktree, `VITE_SUPABASE_URL= VITE_SUPABASE_KEY= npx vite --port 5410 --strictPort`.
2. Cost, real graphics card, the 16-scene wall:
   `node spike/bench/bench.mjs --port 5410 --label mine --out <folder> --gpu hw --set quick --opt <switches> --no-lock`
   - `--gpu hw` opens a visible Chromium on the laptop screen with the real card. It needs flags
     that stop the browser from slowing a hidden window down; the tool adds them.
   - `--gpu sw` (no screen) draws in software: the graphics cost lands on the processor, so its
     numbers are not the laptop's.
   - Run each case twice, interleaved with the case without the switch, same day, same load.
3. Pictures: `node spike/bench/golden.mjs --port 5410 --out <folder> --param opt=<switches>`, then
   `node spike/bench/compare.mjs <baseline folder> <folder> --out <diff folder>`. Open the worst ones.
4. Scene tests: the Playwright suite in `spike/tests/` (16 tests per scene).
5. Noise rule: under 10 % on the main thread or 20 % on the graphics process is noise.
   Never compare numbers from two different runs or two different days.
6. Run only one timed benchmark at a time on the machine; tests and pictures can run in parallel.

## If more optimisation is needed later

Ordered by expected gain for the effort:

1. **Ambient rate**: 8 instead of 12 saves about 13 %, 6 about 27 %. One constant.
2. **Cheaper edge smoothing (FXAA)** on the live layer instead of multisampling: would save
   most of the ~91 MB of graphics memory. Not built.
3. **Lighter shapes for calm scenes (`lod`)**: 26 % fewer triangles; needs the hovered scene to
   get its full shapes back, then a new measurement on a weaker machine.
4. **Self-adjusting rate (`gov`)**: lower the rate only when frames come late. Must be
   reworked: it steps down after one late frame.
5. **Free far still pictures (`farfree`)**: memory on a long calendar; never measured there.
6. **Phones**: measure on a real phone before deciding anything; the browser limit on drawing
   surfaces is probably lower there (about 8).

Do not retry what is in "Rejected or useless" without a new reason.

