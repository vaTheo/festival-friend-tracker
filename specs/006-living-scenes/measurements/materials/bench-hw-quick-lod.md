# Bench hw-quick-lod (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:34:19.932Z, finished 2026-12-11T05:48:39.956Z; load average before 1.99 2.49 2.79, after 1.11 1.42 1.97 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.7 | 35 | 20349 | 7.54 (7.53-7.55) | 1.67 (1.67-1.68) | 14.2 (14.1-14.3) | 16.3 (16.2-16.4) | 0 | 0 | 12.1 (11.9-12.3) |
| swim p4 fps12 | 10.9 | 23 | 26614 | 4.55 (4.47-4.62) | 2.09 (2.05-2.12) | 6.95 (6.6-7.3) | 10.15 (9.9-10.4) | 0 | 0 | 10.25 (10.1-10.4) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 159.85 (159.7-160) | 4076 (4073-4079) | 1927119 (1925618-1928620) | 15.44 (15.36-15.52) | 0.82 (0.82-0.83) | 22.95 (22.2-23.7) | 23.1 (23-23.2) | 0.3 | 17.1 | 0 | 0 | 60.4 | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 173.75 (173.7-173.8) | 4548.5 (4544-4553) | 2349154 (2343994-2354314) | 18.62 (18.31-18.92) | 0.9 (0.89-0.91) | 36.2 (35.3-37.1) | 29.45 (29-29.9) | 0.5 | 17.05 (17-17.1) | 0 | 0 | 38.35 (36.1-40.6) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 | - | 0 | 0.25 (0.2-0.3) | 0.4 (0.3-0.5) | - | - | - | 37.3 | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2932 | 810 | 133.7 | 50.6 | 12.9 | 19.3 | 36.7 | 16 | 0 |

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
