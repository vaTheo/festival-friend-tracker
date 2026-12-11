# Bench hw-w-align (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:23:12.202Z, finished 2026-12-11T08:39:18.861Z; load average before 1.75 2.28 4.15, after 3.25 3.31 3.76 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14.5 (14-15) | 170 (169.8-170.2) | 4318.5 (4308-4329) | 2679233.5 (2678332-2680135) | 7.06 (6.69-7.42) | 0.35 (0.33-0.36) | 10.35 (10.1-10.6) | 12.95 (11.8-14.1) | 0.15 (0-0.3) | 17.35 (17.3-17.4) | 0 | 0 | 43.45 (40.2-46.7) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 185.3 (185.1-185.5) | 4881.5 (4862-4901) | 3105462 (3102669-3108255) | 11.81 (9.27-14.35) | 0.53 (0.41-0.65) | 18.65 (15.1-22.2) | 20.5 (17.1-23.9) | 0.2 | 17.05 (17-17.1) | 0 | 0 | 35.9 (34.6-37.2) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.04 (0.03-0.04) | - | 0 | 0 | 0.1 (0-0.2) | - | - | - | 34.95 (31.4-38.5) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 1503 | 417 | 117.5 | 26.1 | 12.9 | 19.3 | 44.3 | 16 | 0 |
