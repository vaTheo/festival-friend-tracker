# Bench hw-startup-asyncbuild (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:33:24.608Z, finished 2026-12-11T07:33:40.789Z; load average before 1.33 1.72 2.38, after 1.28 1.69 2.36 (20 cores)
- window 6 s after 2 s settle; 3 reps interleaved; cells show mean (min-max over reps)

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2801 (2706-2979) | 371 (351-408) | 39.97 (37.3-41.3) | 23.17 (21.9-25.5) | 12.9 | 19.3 | 54.3 (53.1-55) | 16 | 0 |
