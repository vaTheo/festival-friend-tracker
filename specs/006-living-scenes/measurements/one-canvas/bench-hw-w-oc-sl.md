# Bench hw-w-oc-sl (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:39:19.135Z, finished 2026-12-11T08:58:23.762Z; load average before 3.25 3.31 3.76, after 2.09 4.13 5.54 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 (1 FAILED) | 15 | 148.8 | 3764 | 2341359 | 10.55 | 0.57 | 14.1 | 17.4 | 5 | 17.1 | 0 | 0 | 46.8 | 1 | 0 |
| wall16 ambient12+hover30 (1 FAILED) | 14 | 166.6 | 4367 | 2778256 | 12.23 | 0.62 | 16.6 | 20 | 0.3 | 17 | 0 | 0 | 46.8 | 1 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.03 | - | 0.25 (0.2-0.3) | 0.1 (0-0.2) | 0.25 (0.2-0.3) | - | - | - | 33.45 (33.4-33.5) | 1 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 1236 | 390 | 265.6 | 24.4 | 12.9 | 20.5 | 35.6 | 1 | 0 |
