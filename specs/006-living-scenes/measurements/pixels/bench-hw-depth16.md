# Bench hw-depth16 (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:06:02.548Z, finished 2026-12-11T06:30:10.450Z; load average before 1.28 1.86 2.23, after 1.96 2.25 2.31 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 157.6 (155.1-160.1) | 4019 (3956-4082) | 2486579 (2447628-2525530) | 15.1 (14.82-15.38) | 0.81 (0.8-0.81) | 24.75 (24.7-24.8) | 22.85 (22.4-23.3) | 0.3 | 17.1 | 0 | 0 | 46.55 (35.5-57.6) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.75 (173.8-175.7) | 4573 (4550-4596) | 2896077.5 (2882806-2909349) | 18.67 (18.39-18.94) | 0.9 (0.88-0.91) | 43.2 | 29.45 (29.2-29.7) | 0.3 | 17.05 (17-17.1) | 0 | 0 | 49.3 (40.8-57.8) | 16 | 0 |
| wall16 all30 | 14 | 341.05 (326.3-355.8) | 8696.5 (8320-9073) | 5381019.5 (5148012-5614027) | 31.16 (28.57-33.74) | 0.82 (0.79-0.86) | 51.25 (45.8-56.7) | 44.05 (40.5-47.6) | 0.5 | 17 | 0 | 0 | 51.8 (49.2-54.4) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.19 (0.08-0.3) | - | 0 | 0.25 (0.2-0.3) | 0.4 (0.3-0.5) | - | - | - | 33.45 (33.2-33.7) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3013.5 (3002-3025) | 845.5 (842-849) | 137.15 (135.4-138.9) | 52.85 (52.6-53.1) | 9.6 | 19.3 | 39.9 (39.5-40.3) | 16 | 0 |
