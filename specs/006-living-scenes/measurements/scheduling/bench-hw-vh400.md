# Bench hw-vh400 (hw, quick)

- renderer: ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL 4.6)
- started 2026-12-11T05:58:02.173Z, finished 2026-12-11T06:22:56.970Z; load average before 2.4 3.28 2.64, after 3.21 3.3 2.54 (20 cores)
- opt=(none); CPU throttle x1
- window 6 s after 2 s settle; 2 reps interleaved; cells show mean (min-max over reps)

## wall

| cell | cadence.ambientFps | cadence.jitterMs | cadence.offPct | cadence.worstGapMs | cadence.hoverFps | long.p95 | long.max | sched.maxFrameMs | sched.ambient | liveStages | framesPerSec | callsPerSec | trianglesPerSec | mainBusyPct | jsMsPerFrame | cpu.gpu | cpu.renderer | cpu.browser | long.p50 | long.over33 | long.over50 | heapMB | contexts | contextsLost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wall off12 | 11.46 (11.4-11.51) | 7.2 (7-7.4) | 0 | 109 | - | 17.9 | 18.1 (18-18.2) | - | - | 14 | 160.95 (159.9-162) | 4099.5 (4067-4132) | 2539726 (2523004-2556448) | 16.11 (15.66-16.56) | 0.85 (0.83-0.86) | 24.9 (24-25.8) | 23.85 (23.2-24.5) | 0.3 | 17.15 (17.1-17.2) | 0 | 0 | 47.65 (36.8-58.5) | 16 | 0 |
| wall rrnap12 | 12 (11.98-12.02) | 8.75 (8.6-8.9) | 0.7 (0-1.4) | 109 (107-111) | - | 17.8 | 18 | 22.8 (21.4-24.2) | 12 | 14 | 168.05 (167.6-168.5) | 4268 (4263-4273) | 2653000.5 (2647633-2658368) | 20.11 (19.96-20.26) | 1.01 | 52.5 (51.6-53.4) | 31.85 (31.8-31.9) | 0.5 (0.3-0.7) | 16.9 | 0 | 0 | 43.25 (41.1-45.4) | 16 | 0 |
| wall offscreen12 | 12 (11.99-12) | 6.4 (6-6.8) | 0 | 106 (105-107) | - | 17.8 | 18 | 15.2 (12.3-18.1) | 12 | 8 | 95.5 (95.4-95.6) | 2614.5 (2612-2617) | 1727251 (1725546-1728956) | 12.92 (12.6-13.23) | 1.08 (1.06-1.1) | 44.3 (43.1-45.5) | 21.8 (21.3-22.3) | 0.4 (0.3-0.5) | 17.1 (17-17.2) | 0 | 0 | 51 (49.2-52.8) | 16 | 0 |
