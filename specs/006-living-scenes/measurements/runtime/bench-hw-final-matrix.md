# Bench hw-final-matrix (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:55:17.735Z, finished 2026-12-11T08:56:25.063Z; load average before 1.95 6.05 6.35, after 1.97 5.2 6.03 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 148.55 (148.4-148.7) | 3772 (3770-3774) | 2343511.5 (2341496-2345527) | 8.52 (8.12-8.91) | 0.48 (0.45-0.5) | 13.2 (12.8-13.6) | 14.6 (14.3-14.9) | 0.2 | 17.3 | 0 | 0 | 55.1 (55-55.2) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 165.45 (165.3-165.6) | 4334 (4328-4340) | 2758535.5 (2754125-2762946) | 10.64 (10.21-11.06) | 0.53 (0.51-0.55) | 17.65 (16.9-18.4) | 18.8 (17.2-20.4) | 0.2 | 17 | 0 | 0 | 49.2 (40.6-57.8) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.05 (0.04-0.05) | - | 0.25 (0-0.5) | 0.1 (0-0.2) | 0.35 (0.2-0.5) | - | - | - | 44.5 (42.5-46.5) | 16 | 0 |
