# Bench sw-base (sw, quick)

- renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- started 2026-12-11T07:31:01.555Z, finished 2026-12-11T07:49:18.032Z; load average before 1.62 2 2.57, after 6.95 5.7 4.47 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 120.15 (119.7-120.6) | 3111 (3094-3128) | 1897117 (1889122-1905112) | 99.96 | 0.93 (0.91-0.96) | 1292.3 (1292-1292.6) | 27.7 (27.3-28.1) | 0.1 (0-0.2) | 116.7 | 56 | 56 | 37 (36.6-37.4) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 120.4 (120-120.8) | 3113 (3102-3124) | 1900575.5 (1893821-1907330) | 99.96 | 0.92 | 1291.65 (1288.3-1295) | 26.45 (25-27.9) | 0.2 | 116.7 | 56 | 56 | 38.6 (35.5-41.7) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.06 (0.05-0.06) | - | 0.1 (0-0.2) | 0.1 (0-0.2) | 0.2 | - | - | - | 38.15 (38.1-38.2) | 16 | 0 |
