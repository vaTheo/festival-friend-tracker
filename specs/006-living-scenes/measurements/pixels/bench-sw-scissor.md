# Bench sw-scissor (sw, quick)

- renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- started 2026-12-11T08:17:08.358Z, finished 2026-12-11T08:37:18.427Z; load average before 4.7 4.58 5.55, after 4.56 3.62 3.93 (20 cores)
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall16 ambient12 | 14 | 166.8 (166.5-167.1) | 4230 (4210-4250) | 2631657.5 (2626627-2636688) | 51.88 (47.21-56.54) | 0.51 (0.44-0.58) | 741.3 (699.6-783) | 19 (17.1-20.9) | 0 | 16.7 | 21 (16-26) | 4 (2-6) | 40.05 (33.8-46.3) | 16 | 0 |
| wall16 ambient12+hover30 | 14 | 181.7 (181.4-182) | 4817 (4793-4841) | 3018717.5 (3014412-3023023) | 58.5 (57.49-59.51) | 0.48 (0.46-0.5) | 837.25 (818-856.5) | 20.95 (20.4-21.5) | 0.15 (0-0.3) | 16.7 | 11 (7-15) | 3 (1-5) | 42.55 (36.1-49) | 16 | 0 |
| wall16 idle | 0 | 0 | 0 | 0 | 0.04 (0.02-0.06) | - | 0 | 0.2 | 0 | - | - | - | 34.7 (31-38.4) | 16 | 0 |
