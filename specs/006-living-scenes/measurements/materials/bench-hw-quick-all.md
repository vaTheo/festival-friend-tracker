# Bench hw-quick-all (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:42:24.898Z, finished 2026-12-11T08:13:03.975Z; load average before 1.94 4.03 3.81, after 0.98 6.31 6.36 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 27.5 (27.4-27.6) | 21 | 20349 | 3.51 (3.09-3.94) | 0.61 (0.6-0.63) | 6.05 (6-6.1) | 7.1 (6.6-7.6) | 0 | 0 | 11.5 (10.1-12.9) |
| swim p4 fps12 | 11.3 | 19 | 26642 | 1.65 (1.23-2.06) | 0.61 (0.53-0.68) | 2.95 (2.7-3.2) | 4.2 (3.7-4.7) | 0 | 0 | 10.7 (9.5-11.9) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 150.05 (149-151.1) | 2743.5 (2724-2763) | 1809824 (1796356-1823292) | 6.85 (6.21-7.49) | 0.36 (0.34-0.38) | 14.7 (11.6-17.8) | 12.4 (11-13.8) | 2.85 (0.2-5.5) | 17.1 | 0 | 0 | 40.45 (36-44.9) | 16 | 0 |
| wall16 ambient12+hover30 | 14.5 (14-15) | 165.4 (163.8-167) | 3056 (3028-3084) | 2267177.5 (2255229-2279126) | 7.86 (7.18-8.54) | 0.37 (0.37-0.38) | 13.9 (13.5-14.3) | 13.7 (12.8-14.6) | 1.25 (0.2-2.3) | 16.9 | 0 | 0 | 48 (45.8-50.2) | 16 | 0 |
| wall16 idle | 7 (2-12) | 17.7 (5.2-30.2) | 310.5 (93-528) | 230950.5 (63971-397930) | 2.07 (0.56-3.57) | 0.54 (0.52-0.57) | 3.8 (1.3-6.3) | 4.65 (1.3-8) | 1.5 (0.5-2.5) | - | - | - | 43.35 (41.6-45.1) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 1152 | 146 | 30.3 | 9.1 | 12.9 | 19.3 | 35.9 | 16 | 0 |

## bytes

production build (vite build -c spike/bench/vite.bench.config.ts), minified; gzip = what a server would send

| part | KB raw | KB gzip |
|---|---|---|
| whole wall | 870.8 | 261.4 |
| bench page | 4.1 | 2 |
| engine | 106.7 | 29.5 |
| scenarios | 203.4 | 82.6 |
| other | 2.8 | 0.7 |
| three | 553.8 | 146.6 |

per scenario (KB raw / gzip): camp 27.6/10.6, dance-circle 23.9/9.9, games 34/14, living-festival 26.5/11.2, parade 30.8/12.6, spin-jam 31.4/12.5, swim 29.3/11.8
