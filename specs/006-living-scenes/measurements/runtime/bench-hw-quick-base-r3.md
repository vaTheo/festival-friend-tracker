# Bench hw-quick-base-r3 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:18:47.733Z, finished 2026-12-11T08:20:27.314Z; load average before 2.04 3.57 5.08, after 1.04 2.84 4.67 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 27.1 (26.7-27.5) | 35 | 25869 | 3.81 (2.32-5.3) | 0.76 (0.46-1.06) | 7.45 (5.5-9.4) | 8.35 (5.8-10.9) | 0 | 0 | 12.05 (11-13.1) |
| swim p4 fps12 | 11.3 | 23 | 29938 | 1.61 (1.39-1.82) | 0.67 (0.59-0.74) | 2.85 (2.7-3) | 3.95 (3.6-4.3) | 0 | 0 | 11.2 (11-11.4) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 148.85 (148.5-149.2) | 3763 (3754-3772) | 2346527 (2341921-2351133) | 6.79 (5.94-7.64) | 0.38 (0.33-0.43) | 12.2 (11.8-12.6) | 12.35 (11.3-13.4) | 0.2 | 17.1 | 0 | 0 | 48.55 (42.5-54.6) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 164.85 (164.8-164.9) | 4337.5 (4325-4350) | 2759228.5 (2756127-2762330) | 6.54 (6.37-6.7) | 0.33 (0.32-0.34) | 12.2 (11.9-12.5) | 12.6 (12.3-12.9) | 0.15 (0-0.3) | 17 | 0 | 0 | 49.1 (48.2-50) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.03 (0.02-0.03) | - | 0 | 0 | 0.1 (0-0.2) | - | - | - | 38.9 (38.5-39.3) | 16 | 0 |
