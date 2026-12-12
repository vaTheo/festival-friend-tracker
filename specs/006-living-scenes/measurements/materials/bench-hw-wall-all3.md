# Bench hw-wall-all3 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:32:32.893Z, finished 2026-12-11T08:49:20.908Z; load average before 2.81 3.46 4.11, after 2.73 6.91 6.1 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 149.8 (148.3-151.3) | 2739.5 (2713-2766) | 1807521.5 (1789917-1825126) | 8.53 (6.67-10.39) | 0.49 (0.37-0.6) | 55.1 (11-99.2) | 13.3 (10.8-15.8) | 0.75 (0.2-1.3) | 17.4 (17.3-17.5) | 0 | 0 | 46.1 (45.6-46.6) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 170 (166.2-173.8) | 3146 (3090-3202) | 2309191.5 (2270810-2347573) | 12.14 (10.13-14.14) | 0.6 (0.51-0.69) | 19.55 (16.4-22.7) | 19.25 (16.1-22.4) | 0.1 (0-0.2) | 17.05 (17-17.1) | 0 | 0 | 49.55 (48.5-50.6) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.05 | - | 0.25 (0.2-0.3) | 0.1 (0-0.2) | 0.35 (0.2-0.5) | - | - | - | 36.85 (36-37.7) | 16 | 0 |
