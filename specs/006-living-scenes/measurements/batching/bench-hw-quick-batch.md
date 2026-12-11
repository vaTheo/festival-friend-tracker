# Bench hw-quick-batch (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:04:15.012Z, finished 2026-12-11T06:28:20.404Z; load average before 0.86 1.99 2.31, after 1.6 2.37 2.35 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 26 (25.7-26.3) | 24 | 16173 | 6.87 (5.97-7.77) | 1.52 (1.29-1.75) | 13 (11.6-14.4) | 14.65 (12.6-16.7) | 0 | 0 | 11.2 (9.9-12.5) |
| swim p4 fps12 | 10.85 (10.8-10.9) | 15 | 29554 | 4.38 (4.27-4.48) | 2.07 (2.01-2.14) | 6.75 (6.5-7) | 10.1 (9.8-10.4) | 0 | 0 | 10.15 (10-10.3) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 162.3 (162.2-162.4) | 2829 (2828-2830) | 2263752 (2262643-2264861) | 15.64 (15.59-15.68) | 0.81 (0.81-0.82) | 25 (24.7-25.3) | 23.7 | 0.5 | 17.2 | 0 | 0 | 35.6 | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.45 (173.3-175.6) | 3114.5 (3094-3135) | 2461982 (2445971-2477993) | 18.52 (18.33-18.71) | 0.89 (0.87-0.9) | 40.65 (40.4-40.9) | 29.2 (28.8-29.6) | 0.3 | 17.05 (17-17.1) | 0 | 0 | 37.3 (36.3-38.3) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.08) | - | 0 | 0.2 | 0.3 | - | - | - | 32.3 (31.8-32.8) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3084 | 818 | 138 | 51.1 | 12.9 | 19.3 | 38 | 16 | 0 |

## bytes

production build (vite build -c spike/bench/vite.bench.config.ts), minified; gzip = what a server would send

| part | KB raw | KB gzip |
|---|---|---|
| whole wall | 890.3 | 265.8 |
| bench page | 3.8 | 1.9 |
| engine | 108.9 | 30 |
| scenarios | 203.4 | 82.6 |
| other | 2.8 | 0.7 |
| three | 571.4 | 150.6 |

per scenario (KB raw / gzip): camp 27.6/10.6, dance-circle 23.9/9.9, games 34/14, living-festival 26.5/11.2, parade 30.8/12.6, spin-jam 31.4/12.5, swim 29.3/11.8
