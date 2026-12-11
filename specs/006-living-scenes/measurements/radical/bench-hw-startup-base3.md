# Bench hw-startup-base3 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:58:05.242Z, finished 2026-12-11T08:22:08.570Z; load average before 3.14 4.21 4.05, after 0.95 2.33 4.3 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 1348 | 394 | 125.2 | 24.6 | 12.9 | 19.3 | 49.1 | 16 | 0 |
