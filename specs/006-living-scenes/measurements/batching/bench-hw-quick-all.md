# Bench hw-quick-all (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:45:11.929Z, finished 2026-12-11T07:04:28.579Z; load average before 1.19 2.34 2.59, after 1.62 3.46 3.26 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.75 (25.7-25.8) | 9 | 16173 | 7.49 (7.47-7.52) | 1.64 (1.64-1.65) | 13.75 (13.4-14.1) | 16.3 (16.2-16.4) | 0 | 0 | 11.2 |
| swim p4 fps12 | 10.9 | 8 | 8114 | 4.3 (4.25-4.34) | 1.92 (1.91-1.92) | 6.7 (6.6-6.8) | 9.95 (9.8-10.1) | 0 | 0 | 10.6 (10.5-10.7) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 150.75 (150.7-150.8) | 1163 | 1624115 (1623671-1624559) | 13.36 (13.31-13.41) | 0.74 | 19.95 (19.7-20.2) | 19.7 (19.5-19.9) | 0.4 (0.3-0.5) | 17.15 (17.1-17.2) | 0 | 0 | 53.55 (53.2-53.9) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 177.45 (177.4-177.5) | 1372.5 (1372-1373) | 1981462 (1980495-1982429) | 16.14 (15.95-16.33) | 0.75 (0.74-0.76) | 33.8 (32.6-35) | 25.7 (25.6-25.8) | 0.4 (0.3-0.5) | 17.1 | 0 | 0 | 58.85 (58.7-59) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.07 | - | 0.1 (0-0.2) | 0.3 | 0.2 | - | - | - | 34.05 (33.5-34.6) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2815 | 840 | 147.4 | 52.5 | 12.9 | 19.3 | 39.5 | 16 | 0 |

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
