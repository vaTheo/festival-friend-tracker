# 018 — Quick test run before each commit, and three timing fixes

Follow-up of 017 (faster tests). Owner decisions, 2026-12-16:

- a quick run before each commit: type check, unit tests, and only the e2e tests linked to the changed files; the full run still gates the merge (CI on every pull request);
- rebalance the 4 CI shards;
- fix now the three tests that can fail under load (backlog item 16).

## Intent

A commit today asks for `typecheck` + `test` + the full `e2e` (10+ min on the laptop). The owner wants a check
that fits between commits, without losing the full check before merge.

## Goals

- `npm run quick`: type check, `vitest related` on the changed files, then Playwright on the specs linked to the
  changed files. It prints why each spec was chosen. `npm run quick -- --list` prints the choice without running.
- Changed files = everything that differs from the merge base with `origin/main`, committed or not, plus untracked files.
- A change that touches everything (store, app shell, test fixtures, configs, lockfile) runs the full `npm run e2e`.
- A change outside the app and the tests (docs, specs, book) runs no e2e.
- The three timing bugs fixed by waiting for an observable condition, with two tests each (project rule).

## Non-goals

- No git hook: the command is run by hand or by agents; the commit rule in `AGENTS.md` names it.
- No change to what CI runs.

## Anti-goals

- A quick run that silently selects nothing for an app change. When a changed `src/` file maps to no spec,
  the run says so and falls back to the full e2e.

## How a spec is linked to a changed file

Playwright's own `--only-changed` follows the spec's imports, and specs import only `src/domain/*` types and
constants, so it misses every UI change. The link used here, in order:

1. A changed spec under `tests/e2e/` runs itself.
2. **Full run** triggers: `src/storage/**`, `src/App.tsx`, `src/main.tsx`, `src/index.css`,
   `src/features/shell/**`, `src/components/**`, `src/lib/**`, `tests/e2e/fixtures.ts`, `tests/e2e/helpers.ts`,
   `tests/e2e/supabase-mock.ts`, `tests/support/**`, `playwright.config.ts`, `vite.config.ts`, `pwa.config.ts`,
   `index.html`, `package.json`, `package-lock.json`, `tsconfig*.json`.
3. A file under `src/features/<feature>/`: the specs that use any `data-testid` written in that feature folder.
   For `scenes`, the folder is the whole `src/features/scenes/` (engine and scenarios share the stage test ids).
4. A file under `src/domain/` or `src/sync/`: the features whose files import it directly, then rule 3 for each,
   plus the specs that import it (rule of `--only-changed`). An importer in a full-run path (rule 2) makes it a full run.
5. Anything else under `src/` with no spec found: full run (anti-goal).
6. Docs only (`book/`, `specs/`, `*.md`, `.agents/`, `.github/`): no e2e; type check and unit tests still run when
   any `.ts`/`.tsx` changed.

Claude's call while building (Task 2 and its review, 2026-12-16):

- Rule 3, definitions: a `[data-testid="…"]` selector string in `src/` reads another feature's element
  (`scenes/measure.ts` reads `festival-bar`); it is a use, not a definition of the folder.
- Rule 3, helpers: a spec also uses the test ids of the helpers it imports by name from a test module
  (`tests/e2e/helpers.ts`), each declaration closed over the helpers it calls (`onBar` calls `bars`);
  never the whole module, which 45 specs import. `data-calendar-scroller` counts as a calendar id.
- Rule 3, shared components: a feature file imported by another feature folder (directly or through files
  of its own folder) applies rule 3 to that folder too (`PersonDot` drawn by `FestivalBar`); `shell` is
  left out (composition root, already a full-run path).
- Rule 4, importers: "an importer in a full-run path" means a `src/` importer. A test module that imports
  the file (`fixtures.ts`, `tests/support/**`) leads to the specs that import it, not to a full run.
  A feature reached with no linked spec gives a full run (rule 5 per importer).
- Runner: specs whose tests are all tagged out give a full run, not Playwright's "No tests found".
- Final review: rule 4 follows importers transitively through `src/domain`, `src/sync` and test modules
  (not only direct importers); rule 6 checks types and unit tests on any `.ts .tsx .mts .mjs .js .json`
  change. Unit step (`unitArgs`): the whole suite on a full run (the owner asked for "unit tests", the
  word "only" was about e2e), else `vitest related` plus the `e2e-links` guard when a spec or feature
  file changes; deleted paths skipped.

Same tag filter as `npm run e2e` (no `@screenshots|@perf|@bench|@scenes|@gallery|@pwa`); both projects, so the
phone runs only its `@phone` tests as in the full run.

## Approaches considered (rebalance)

- **Shard weights** (`PWTEST_SHARD_WEIGHTS`): an undocumented Playwright knob. The last main run (49805708067)
  had test steps of 215–261 s, and a simulation of the default split on its per-test times gives
  403/476/419/417 test-seconds: the shards are already even; the 2m57–5m10 spread of 49778968376 was runner noise.
  Gain at most ~30 s, on an internal setting. **Not done** (Claude's call, owner told).
- **Five shards**: one more runner for ~45 s; the browser install (22–43 s) is paid once more. Not done.

## Flaky tests (item 16)

- `us4-attendance` `dotTitles` reads with `evaluateAll` (no auto-wait) right after a click or `goto`:
  wait for the mounted bar first, like `f2-participants`.
- `f3-robust` `openApp` waits the first lazy mount with the 5 s `expect` default: wait with `locator.waitFor()`
  (the test budget), through one shared helper.
- A shared helper `calendarReady(page)` in `tests/e2e/helpers.ts` for the first mount; `tests/AGENTS.md` names it.
- Tests: hold the `CalendarApp` chunk with `page.route` (as in `f2-participants`) so the race happens every time.

## Left to the builder

- Script layout (one `.mjs` runner + one pure selection module tested in Vitest), output wording.
