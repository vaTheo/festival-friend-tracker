# Bench hw-scroll-farfree (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:32:27.612Z, finished 2026-12-11T07:33:07.465Z; load average before 1.36 1.84 2.46, after 0.92 1.67 2.38 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## scroll

| cell | framesPerSec | mainBusyPct | cpu.gpu | cpu.renderer | long.rafFrames | long.p50 | long.p95 | long.over33 | long.over50 | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|
| wall40 scroll ambient12 | 242.4 (241.7-243.1) | 14.55 (14.54-14.55) | 33.7 (33.5-33.9) | 24.5 (24.4-24.6) | 619.5 (619-620) | 17.1 | 17.8 | 0 | 0 | 40 | 24 |
