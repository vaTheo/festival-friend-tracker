# Bench hw-quick-lean (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:08:17.311Z, finished 2026-12-11T07:10:11.959Z; load average before 2.89 2.83 3.02, after 1.18 2.23 2.78 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.95 (25.6-26.3) | 35 | 25869 | 6.68 (5.81-7.55) | 1.46 (1.24-1.68) | 13.65 (13.4-13.9) | 14.3 (12.4-16.2) | 0 | 0 | 11.55 (11-12.1) |
| swim p4 fps12 | 10.85 (10.8-10.9) | 23 | 29938 | 4.37 (4.29-4.45) | 2.01 (1.99-2.03) | 6.55 (6.5-6.6) | 9.35 (9.1-9.6) | 0 | 0 | 10.65 (10.6-10.7) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 160.8 (159.7-161.9) | 4101.5 (4073-4130) | 2537559 (2519981-2555137) | 15.83 (15.74-15.91) | 0.84 | 24.05 (24-24.1) | 23.6 (23.4-23.8) | 0.25 (0.2-0.3) | 17.2 | 0 | 0 | 57.75 (55.2-60.3) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.25 (173.4-175.1) | 4559 (4539-4579) | 2886164 (2875117-2897211) | 18.24 (18.18-18.3) | 0.88 (0.88-0.89) | 36.65 (35.7-37.6) | 29.1 (29-29.2) | 0.4 (0.3-0.5) | 17.1 | 0 | 0 | 43.45 (39.8-47.1) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.2 (0.09-0.3) | - | 0 | 0.45 (0.2-0.7) | 0.3 | - | - | - | 33.55 (33.5-33.6) | 16 | 0 |
