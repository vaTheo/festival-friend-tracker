# Bench hw-quick-mwvisible-r (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:20:27.538Z, finished 2026-12-11T08:22:04.893Z; load average before 1.11 2.83 4.66, after 0.85 2.34 4.31 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 27.55 (27.4-27.7) | 35.5 (35-36) | 25868 (25867-25869) | 3.08 (2.42-3.74) | 0.56 (0.47-0.65) | 9.55 (5.3-13.8) | 6.95 (5.8-8.1) | 0 | 0 | 11.35 (10.7-12) |
| swim p4 fps12 | 11.3 | 23 | 29938 | 1.23 (1.18-1.28) | 0.52 (0.49-0.54) | 2.7 | 3.25 (3.2-3.3) | 0 | 0 | 11 (10.9-11.1) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 150.4 (149.8-151) | 3803 (3788-3818) | 2371731.5 (2361611-2381852) | 6 (5.79-6.2) | 0.32 (0.31-0.33) | 10.5 (9.9-11.1) | 11.6 (11.4-11.8) | 0.4 (0-0.8) | 17.05 (17-17.1) | 0 | 0 | 45.7 (36.4-55) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 164.8 (164.4-165.2) | 4321.5 (4312-4331) | 2760216 (2753692-2766740) | 6.43 (6.24-6.62) | 0.32 (0.31-0.32) | 12.4 (11.9-12.9) | 13 (12.1-13.9) | 0.1 (0-0.2) | 17 | 0 | 0 | 43.5 (39.8-47.2) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.03 (0.02-0.03) | - | 0 | 0.1 (0-0.2) | 0.1 (0-0.2) | - | - | - | 38.9 (38.5-39.3) | 16 | 0 |
