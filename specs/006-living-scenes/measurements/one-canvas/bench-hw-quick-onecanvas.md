# Bench hw-quick-onecanvas (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:28:42.658Z, finished 2026-12-11T05:39:23.416Z; load average before 3.13 2.77 2.96, after 0.87 1.96 2.53 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.7 | 35 | 25869 | 7.55 (7.38-7.71) | 1.68 (1.63-1.72) | 14.4 (13.9-14.9) | 16.25 (16.1-16.4) | 0 | 0 | 11.8 (11.7-11.9) |
| swim p4 fps12 | 10.85 (10.8-10.9) | 23 | 29938 | 4.38 (4.25-4.51) | 2.02 (1.93-2.11) | 6.8 (6.6-7) | 9.75 (9.4-10.1) | 0 | 0 | 9.6 |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 161.1 (160.6-161.6) | 4074 (4062-4086) | 2541186.5 (2534268-2548105) | 17.99 (17.94-18.04) | 0.96 (0.96-0.97) | 32.4 (31.5-33.3) | 27.65 (27.5-27.8) | 0.3 | 17.1 (17-17.2) | 0 | 0 | 45.05 (32.4-57.7) | 1 | 0 |
| wall16 ambient12+hover30 | 14 | 174 (173.8-174.2) | 4533 (4511-4555) | 2865420 (2863350-2867490) | 18.09 (17.89-18.28) | 0.89 (0.88-0.91) | 31.6 (23.9-39.3) | 27.8 (27.3-28.3) | 0.3 | 17.15 (17-17.3) | 0 | 0 | 38.5 (37-40) | 1 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.06 (0.05-0.06) | - | 0.1 (0-0.2) | 0.1 (0-0.2) | 0.25 (0.2-0.3) | - | - | - | 41.4 | 1 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 1468 | 281 | 130.6 | 17.5 | 12.9 | 20.5 | 44 | 1 | 0 |

## bytes

production build (vite build -c spike/bench/vite.bench.config.ts), minified; gzip = what a server would send

| part | KB raw | KB gzip |
|---|---|---|
| whole wall | 866.4 | 260 |
| bench page | 3.9 | 1.9 |
| engine | 102.6 | 28.4 |
| scenarios | 203.4 | 82.5 |
| other | 2.8 | 0.7 |
| three | 553.7 | 146.4 |

per scenario (KB raw / gzip): camp 27.6/10.5, dance-circle 23.9/9.9, games 34/14, living-festival 26.5/11.1, parade 30.8/12.6, spin-jam 31.4/12.5, swim 29.3/11.8
