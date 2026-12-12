# Bench hw-base2 (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:06:17.105Z, finished 2026-12-11T07:31:00.994Z; load average before 1.7 2.92 3.08, after 1.62 2 2.57 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 161.05 (160.1-162) | 4106.5 (4082-4131) | 2540820 (2525388-2556252) | 15.32 (14.87-15.77) | 0.8 (0.79-0.82) | 24.3 (24.1-24.5) | 22.9 (22.2-23.6) | 0.5 (0.3-0.7) | 17.25 (17.2-17.3) | 0 | 0 | 47.9 (35.5-60.3) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 175.15 (174.1-176.2) | 4585.5 (4559-4612) | 2904154.5 (2888148-2920161) | 19.24 (18.41-20.06) | 0.93 (0.88-0.97) | 40.35 (36.7-44) | 29.9 (29.3-30.5) | 0.3 | 17.05 (17-17.1) | 0.5 (0-1) | 0 | 48.95 (40.4-57.5) | 16 | 0 |
| wall16 all30 | 14 | 323.65 (318.7-328.6) | 8252.5 (8126-8379) | 5106058.5 (5027752-5184365) | 28.72 (28.1-29.34) | 0.8 (0.79-0.81) | 50.1 (49.6-50.6) | 40.85 (39.9-41.8) | 0.4 (0.3-0.5) | 17.05 (17-17.1) | 0 | 0 | 43.75 (38.5-49) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.08) | - | 0.1 (0-0.2) | 0.25 (0.2-0.3) | 0.4 (0.3-0.5) | - | - | - | 37.9 (33-42.8) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2980.5 (2937-3024) | 875.5 (864-887) | 142.75 (141.2-144.3) | 54.7 (54-55.4) | 12.9 | 19.3 | 39.6 (39.5-39.7) | 16 | 0 |
