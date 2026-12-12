# Bench hw-base (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:05:40.567Z, finished 2026-12-11T05:16:03.923Z; load average before 1.97 2.7 2.81, after 4.9 3.49 2.95 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 160.9 (159.7-162.1) | 4103 (4072-4134) | 2538756.5 (2519512-2558001) | 15.63 (15.43-15.83) | 0.83 (0.82-0.83) | 24 (23.2-24.8) | 23.25 (23-23.5) | 0.4 (0.3-0.5) | 17.2 | 0 | 0 | 46.25 (35.2-57.3) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.95 (173.6-176.3) | 4580 (4547-4613) | 2901168.5 (2881335-2921002) | 20.73 (18.12-23.33) | 1.01 (0.86-1.15) | 49.5 (48.4-50.6) | 30.5 (27.5-33.5) | 0.25 (0.2-0.3) | 16.95 (16.9-17) | 0 | 0 | 48.9 (40.4-57.4) | 16 | 0 |
| wall16 all30 | 14 | 340 (335.8-344.2) | 8634 (8516-8752) | 5363827.5 (5297704-5429951) | 32.61 (28.34-36.88) | 0.87 (0.76-0.97) | 52.45 (48.7-56.2) | 43.55 (39.3-47.8) | 0.4 (0.3-0.5) | 17.1 | 0.5 (0-1) | 0 | 48.95 (47.1-50.8) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.18 (0.07-0.28) | - | 0 | 0.25 (0.2-0.3) | 0.2 | - | - | - | 33.2 (33-33.4) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3492 (3205-3779) | 942 (876-1008) | 178.45 (166.6-190.3) | 58.85 (54.7-63) | 12.9 | 19.3 | 36.9 (33.7-40.1) | 16 | 0 |
