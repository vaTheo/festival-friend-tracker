# Bench hw-quick-off (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:15:25.676Z, finished 2026-12-11T05:28:42.002Z; load average before 6.05 3.47 2.92, after 3.13 2.77 2.96 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 26.9 | 35 | 25869 | 4.89 (4.84-4.94) | 1 (0.99-1.01) | 12.45 (12.3-12.6) | 10.2 (10.1-10.3) | 0 | 0 | 11.75 (11.3-12.2) |
| swim p4 fps12 | 11 (10.9-11.1) | 23 | 29938 | 3.45 (2.7-4.2) | 1.53 (1.17-1.89) | 5.7 (4.6-6.8) | 7.6 (5.6-9.6) | 0 | 0 | 10.3 (9.9-10.7) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 153 (150.6-155.4) | 3891 (3818-3964) | 2413904.5 (2375292-2452517) | 12.61 (11.75-13.46) | 0.7 (0.66-0.73) | 20.45 (18.7-22.2) | 18.45 (17.2-19.7) | 0.25 (0.2-0.3) | 17.45 (17.4-17.5) | 0 | 0 | 46.25 (35.6-56.9) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 176.5 (175.7-177.3) | 4613 (4595-4631) | 2917620 (2907123-2928117) | 17.39 (16.5-18.28) | 0.83 (0.78-0.87) | 37.35 (37.1-37.6) | 27.4 (25.7-29.1) | 0.35 (0.2-0.5) | 17.1 | 0 | 0 | 38.35 (36.1-40.6) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.07 (0.05-0.08) | - | 0 | 0.25 (0.2-0.3) | 0.35 (0.2-0.5) | - | - | - | 40.05 (37.3-42.8) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 3083 | 826 | 134.4 | 51.6 | 12.9 | 19.3 | 38.4 | 16 | 0 |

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
