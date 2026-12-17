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
**Removed tests**: none
