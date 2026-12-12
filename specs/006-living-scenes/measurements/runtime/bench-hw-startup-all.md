# Bench hw-startup-all (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:33:41.346Z, finished 2026-12-11T07:33:56.947Z; load average before 1.28 1.69 2.36, after 1.73 1.77 2.37 (20 cores)
- window 6 s after 2 s settle; 3 reps interleaved; cells show mean (min-max over reps)

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2647.67 (2570-2709) | 381 (365-410) | 38.83 (36.2-43.6) | 23.8 (22.8-25.6) | 12.9 | 19.3 | 50.7 (49.1-52.3) | 16 | 0 |
