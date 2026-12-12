# Bench hw-wall-flip (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:35:36.535Z, finished 2026-12-11T05:51:42.427Z; load average before 2.68 2.59 2.81, after 1.26 1.59 1.95 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 156.55 (155.4-157.7) | 0 | 0 | 4.31 (4.26-4.37) | 0.08 | 9.35 (9.3-9.4) | 9.85 (9.8-9.9) | 0.4 (0.3-0.5) | 17.2 | 0 | 0 | 42 (38.8-45.2) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 164.3 (163.3-165.3) | 872 | 662591.5 (662567-662616) | 8.6 (8.58-8.62) | 0.31 | 27 (26.8-27.2) | 18.1 (18-18.2) | 0.5 | 17.1 | 0 | 0 | 48.15 (47.5-48.8) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.08) | - | 0 | 0.25 (0.2-0.3) | 0.4 (0.3-0.5) | - | - | - | 35.25 (33-37.5) | 16 | 0 |
