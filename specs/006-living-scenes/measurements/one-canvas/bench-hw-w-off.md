# Bench hw-w-off (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:37:19.947Z, finished 2026-12-11T07:59:26.551Z; load average before 8.75 5.81 3.95, after 1.9 3.56 3.83 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 160.85 (159.6-162.1) | 4102 (4069-4135) | 2537967 (2517781-2558153) | 15.16 (14.8-15.51) | 0.79 (0.78-0.81) | 24.75 (24.6-24.9) | 23.1 (22.6-23.6) | 0.3 | 17.15 (17.1-17.2) | 0 | 0 | 58.25 (58.1-58.4) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 175.5 (173.3-177.7) | 4591 (4538-4644) | 2905217.5 (2874427-2936008) | 17.99 (17.52-18.46) | 0.86 (0.83-0.9) | 37.7 (36.4-39) | 28.55 (27.8-29.3) | 0.25 (0.2-0.3) | 17.1 | 0 | 0 | 49.2 (40.9-57.5) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.08) | - | 0 | 0.15 (0-0.3) | 0.35 (0.2-0.5) | - | - | - | 42.95 (33-52.9) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3038 | 860 | 138.8 | 53.7 | 12.9 | 19.3 | 40.3 | 16 | 0 |
