# Implementation Plan: Whole-codebase tidy-up

**Branch**: `020-codebase-tidy-up` (planning) and one `020-wN-<name>` branch per wave | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/020-codebase-tidy-up/spec.md`

## Summary

Rearrange and document the whole project without changing what the app shows or stores. The work runs in eleven waves, each its own pull request. Wave 0 records a baseline on `main` (screen captures, a scene gallery, an exact record of every character's pose, sizes, performance numbers, test counts) and builds the two missing tools: a capture comparison script and the pose record. Every later step follows search, modify, verify, and is merged only when its comparison with the baseline passes ([contracts/verification.md](./contracts/verification.md)). The target layout is fixed in [contracts/layout.md](./contracts/layout.md) and kept by a new guard test.

## Technical Context

**Language/Version**: TypeScript 5 (strict), React 19, Vite; Node scripts in `.mjs`

**Primary Dependencies**: unchanged (FullCalendar 7, three, zod, react-hook-form, Tailwind, shadcn/ui). No dependency added; `temporal-polyfill` removed if confirmed unused (research R8)

**Storage**: `localStorage` documents `fft:data` (version 4), `fft:me`, `fft:sync`: format and behaviour unchanged

**Testing**: Vitest (unit), Playwright (e2e, desktop and phone, tags `@screenshots @gallery @scenes @perf @bench @pwa`), SQL tests on a throwaway container. New: `scripts/compare-captures.mjs`, `npm run poses`, `tests/unit/layout-rules.test.ts`

**Target Platform**: static web app, installable, offline; Chromium with software GL in tests

**Project Type**: single-page web application with a SQL-defined backend

**Performance Goals**: no regression: sizes within 1 %, `@perf` medians within 5 % and inside the existing budgets, `@bench` draw and triangle counts equal (research R4)

**Constraints**: no visible change; stored format untouched; scene resolution never lowered; lazy boundary of `check-bundle.mjs` kept; no test removed except proven duplicates or tests of removed dead code; generated `src/components/ui/` untouched

**Scale/Scope**: about 165 source files (29.6k lines), 110 scene files, about 2100 unit tests, about 600 e2e tests, 31 book pages, 12 skills. Inventory of findings: [research.md](./research.md) Part 2

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Note |
|---|---|---|
| I. Static frontend, browser storage, one sync endpoint | PASS | no format change, no new call; the storage split keeps one module naming `localStorage`; W3 runs `npm run pwa` |
| II. French UI, English code | PASS | no label changes; new guides follow the existing language of each document; the language policy is written into the root guide (FR-035) |
| III. Tests first | PASS | no new behaviour. Each new guard rule (R10) is written first and seen red on the current tree, then turns green in the step that fixes it. The pose record and capture comparison are validated on unchanged `main` before use |
| IV. Screenshot review | PASS, strengthened | every step touching a screen or scene compares all captures at 1280×800, 1920×1080 and 375×812 with the baseline; captures that differ are opened |
| V. Golden Hour design | PASS | no colour, token or motion change; the colour guard is widened to `src/lib/` and `src/components/` because modules move there |
| VI. Spec as authority | PASS | this spec drives the work; merged features' specs are history and are not rewritten, except the 001 storage contract and data model, which `AGENTS.md` names as current sources of truth and which are corrected to version 4 (FR-029) |
| Engineering constraints | PASS | "domain and storage free of React" becomes true for storage (today `store.ts` imports React for the hook) |
| Delivery workflow | PASS | tasks committed with their id; `npm run quick` per commit; full gates per wave pull request; `test:sql` at W10 although `supabase/` is touched only by documentation |

Re-check after design: no violation introduced. No amendment needed: FR-036 reconciles other documents **to** the constitution's wording (three capture sizes, the full gate list).

## Project Structure

### Documentation (this feature)

```text
specs/020-codebase-tidy-up/
├── spec.md
├── plan.md
├── research.md            # decisions R1–R12 and the audit inventory
├── data-model.md          # baseline, step, exception list, wave, audit
├── quickstart.md          # validation commands and the cold-agent key
├── contracts/
│   ├── layout.md          # target tree and the ten layout rules
│   └── verification.md    # evidence per class of step, pass rules, step record format
├── checklists/requirements.md
├── baseline/              # W0: captures.json, poses.json, numbers.json, tests.json
├── steps.md               # one record per step (created in W0)
├── exceptions.md          # files kept over 400 lines, test-only code kept
└── tasks.md               # /speckit-tasks
```

### Source Code (repository root)

Target tree and rules: [contracts/layout.md](./contracts/layout.md). Changes by area:

```text
scripts/compare-captures.mjs            NEW (W0)
tests/unit/scenes/pose-record.*         NEW (W0), run by `npm run poses`
tests/unit/layout-rules.test.ts         NEW (W0 red, green by W7)
tests/e2e/helpers.ts, tests/support/    shared helpers gathered (W1)
src/domain/edits.ts                     NEW from store.ts (W3)
src/storage/{keys,read,store}.ts        store.ts split (W3)
src/features/shell/use-app-data.ts      hook moved out of storage (W3)
src/lib/{grid-dom,page-ready}.ts        moved (W4)
src/components/Mandala.tsx              moved (W4)
src/features/scenes/overlay/            NEW folder for the React side (W4)
src/features/scenes/engine/             duplicates removed (W5), long files split (W6)
book/src/specs/…                        refreshed (W8); test inventory moved in (W9)
AGENTS.md, tests/AGENTS.md              corrected, slimmed (W9)
src/features/scenes/AGENTS.md           NEW scoped guide (W9)
supabase/AGENTS.md                      NEW scoped guide (W9)
.agents/skills/…                        procedures added (W9)
```

**Structure Decision**: keep the existing single-project layout and its six feature folders. Cut `store.ts` by job, move four small modules to break the four loops, and give scenes an `overlay/` folder beside the unchanged `engine/` and `scenarios/` (research R5). Scoped agent guides are the second exception, after `SCENE.md`, to "documentation lives in the book": the root guide's wording is updated to say so.

## Waves

Each wave: branch from fresh `main`, steps in order, one commit per task, wave gate, pull request, CI green, merge. Classes (D, T, S, U, G) and their evidence are defined in the verification contract.

### W0 — Baseline and tools (class T)

1. Create `steps.md`, `exceptions.md`, `baseline/`; add `.tidy-baseline/` to `.gitignore`.
2. `scripts/compare-captures.mjs` with `save`, `classify`, `check` (R2). Prove it: it reports zero on two copies of one run, and reports a planted one-pixel change.
3. Pose record over the seven scenes (R3) and `npm run poses`. Prove it: two writes are identical; a planted 1e-3 change in one easing is caught.
4. Record the baseline: two capture runs classified, poses, sizes, `perf`, `bench`, test counts.
5. `layout-rules.test.ts`: each rule of the layout contract written and seen failing on today's tree, then marked as expected-to-fail with the wave that will fix it; the mark is removed in that wave.
6. Remove the stale `.claude/worktrees/` clone (git-ignored; confirm it holds no unmerged work first).

**Gate**: tools proved; baseline committed; no `src/` change.

### W1 — Tests tidy (class T; `src/` frozen)

1. e2e shared helpers: `dialog`, `openCard`, `picker`, `openPeople`, `peopleSheet`, `boxOf`, `openApp`, `overlay`, `dotTitles`, `cardStage`, and the pairs listed in research C; sync helpers (`groupServer`, `twoDevices`, `festivalId`, `personId`) into test support. A local helper is merged only when its body is the same; variants stay local and are noted.
2. Backlog item 17: the 12 first-bar waits become `calendarReady(page)`; `f3-card.spec.ts:141` is checked separately (it follows a scroll).
3. Unit: one `festival()` builder, one colour-distance helper.
4. The 25 `as unknown as` casts: typed or justified.
5. Unused test-support exports removed.

**Gate**: `typecheck`, `test`, full `e2e` on both projects, `scenes`; test titles and counts equal to `baseline/tests.json`.

### W2 — Dead code (class S, G for the scene accents)

Per research R8: remove the confirmed dead symbols with their tests; drop `export` on own-file symbols; decide `temporal-polyfill`. Each removal first searched across `src/`, `tests/`, `scripts/`, the book and the `SCENE.md` idea lists.

### W3 — Storage split (class U, plus `npm run pwa`)

1. Guard rule "storage is React-free" goes live (red).
2. Move the pure edits to `src/domain/edits.ts` (their unit tests move with them, contents unchanged).
3. Cut `keys.ts` and `read.ts` out of `store.ts`; the write order (`fft:sync` first in `update`, `fft:data` first in `applySync`), the rollback and the single cross-tab listener stay as they are, in `store.ts`.
4. Move `useAppData` to `features/shell/use-app-data.ts`.
5. The sync engine declares its store port; the type import from storage goes.
6. Update `quick-select.mjs` rules, the storage architecture page and the root guide in the same wave.

**Risk**: initialisation order and the default store. **Check**: the store unit tests for every stored version pass with only import paths edited; e2e cross-tab, offline and sync specs; entry chunk content unchanged.

### W4 — Loops and scene separation (class G)

1. Guard rules "feature direction" and "engine is React-free and imports no overlay" go live (red).
2. Move `grid-dom.ts` and `page-ready.ts` to `src/lib/`, `MandalaWeb` to `src/components/`; widen the colour guard.
3. Create `scenes/overlay/`; move the React side there; move `card-engine.ts` in from festival; move `governor.ts` into `engine/`; move the `SceneStage` type to the engine side.
4. Update importers, `vi.mock` paths, quick-run rules, the e2e-links guard, the architecture pages (010, 050) and the seven `SCENE.md` where they name a moved file.

**Risk**: a singleton duplicated by a bad import (page-ready state, warm engine slot, ambiance store); the lazy boundary. **Check**: layout rule 7 by search; `check-bundle`; full capture and gallery comparison; pose record.

### W5 — Scene duplicates (class G)

One step per helper family, smallest first: inline clamp and lerp → `domain/motion.ts`; `smoothstep`, `wrapAngle`, `bump` (only the copies with the same curve); goodbye formula and its constants → `engine/kit.ts`; `camSide` (three identical copies); `tinted`; `walkTime`; hex parsing. `sameCast` and `dance-circle`'s variants are compared case by case and kept when they differ. Values that differ per scene are not touched.

**Check after every step**: pose record exactly equal. This is the wave the pose record exists for.

### W6 — Long files, nested functions, names (class G for engine files, U for the two components)

One step per file in the order of research R6 (most separable first). Module-level caches move whole, never copied. Then: hoist nested functions that capture nothing (R7); rename the three hook files to kebab-case; write `exceptions.md`. Guard rule "400 lines" goes live at the end of the wave.

**Check per step**: pose record, bench counts (a duplicated material cache would change GL object counts), captures.

### W7 — Comments (class S)

By folder, so each commit is reviewable: remove spec numbers keeping the why; shorten headers, moving displaced detail to the architecture page or scoped guide (collected for W8 and W9); add the missing purpose comments. Guard rule "no spec number" goes live. Comment-only diffs are verified by a build whose output chunks are byte-identical to the pre-wave build.

### W8 — Documentation against code (class D)

Fix the mismatches of research D; rewrite `010-source-layout.md` from the final tree; refresh `implementation/README.md` to features 001–020; bring the 001 storage contract and data model to version 4 with links to the 006 and 007 deltas; tick or explain the unticked plan steps; README structure and commands. Every path and command in the touched pages is checked by script.

### W9 — AI harness documentation (class D)

1. Root guide: structure list (all six features, `src/lib/`, `src/components/`, `scripts/`), all commands, language policy, gates as the constitution states them, one dev-server port instruction, the scoped-guide exception.
2. `tests/AGENTS.md`: rules stay; the folder inventory and per-feature capture lists move to `003-testing.md`.
3. `src/features/scenes/AGENTS.md`: start files, the three folders and their import rule, the shared scene rules by link, performance rules, the pose record, and the procedures "add a scene" and "add an outfit item or picker row".
4. `supabase/AGENTS.md`: migrations as the only backend definition, grants, how to add one, `npm run test:sql`, the group code rule.
5. Procedures "change the stored format" and "spec cycle in this project" as sections of the root guide or a skill, whichever keeps the root guide short; PR template gates aligned.
6. Reconcile the duplicated rules (research E): one home each, the others link.

### W10 — Close (class G, full)

Rerun the five audits with their original prompts; fix or list every item. Full gates: `typecheck`, `test`, `e2e`, `scenes`, `test:sql`, `build`, `perf`, `pwa`, CI. Final comparison of captures, gallery, poses, sizes, bench with the baseline. The cold-agent check (quickstart 5). Update the backlog and the book's feature list.

## Execution notes

- Search phases and audits: the read-only search agent. Implementation steps and reviews: one agent per step, a different one reviewing the diff against the layout and verification contracts before the step is marked verified. Gate runs: a cheaper agent that only runs and reports.
- Waves W1 to W7 are sequential: each moves files the next one reads. Inside W1 (by spec family), W5 (by scene) and W8/W9 (by document) steps touching disjoint files can run in parallel.
- A capture or pose difference stops the step, not the wave.
- No other feature branch is opened until W6 is merged.

## Complexity Tracking

No constitution violation to justify.

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| `scripts/compare-captures.mjs` | no way exists to compare two capture sets | opening about 300 images per step by eye is not a proof |
| pose record and `npm run poses` | scene unit tests do not pin positions | captures sample three instants per scene |
| `tests/unit/layout-rules.test.ts` | FR-017: rules must hold after this feature | a documented rule with no check is how the loops appeared |
