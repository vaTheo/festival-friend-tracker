# Bench hw-final-base1 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:51:53.460Z, finished 2026-12-11T08:53:02.057Z; load average before 14.29 10.19 7.45, after 5.78 8.56 7.09 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 148.45 (148.4-148.5) | 3781.5 (3775-3788) | 2342630.5 (2341754-2343507) | 8.42 (8.31-8.53) | 0.47 (0.46-0.48) | 12.9 (12.6-13.2) | 14.5 (14.3-14.7) | 0.25 (0.2-0.3) | 17.3 | 0 | 0 | 49.85 (44.9-54.8) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 162.7 (161.6-163.8) | 4267 (4240-4294) | 2719229 (2702976-2735482) | 9.95 (9.84-10.06) | 0.5 (0.5-0.51) | 17.05 (16.8-17.3) | 17.9 (16.9-18.9) | 0.25 (0.2-0.3) | 17.1 | 0 | 0 | 48.25 (39.6-56.9) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.05 (0.04-0.05) | - | 0 | 0 | 0.2 | - | - | - | 31.9 (31.4-32.4) | 16 | 0 |
