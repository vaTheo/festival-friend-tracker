# Bench hw-quick-lean-r (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:17:08.351Z, finished 2026-12-11T08:18:47.411Z; load average before 4.7 4.58 5.55, after 2.04 3.57 5.08 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 27.5 | 35 | 25869 | 2.91 (2.86-2.95) | 0.55 (0.51-0.59) | 5.65 (5.5-5.8) | 6.6 | 0 | 0 | 13.45 (11.5-15.4) |
| swim p4 fps12 | 11.3 | 23 | 29938 | 1.53 (1.31-1.74) | 0.61 (0.57-0.65) | 2.75 (2.7-2.8) | 3.65 (3.5-3.8) | 0 | 0 | 11 (10.8-11.2) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14.5 (14-15) | 151.15 (150.9-151.4) | 3818 (3815-3821) | 2381639.5 (2379835-2383444) | 5.94 (5.36-6.52) | 0.32 (0.29-0.36) | 10.45 (10-10.9) | 11.2 (10.6-11.8) | 0.35 (0.2-0.5) | 17.25 (17.1-17.4) | 0 | 0 | 47.25 (41.8-52.7) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 166.35 (164.4-168.3) | 4357 (4316-4398) | 2777805 (2752906-2802704) | 8.49 (7.58-9.39) | 0.42 (0.38-0.46) | 14.35 (12.1-16.6) | 15.9 (15.1-16.7) | 0.2 | 17 | 0 | 0 | 41 (38.5-43.5) | 16 | 0 |
| wall16 idle | 2 (0-4) | 1.9 (0-3.8) | 49 (0-98) | 31724 (0-63448) | 0.28 (0.03-0.52) | 0.59 | 0.5 (0-1) | 0.75 (0.2-1.3) | 0.25 (0-0.5) | - | - | - | 40.9 (38.9-42.9) | 16 | 0 |
