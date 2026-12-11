# Bench hw-wall-off-a (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:42:14.129Z, finished 2026-12-11T07:43:56.241Z; load average before 1.94 4.1 3.84, after 1.13 3.2 3.54 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 158.7 (157.4-160) | 4047 (4013-4081) | 2503819.5 (2482877-2524762) | 14.97 (14.72-15.21) | 0.8 (0.78-0.82) | 22.6 (22.4-22.8) | 22.45 (22.2-22.7) | 0.5 (0.3-0.7) | 17.25 (17.2-17.3) | 0 | 0 | 55.5 (54.1-56.9) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174 (173.9-174.1) | 4557.5 (4555-4560) | 2887319 (2885776-2888862) | 18.8 (18.73-18.87) | 0.91 | 40.6 (40.3-40.9) | 29.6 (29.2-30) | 0.3 | 17 | 0 | 0 | 46.9 (36-57.8) | 16 | 0 |
| wall16 all30 | 14 | 327.5 (326.4-328.6) | 8351.5 (8324-8379) | 5167524.5 (5150593-5184456) | 29.43 (29.28-29.58) | 0.81 | 50.65 (49.4-51.9) | 41.95 (41.6-42.3) | 0.6 (0.5-0.7) | 17.05 (17-17.1) | 0 | 0 | 39.7 | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.2 (0.08-0.31) | - | 0 | 0.25 (0.2-0.3) | 0.3 | - | - | - | 35.4 (33.5-37.3) | 16 | 0 |
