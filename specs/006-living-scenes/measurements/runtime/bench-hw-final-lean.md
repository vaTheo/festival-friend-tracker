# Bench hw-final-lean (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:54:09.617Z, finished 2026-12-11T08:55:17.440Z; load average before 3.44 7.23 6.73, after 1.95 6.05 6.35 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 148.55 (148.4-148.7) | 3778 (3772-3784) | 2343563.5 (2340452-2346675) | 7.81 (7.76-7.86) | 0.42 (0.42-0.43) | 12.5 (12.3-12.7) | 14.2 (13.7-14.7) | 0.3 | 17.3 | 0 | 0 | 43.85 (41-46.7) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 163.35 (163.3-163.4) | 4283.5 (4283-4284) | 2728843.5 (2728480-2729207) | 10.08 (10.06-10.1) | 0.5 (0.5-0.51) | 17.4 (17.1-17.7) | 18.4 (17.7-19.1) | 0.25 (0.2-0.3) | 17.05 (17-17.1) | 0 | 0 | 41.95 (38.2-45.7) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.04 (0.03-0.04) | - | 0.1 (0-0.2) | 0.1 (0-0.2) | 0.2 | - | - | - | 35.65 (32-39.3) | 16 | 0 |
