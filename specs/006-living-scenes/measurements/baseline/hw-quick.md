# Bench hw-quick (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T04:21:02.233Z, finished 2026-12-11T04:23:04.055Z; load average before 5.29 3.19 3.37, after 1.73 2.48 3.08 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.5 | 35 | 25869 | 7.97 (7.94-8) | 1.79 (1.77-1.81) | 14.35 (14.1-14.6) | 17.15 (16.9-17.4) | 0 | 0 | 11.8 |
| swim p4 fps12 | 10.8 | 23 | 29938 | 4.81 (4.8-4.83) | 2.2 (2.2-2.21) | 7.3 (7.1-7.5) | 10.5 (10.4-10.6) | 0 | 0 | 10.2 (9.6-10.8) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 163.65 (162.5-164.8) | 4174 (4144-4204) | 2582535 (2564211-2600859) | 16.69 (16.14-17.24) | 0.87 (0.85-0.89) | 25.9 (24.7-27.1) | 25.3 (24.5-26.1) | 0.95 (0.2-1.7) | 17.1 | 0 | 0 | 44.45 (35.2-53.7) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.1 | 4560 | 2889281 (2888861-2889701) | 19.02 (18.87-19.17) | 0.92 (0.91-0.92) | 43.35 (43.1-43.6) | 30.3 (30-30.6) | 1.15 (0.3-2) | 17.05 (17-17.1) | 0 | 0 | 46.6 (35.7-57.5) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.2 (0.08-0.31) | - | 0 | 0.4 (0.3-0.5) | 0.35 (0.2-0.5) | - | - | - | 43.15 (33.5-52.8) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3032 | 844 | 132.3 | 52.8 | 12.9 | 19.3 | 39.9 | 16 | 0 |

## bytes

production build (vite build -c spike/bench/vite.bench.config.ts), minified; gzip = what a server would send

| part | KB raw | KB gzip |
|---|---|---|
| whole wall | 864 | 259.1 |
| bench page | 3.8 | 1.9 |
| engine | 100 | 27.7 |
| scenarios | 203.4 | 82.6 |
| other | 2.8 | 0.7 |
| three | 554 | 146.2 |

per scenario (KB raw / gzip): camp 27.6/10.6, dance-circle 23.9/9.9, games 34/14, living-festival 26.5/11.2, parade 30.8/12.6, spin-jam 31.4/12.5, swim 29.3/11.8
