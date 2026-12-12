# Bench hw-quick-base (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:49:03.285Z, finished 2026-12-11T06:51:00.591Z; load average before 2.37 2.29 2.5, after 1.79 2.28 2.48 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 26.15 (26.1-26.2) | 35 | 25869 | 5.99 (5.9-6.08) | 1.29 (1.29-1.3) | 11.4 | 13 (12.9-13.1) | 0 | 0 | 11.7 (11.2-12.2) |
| swim p4 fps12 | 10.75 (10.7-10.8) | 23 | 29938 | 4.34 (4.19-4.49) | 2.01 (1.94-2.07) | 6.6 | 9.4 | 0 | 0 | 10.75 (10.7-10.8) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 159.7 (159.6-159.8) | 4073.5 (4071-4076) | 2520297 (2518734-2521860) | 15.18 (15.04-15.31) | 0.81 (0.8-0.81) | 23.1 (22.8-23.4) | 22.7 (22.6-22.8) | 0.3 | 17.15 (17.1-17.2) | 0 | 0 | 57.95 (55.6-60.3) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 173.6 (173.5-173.7) | 4547 (4545-4549) | 2880524 (2879142-2881906) | 18.98 (18.52-19.44) | 0.92 (0.9-0.94) | 45.35 (43.2-47.5) | 29.95 (29.5-30.4) | 0.4 (0.3-0.5) | 17 | 0 | 0 | 48.65 (39.9-57.4) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 | - | 0.1 (0-0.2) | 0.25 (0.2-0.3) | 0.3 | - | - | - | 37.9 (33-42.8) | 16 | 0 |
