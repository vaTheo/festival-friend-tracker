# Bench hw-quick-statics-r (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:53:14.839Z, finished 2026-12-11T07:55:12.632Z; load average before 1.46 3.43 3.81, after 1.86 2.9 3.56 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.6 | 35 | 25869 | 7.42 (7.33-7.51) | 1.66 (1.64-1.69) | 13.3 (13.2-13.4) | 15.8 (15.7-15.9) | 0 | 0 | 11.45 (11-11.9) |
| swim p4 fps12 | 10.85 (10.8-10.9) | 23 | 29938 | 4.51 (4.49-4.53) | 2.06 (2.06-2.07) | 6.95 (6.8-7.1) | 10 (9.9-10.1) | 0 | 0 | 10 (9.9-10.1) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 160.65 (159.4-161.9) | 4096 (4063-4129) | 2534432.5 (2514178-2554687) | 15.39 (15.14-15.63) | 0.81 (0.8-0.82) | 24.75 (24.7-24.8) | 23.05 (22.8-23.3) | 0.4 (0.3-0.5) | 17.25 (17.2-17.3) | 0 | 0 | 57.9 (57.5-58.3) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 175.45 (175.4-175.5) | 4590 (4587-4593) | 2905332 (2902405-2908259) | 18.38 (18.23-18.53) | 0.88 (0.87-0.89) | 41.45 (41.1-41.8) | 29 (28.7-29.3) | 0.5 | 17.05 (17-17.1) | 0 | 0 | 36.25 (36.2-36.3) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.32 (0.31-0.32) | - | 0 | 0.4 (0.3-0.5) | 0.3 | - | - | - | 33.65 (33.6-33.7) | 16 | 0 |
