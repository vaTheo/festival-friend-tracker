# Bench hw-dpr125 (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:43:11.736Z, finished 2026-12-11T06:06:02.014Z; load average before 0.81 1.37 2.15, after 1.28 1.86 2.23 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 162.1 (162-162.2) | 4133 (4130-4136) | 2557326 (2555379-2559273) | 16.32 (15.92-16.72) | 0.86 (0.84-0.88) | 24.65 (22.6-26.7) | 24.3 (23.9-24.7) | 0.3 | 17.15 (17.1-17.2) | 0 | 0 | 55.2 | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.95 (174.1-175.8) | 4577.5 (4558-4597) | 2898104.5 (2887846-2908363) | 18.55 (18.44-18.66) | 0.9 (0.89-0.91) | 38.75 (36.9-40.6) | 29.4 (29.2-29.6) | 0.3 | 17.1 | 0 | 0 | 58.35 (58.2-58.5) | 16 | 0 |
| wall16 all30 | 14 | 321.85 (321.6-322.1) | 8207 (8201-8213) | 5077991 (5074044-5081938) | 28.07 (27.92-28.21) | 0.78 (0.77-0.79) | 47.7 (46.8-48.6) | 40.3 (40.1-40.5) | 0.5 | 17.1 | 0 | 0 | 39.55 (38.7-40.4) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.09 (0.08-0.09) | - | 0.2 | 0.35 (0.2-0.5) | 0.3 | - | - | - | 53.1 (52.9-53.3) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2946.5 (2928-2965) | 814 (811-817) | 135.55 (131.2-139.9) | 50.9 (50.7-51.1) | 8.9 | 13.3 | 34 (33.8-34.2) | 16 | 0 |
