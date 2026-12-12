# Bench hw-quick-fxinst (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:41:23.788Z, finished 2026-12-11T06:04:14.360Z; load average before 0.67 1.54 2.3, after 0.86 1.99 2.31 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.5 | 21 | 25869 | 7.85 (7.77-7.92) | 1.76 (1.75-1.76) | 14.8 (14.7-14.9) | 16.75 (16.6-16.9) | 0 | 0 | 11.5 |
| swim p4 fps12 | 10.8 | 19 | 29938 | 4.66 (4.57-4.74) | 2.14 (2.08-2.19) | 7.15 (7-7.3) | 10.6 (10.4-10.8) | 0 | 0 | 10.1 |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 157.45 (157.4-157.5) | 2879 (2878-2880) | 2484345.5 (2483570-2485121) | 16.1 (15.84-16.36) | 0.87 (0.86-0.89) | 25.1 (24.3-25.9) | 23.95 (23.8-24.1) | 0.3 | 17.2 | 0 | 0 | 59.5 (59.4-59.6) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.75 (173.8-175.7) | 3219.5 (3202-3237) | 2896251 (2881615-2910887) | 18.94 (18.53-19.35) | 0.92 (0.89-0.95) | 38.1 (37.9-38.3) | 29.5 (29-30) | 0.35 (0.2-0.5) | 17.1 | 0 | 0 | 48.45 (39.6-57.3) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.08) | - | 0.1 (0-0.2) | 0.25 (0.2-0.3) | 0.3 | - | - | - | 33.1 | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2917 | 860 | 138.1 | 53.7 | 12.9 | 19.3 | 40.2 | 16 | 0 |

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
