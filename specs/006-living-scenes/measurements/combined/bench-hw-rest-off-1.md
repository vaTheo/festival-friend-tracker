# Bench hw-rest-off-1 (hw, full)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T10:01:11.619Z, finished 2026-12-11T10:02:12.391Z; load average before 0.21 0.81 3.82, after 0.58 0.8 3.61 (20 cores)
- opt=(none); CPU throttle x1
- window 6 s after 2 s settle; 1 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p4 fps30 | 27 | 24 | 13464 | 4.51 | 0.87 | 8.8 | 9.6 | 0 | 0 | 11.1 |
| camp p4 fps12 | 11.3 | 24 | 13464 | 2.38 | 0.95 | 4 | 5.1 | 0 | 0 | 9.3 |
| camp p8 fps30 | 27 | 35 | 25869 | 4.92 | 1.02 | 8.5 | 9.8 | 0 | 0 | 11.7 |
| camp p8 fps12 | 11.1 | 35 | 25869 | 2.6 | 1.12 | 3.8 | 5.3 | 0 | 0 | 11.7 |

## scroll

| cell | liveStages | cadence.ambientFps | framesPerSec | mainBusyPct | cpu.gpu | cpu.renderer | long.rafFrames | long.p50 | long.p95 | long.over33 | long.over50 | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall40 scroll ambient12 | 35 | 11.79 | 410.2 | 15.16 | 17.8 | 22.9 | 586 | 17 | 17.7 | 0 | 0 | 40 | 24 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 2240 | 595 | 95.2 | 37.2 | 12.9 | 19.3 | 50.1 | 16 | 0 |

## bytes

production build (vite build -c spike/bench/vite.bench.config.ts), minified; gzip = what a server would send

| part | KB raw | KB gzip |
|---|---|---|
| whole wall | 914.2 | 274.6 |
| bench page | 6.7 | 3 |
| engine | 131.7 | 36.4 |
| scenarios | 203.4 | 82.5 |
| other | 2.8 | 0.7 |
| three | 569.5 | 151.9 |

per scenario (KB raw / gzip): camp 27.6/10.5, dance-circle 23.9/9.9, games 34/14.1, living-festival 26.5/11.1, parade 30.8/12.6, spin-jam 31.4/12.5, swim 29.3/11.8
