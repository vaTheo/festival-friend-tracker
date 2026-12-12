# Bench hw-wall-fxbatchink-c (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:33:03.374Z, finished 2026-12-11T08:34:28.900Z; load average before 2.77 3.34 4.04, after 2.17 2.98 3.85 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 151.1 (151-151.2) | 1376.5 (1361-1392) | 2105648.5 (2104568-2106729) | 5.69 (5.44-5.93) | 0.31 (0.29-0.33) | 9.7 (9.6-9.8) | 9.55 (9.3-9.8) | 0.1 (0-0.2) | 17.25 (17.2-17.3) | 0 | 0 | 45.15 (36.9-53.4) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 167.4 (166.5-168.3) | 1539.5 (1531-1548) | 2366990 (2354657-2379323) | 8.07 (7.99-8.16) | 0.4 (0.39-0.4) | 14.35 (13.9-14.8) | 13.3 (13-13.6) | 0.2 | 17 | 0 | 0 | 45.95 (33.9-58) | 16 | 0 |
| wall16 all30 | 14 | 352.45 (344.5-360.4) | 3234.5 (3174-3295) | 4910937.5 (4800280-5021595) | 12.33 (10.55-14.11) | 0.31 (0.26-0.36) | 19.25 (17.3-21.2) | 18.6 (16.8-20.4) | 0.2 | 17.2 | 0 | 0 | 47.2 (34.1-60.3) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.04 (0.02-0.06) | - | 0 | 0.1 (0-0.2) | 0.2 | - | - | - | 39.75 (38.7-40.8) | 16 | 0 |
