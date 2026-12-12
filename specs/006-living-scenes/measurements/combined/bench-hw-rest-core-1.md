# Bench hw-rest-core-1 (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T10:05:16.325Z, finished 2026-12-11T10:06:01.469Z; load average before 1.82 1.11 3.22, after 1.02 1.02 3.08 (20 cores)
- opt=batchall,fxinst,keepdecor,asyncbuild,freedecor,lean,offscreenio,alignticks; CPU throttle x1
- window 6 s after 2 s settle; 1 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p4 fps30 | 29.9 | 8 | 8640 | 5.08 | 0.89 | 10 | 10.5 | 0 | 0 | 11.2 |
| camp p4 fps12 | 11.9 | 8 | 8640 | 2.89 | 1.13 | 4.5 | 6.1 | 0 | 0 | 11 |
| camp p8 fps30 | 30 | 9 | 16173 | 5.27 | 0.97 | 9.6 | 10.6 | 0 | 0 | 11.6 |
| camp p8 fps12 | 12 | 9 | 16173 | 3.08 | 1.3 | 4.5 | 6.3 | 0 | 0 | 14.1 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2139 | 184 | 23.8 | 11.5 | 12.9 | 19.3 | 47.9 | 16 | 0 |
