# Bench hw-quick-batch-inkmerge (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T06:28:21.134Z, finished 2026-12-11T06:45:11.182Z; load average before 1.6 2.37 2.35, after 1.19 2.34 2.59 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 25.95 (25.5-26.4) | 23 | 16173 | 6.91 (6.09-7.73) | 1.51 (1.3-1.72) | 12.6 (11.3-13.9) | 14.9 (13.1-16.7) | 0 | 0 | 10.55 (9.6-11.5) |
| swim p4 fps12 | 10.8 | 14 | 29554 | 4.48 (4.47-4.49) | 2.12 | 6.7 (6.6-6.8) | 10.3 | 0 | 0 | 10.5 (10.2-10.8) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 156.45 (155.5-157.4) | 2570 (2554-2586) | 2181543 (2168168-2194918) | 14.64 (14.28-15) | 0.79 (0.77-0.8) | 24.15 (23.5-24.8) | 22.25 (21.7-22.8) | 0.4 (0.3-0.5) | 17.15 (17.1-17.2) | 0 | 0 | 54.7 (53.2-56.2) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 175.35 (175.1-175.6) | 2954 (2949-2959) | 2474389 (2470453-2478325) | 17.8 (17.55-18.05) | 0.85 (0.84-0.87) | 38.05 (36.9-39.2) | 28.25 (28-28.5) | 0.3 | 17.1 | 0 | 0 | 35.55 (35.3-35.8) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.08 (0.07-0.08) | - | 0.2 | 0.2 | 0.25 (0.2-0.3) | - | - | - | 42.8 (33.1-52.5) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2976 | 814 | 138.4 | 50.8 | 12.9 | 19.3 | 32.4 | 16 | 0 |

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
