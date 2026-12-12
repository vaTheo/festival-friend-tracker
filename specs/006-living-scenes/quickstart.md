# Quickstart: validate the living scenes (feature 006)

Prerequisites: worktree `../festival-friend-tracker-006` on branch `006-living-scenes`,
`npm ci`, Playwright browsers installed (`.agents/skills/e2e-test-execution/SKILL.md`).
Run commands from the worktree root. Use dedicated ports so no other checkout's server is hit
(004 used 5183/4183; use 5186/4186 here).

## 1. Gates (every batch)

```bash
npm run typecheck
npm run test           # unit: domain + per-scene scene-graph tests
npm run e2e            # desktop + phone, WebGL off except scene specs
npm run screenshots    # open every capture of touched states, fix, repeat
```

## 2. Story checks

| Story | Check | Expected |
|---|---|---|
| 1 Cast | seeded festivals with 0, 1, 3, 12, 15 attendees; toggle "Je viens" | `data-characters` = attendees (+1 for 2 s on a leave); empty stage has no `data-stage-active`; `data-walking` in/out |
| 2 Acts | `tests/unit/scenes/<key>.test.ts` for each of the 7 scenes | all green: inside stage, below bar band, determinism, pair faces each other, group timing |
| 3 Click | `tests/e2e/f6-click.spec.ts` | click on `__fftSceneInfo.heads()` point → `data-reaction`, bubble visible, no card opened; click elsewhere → card/day selection as before |
| 4 Ambiance | `tests/e2e/f6-ambiance.spec.ts` with frozen dates before/inside/after | `data-ambiance` matches; switch "Après" updates card and calendar; reload → follows dates; nothing written to storage or sync |
| 5 Scene choice | `tests/e2e/f6-scene-choice.spec.ts` | "Automatique (…)" reflects FR-028; chosen scene kept after reload and in the pushed payload (`page.route`) |
| 6 Rows, phone | `f2-fullpage`, `us1-scroll`, `f6-scenes` phone project | 4 rows at 1280×800, 3 at 375×812, scenes drawn on phone, no horizontal scroll |
| 7 Quality, power | close-up captures at deviceScaleFactor 2; reduced motion; WebGL off | smooth edges; stills under reduced motion; app usable without WebGL |

## 3. Performance

```bash
npm run perf           # SC-004: < 1 s scroll and card open, 50 festivals, 10 people
```

SC-005 (owner's laptop, real graphics card): headed Chromium on the laptop screen with
`--disable-renderer-backgrounding --disable-backgrounding-occluded-windows
--disable-background-timer-throttling`, a page of 16 festivals with attendees, one hovered,
measure main-thread busy % over 10 s, 2 interleaved repeats, against the prototype baseline in
[performance.md](./performance.md) (≈ 11 % of one core). Idle page and reduced motion: 0 frames.
Method details: `spike/bench/README.md` on branch `opt/combined`.

## 4. Owner review

- `npm run screenshots -- --grep @gallery`: 7 scenes × 1, 2, 5, 8 people × before/during/after.
- Show the owner the gallery and a short live session (SC-002, SC-010); real phone check after release.
