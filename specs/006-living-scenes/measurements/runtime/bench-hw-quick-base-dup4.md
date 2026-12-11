# Bench hw-quick-mwvisible (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:10:12.455Z, finished 2026-12-11T07:12:07.123Z; load average before 1.18 2.23 2.78, after 1.22 1.89 2.59 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.8 | 35 | 25869 | 7.44 (7.43-7.45) | 1.63 (1.61-1.65) | 14.7 (14.5-14.9) | 15.9 (15.6-16.2) | 0 | 0 | 11.35 (11-11.7) |
| swim p4 fps12 | 10.9 | 23 | 29938 | 4.47 (4.39-4.55) | 2.04 (2.02-2.05) | 6.8 | 9.8 | 0 | 0 | 10.55 (10.1-11) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 161 (159.8-162.2) | 4105 (4075-4135) | 2540107.5 (2521596-2558619) | 15.71 (15.45-15.96) | 0.83 (0.81-0.85) | 24.05 (24-24.1) | 23.45 (23.1-23.8) | 0.3 | 17.2 (17.1-17.3) | 0 | 0 | 44.85 (35.2-54.5) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.2 (173.1-175.3) | 4555.5 (4530-4581) | 2882840.5 (2867585-2898096) | 18.04 (17.96-18.12) | 0.87 (0.86-0.88) | 34.85 (34.4-35.3) | 28.65 (28.4-28.9) | 0.3 | 17.1 | 0 | 0 | 40.2 (39.9-40.5) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.07 | - | 0 | 0.2 | 0.4 (0.3-0.5) | - | - | - | 37.85 (33-42.7) | 16 | 0 |
