# Bench hw-quick-base-r2 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:51:16.859Z, finished 2026-12-11T07:53:14.306Z; load average before 2 4.21 4.07, after 1.46 3.43 3.81 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.7 (25.6-25.8) | 35 | 25869 | 7.4 (7.36-7.44) | 1.65 (1.64-1.67) | 13.45 (13.2-13.7) | 16.05 (16-16.1) | 0 | 0 | 11.9 |
| swim p4 fps12 | 10.85 (10.8-10.9) | 23 | 29938 | 4.29 (4.2-4.37) | 1.96 (1.94-1.98) | 6.7 (6.6-6.8) | 9.25 (9.1-9.4) | 0 | 0 | 10.2 (9.7-10.7) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 160.7 (159.5-161.9) | 4097.5 (4068-4127) | 2535249 (2516724-2553774) | 15.4 (15.03-15.77) | 0.81 (0.8-0.83) | 24.55 (24-25.1) | 22.95 (22.3-23.6) | 0.4 (0.3-0.5) | 17.2 | 0 | 0 | 58 (56-60) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 173 | 4529 | 2868110 (2867715-2868505) | 18.37 (18.16-18.57) | 0.89 (0.89-0.9) | 40.9 (40.6-41.2) | 29.3 (28.9-29.7) | 0.3 | 17.05 (17-17.1) | 0 | 0 | 37.65 (35.6-39.7) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.07 | - | 0.1 (0-0.2) | 0.25 (0.2-0.3) | 0.4 (0.3-0.5) | - | - | - | 35.15 (33-37.3) | 16 | 0 |
