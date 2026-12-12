# Bench hw-prod-startup (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T04:51:19.382Z, finished 2026-12-11T04:51:31.129Z; load average before 2.9 2.01 2.69, after 2.77 2.01 2.69 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2755 (2713-2797) | 792.5 (780-805) | 133.35 (133.2-133.5) | 49.55 (48.8-50.3) | 12.9 | 19.3 | 41.8 (41.4-42.2) | 16 | 0 |
