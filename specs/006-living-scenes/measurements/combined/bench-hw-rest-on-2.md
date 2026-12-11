# Bench hw-rest-on-2 (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T10:04:14.911Z, finished 2026-12-11T10:05:15.910Z; load average before 1.1 0.89 3.29, after 1.82 1.11 3.22 (20 cores)
- opt=batchall,fxinst,keepdecor,asyncbuild,freedecor,lean,offscreenio,alignticks,dpr2,stillmsaa,msaa; CPU throttle x1
- window 6 s after 2 s settle; 1 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p4 fps30 | 30 | 8 | 8640 | 5.2 | 0.89 | 9.6 | 10.1 | 0 | 0 | 14.1 |
| camp p4 fps12 | 11.9 | 8 | 8640 | 3.09 | 1.19 | 4.5 | 6.6 | 0 | 0 | 11.1 |
| camp p8 fps30 | 29.9 | 9 | 16173 | 5.55 | 1.02 | 9.8 | 11 | 0 | 0 | 11.6 |
| camp p8 fps12 | 12 | 9 | 16173 | 3.21 | 1.31 | 4.6 | 6.6 | 0 | 0 | 13.5 |

## scroll

| cell | liveStages | cadence.ambientFps | framesPerSec | mainBusyPct | cpu.gpu | cpu.renderer | long.rafFrames | long.p50 | long.p95 | long.over33 | long.over50 | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall40 scroll ambient12 | 39 | 12 | 260.2 | 10.24 | 12.1 | 16.5 | 566 | 17.1 | 17.8 | 0 | 0 | 40 | 24 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2350 | 199 | 24.9 | 12.4 | 114.2 | 125.7 | 58.2 | 16 | 0 |
