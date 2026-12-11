# Bench hw-combo (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:47:08.447Z, finished 2026-12-11T07:06:16.565Z; load average before 1.59 2.09 2.46, after 1.7 2.92 3.08 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 163.25 (162.1-164.4) | 4163 (4134-4192) | 2575988.5 (2558037-2593940) | 16.98 (16.79-17.16) | 0.91 | 24.1 (24-24.2) | 24.3 (24.1-24.5) | 0.4 (0.3-0.5) | 17.15 (17.1-17.2) | 0 | 0 | 50.2 (47.9-52.5) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 172.75 (172-173.5) | 4524.5 (4508-4541) | 2867548 (2859315-2875781) | 19.24 (18.54-19.95) | 0.96 (0.92-1) | 36.55 (36.1-37) | 29.6 (28.6-30.6) | 0.4 (0.3-0.5) | 17.05 (17-17.1) | 0 | 0 | 57.35 (55.3-59.4) | 16 | 0 |
| wall16 all30 | 14 | 360.85 (342.8-378.9) | 9201 (8741-9661) | 5693006 (5408374-5977638) | 35.19 (32.24-38.14) | 0.89 (0.86-0.92) | 53.75 (50.6-56.9) | 48.25 (44-52.5) | 0.4 (0.3-0.5) | 17.05 (17-17.1) | 0 | 0 | 40.55 (37.7-43.4) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.07 (0.06-0.08) | - | 0.1 (0-0.2) | 0.1 (0-0.2) | 0.3 | - | - | - | 44.95 (44.5-45.4) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3005.5 (3001-3010) | 836 (835-837) | 135.55 (129.7-141.4) | 52.25 (52.2-52.3) | 5.7 | 8.6 | 49 (47.4-50.6) | 16 | 0 |
