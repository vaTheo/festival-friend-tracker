# Bench hw-scroll-offscreen (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:31:47.427Z, finished 2026-12-11T07:32:27.105Z; load average before 1.46 1.93 2.52, after 1.36 1.84 2.46 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## scroll

| cell | framesPerSec | mainBusyPct | cpu.gpu | cpu.renderer | long.rafFrames | long.p50 | long.p95 | long.over33 | long.over50 | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|
| wall40 scroll ambient12 | 243.1 (241.8-244.4) | 14.52 (14.43-14.61) | 32.45 (28.6-36.3) | 24.55 (24.5-24.6) | 622 (610-634) | 17.1 | 17.8 | 0 | 0 | 40 | 24 |
