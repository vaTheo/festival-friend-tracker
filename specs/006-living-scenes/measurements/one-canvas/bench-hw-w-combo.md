# Bench hw-w-combo (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:59:27.145Z, finished 2026-12-11T08:23:11.945Z; load average before 1.9 3.56 3.83, after 1.75 2.28 4.15 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 168.7 (167.5-169.9) | 4289.5 (4258-4321) | 2661156 (2641752-2680560) | 5.53 (4.77-6.29) | 0.27 (0.24-0.31) | 6.45 (5.8-7.1) | 10.05 (9-11.1) | 0.1 (0-0.2) | 17.4 | 0 | 0 | 46.45 (46.2-46.7) | 1 | 0 |
| wall16 ambient12+hover30 | 14 | 186.5 (185.3-187.7) | 4915 (4886-4944) | 3123512 (3105908-3141116) | 7.5 (6.5-8.49) | 0.33 (0.29-0.38) | 11.8 (10.6-13) | 13.45 (12-14.9) | 0.25 (0.2-0.3) | 17.1 | 0 | 0 | 49.45 (49.4-49.5) | 1 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.02 | - | 0 | 0 | 0.1 (0-0.2) | - | - | - | 31.8 (30-33.6) | 1 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 856 | 229 | 152.6 | 14.3 | 12.9 | 20.5 | 35.9 | 1 | 0 |
