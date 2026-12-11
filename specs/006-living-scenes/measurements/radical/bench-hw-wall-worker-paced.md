# Bench hw-wall-worker-paced (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:37:09.081Z, finished 2026-12-11T07:58:04.451Z; load average before 7.04 5.38 3.79, after 3.14 4.21 4.05 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 170.05 (166.9-173.2) | 1227 (1204-1250) | 803475.5 (788608-818343) | 1.96 | 0.03 | 47.8 (45.2-50.4) | 19.65 (19.4-19.9) | 0.2 | 17.6 | 0 | 0 | 5.4 (5.2-5.6) | 0 | 0 |
| wall16 ambient12+hover30 | 14 | 188.7 (185-192.4) | 1229.5 (1205-1254) | 805316.5 (789302-821331) | 2.07 (1.94-2.19) | 0.03 | 32 (29.6-34.4) | 19.8 (19.2-20.4) | 0.25 (0.2-0.3) | 17.6 | 0 | 0 | 5.4 (5.2-5.6) | 0 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.41 (0.4-0.41) | - | 0 | 2.55 (2.5-2.6) | 0.35 (0.2-0.5) | - | - | - | 5.6 | 0 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3145 | 794 | 112 | 49.6 | 12.9 | 19.3 | 4.8 | 0 | 0 |
