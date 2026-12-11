# Bench hw-final-base2 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:56:25.303Z, finished 2026-12-11T08:57:34.645Z; load average before 1.97 5.2 6.03, after 1.49 4.39 5.69 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 150.55 (148.3-152.8) | 3832.5 (3770-3895) | 2375070.5 (2339193-2410948) | 9.26 (9.24-9.28) | 0.51 (0.5-0.53) | 13.65 (13.2-14.1) | 16.25 (15.6-16.9) | 0.35 (0.2-0.5) | 17.4 (17.3-17.5) | 0 | 0 | 46.7 (39.1-54.3) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 169.5 (165.4-173.6) | 4431.5 (4330-4533) | 2816458 (2754577-2878339) | 13.55 (12.54-14.56) | 0.67 (0.64-0.7) | 22.45 (21.6-23.3) | 23.85 (21.4-26.3) | 0.45 (0.2-0.7) | 17.05 (17-17.1) | 0 | 0 | 46.5 (36.4-56.6) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.06 (0.05-0.06) | - | 0.2 | 0.2 | 0.25 (0.2-0.3) | - | - | - | 38.9 (38.5-39.3) | 16 | 0 |
