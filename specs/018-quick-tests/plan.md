# 018 Quick tests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** `npm run quick` runs type check, related unit tests and the linked e2e specs; three load races fixed.

**Architecture:** a pure selection module (`scripts/quick-select.mjs`) maps changed files to a decision
(`none` | `some` + specs + reasons | `full` + reason); a thin runner (`scripts/quick-test.mjs`) gets the changed
files from git, calls it and runs the commands. Test fixes go through one helper in `tests/e2e/helpers.ts`.

**Tech Stack:** Node ESM scripts, Vitest 5, Playwright 1.65.

**Spec:** `specs/018-quick-tests/design.md`

## Global Constraints

- Project rules: `CLAUDE.md`/`AGENTS.md` and `tests/AGENTS.md` (no timeout bumps, no sleeps, no retries; 1 bug = 2 tests, red before green).
- Tag filter identical to `npm run e2e`: `@screenshots|@perf|@bench|@scenes|@gallery|@pwa`.
- Tests never call a real Supabase project.
- Code style: 2 spaces, single quotes, no semicolons; short "why" comments only.
- Docs only in `book/` (no `docs/`), plus `AGENTS.md`, `tests/AGENTS.md`, `README.md`, `.agents/skills/e2e-test-execution/SKILL.md`.

## Review Focus

- A `src/` change that maps to no spec must give a full run, never an empty one.
- Renamed or deleted files (git status `R`/`D`) must not crash the script.
- Untracked new spec files are run.
- Running from a worktree whose `origin/main` is missing or stale: clear error, not a silent empty run.
- A port or dev server already in use: the runner passes through Playwright's own behaviour (no new server logic).

---

### Task 1: Three load races fixed (lane A)

**Files:** Modify `tests/e2e/helpers.ts`, `tests/e2e/us4-attendance.spec.ts`, `tests/e2e/f3-robust.spec.ts`, `tests/AGENTS.md`.

- [x] **Step 1:** Add `calendarReady(page: Page): Promise<void>` to `tests/e2e/helpers.ts`: waits for the first `festival-bar` (or the calendar root) with `locator.waitFor()` (test budget). Comment: the lazy `CalendarApp` chunk can take more than the 5 s `expect` default under load.
- [x] **Step 2 (red):** in `us4-attendance.spec.ts`, a test that holds the `CalendarApp` chunk with `page.route` (pattern of `f2-participants.spec.ts:120-140`), asserts the hold caught the request, releases it, and checks `dotTitles` returns the expected names. Run it on the old `dotTitles`: it fails.
- [x] **Step 3:** `dotTitles` awaits `calendarReady` / the bar before `evaluateAll`. Step 2 passes.
- [x] **Step 4:** robustness test: same with a reload mid-test (`:87` path) or on phone (`@phone`), whichever the race reaches.
- [x] **Step 5 (red then green):** `f3-robust` `openApp` uses `calendarReady` instead of the 5 s `toBeAttached`; a test holding the chunk longer than 5 s proves the old wait failed and the new one passes; the print test (`:322`) keeps its behaviour on both projects.
- [x] **Step 6:** `tests/AGENTS.md`: name `calendarReady` as the first-mount wait.
- [x] **Step 7:** run the three spec files on both projects, `--repeat-each=3`; commit `018 T1: wait for the calendar mount in us4-attendance and f3-robust`.

### Task 2: `npm run quick` (lane B)

**Files:** Create `scripts/quick-select.mjs`, `scripts/quick-test.mjs`, `tests/unit/quick-select.test.ts`; modify `package.json`, `AGENTS.md`, `README.md`, `book/src/specs/dev-guide/003-testing.md`, `.agents/skills/e2e-test-execution/SKILL.md`.

**Interfaces:**
- `selectE2e({ changed: string[], specFiles: string[], readFile: (p) => string, listSrc: () => string[] }) => { mode: 'none' | 'some' | 'full', specs: string[], reasons: Record<string, string>, fullReason?: string }` — pure, rules 1–6 of the design, in that order.
- `quick-test.mjs [--list] [--base <ref>]`: changed = `git diff --name-only <merge-base>` + `git ls-files --others --exclude-standard`; `--base` defaults to `origin/main`.

- [x] **Step 1 (red):** `tests/unit/quick-select.test.ts`, a small in-memory tree (fake `readFile`/`listSrc`), one test per rule:
  - spec changed → itself;
  - `src/storage/store.ts` → full;
  - `src/features/people/X.tsx` → the specs using a test id defined under `src/features/people/`;
  - `src/features/scenes/engine/y.ts` → the specs using any test id under `src/features/scenes/`;
  - `src/domain/outfit.ts` imported by a feature file → that feature's specs plus the specs importing it;
  - `src/domain/z.ts` imported by `src/storage/store.ts` → full;
  - a `src/` file with no linked spec → full with a reason;
  - `book/x.md` only → none;
  - a deleted file path → no crash.
- [x] **Step 2:** implement `selectE2e`. Test ids: `data-testid="..."` and `data-testid={'...'}` / template literals' static prefix in `src`; uses in specs: `getByTestId('...')` and `[data-testid="..."]`. Imports: `from '@/...'` and relative.
- [x] **Step 3:** `quick-test.mjs`: prints the changed files count, the decision and one reason per spec; runs `tsc -b`, then `vitest related --run <changed ts/tsx>` (skip when none), then `playwright test --grep-invert <tags> <specs>` (or the full `npm run e2e`); exits non-zero on the first failure. `--list` prints and exits 0. Missing base ref → error naming `git fetch origin`.
- [x] **Step 4:** `package.json`: `"quick": "node scripts/quick-test.mjs"`.
- [x] **Step 5:** docs: `AGENTS.md` commit rule (`npm run quick` before each commit touching `src/` or `tests/`; full `npm run e2e` + CI before the PR/merge), `README.md` command list, `003-testing.md` section "Quick run" with the rules, the skill.
- [x] **Step 6:** check by hand: on this branch `npm run quick -- --list` (expects T1's specs), and with a temp change to a people file (`--list`, then revert).
- [x] **Step 7:** commit `018 T2: npm run quick runs the tests linked to the changed files`.

### Task 3: Gate, PR, merge

- [ ] **Step 1:** `npm run typecheck`, `npm run test`, `npm run e2e` (laptop quiet; 6 workers).
- [ ] **Step 2:** push, PR with the template, CI green, merge (owner's standing OK); main run deploys.
- [ ] **Step 3:** backlog memory: item 13 follow-up and item 16 done.
