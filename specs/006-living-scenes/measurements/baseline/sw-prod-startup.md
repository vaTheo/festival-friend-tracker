# Bench sw-prod-startup (sw, full)

- renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- started 2026-12-11T04:51:31.615Z, finished 2026-12-11T04:52:03.607Z; load average before 2.77 2.01 2.69, after 3.42 2.2 2.72 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 9968.5 (9928-10009) | 1139 (1134-1144) | 122.7 (122.1-123.3) | 71.2 (70.9-71.5) | 12.9 | 19.3 | 49.75 (49.6-49.9) | 16 | 0 |
