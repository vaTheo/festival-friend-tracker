# Bench hw-quick-onecanvas-sharedlights (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:39:25.055Z, finished 2026-12-11T06:02:14.817Z; load average before 1.04 1.98 2.53, after 1.52 2.55 2.51 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.55 (25.4-25.7) | 35 | 25869 | 7.78 (7.71-7.85) | 1.75 (1.72-1.77) | 14.75 (14.4-15.1) | 16.9 (16.7-17.1) | 0 | 0 | 11.4 (10.9-11.9) |
| swim p4 fps12 | 10.8 | 23 | 29938 | 4.43 (4.4-4.45) | 2.03 (2-2.07) | 7.05 (7-7.1) | 9.95 (9.8-10.1) | 0 | 0 | 10.65 (10.6-10.7) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 158.05 (153.7-162.4) | 3996.5 (3887-4106) | 2493518.5 (2425431-2561606) | 14.05 (13.77-14.32) | 0.75 (0.74-0.76) | 22 (16.7-27.3) | 21.7 (20.9-22.5) | 0.3 | 17.2 | 0 | 0 | 40.8 (40.2-41.4) | 1 | 0 |
| wall16 ambient12+hover30 | 14 | 171 (170.3-171.7) | 4441.5 (4430-4453) | 2819101 (2814560-2823642) | 17.85 (17.17-18.53) | 0.88 (0.84-0.93) | 51.6 (47.7-55.5) | 28.55 (27.8-29.3) | 0.35 (0.2-0.5) | 16.95 (16.9-17) | 0 | 0 | 44.85 (44.7-45) | 1 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.04 | - | 0 | 0.1 (0-0.2) | 0.3 | - | - | - | 39.7 | 1 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 1411 | 278 | 136.6 | 17.4 | 12.9 | 20.5 | 42.1 | 1 | 0 |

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
