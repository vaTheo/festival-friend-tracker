# Bench hw-final-all (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:53:02.357Z, finished 2026-12-11T08:54:09.314Z; load average before 5.78 8.56 7.09, after 3.44 7.23 6.73 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 149.55 (148.5-150.6) | 3813.5 (3786-3841) | 2359631 (2342605-2376657) | 7.71 (7.7-7.72) | 0.42 (0.41-0.42) | 11.7 (10.3-13.1) | 13.55 (13.2-13.9) | 0.2 | 17.35 (17.3-17.4) | 0 | 0 | 57.95 (57.7-58.2) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 163.85 (163.8-163.9) | 4311.5 (4300-4323) | 2739082 (2738773-2739391) | 9.81 (9.79-9.82) | 0.48 (0.48-0.49) | 17.15 (17.1-17.2) | 17.4 (17.2-17.6) | 0.15 (0-0.3) | 17 | 0 | 0 | 60.3 | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.04 (0.03-0.04) | - | 0 | 0.1 (0-0.2) | 0.1 (0-0.2) | - | - | - | 45.85 (45.3-46.4) | 16 | 0 |
