# Bench hw-wall-base (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:24:19.855Z, finished 2026-12-11T05:35:35.892Z; load average before 1.76 2.62 3.01, after 2.68 2.59 2.81 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 160 (159.9-160.1) | 4079.5 (4077-4082) | 2523981 (2522295-2525667) | 15.87 (15.39-16.34) | 0.85 (0.82-0.88) | 22.55 (22-23.1) | 23.4 (23-23.8) | 0.4 (0.3-0.5) | 17.25 (17.1-17.4) | 0 | 0 | 60.55 (60.3-60.8) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 173.6 (173.4-173.8) | 4543 (4538-4548) | 2876963 (2873764-2880162) | 16.06 (13.29-18.82) | 0.77 (0.63-0.91) | 36.8 (34.9-38.7) | 25.4 (21.4-29.4) | 0.4 (0.3-0.5) | 17.1 | 0 | 0 | 35.7 (35.6-35.8) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.17 (0.06-0.27) | - | 0 | 0.2 | 0.25 (0.2-0.3) | - | - | - | 33.3 (33-33.6) | 16 | 0 |
