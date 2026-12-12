# Bench sw-quick (sw, quick)

- renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- started 2026-12-11T04:17:56.074Z, finished 2026-12-11T04:21:01.729Z; load average before 0.85 1.25 2.92, after 5.29 3.19 3.37 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## single

| cell | framesPerSec | callsPerFrame | trianglesPerFrame | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | long.over33 | long.over50 | heapMB |
|---|---|---|---|---|---|---|---|---|---|---|
| camp p8 fps30 | 30 (29.9-30.1) | 35 | 25869 | 42.14 (42.11-42.17) | 1.69 (1.69-1.7) | 462.7 (462.1-463.3) | 21.95 (21.7-22.2) | 0 | 0 | 10.6 (9.1-12.1) |
| swim p4 fps12 | 12.1 | 23 | 29938 | 19.37 (19.03-19.7) | 2.11 (2.1-2.12) | 153.8 (151.6-156) | 12.6 | 0 | 0 | 11.25 (11.2-11.3) |

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 121.65 (121.4-121.9) | 3149.5 (3138-3161) | 1920445 (1916057-1924833) | 99.96 | 0.92 (0.92-0.93) | 1298.1 (1297.1-1299.1) | 25.65 (25.5-25.8) | 0.1 (0-0.2) | 116.7 | 56.5 (56-57) | 56.5 (56-57) | 42.65 (42.5-42.8) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 120.4 (118.3-122.5) | 3113.5 (3059-3168) | 1901179.5 (1867821-1934538) | 99.96 | 0.9 (0.9-0.91) | 1291.8 (1281.8-1301.8) | 25.05 (24.8-25.3) | 0.1 (0-0.2) | 116.65 (116.6-116.7) | 56 (55-57) | 56 (55-57) | 36.45 (34.8-38.1) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.06 (0.05-0.06) | - | 0.1 (0-0.2) | 0.2 | 0.1 (0-0.2) | - | - | - | 38.3 | 16 | 0 |

## startup

| cell | firstDrawMs | stillMsSum | stillMsMax | stillMsMean | stillTexturesMB | drawingBuffersMB | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|
| wall16 startup ambient12 | 12628 | 1150 | 122.7 | 71.9 | 12.9 | 19.3 | 43.4 | 16 | 0 |

## bytes

production build (vite build -c spike/bench/vite.bench.config.ts), minified; gzip = what a server would send

| part | KB raw | KB gzip |
|---|---|---|
| whole wall | 864 | 259.1 |
| bench page | 3.8 | 1.9 |
| engine | 100 | 27.7 |
| scenarios | 203.4 | 82.6 |
| other | 2.8 | 0.7 |
| three | 554 | 146.2 |

per scenario (KB raw / gzip): camp 27.6/10.6, dance-circle 23.9/9.9, games 34/14, living-festival 26.5/11.2, parade 30.8/12.6, spin-jam 31.4/12.5, swim 29.3/11.8
