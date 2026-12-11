# Bench hw-wall-all-a (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:43:56.739Z, finished 2026-12-11T07:45:38.622Z; load average before 1.13 3.2 3.54, after 1.55 2.87 3.39 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 151.7 (150.7-152.7) | 1170.5 (1163-1178) | 1634235 (1623226-1645244) | 12.78 (12.54-13.02) | 0.7 (0.69-0.71) | 21.1 (21-21.2) | 19 (18.5-19.5) | 0.25 (0.2-0.3) | 17.2 | 0 | 0 | 53.15 (52.6-53.7) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 175.9 (174.7-177.1) | 1361 (1352-1370) | 1964451 (1952065-1976837) | 16.6 (16.22-16.99) | 0.78 (0.75-0.8) | 39.05 (36.5-41.6) | 26.35 (26-26.7) | 0.3 | 17 | 0 | 0 | 58.8 (58.6-59) | 16 | 0 |
| wall16 all30 | 14 | 318.45 (315.1-321.8) | 2456.5 (2431-2482) | 3430131.5 (3394429-3465834) | 23.42 (23.18-23.65) | 0.65 | 42.05 (42-42.1) | 33.3 (33.1-33.5) | 0.3 | 17.1 | 0 | 0 | 48.8 (37-60.6) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.08) | - | 0 | 0.2 | 0.5 | - | - | - | 33.65 (33.6-33.7) | 16 | 0 |
