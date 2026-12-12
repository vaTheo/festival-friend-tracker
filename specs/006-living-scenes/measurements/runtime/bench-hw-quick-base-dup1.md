# Bench hw-quick-mwonce (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:51:01.103Z, finished 2026-12-11T06:52:56.877Z; load average before 1.79 2.28 2.48, after 1.37 2.01 2.36 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.65 (25.6-25.7) | 35 | 25869 | 7.46 (7.39-7.52) | 1.67 (1.65-1.68) | 13.4 (13.1-13.7) | 15.9 | 0 | 0 | 11.85 (11.8-11.9) |
| swim p4 fps12 | 10.8 | 23 | 29938 | 4.43 (4.37-4.49) | 2.05 (2.02-2.08) | 6.85 (6.8-6.9) | 9.95 (9.6-10.3) | 0 | 0 | 10.5 (10.3-10.7) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 161.85 (159.9-163.8) | 4127 (4076-4178) | 2553639.5 (2522240-2585039) | 15.55 (15.46-15.64) | 0.82 (0.81-0.82) | 24.7 (24.4-25) | 23.4 (23.2-23.6) | 0.3 | 17.15 (17.1-17.2) | 0 | 0 | 58.35 (58.1-58.6) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.1 (173.2-175) | 4555 (4531-4579) | 2883846.5 (2868005-2899688) | 18.52 (18.17-18.87) | 0.9 (0.88-0.91) | 39.45 (36-42.9) | 29.25 (28.8-29.7) | 0.3 | 17.1 | 0 | 0 | 39.95 (39.9-40) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 | - | 0 | 0.2 | 0.3 | - | - | - | 37.9 (33-42.8) | 16 | 0 |
