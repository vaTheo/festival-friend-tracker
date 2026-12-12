# Bench hw-wall-xfade (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:58:06.710Z, finished 2026-12-11T07:16:47.477Z; load average before 2.99 3.39 2.87, after 3.26 3.19 2.95 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 83.1 | 2119 | 1310883 (1310880-1310886) | 57.36 (57.26-57.46) | 1.8 (1.78-1.82) | 178.65 (178.6-178.7) | 108.9 | 0.3 | 1.5 | 0 | 0 | 38.75 (38.7-38.8) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 109.4 (109.3-109.5) | 2994.5 (2993-2996) | 1967843 (1966899-1968787) | 59.14 (58.93-59.35) | 1.66 (1.63-1.69) | 178.55 (177.7-179.4) | 111.1 (110.7-111.5) | 0.3 | 1.45 (1.4-1.5) | 0 | 0 | 54.75 (53.8-55.7) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.2 (0.08-0.31) | - | 0.2 | 0.4 (0.3-0.5) | 0.25 (0.2-0.3) | - | - | - | 33.3 (33-33.6) | 16 | 0 |
