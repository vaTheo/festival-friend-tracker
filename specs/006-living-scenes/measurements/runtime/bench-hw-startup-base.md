# Bench hw-startup-base (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:33:08.018Z, finished 2026-12-11T07:33:24.116Z; load average before 0.92 1.67 2.38, after 1.33 1.72 2.38 (20 cores)
- window 6 s after 2 s settle; 3 reps interleaved; cells show mean (min-max over reps)

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2914.67 (2876-2971) | 812.67 (791-827) | 134.1 (130.7-139.3) | 50.83 (49.5-51.7) | 12.9 | 19.3 | 38.97 (36.5-40.3) | 16 | 0 |
