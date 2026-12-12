# Bench hw-quick-off (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:30:31.758Z, finished 2026-12-11T05:41:23.141Z; load average before 4.17 2.96 2.99, after 0.67 1.54 2.3 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.55 (25.5-25.6) | 35 | 25869 | 7.69 (7.66-7.72) | 1.71 (1.7-1.72) | 14.15 (14.1-14.2) | 16.55 (16.4-16.7) | 0 | 0 | 11.4 (11-11.8) |
| swim p4 fps12 | 10.85 (10.8-10.9) | 23 | 29938 | 4.42 (4.4-4.44) | 1.99 | 6.9 (6.8-7) | 9.7 (9.6-9.8) | 0 | 0 | 10.3 (9.9-10.7) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 159.95 (159.9-160) | 4079 (4078-4080) | 2524076.5 (2523483-2524670) | 15.09 (14.97-15.2) | 0.8 (0.79-0.81) | 24.2 (23.3-25.1) | 22.8 | 0.5 | 17.15 (17.1-17.2) | 0 | 0 | 57.1 (53.7-60.5) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 175 (174-176) | 4578.5 (4554-4603) | 2898711.5 (2884451-2912972) | 18.38 (18.24-18.51) | 0.88 (0.87-0.9) | 36.3 (36.1-36.5) | 29.25 (29.2-29.3) | 0.4 (0.3-0.5) | 17.1 | 0 | 0 | 37.75 (36-39.5) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 | - | 0 | 0.25 (0.2-0.3) | 0.3 | - | - | - | 40.05 (37.3-42.8) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2876 | 801 | 135.7 | 50.1 | 12.9 | 19.3 | 36.5 | 16 | 0 |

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
