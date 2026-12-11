# Bench hw-wall-base3 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:49:21.408Z, finished 2026-12-11T09:08:18.285Z; load average before 2.73 6.91 6.1, after 1.52 2.89 4.56 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 149.7 (148.6-150.8) | 3813 (3780-3846) | 2362411.5 (2344975-2379848) | 7.57 (6.6-8.53) | 0.41 (0.35-0.47) | 10.6 (9.9-11.3) | 14.45 (13.1-15.8) | 0.25 (0.2-0.3) | 17.35 (17.3-17.4) | 0 | 0 | 37.9 (37.6-38.2) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 167.25 (166.4-168.1) | 4379 (4355-4403) | 2790239 (2778314-2802164) | 9.73 (9-10.46) | 0.49 (0.45-0.52) | 16.15 (15.9-16.4) | 16.7 (15.6-17.8) | 0.35 (0.2-0.5) | 17.05 (17-17.1) | 0 | 0 | 52.65 (50-55.3) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.05 (0.04-0.05) | - | 0.25 (0-0.5) | 0.1 (0-0.2) | 0.35 (0.2-0.5) | - | - | - | 39.1 (31.4-46.8) | 16 | 0 |
