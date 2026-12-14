# Performance: phone top scene runs smooth (feature 010, T201)

Short phone benchmark for FR-010, SC-005 and US3-2. Raw data: `measurements/egl.json` and `egl.log`
(seven cells, two repeats), `measurements/idle.json` and `idle.log` (idle check). Script:
`measurements/phonebench.mjs` (helpers: `measurements/lib.mjs`).

## Method, in plain words

- Same method as the 006 app benchmark (T132): production builds, headless Chromium on the real Intel
  graphics card (ANGLE over EGL, no window), CPU read from `/proc`, main thread read from the browser's
  own counters. 25 s window after 5 s of rest, two repeats, cell order reversed on the second repeat.
- Two builds: old = `ed344c8` (main before 010), new = this branch. Both built with empty Supabase keys.
- Same page: 16 festivals in 4 weeks, 1 to 8 people each, scenes at 2x. Phone = 375 × 812, touch screen,
  `tap()` only, the mouse is never used. Laptop = 1280 × 800.
- Machine load: the 1-minute load average was 0.6 to 2.9 during the cells (one run only, nothing else
  timed). The run started after a busier period: 5- and 15-minute loads about 6 at the first cells
  (cells 1 and 2 of repeat 1), down to 1.9 and 4.1 at the last; the repeats still agree within 0.5
  points of main thread, so the verdicts stand.
- Noise rule of 006: a main thread difference under 10 % is noise. Here the two repeats of each cell
  agree within 0.5 points of main thread (most within 0.1), so the cells are repeatable.

## Results (main thread = share of one second the page's main thread is busy; mean of two repeats)

| Cell | Build | Device | Main thread | Script | Graphics process | Renderer | Pictures per second | Stages in view (with people) | Marks at window start and end |
|---|---|---|---|---|---|---|---|---|---|
| 1 | old | phone | 10.65 % (10.55, 10.75) | 6.28 % | 9.7 % | 21.1 % | 12.1 | 12 (9) | none |
| 2 | new | phone | 13.71 % (13.67, 13.76) | 8.76 % | 15.7 % | 27.4 % | 30.1 | 12 (9) | boosted f0 and smooth f0, both ends |
| 3 | new | laptop, pointer away | 14.85 % (14.91, 14.79) | 7.11 % | 17.4 % | 26.9 % | 12.1 | 16 (16) | none |
| 4 | new | laptop, f7 hovered | 20.41 % (20.40, 20.43) | 10.61 % | 24.3 % | 34.7 % | 30.1 | 16 (16) | smooth f7 |
| 5 | new | phone, one festival | 8.16 % (7.92, 8.39) | 3.72 % | 10.6 % | 17.3 % | 30.1 | 1 (1) | boosted f3 and smooth f3 |
| 6 | old | phone, one festival | 6.13 % (6.18, 6.07) | 1.94 % | 5.7 % | 13.2 % | 12.0 | 1 (1) | none |
| 7 | old | laptop, f7 hovered | 20.75 % (20.70, 20.80) | 10.85 % | 24.6 % | 35.0 % | 30.1 | 16 (16) | none (old build has no marks) |

- `data-scene-detail` was 0 in every cell, so the governor never went to still mode. State `running`
  everywhere. No long frame (over 33 ms) in any cell, p95 frame gap 16.7 ms (16.8 once). One drawing
  surface and no lost context in any cell. No page error.
- `data-boost-mode` was `touch` on the new phone cells and `mouse` on the new laptop cells. In the phone
  cells exactly one stage had `data-boosted` and the same one had `data-smooth`, at the start and at the
  end of the window. The old phone cells had none. In the laptop cells `data-boosted` never showed.
- Which stage cell 2 boosts: f0, the topmost stage, which the page seeds with one person (festival `i`
  gets `i % 8 + 1` people). It is not empty (it moves, `data-smooth` is set) but it is the lightest
  moving stage, so the phone delta is not the worst case for a crowded stage. The crowded case is cell 5
  (one festival, 8 people on the boosted stage): its delta of 2.03 points is also within the rule.
- Cell 2 draws 53 calls per picture at 30 pictures a second (average over all pictures); cell 1 draws 96 calls
  per picture at 12 a second.

## Verdicts

| Rule (research R12) | Numbers | Verdict |
|---|---|---|
| SC-005: phone delta (cell 2 minus cell 1) at most 1.1 × laptop hover delta (cell 4 minus cell 3) | phone delta 3.06 points; laptop hover delta 5.56 points; limit 1.1 × 5.56 = 6.12; ratio 0.55 | within the rule (phone boost costs about half of a laptop hover) |
| US3-2: one-festival delta (cell 5 minus cell 6) at most 1.1 × laptop hover delta | one-festival delta 2.03 points; limit 6.12; ratio 0.37 | within the rule |
| FR-005: old laptop hover (cell 7) against new laptop hover (cell 4), desktop unchanged | 20.75 % against 20.41 %, difference 0.34 points (1.6 %); graphics 24.6 % against 24.3 %; same 30.1 pictures per second and 62.3 calls per picture | within 10 %, inside the noise: desktop is unchanged |

Reading the phone delta as a share of its own base, the phone goes from 10.65 % to 13.71 % main thread
(about 29 % more). That is what the rule allows because the laptop hover pays the same kind of price
(14.85 % to 20.41 %, about 37 % more) for the same 30 pictures per second on one stage.

## Idle check

Headless, software rendering, clock pinned like T132 (the governor stays at full detail so the check
proves something). New build, phone context:

| Case | WebGL pictures in the window | Main thread | Marks |
|---|---|---|---|
| Nobody comes (no attendees) | 0 | 0.26 % | boosted f0 (empty stage), no smooth |
| Reduced motion | 0 | 0.24 % | boosted f0, no smooth |
| Control: attendees, motion allowed | 405 (it draws; the count follows the pinned clock, not real time) | not comparable (software rendering) | boosted f0 and smooth f0 |

0 pictures in both idle cases, as required (SC-004). An empty topmost stage is boosted and stays still
(owner decision: the topmost stage is boosted even when empty).

## Governor and copy-texture churn

- Governor while scrolling (research R10): not seen. This benchmark holds still during the window
  (like T132), so it does not scroll. In the window the governor stayed at level 0 in every cell.
- Copy-texture churn on a partly clipped stage (research R11): not measured, for the same reason: no
  scrolling in the window. Both remain a question for a scroll test on a real phone after release.
- R12 never required a scroll measurement and no rule was broken, so no R10 or R11 fallback is needed
  now; the scroll check stays open for a real phone.

## Limits of this page

- One machine, one card (laptop Intel graphics through headless Chromium), a 2x phone emulation. It
  does not say how a real phone's graphics chip behaves; the check on a real phone stays open.
- The phone emulation has no touch scroll in the window; scrolling cost is not measured here.
