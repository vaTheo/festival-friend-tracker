# Bench hw-quick-all (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:12:07.609Z, finished 2026-12-11T07:14:01.875Z; load average before 1.22 1.89 2.59, after 0.79 1.58 2.39 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.7 (25.6-25.8) | 35 | 25869 | 7.28 (7.26-7.29) | 1.54 | 14.2 (13.5-14.9) | 16.05 (15.9-16.2) | 0 | 0 | 11.1 |
| swim p4 fps12 | 10.85 (10.8-10.9) | 23 | 29938 | 4.39 (4.34-4.43) | 1.96 (1.95-1.98) | 6.8 | 9.7 (9.6-9.8) | 0 | 0 | 12.3 (11.5-13.1) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 156.2 (155.1-157.3) | 3983.5 (3956-4011) | 2464605.5 (2447696-2481515) | 13.83 (13.8-13.86) | 0.74 (0.74-0.75) | 23.45 (22.3-24.6) | 21.5 (21.4-21.6) | 0.3 | 17.15 (17.1-17.2) | 0 | 0 | 58.75 (58.7-58.8) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.3 (171.8-176.8) | 4555 (4504-4606) | 2886822.5 (2855719-2917926) | 17.48 (17-17.95) | 0.82 (0.79-0.84) | 41.75 (35-48.5) | 28.8 (27.6-30) | 0.35 (0.2-0.5) | 17.05 (17-17.1) | 0 | 0 | 39.4 (39.2-39.6) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.09 (0.08-0.09) | - | 0 | 0.15 (0-0.3) | 0.3 | - | - | - | 45.8 | 16 | 0 |
