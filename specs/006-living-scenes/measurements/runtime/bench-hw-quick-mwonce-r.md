# Bench hw-quick-mwonce-r (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:49:18.575Z, finished 2026-12-11T07:51:16.311Z; load average before 6.95 5.7 4.47, after 2 4.21 4.07 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.6 | 35 | 25869 | 7.43 (7.38-7.48) | 1.62 (1.6-1.65) | 13.45 (13.4-13.5) | 15.7 (15.6-15.8) | 0 | 0 | 11.2 (10.8-11.6) |
| swim p4 fps12 | 10.85 (10.8-10.9) | 23 | 29938 | 4.31 (4.28-4.34) | 1.96 (1.95-1.98) | 6.8 | 9.6 (9.4-9.8) | 0 | 0 | 9.85 (9.3-10.4) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 158.35 (157.4-159.3) | 4038 (4013-4063) | 2498233.5 (2482747-2513720) | 15.38 (14.76-16) | 0.82 (0.79-0.85) | 24.3 (22.8-25.8) | 22.9 (22.3-23.5) | 0.3 | 17.15 (17.1-17.2) | 0 | 0 | 58.9 (57.7-60.1) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 176.15 (174.8-177.5) | 4604.5 (4569-4640) | 2912068 (2889265-2934871) | 17.61 (17.6-17.62) | 0.83 (0.82-0.84) | 43.85 (42.6-45.1) | 28.5 (28.4-28.6) | 0.3 | 17.1 | 0 | 0 | 38.05 (35.7-40.4) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.09) | - | 0 | 0.2 | 0.25 (0.2-0.3) | - | - | - | 37.2 (37.1-37.3) | 16 | 0 |
