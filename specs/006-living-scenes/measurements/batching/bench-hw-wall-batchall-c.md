# Bench hw-wall-batchall-c (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:31:39.558Z, finished 2026-12-11T08:33:03.096Z; load average before 2.44 3.46 4.14, after 2.77 3.34 4.04 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 151.05 (149-153.1) | 2234.5 (2213-2256) | 1627831.5 (1605875-1649788) | 5.79 (4.66-6.92) | 0.31 (0.25-0.37) | 10.55 (8.6-12.5) | 10.75 (9-12.5) | 0.2 | 17.25 (17.2-17.3) | 0 | 0 | 52.85 (52.6-53.1) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 164.55 (164.5-164.6) | 2552 (2550-2554) | 1855055.5 (1853788-1856323) | 7.02 (6.9-7.14) | 0.35 (0.34-0.35) | 13.55 (13-14.1) | 13 (12.9-13.1) | 0.25 (0-0.5) | 17 | 0 | 0 | 54.9 | 16 | 0 |
| wall16 all30 | 14 | 360.4 (360.1-360.7) | 5342 (5325-5359) | 3880468.5 (3878149-3882788) | 10.52 (10.45-10.58) | 0.25 | 17.75 (17.7-17.8) | 17.6 (16.9-18.3) | 0.25 (0.2-0.3) | 17.2 | 0 | 0 | 45.6 (36.5-54.7) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.04 (0.03-0.04) | - | 0 | 0 | 0.2 | - | - | - | 42.45 (42.4-42.5) | 16 | 0 |
