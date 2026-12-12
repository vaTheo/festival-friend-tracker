# Bench hw-rest-on-1 (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T10:02:12.768Z, finished 2026-12-11T10:03:13.465Z; load average before 0.58 0.8 3.61, after 0.72 0.79 3.43 (20 cores)
- opt=batchall,fxinst,keepdecor,asyncbuild,freedecor,lean,offscreenio,alignticks,dpr2,stillmsaa,msaa; CPU throttle x1
- window 6 s after 2 s settle; 1 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p4 fps30 | 30 | 8 | 8640 | 4.99 | 0.86 | 10.3 | 10.1 | 0 | 0 | 11.2 |
| camp p4 fps12 | 12 | 8 | 8640 | 2.62 | 0.99 | 4 | 5.6 | 0 | 0 | 11 |
| camp p8 fps30 | 30 | 9 | 16173 | 5.13 | 0.96 | 10 | 10.5 | 0 | 0 | 11.6 |
| camp p8 fps12 | 12 | 9 | 16173 | 2.92 | 1.22 | 4.3 | 6.1 | 0 | 0 | 13.6 |

## scroll

| cell | liveStages | cadence.ambientFps | framesPerSec | mainBusyPct | cpu.gpu | cpu.renderer | long.rafFrames | long.p50 | long.p95 | long.over33 | long.over50 | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall40 scroll ambient12 | 39 | 12.01 | 259 | 9.81 | 12.3 | 15.6 | 580 | 17.1 | 17.8 | 0 | 0 | 40 | 24 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2281 | 184 | 24.4 | 11.5 | 114.2 | 125.7 | 53.5 | 16 | 0 |
