BENCHMARK BUILT AND BASELINE RECORDED

The benchmark tools are committed as d077f10 on spike/scene-scenarios. All the new files are in /home/tvincent/code/festival-friend-tracker-spike/spike/bench/: bench.mjs, wall.html + wall.ts, golden.mjs, compare.mjs, profile.mjs, lib.mjs, vite.bench.config.ts and README.md.

I changed nothing in the scenes, the harness, the tests or the board, so no harness hook was needed. The typecheck (`npx tsc -p spike/tsconfig.json`) is clean. I did not run the scene test suite, because none of its inputs changed.

Both servers I started are stopped: the dev server on port 5410 (pid 1080612) and the preview server on port 5510 (pid 1126146). The untracked folder p1-d3/ at the worktree root is not mine.

COMMANDS (start the dev server first; every tool takes the lock /tmp/ratatouille/bootstrap-fft-t/opt/bench.lock by itself)
- Dev server: `cd /home/tvincent/code/festival-friend-tracker-spike && VITE_SUPABASE_URL= VITE_SUPABASE_KEY= npx vite --port 5410 --strictPort --bypass-lock`
- Cost: `node spike/bench/bench.mjs --port 5410 --label X --out DIR --gpu hw|sw --set quick|full [--part single,wall,scroll,startup,bytes,app] [--opt flag1,flag2] [--reps 2]`
  - The quick set took 123 s on hw and 186 s on sw.
  - The full set took 12 min on hw and 15 min on sw. It hands the lock back and takes it again after each 5 minutes of holding it.
  - The `app` part runs only when named.
- Reference pictures: `node spike/bench/golden.mjs --port 5410 --out DIR [--param opt=flag]` shoots 86 pictures: 7 scenes x (0 people; 1, 4 and 8 people at t=3.5 and t=8; a click, a join, a goodbye, 1 day, 7 days), plus 2 frozen 16-stage walls. It takes about 1 min 45 s.
- Compare: `node spike/bench/compare.mjs BEFORE AFTER --out DIFFDIR [--tolerance 0]`. For each picture it prints the differing pixels and the largest difference. For each picture that differs it writes a .diff.png and a .side.png (before, after and diff stacked) to open.
- Profile: `node spike/bench/profile.mjs --port 5410 --gpu hw --query "n=16&fps=12"`
- Wall page: `/spike/bench/wall.html?n=16&fps=12&hover=2&hfps=30&opt=...&t=<freeze>`. Here fps=0 means idle. To add an optimisation flag, add an entry to the FLAGS table in wall.ts (README "Add an optimisation flag").

The baseline reference pictures are in /tmp/ratatouille/bootstrap-fft-t/opt/golden/baseline/. Shooting them twice gave 0 differing pixels out of 86 pictures, so any difference a later change produces is real.

The results are in /tmp/ratatouille/bootstrap-fft-t/opt/baseline/: hw-quick, hw-full, sw-quick, sw-full, hw-prod-startup and sw-prod-startup, each as .json and .md. The folder also holds the 40-stage wall screenshots and the two profiles.

The real graphics card was confirmed every time: "ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)". The machine load average was between 1 and 6 on 20 cores during the runs; each run's .md file records its own load.

BASELINE, REAL GPU (hw-full; mean of 2 repeats; windows of 6 s after a 2 s settle)

One scene alone (3 days, row 150):

| Case | Pictures per second | Main thread busy | JS per picture | GPU process CPU | Page process CPU |
|---|---|---|---|---|---|
| 4 people, cap 30 | 25.5-25.7 | 7.3-7.9 % | 1.5-1.8 ms | about 14 % | about 17 % |
| 8 people, cap 30 | 25.3-25.7 | 7.8-8.5 % | 1.7-2.1 ms | about 14 % | about 17 % |
| 4 or 8 people, cap 12 | 10.8 | 4.5-5.1 % | 2.0-2.5 ms | about 7 % | about 10-11 % |

- A cap of 30 really gives about 25.5 pictures per second, and a cap of 12 gives 10.8. The cap's 2 ms margin does not fit the 60 Hz display rhythm.
- Draw calls per picture: 23-36. Triangles per picture: 8.5k-37.5k. swim is the heaviest in triangles and parade in draw calls.
- There were 0 long frames in every single-scene cell.

The wall of 16 stages (14 of them have people):

| Case | Pictures per second | Main thread busy | GPU process CPU | Page process CPU | Long frames |
|---|---|---|---|---|---|
| All at 12 fps | 162 | 16.2 % | 24 % | 24 % | 0 |
| All at 12 fps, one hovered at 30 | 175 | 19.1 % | 39 % | 30 % | 0 |
| All at 30 fps (worst case) | 331 | 30.5 % | 49 % | 43 % | 0 |
| Idle | 0 | 0.08 % | 0 % | 0.4 % | not measured |

- In plain words, the normal case (all at 12 fps) costs about 0.65 of one CPU core in total, with no stutter. The hovered stage adds about 0.25 of a core. Running everything at 30 fps roughly doubles the cost. An idle wall costs nothing.
- Scrolling 40 stages at 12 fps: 397 pictures per second, main thread busy 20 %, browser frames typically 17.1 ms (95 % under 17.8 ms), 0 frames over 33 ms.
- Start-up of the 16-stage wall: everything is drawn after 2.9 s on the dev server and 2.75 s on the production build.
  - Painting the 16 still pictures takes 0.8 s in total, 133 ms for the slowest one.
  - The still pictures use 12.9 MB of graphics memory (exact). I estimate the canvases' own buffers at about 19.3 MB more.
- Download for the wall (production build):

