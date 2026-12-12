# Bench hw-dpr1 (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:30:35.676Z, finished 2026-12-11T05:43:11.112Z; load average before 4 2.94 2.98, after 0.81 1.37 2.15 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 156.35 (155.2-157.5) | 3987.5 (3959-4016) | 2467202 (2449391-2485013) | 14.47 (14.16-14.78) | 0.79 (0.78-0.8) | 22.9 (22.5-23.3) | 21.95 (21.7-22.2) | 0.35 (0.2-0.5) | 17.15 (17.1-17.2) | 0 | 0 | 45.95 (45.5-46.4) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 175.65 (175.3-176) | 4591.5 (4580-4603) | 2904807.5 (2896527-2913088) | 17.94 (17.64-18.24) | 0.86 (0.85-0.87) | 36.5 (35.1-37.9) | 28.55 (27.8-29.3) | 0.3 | 17 | 0 | 0 | 57.6 (54.7-60.5) | 16 | 0 |
| wall16 all30 | 14 | 314.85 (312.3-317.4) | 8029 (7964-8094) | 4967920 (4927664-5008176) | 27.12 (26.6-27.63) | 0.77 (0.76-0.78) | 45.7 (45.2-46.2) | 39.1 (38.1-40.1) | 0.4 (0.3-0.5) | 17.05 (17-17.1) | 0 | 0 | 58.95 (57.3-60.6) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 | - | 0.2 | 0.25 (0.2-0.3) | 0.4 (0.3-0.5) | - | - | - | 43.1 (40.8-45.4) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2880 (2869-2891) | 804.5 (799-810) | 136.25 (130.9-141.6) | 50.25 (49.9-50.6) | 5.7 | 8.6 | 49.55 (48-51.1) | 16 | 0 |
