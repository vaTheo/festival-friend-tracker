# Bench hw-quick-off2 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T07:04:29.244Z, finished 2026-12-11T07:29:13.009Z; load average before 1.65 3.43 3.25, after 1.1 2.11 2.67 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 26.1 (25.7-26.5) | 35 | 25869 | 6.4 (5.45-7.35) | 1.38 (1.14-1.62) | 13.35 (12.9-13.8) | 13.75 (11.9-15.6) | 0 | 0 | 11.75 (11.3-12.2) |
| swim p4 fps12 | 10.8 | 23 | 29938 | 4.45 (4.36-4.53) | 2.06 (2.03-2.09) | 6.9 (6.8-7) | 9.7 (9.6-9.8) | 0 | 0 | 10.15 (9.5-10.8) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 161.1 (160.1-162.1) | 4108.5 (4083-4134) | 2541982 (2526205-2557759) | 16.17 (15.66-16.68) | 0.85 (0.82-0.88) | 24.3 (23.9-24.7) | 23.95 (23.4-24.5) | 0.25 (0.2-0.3) | 17.15 (17.1-17.2) | 0 | 0 | 36.2 (35.6-36.8) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 175 (174.1-175.9) | 4582 (4560-4604) | 2901945.5 (2888671-2915220) | 18.11 (17.99-18.24) | 0.87 (0.85-0.88) | 38.25 (37.5-39) | 29.05 (28.8-29.3) | 0.3 | 17 | 0 | 0 | 37.95 (35.7-40.2) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 | - | 0.1 (0-0.2) | 0.1 (0-0.2) | 0.3 | - | - | - | 42.4 (31.7-53.1) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3031 | 866 | 142.8 | 54.1 | 12.9 | 19.3 | 42.3 | 16 | 0 |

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
