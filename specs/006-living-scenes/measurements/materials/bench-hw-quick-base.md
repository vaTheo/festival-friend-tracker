# Bench hw-quick-base (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:12:23.782Z, finished 2026-12-11T05:22:06.766Z; load average before 1.49 2.05 2.49, after 1 3.19 3.24 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.6 (25.5-25.7) | 35 | 25869 | 7.66 (7.45-7.86) | 1.72 (1.67-1.77) | 14.35 (14.3-14.4) | 16.5 (16.1-16.9) | 0 | 0 | 11.25 (11-11.5) |
| swim p4 fps12 | 10.8 | 23 | 29938 | 4.55 (4.52-4.58) | 2.11 (2.11-2.12) | 6.8 (6.6-7) | 9.9 (9.8-10) | 0 | 0 | 10.75 (10.7-10.8) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 160.1 | 4082.5 (4081-4084) | 2525960 (2525330-2526590) | 15.65 (15.35-15.94) | 0.83 (0.82-0.84) | 22.8 (22.2-23.4) | 23.45 (22.9-24) | 0.25 (0.2-0.3) | 17.1 | 0 | 0 | 44.85 (36-53.7) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 174.4 (172.8-176) | 4563.5 (4522-4605) | 2889186.5 (2862912-2915461) | 18.15 (18.1-18.19) | 0.87 (0.87-0.88) | 35.8 (35.4-36.2) | 28.8 (28.7-28.9) | 0.5 | 17.1 | 0 | 0 | 39.8 (39.7-39.9) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.09 (0.08-0.09) | - | 0 | 0.3 | 0.4 (0.3-0.5) | - | - | - | 37.85 (33-42.7) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2914 | 816 | 134.6 | 51 | 12.9 | 19.3 | 36.7 | 16 | 0 |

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
