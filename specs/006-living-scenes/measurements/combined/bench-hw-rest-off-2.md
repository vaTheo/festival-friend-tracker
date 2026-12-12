# Bench hw-rest-off-2 (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T10:03:13.884Z, finished 2026-12-11T10:04:14.512Z; load average before 0.72 0.79 3.43, after 1.1 0.89 3.29 (20 cores)
- opt=(none); CPU throttle x1
- window 6 s after 2 s settle; 1 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p4 fps30 | 27.2 | 24 | 13464 | 4.74 | 0.91 | 9 | 9.6 | 0 | 0 | 12.2 |
| camp p4 fps12 | 11.1 | 24 | 13464 | 2.56 | 1.05 | 4.2 | 5.5 | 0 | 0 | 11.6 |
| camp p8 fps30 | 27.1 | 35 | 25869 | 4.55 | 0.93 | 9 | 9.6 | 0 | 0 | 12 |
| camp p8 fps12 | 11.1 | 35 | 25869 | 2.84 | 1.21 | 4.2 | 5.8 | 0 | 0 | 11.9 |

## scroll

| cell | liveStages | cadence.ambientFps | framesPerSec | mainBusyPct | cpu.gpu | cpu.renderer | long.rafFrames | long.p50 | long.p95 | long.over33 | long.over50 | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall40 scroll ambient12 | 35 | 11.59 | 403.7 | 14.76 | 18.2 | 22.7 | 583 | 17 | 17.8 | 0 | 0 | 40 | 24 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2151 | 546 | 98.2 | 34.1 | 12.9 | 19.3 | 50.2 | 16 | 0 |
