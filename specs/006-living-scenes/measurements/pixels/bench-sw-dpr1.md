# Bench sw-dpr1 (sw, quick)

- renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- started 2026-12-11T07:49:18.585Z, finished 2026-12-11T08:17:08.140Z; load average before 6.95 5.7 4.47, after 4.7 4.58 5.55 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 169.35 (168.9-169.8) | 4295 (4294-4296) | 2672069.5 (2665329-2678810) | 44.04 (41.48-46.6) | 0.38 (0.35-0.41) | 655.65 (624.1-687.2) | 14.8 (13.9-15.7) | 0 | 16.7 | 7.5 (3-12) | 3 (1-5) | 36.05 (34.4-37.7) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 185.05 (185-185.1) | 4847 (4843-4851) | 3086979.5 (3085900-3088059) | 53.22 (52.23-54.21) | 0.38 (0.36-0.41) | 777.3 (765.2-789.4) | 16.75 (15.9-17.6) | 0 | 16.7 | 5 | 1.5 (1-2) | 44.7 (44.6-44.8) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.03 (0.02-0.03) | - | 0.1 (0-0.2) | 0 | 0.2 | - | - | - | 42.3 (42.2-42.4) | 16 | 0 |
