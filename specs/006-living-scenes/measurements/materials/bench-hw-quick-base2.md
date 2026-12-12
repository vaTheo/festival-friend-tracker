# Bench hw-quick-base2 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T08:13:04.200Z, finished 2026-12-11T08:29:33.781Z; load average before 0.98 6.31 6.36, after 2.61 4.11 4.43 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 27.25 (27.1-27.4) | 35 | 25869 | 3.92 (3.65-4.18) | 0.78 (0.73-0.83) | 7.3 (6.8-7.8) | 8.2 (7.8-8.6) | 0 | 0 | 11.75 (11.4-12.1) |
| swim p4 fps12 | 11.3 | 23 | 29938 | 2.17 (1.74-2.61) | 0.89 (0.72-1.05) | 3.7 (3.2-4.2) | 4.8 (4.3-5.3) | 0 | 0 | 11.3 |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 149.95 (148.7-151.2) | 3807 (3792-3822) | 2366487.5 (2348578-2384397) | 6.42 (5.52-7.32) | 0.36 (0.3-0.42) | 10.35 (9.3-11.4) | 12.3 (11-13.6) | 0.1 (0-0.2) | 17.3 | 0 | 0 | 46.5 (37.6-55.4) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 106.8 (48.8-164.8) | 2807.5 (1293-4322) | 1789919 (819626-2760212) | 16.35 (6.16-26.53) | 1.78 (0.31-3.25) | 21.55 (11.6-31.5) | 20.5 (12-29) | 3.5 (0-7) | 17 | 0 | 0 | 63.95 (55.4-72.5) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.03 (0.02-0.03) | - | 0 | 0 | 0.1 (0-0.2) | - | - | - | 35.4 (32.3-38.5) | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 1474 | 418 | 104.3 | 26.1 | 12.9 | 19.3 | 39.9 | 16 | 0 |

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
