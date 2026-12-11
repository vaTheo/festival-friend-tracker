# Bench hw-scroll-base (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:31:04.500Z, finished 2026-12-11T07:31:46.892Z; load average before 1.62 2 2.57, after 1.46 1.93 2.52 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## scroll

| cell | framesPerSec | mainBusyPct | cpu.gpu | cpu.renderer | long.rafFrames | long.p50 | long.p95 | long.over33 | long.over50 | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|
| wall40 scroll ambient12 | 397.15 (397-397.3) | 19.56 (19.47-19.65) | 45.05 (42.9-47.2) | 30.25 (30.2-30.3) | 668.5 (668-669) | 17.1 | 17.8 | 0 | 0 | 40 | 24 |
