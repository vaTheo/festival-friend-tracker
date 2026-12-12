# Bench hw-wall-worker (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:51:43.079Z, finished 2026-12-11T06:11:32.903Z; load average before 1.26 1.59 1.95, after 1.31 1.55 1.96 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 171.4 (171.2-171.6) | 1230.5 (1226-1235) | 809537 (808663-810411) | 1.17 (1.09-1.25) | 0.02 | 60.6 (60.5-60.7) | 61.75 (60.8-62.7) | 0.25 (0.2-0.3) | 17.45 (17.4-17.5) | 0 | 0 | 5.6 | 0 | 0 |
| wall16 ambient12+hover30 | 14 | 194.45 (190.5-198.4) | 1256 (1225-1287) | 826445.5 (810064-842827) | 1.17 (1.16-1.18) | 0.02 | 61.45 (60.9-62) | 62.55 (62.3-62.8) | 0.2 | 17.4 | 0 | 0 | 5.4 (5.2-5.6) | 0 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.41 (0.4-0.42) | - | 0 | 0.8 | 0.2 | - | - | - | 5.4 (5.2-5.6) | 0 | 0 |
