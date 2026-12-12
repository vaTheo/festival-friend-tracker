# Bench hw-scissor (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:16:05.027Z, finished 2026-12-11T05:30:35.008Z; load average before 4.9 3.49 2.95, after 4 2.94 2.98 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 158.7 (155.1-162.3) | 4047.5 (3955-4140) | 2504309.5 (2447325-2561294) | 16.37 (15.7-17.04) | 0.9 (0.88-0.91) | 22.7 (21.4-24) | 23.2 (21.9-24.5) | 0.35 (0.2-0.5) | 17.3 (17.1-17.5) | 0 | 0 | 46.7 (38.9-54.5) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 172.25 (170.3-174.2) | 4510.5 (4456-4565) | 2863622 (2833755-2893489) | 22.24 (19.47-25.02) | 1.11 (0.95-1.27) | 39.5 (38.6-40.4) | 32.05 (29.9-34.2) | 0.3 | 17.05 (17-17.1) | 0 | 0 | 35.6 (33.9-37.3) | 16 | 0 |
| wall16 all30 | 14 | 333.5 (331.2-335.8) | 8480.5 (8446-8515) | 5261641.5 (5225875-5297408) | 30.94 (28.59-33.29) | 0.85 (0.79-0.91) | 48.55 (47.6-49.5) | 41.25 (39.3-43.2) | 0.3 | 17.1 | 0 | 0 | 49.95 (47.5-52.4) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.09) | - | 0 | 0.25 (0.2-0.3) | 0.25 (0.2-0.3) | - | - | - | 32.55 (32.1-33) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3148.5 (2861-3436) | 835 (816-854) | 140.6 (133.7-147.5) | 52.2 (51-53.4) | 12.9 | 19.3 | 38.05 (37.9-38.2) | 16 | 0 |
