# Bench hw-quick-ramp (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:48:40.597Z, finished 2026-12-11T06:08:30.601Z; load average before 1.58 1.51 1.99, after 0.8 1.46 2.03 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.7 | 35 | 25869 | 7.77 (7.68-7.85) | 1.73 (1.72-1.75) | 14.1 (13.9-14.3) | 16.55 (16.4-16.7) | 0 | 0 | 9.85 (9.8-9.9) |
| swim p4 fps12 | 10.9 | 23 | 29938 | 4.63 (4.61-4.64) | 2.1 (2.09-2.11) | 6.95 (6.8-7.1) | 9.9 | 0 | 0 | 11.05 (11-11.1) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 157.6 (155.1-160.1) | 4019 (3956-4082) | 2486682 (2447564-2525800) | 14.8 (14.46-15.13) | 0.8 (0.79-0.8) | 25.15 (24.5-25.8) | 22.45 (21.9-23) | 0.4 (0.3-0.5) | 17.1 | 0 | 0 | 44.05 (43-45.1) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 175.5 | 4586.5 (4586-4587) | 2901238 (2900573-2901903) | 17.73 (17.48-17.98) | 0.85 (0.84-0.87) | 36.75 (36.3-37.2) | 28.2 (27.8-28.6) | 0.3 | 17.1 | 0 | 0 | 50.55 (50.4-50.7) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.07 | - | 0 | 0.2 | 0.25 (0.2-0.3) | - | - | - | 42 (41.7-42.3) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2960 | 855 | 120.6 | 53.4 | 12.9 | 19.3 | 45.6 | 16 | 0 |

## bytes

production build (vite build -c spike/bench/vite.bench.config.ts), minified; gzip = what a server would send

| part | KB raw | KB gzip |
|---|---|---|
| whole wall | 869.1 | 260.8 |
| bench page | 3.9 | 1.9 |
| engine | 104.8 | 29 |
| scenarios | 203.4 | 82.6 |
| other | 2.8 | 0.7 |
| three | 554.1 | 146.5 |

per scenario (KB raw / gzip): camp 27.6/10.6, dance-circle 23.9/9.9, games 34/14, living-festival 26.5/11.2, parade 30.8/12.6, spin-jam 31.4/12.5, swim 29.3/11.8
