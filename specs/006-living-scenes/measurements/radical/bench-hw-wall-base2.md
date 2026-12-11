# Bench hw-wall-base2 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:16:48.101Z, finished 2026-12-11T07:36:49.399Z; load average before 3.26 3.19 2.95, after 5.09 4.96 3.63 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 157.5 (152.5-162.5) | 4016 (3889-4143) | 2484688 (2406185-2563191) | 14.21 (12.13-16.29) | 0.76 (0.67-0.86) | 23.5 (20.5-26.5) | 21.1 (17.9-24.3) | 0.4 (0.3-0.5) | 17.25 (17.1-17.4) | 0 | 0 | 55.25 (52.8-57.7) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.5 (174.1-174.9) | 4569 (4562-4576) | 2894319 (2891639-2896999) | 18.91 (18.53-19.28) | 0.91 (0.89-0.93) | 46.15 (45.7-46.6) | 29.6 (29.1-30.1) | 0.3 | 17 | 0 | 0 | 35.85 (35.6-36.1) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 | - | 0 | 0.2 | 0.4 (0.3-0.5) | - | - | - | 37.9 (33-42.8) | 16 | 0 |
