# Bench hw-quick-instblend (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:22:07.376Z, finished 2026-12-11T05:34:19.278Z; load average before 1 3.19 3.24, after 1.91 2.48 2.79 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.6 (25.5-25.7) | 21 | 25869 | 7.5 (7.35-7.65) | 1.67 (1.64-1.69) | 14.15 (13.9-14.4) | 16.05 (15.9-16.2) | 0 | 0 | 11.8 (11.6-12) |
| swim p4 fps12 | 10.8 | 19 | 29978 | 4.45 (4.39-4.51) | 2.05 | 6.85 (6.6-7.1) | 9.85 (9.6-10.1) | 0 | 0 | 10.4 (9.9-10.9) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 157.7 (157.5-157.9) | 2883 (2880-2886) | 2489699 (2486855-2492543) | 16 (15.97-16.03) | 0.87 (0.86-0.87) | 24.9 (24.7-25.1) | 23.4 | 0.3 | 17.1 | 0 | 0 | 57.85 (56-59.7) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.7 (173.7-175.7) | 3218.5 (3201-3236) | 2896929 (2882993-2910865) | 18.65 (18.43-18.87) | 0.9 (0.88-0.92) | 38 (37.5-38.5) | 29.35 (29.1-29.6) | 0.3 | 17.1 | 0 | 0 | 39.15 (39-39.3) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.08) | - | 0.15 (0-0.3) | 0.2 | 0.25 (0.2-0.3) | - | - | - | 35.3 (33.3-37.3) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2956 | 879 | 139.4 | 55 | 12.9 | 19.3 | 39.7 | 16 | 0 |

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
