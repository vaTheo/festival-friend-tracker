# Bench hw-startup-on-fixed (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T10:12:56.187Z, finished 2026-12-11T10:13:02.645Z; load average before 1.72 1.04 2.29, after 1.74 1.05 2.29 (20 cores)
- opt=batchall,fxinst,keepdecor,asyncbuild,freedecor,lean,offscreenio,alignticks,dpr2,stillmsaa,msaa; CPU throttle x1
- window 6 s after 2 s settle; 1 reps interleaved; cells show mean (min-max over reps)

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2280 | 249 | 29.5 | 15.6 | 22.8 | 125.7 | 47.6 | 16 | 0 |
