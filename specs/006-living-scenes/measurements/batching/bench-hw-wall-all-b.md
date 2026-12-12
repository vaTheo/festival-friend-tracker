# Bench hw-wall-all-b (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:13:04.212Z, finished 2026-12-11T08:14:25.822Z; load average before 0.98 6.31 6.36, after 1.2 5.1 5.92 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14.5 (14-15) | 151.95 (151.3-152.6) | 1137.5 (1135-1140) | 1628383 (1626969-1629797) | 5.68 (5.59-5.77) | 0.29 (0.26-0.31) | 9.7 (9.6-9.8) | 9.65 (9.3-10) | 1.3 (0.3-2.3) | 17.2 (17.1-17.3) | 0 | 0 | 52.3 (51.8-52.8) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 164.9 (164.7-165.1) | 1260.5 (1259-1262) | 1857060 (1856117-1858003) | 7.41 (6.82-8) | 0.33 (0.33-0.34) | 16.55 (13.3-19.8) | 13.9 (13-14.8) | 3.3 (0.3-6.3) | 16.85 (16.8-16.9) | 0 | 0 | 37.7 (36.7-38.7) | 16 | 0 |
| wall16 all30 | 14.5 (14-15) | 352.7 (347-358.4) | 2655.5 (2598-2713) | 3789382.5 (3723823-3854942) | 11.68 (10.3-13.06) | 0.28 (0.25-0.3) | 18.35 (16.6-20.1) | 17.95 (15.6-20.3) | 1.15 (0.2-2.1) | 12.6 (8-17.2) | 0 | 0 | 52.4 (52.1-52.7) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.04 (0.03-0.04) | - | 0.1 (0-0.2) | 0 | 0.25 (0.2-0.3) | - | - | - | 46.55 (42.3-50.8) | 16 | 0 |
