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
