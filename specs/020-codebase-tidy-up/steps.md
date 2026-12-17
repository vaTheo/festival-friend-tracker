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
