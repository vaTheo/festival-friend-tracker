# Bench hw-msaa (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:30:11.033Z, finished 2026-12-11T06:47:02.883Z; load average before 1.96 2.25 2.31, after 1.16 2.02 2.45 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 160.9 (159.8-162) | 4103 (4074-4132) | 2538641.5 (2520532-2556751) | 15.96 (15.56-16.36) | 0.85 (0.83-0.87) | 26.6 (25.8-27.4) | 24.15 (24-24.3) | 0.3 | 17.1 | 0 | 0 | 46.65 (43.7-49.6) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 173.3 (172.4-174.2) | 4545.5 (4525-4566) | 2882893.5 (2871870-2893917) | 19.08 (18.71-19.45) | 0.93 (0.91-0.96) | 46.9 (45-48.8) | 30.35 (30.1-30.6) | 0.3 | 17.1 | 0 | 0 | 53.4 (53.3-53.5) | 16 | 0 |
| wall16 all30 | 14 | 349.8 (343-356.6) | 8919.5 (8745-9094) | 5518853 (5411079-5626627) | 33.59 (32.59-34.59) | 0.86 (0.85-0.87) | 58.6 (58.4-58.8) | 47.45 (45.8-49.1) | 0.4 (0.3-0.5) | 17 | 0 | 0 | 40.35 (38.8-41.9) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.08) | - | 0.1 (0-0.2) | 0.25 (0.2-0.3) | 0.4 (0.3-0.5) | - | - | - | 45.95 (45.9-46) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3106 (3092-3120) | 830 (827-833) | 137.85 (137.6-138.1) | 51.9 (51.7-52.1) | 12.9 | 19.3 | 32.2 (31.5-32.9) | 16 | 0 |
