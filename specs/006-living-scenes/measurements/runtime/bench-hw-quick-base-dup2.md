# Bench hw-quick-statics (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:52:57.368Z, finished 2026-12-11T06:54:52.072Z; load average before 1.37 2.01 2.36, after 0.73 1.56 2.15 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.6 | 35 | 25869 | 7.7 (7.68-7.71) | 1.71 (1.71-1.72) | 13.9 (13.6-14.2) | 16.35 (16.2-16.5) | 0 | 0 | 12.05 (11.9-12.2) |
| swim p4 fps12 | 10.9 | 23 | 29938 | 4.47 (4.45-4.48) | 2.04 (2.03-2.04) | 6.85 (6.6-7.1) | 9.75 (9.6-9.9) | 0 | 0 | 10.2 (9.6-10.8) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 159.65 (159.6-159.7) | 4071.5 (4070-4073) | 2519047.5 (2517979-2520116) | 15.43 (15.08-15.79) | 0.82 (0.8-0.84) | 23.95 (23.5-24.4) | 22.95 (22.4-23.5) | 0.3 | 17.2 | 0 | 0 | 47.35 (35.2-59.5) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.35 (173.3-175.4) | 4563.5 (4539-4588) | 2889520.5 (2875467-2903574) | 18.42 (18.02-18.82) | 0.89 (0.86-0.91) | 37.75 (36.4-39.1) | 29.2 (28.6-29.8) | 0.4 (0.3-0.5) | 17.1 | 0 | 0 | 49 (40.4-57.6) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.2 (0.07-0.33) | - | 0 | 0.2 | 0.35 (0.2-0.5) | - | - | - | 33.35 (33.1-33.6) | 16 | 0 |