| Part | Raw | Gzipped (what goes over the network) |
|---|---|---|
| Whole wall | 864 KB | 259 KB |
| three.js | 554 KB | 146 KB |
| The 7 scenes' own code | 203 KB | 83 KB (10-14 KB each) |
| Engine and shared kit | 100 KB | 28 KB |

  - With the production build the page transfers 268 KB in 10 files.
  - On the dev server it is about 9 MB, including 6.2 MB for three.js, because nothing is minified and source maps are inline.

The current app (main engine, real GPU, the e2e "bigData" fixture moved to today's dates; 7 stages of about 130 px, 1 WebGL context):
- One stage hovered (16 characters): 31.7 pictures per second, 84 draw calls and 32.7k triangles per picture, main thread busy 63.6 %, JS 2.4 ms per picture.
- That is about 4 times the main-thread cost of the whole 16-stage wall at 12 fps.
- "App idle" reads about 188 % GPU process and 104 % page process CPU with 0 WebGL pictures drawn. That cost is not the scenes: 2 SVG icons spin all the time (a CSS "spin" animation, probably loading spinners). So the app idle figure is not a clean reference.

BASELINE, SOFTWARE (SwiftShader, sw-full)
- One scene alone: draw calls and triangles are identical to hw.
  - Cap 30: main thread busy 28-49 %, GPU process CPU 250-460 % (that is SwiftShader drawing on the CPU).
  - Cap 12: busy 13-22 %, GPU process CPU 104-193 %.
- The wall is saturated in every running case: main thread 100 % busy, GPU process about 1290 % (13 cores), about 121 pictures per second whatever the cap, browser frames about 117 ms, 56 long frames in 6 s. Idle costs 0.06 %.
- Start-up: everything drawn after 12.3 s on the dev server and 10.0 s on the production build. The still pictures take 1.15 s in total.
- Plain reading: in software, all the cost is drawing pixels. The software wall cannot judge any change; use it only for draw calls, triangles, JS time and single-scene comparisons.

SPREAD BETWEEN REPEATS (which differences are real; table in the README)
- On hw, between the 2 repeats of the same cell:
  - Pictures, draw calls and triangles move by under 2-5 %.
  - Main thread busy moves by 2 % typically and at most 6 % for one scene; 7 % typically and at most 13 % for the wall.
  - JS per picture moves by 2-6 %.
  - GPU process CPU moves by 6-10 % for one scene and about 17 % for the wall (36-43 % in one cell).
  - Page process CPU moves by 2-7 %. Start-up and still-picture times move by 2-4 %.
  - The JS heap moves by up to 37 % (garbage collection timing).
- Between two separate runs 15 minutes apart (wall at 12 fps): main busy 16.7 vs 16.2 %, GPU process 25.9 vs 24.3 %, page process 25.3 vs 24.3 %.
- Rule for later agents: on hw, a difference under 10 % in main busy or JS time, or under 20 % in GPU-process CPU, is noise.

WEBGL CONTEXTS: WHAT BREAKS
- The wall uses one WebGL context per stage: 16 stages make 16 contexts, which is exactly Chrome's limit, and nothing is lost.
- One more context breaks it. My own renderer-name probe was a 17th context, and it made stage 0 go blank (the probe now runs in a separate page that is closed before measuring).
- With 40 stages, Chrome takes away the 24 OLDEST contexts, which are stages 0-23, the top rows of the page. They show white boxes with a broken-image icon, and no later reload brings them back. See hw-full-wall40-rep1.png in the results folder.
- Those blank stages keep running their JS and keep counting frames, so they waste work while showing nothing.
- On phones the browser limit is lower (I believe about 8 on Android, not measured), so the wall breaks sooner there.
- The current app uses a single context for every stage and lost nothing.

WHERE TIME GOES ON THE WALL (my best reading)
- Real GPU, 16 stages at 12 fps, main thread busy about 18 % (from the profile):

| Part of the main thread's work | Share of busy time |
|---|---|
| three.js (updateMatrixWorld, matrix maths, setProgram, uniforms) | 50 % |
| Browser work outside JS | 13 % |
| Native calls (bufferSubData, uniform uploads) | 12 % |
| The harness's draw loop in stage.ts (per-picture data writes, character-visibility walk, readout text, rAF) | 11 % |
| Scenario animation code | 8 % |
| Shared kit (characters, accents) | 3 % |
| Garbage collection | 1.5 % |

- So most of the time is per-object scene upkeep and state changes in three.js, multiplied by 16 renderers. The scenario animation itself is cheap.
- The GPU process stays at about 24 %, so the graphics card is not the limit.
- In software, 88 % of the main thread is waiting on SwiftShader. The cost there is drawing pixels.
- Start-up takes 2.75 s, but only 0.8 s of it is painting still pictures and the download takes about 0.17 s. My unproven guess for the rest is building 16 scenes, each compiling its own shaders in its own context.

COULD NOT MEASURE, OR LIMITS
- Scroll smoothness itself. The long-frame numbers come from the main thread, and wheel scrolling runs on the compositor, so the scroll cell shows main-thread stutter only.
- A clean idle reference for the current app, because of the two spinners above.
- The real-GPU runs need the `--disable-frame-rate-limit` flag; without it the headed window is throttled to 1-30 Hz. Real-GPU runs open windows on the laptop screen.
- Reference pictures are software pictures, so a change that shows only on the real GPU would not be caught.
- The single-scene cells use the harness page, which rewrites its readout text every picture; that cost is included in their numbers.
- Long frames are counted with a small requestAnimationFrame probe that adds a little work in every non-idle cell. Idle cells run without it.