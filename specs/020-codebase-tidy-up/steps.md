# Steps: Whole-codebase tidy-up

One record per step (task), in task order. Classes, required evidence and pass rules: [contracts/verification.md](./contracts/verification.md).

## Record format

```markdown
### T0NN — <title>  (class U)
**Searched**: <patterns used> → <n> source files, <n> tests, <n> documents (list or link)
**Changed**: <what, in one or two lines>
**Kept as is**: <copies not merged, nested functions not hoisted, with the reason>
**Evidence**: quick ✔ · build + bundle ✔ (size +0.0 %) · captures 0/123 differ · poses equal · …
**Removed tests**: none | <test> duplicates <test>
```

## Records

### T001 — Working records and baseline folder  (class T)
**Searched**: `steps.md`, `exceptions.md`, `baseline/`, `.tidy-baseline` in the repository → none existed
**Changed**: created `steps.md` (this file), `exceptions.md` (the two empty tables of data-model.md), `baseline/` (kept by `.gitkeep`); `.tidy-baseline/` added to `.gitignore`
**Kept as is**: nothing
**Evidence**: no source or test touched; `git check-ignore .tidy-baseline/run-1` ✔
**Removed tests**: none

### T002 — Capture comparison script  (class T)
**Searched**: `pixelmatch`, `pngjs`, `toHaveScreenshot`, `compare` under `scripts/` and `tests/` → no comparison tool; decode method in `tests/support/pixels.ts`; capture names in `tests/e2e/screenshots.spec.ts` (`shotPath`)
**Changed**: new `scripts/compare-captures.mjs`: `save <dir>`, `classify <run1> <run2>`, `check <dir> [--baseline] [--images]`; hash first, differing files decoded in one headless Chromium; report in `test-results/compare-report.{json,md}`; exit 1 on a capture over allowance, missing, extra or without its reference image; no new dependency
**Kept as is**: `tests/support/pixels.ts` (typed for Playwright tests, a 12-step threshold; the script needs its own copy of the decode, with a 1-step threshold and no colour conversion)
**Evidence**: `npm run typecheck` ✔; behaviour proved in T003
**Fix (review round 1)**: a size change fails `check` whatever the allowance; `classify` names it on stderr (`cause: "size differs: AxB vs CxD"`), says the manifest is incomplete and exits 1; a flag without a value is a usage error. Proved on the T003 fixture (size-mismatch pair, allowance 1e9/255 still fails)
**Removed tests**: none

### T003 — Prove the comparison script  (class T)
**Searched**: a capture set: 4 real captures of `test-results/screenshots/` (desktop, phone, desktop-1920, one gallery stage), copied twice (`run-1`, `run-2`) into a scratch folder
**Changed**: nothing in the repository; the one-pixel change was planted by decoding a capture in a browser canvas, changing the red channel of pixel (640, 400) by 128, and re-encoding it to PNG
**Kept as is**: nothing
**Evidence**:
- two copies of one set → zero differences:
  `classify run-1 run-2` → `4 captures: 4 stable, 0 noisy, 0 in one run only` (exit 0);
  `check run-2` → `4 captures, 0 differ, 0 failed, 0 missing, 0 extra` (exit 0)
- planted one-pixel change → reported with its position:
  `check fresh` → `4 captures, 2 differ, 1 failed, 0 missing, 0 extra` (exit 1); report row
  `| 01-empty-calendar-desktop.png | stable | over allowance | 1 | 128 | 0 / 0 | 1×1 at (640, 400) |`;
  the second differing file, re-encoded with no pixel change, is `within allowance` (0 pixels, delta 0)
- a change of 1 on one channel of a stable capture fails (`over allowance`, 0 pixels, max delta 1); a missing and an extra capture → `3 captures, 0 differ, 0 failed, 1 missing, 1 extra` (exit 1); `classify` names files present in one run only and exits 1
**Removed tests**: none

### T004 — Pose record  (class T)
**Searched**: `tests/unit/scenes/*-harness.ts` (four harnesses, each builds one scenario's `build` only, `during` only), `createLivingStage` (builds any scenario, all three ambiances through `ambianceStage`, clicks and cast changes, no renderer; already used by `swim.test.ts`), `SCENARIOS` in `scene-engine.ts` (seven scenes + `portrait`), `Character` in `engine/scenario.ts` and `chibi` in `engine/characters.ts` (limb groups `body`, `head`, `armL`, `armR`, `legL`, `legR`), `vite.config.ts` test include (`tests/unit/**/*.test.{ts,tsx}`)
**Changed**: new `tests/unit/scenes/pose-record.ts` (one Vitest test, outside the `*.test.ts` pattern), `vitest.poses.config.ts`, `scripts/poses.mjs` (Vitest refuses unknown flags: `--write` becomes `POSES_WRITE=1`), npm script `poses`, `tsconfig.node.json` include; the seven scenes on a living stage (510 px, seed `fest-1`) × casts 1, 2, 5, 8 × before/during/after × t = 1, 6, 12.6, 14, 21.5, 40.8, 42.5, 47 (click on `p0` at 12, the (n+1)th person joins at 20 and leaves at 40): per character (leavers as `leaver-<k>`) root world position, local Euler (YXZ) and scale, visibility, and position/Euler/scale of the six limb groups; per sample mesh / instanced-mesh counts, drawn triangles and an fnv1a digest of the whole live graph; rounded to 1e-4, -0 as 0, sorted keys, one line per array (672 samples, about 1.0 MB). Inventory line in `tests/AGENTS.md`, command section in `book/src/specs/dev-guide/003-testing.md`
**Kept as is**: the four scene harnesses (one scenario and `during` only; the living stage covers all scenes and ambiances with less code); `portrait` not recorded (the people-screen preview, not one of the seven stages); one stage width (510 px) and the instancing draw path (no `multiDraw`)
**Evidence**: `npm run quick` ✔ (full run: package.json changed; 393 e2e passed) · `npm run poses -- --write` then `npm run poses` → `poses: equal`; `npx vitest list --filesOnly` (the `npm run test` set, 104 files) does not contain `pose-record.ts`; every (scene, cast, ambiance) has a leaver at t = 40.8 and n + 1 characters at t = 21.5; with the click removed every (scene, cast, ambiance) differs from t = 12.6 on (84/84); proof of exactness in T005
**Removed tests**: none

### T005 — Prove the pose record  (class T)
**Searched**: the easings of `src/domain/motion.ts` (`smoothstep`, used by `easeInOut` and the scenes' walks, settles and reactions)
**Changed**: `baseline/poses.json` written on this branch's unchanged scene code (`8967427` + T004, no `src/` change since `main`) and committed, so T007 has nothing left to write; the planted change was never committed
**Kept as is**: nothing
**Evidence**:
- two writes identical: `npm run poses -- --write` twice → sha256 `f8551d0f502f11191ec75d64ef912e7b8398c2148f45f9b68a2ff7bf529b380d` both times (1 030 701 bytes, 672 samples); then `npm run poses` → `poses: equal`
- planted change `u * u * (3 - 2 * u)` → `u * u * (3.001 - 2.001 * u)` in `smoothstep` (same ends 0 and 1, at most 1.5e-4 inside): `npm run poses` exits 1, `poses: 1496 values differ`, first lines `camp/1/after/t=1.graph: "63b5b70f" -> "da052f0e"`, `camp/1/before/t=14.p0.armL.3: 0.0853 -> 0.0852`, `camp/1/before/t=14.p0.root.3: -0.3241 -> -0.3239`
- `git checkout -- src/domain/motion.ts` → `npm run poses` → `poses: equal`; `git status` clean under `src/`
**Removed tests**: none
