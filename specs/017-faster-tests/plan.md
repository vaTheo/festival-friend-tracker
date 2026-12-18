# 017 – Faster tests and a better CI: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** cut `npm run e2e` time without losing a regression check, and make CI run the browser tests on every pull request, split across parallel machines.

**Architecture:** the phone project runs only tests tagged `@phone` (plus the tagged suites it ran before); scene tests that open the same page share one page load (serial describe on one page, the `perf-scenes` pattern) or one test with `test.step`; true duplicates go, each with the test that still covers it written down; CI gets an e2e job sharded over 4 runners and builds on pull requests.

**Tech Stack:** Playwright 1.66 (`tag`, project `grep`, `--shard`, blob reports), Vitest, GitHub Actions.

**Spec:** `specs/017-faster-tests/design.md`; search results in `specs/017-faster-tests/research.md` (A: phone, B: merges, overlaps, heavy tests).

## Baseline (2026-12-15, origin/main c6ba606, 6 workers, this laptop, 20 cores)

`npm run e2e`: 11.2 min wall, 66 min of test time (desktop 36, phone 30), 573 passed. 7 failures were a second run wiping `test-results/pw-5173` (ENOENT on traces), and 2 were the known `f2-participants:46` flake.
Slowest files (s, desktop + phone): f6-scenes 360, f3-robust 349, f9-shirt-dot-scenes 271, f4-sync 220, f6-ambiance 206, f4-offline 203, f6-click 200, f9-shirt-dot 174, f10-top-scene 153, f6-cast 134. Raw rows: Task 1 copies them to `specs/017-faster-tests/baseline-e2e.json`.

## Global Constraints

- `tests/AGENTS.md` rules hold: no `waitForTimeout`, no raised timeout, no `test.setTimeout`, no retry until green, a 3-line Given/When/Then block before each new `test(`.
- Every `expect` of a merged test survives in the merged test (same assertion, same values); old titles survive as `test.step` names or as tests of the shared-page describe.
- A removed test is listed in `research.md` § "Removed tests" with the test that still covers it and why; a test that is the only one citing an FR/SC, or a bugfix regression test (comment names a bug, a fix or "regression"), is never removed.
- `--enable-unsafe-swiftshader` stays; no network beyond the app origin in e2e (constitution I).
- Work in `/home/tvincent/code/festival-friend-tracker-017` (branch `017-faster-tests`). Each lane runs Playwright with its own port, `FFT_DEV_PORT=518N`, so its `test-results/pw-518N` is its own; never 5173 (the owner's checkout).
- While lanes run in parallel, each one uses `--workers=3`. A commit adds files by path (`git commit -- <paths>`); on `index.lock`, retry the commit.
- Commit gate per lane: `npm run typecheck` and the touched specs on both projects, green twice in a row. The full gate (`npm run test`, `npm run e2e`) runs in Task 7 before the PR.

## Review Focus

1. **Other suites on phone:** the phone project's `grep` must not drop the phone runs of `npm run screenshots`, `scenes`, `perf`, `pwa` and `bench`. Their phone test lists before and after must be equal (Task 2, step 4).
2. **A phone-only test without the tag:** a test that skips desktop (`test.skip(project !== 'phone')`, phone-only describes) would never run again. Every such test gets `@phone` (Task 2, step 4 check).
3. **Shared page state leaking:** in a shared-page describe, one test's left-over state (open card, scroll, clock, `performance.now` wrapper) changes the next test's result. Order the tests so state-changing ones come last, and close cards with Escape. Each lane runs its specs twice with `--repeat-each=2`.
4. **CI environment:** Ubuntu runners have no `fr_FR` locale and run 2 workers on 4 vCPUs with SwiftShader. Date inputs and timeouts can differ from the laptop. The first CI run is the test, and a failure there is fixed at its cause.
5. **Flaky tests on CI:** `retries: 1` in CI hides flakes. The merged report lists them, and Task 7 records each one in the backlog (item 15), never silenced.

---

### Task 1: Measure unit tests and worker counts (runner: Sonnet)

**Files:**
- Create: `specs/017-faster-tests/baseline-e2e.json` (copy of `/home/tvincent/.claude/jobs/37e51923/tmp/rows.json`)
- Modify: `specs/017-faster-tests/research.md` (new section "C. Measurements")

- [x] **Step 1:** `npm ci` in the worktree.
- [x] **Step 2:** `npx vitest run --reporter=json --outputFile=/home/tvincent/.claude/jobs/37e51923/tmp/unit.json`. Record the wall time and the 15 slowest files (duration from `testResults[].endTime - startTime`), plus any failure.
- [x] **Step 3:** `FFT_DEV_PORT=5183 npx playwright test --grep-invert "@screenshots|@perf|@bench|@scenes|@gallery|@pwa" --workers=8 --reporter=dot`, then the same with `--workers=10`. Record wall time, failures and timeouts for each. The machine must be otherwise idle (`uptime` load < 2 before starting).
- [x] **Step 4:** Write section C: the unit table, the 6/8/10 worker table, and a one-line call on the local default (raise it only if 8 or 10 is faster with no new failure).
- [x] **Step 5:** Commit `specs/017-faster-tests/research.md specs/017-faster-tests/baseline-e2e.json` with the message "017 T1: unit and worker-count measurements".

### Task 2: `@phone` tag (implementer: Opus; reviewer before Tasks 3–5 start)

**Files:**
- Modify: `playwright.config.ts` (phone project)
- Modify: every in-scope spec listed in `research.md` A as PHONE-NEEDED or UNSURE, plus every test or describe that skips desktop
- Modify: `tests/AGENTS.md`, `book/src/specs/dev-guide/003-testing.md`, `.agents/skills/e2e-test-execution/SKILL.md`

**Interfaces:**
- Produces: tag `@phone`, given as `{ tag: '@phone' }` in the `test` or `test.describe` options. The phone project runs a test when its title or tags match `/@phone|@screenshots|@gallery|@scenes|@perf|@bench|@pwa/`.

- [x] **Step 1: Save the phone lists before.** `npx playwright test --list --project=phone` once with no grep, then once each with `--grep @screenshots`, `@scenes`, `@perf`, `@pwa` and `@bench`. Save them under `/home/tvincent/.claude/jobs/37e51923/tmp/phone-before-*.txt`.
- [x] **Step 2: Config.** In the phone project, set `grep: /@phone|@screenshots|@gallery|@scenes|@perf|@bench|@pwa/`, with a 1-line comment saying why: phone runs only where layout or touch differs, and other suites keep their phone runs. If research C (Task 1) calls for a higher local worker count, set it here and update the comment above `workers`.
- [x] **Step 3: Tags.** Add `{ tag: '@phone' }` to each PHONE-NEEDED and UNSURE test in research A. Tag the describe for phone-only describes (`f10-top-scene`, the `f6-click` tap block, the `f3-robust` phone block). Also tag any test whose body branches on `testInfo.project.name` for phone checks (`f2-fullpage:71`, `f3-robust:299`, `f6-scenes:325`, `:347`).
- [x] **Step 4: Check it fails, then passes.** Write `/home/tvincent/.claude/jobs/37e51923/tmp/phone-check.mjs`. It reads the before and after `--list` outputs and fails when:
  - (a) a test from a tagged-suite list (screenshots, scenes, perf, pwa, bench) is missing after;
  - (b) a test that skips desktop is missing from the phone list after (grep `project.name !== 'phone'` and `=== 'desktop'` skips in the specs);
  - (c) a PHONE-NEEDED or UNSURE title from research A is missing.
  Run it before Step 3's tags are complete to see it fail on (c). Then run it on the finished tags: PASS.
- [x] **Step 5:** `npm run typecheck`, then `FFT_DEV_PORT=5183 npx playwright test --project=phone --grep-invert "@screenshots|@perf|@bench|@scenes|@gallery|@pwa"` passes. Record the phone test count in research C (expected about 75).
- [x] **Step 6: Docs.**
  - Add a rule line to `tests/AGENTS.md`: a test runs on phone only with `@phone`; tag it when it checks phone layout (375 px, sheet vs dialog, header wrap, sizes), touch or tap, the phone scene boost, or a `testInfo.project.name` branch.
  - Update the phone mentions in `book/src/specs/dev-guide/003-testing.md` and the e2e skill.
- [x] **Step 7:** Commit the config, specs and docs with the message "017 T2: phone project runs only @phone tests".

### Task 3: Scene specs share page loads, lane A (implementer: Opus)

**Files:** `tests/e2e/f6-scenes.spec.ts`, `tests/e2e/f6-ambiance.spec.ts`

- [x] **Step 1: f6-scenes `calendarScenarios()`.** Turn the 7 tests into one shared-page serial describe per size. Open with `openApp` (webgl, seedData) once in `beforeAll`, using the `perf-scenes.spec.ts` pattern. Keep "reload gives identical stages" (`:271`) last. Fold in `:386`, `:467`, `:481` and `:500`, which only change the viewport (`page.setViewportSize`, then `scenesReady`).
- [x] **Step 2: f6-scenes `:520-531`.** Replace the 7 loads (one per scene key) with one document holding seven festivals, one per key, each in a week that's visible or reached with `scrollToWeek`. Assert `data-scene` on each. The cross-check is the unit test `tests/unit/scene-pick.test.ts:132`.
- [x] **Step 3: f6-ambiance.**
  - Merge `:44`, `:60`, `:87` and `:105` onto one page.
  - Check whether `:87` and `:105` need WebGL. They read only `card-stage data-ambiance`; if they don't, drop `webgl: true` from them.
  - Fold the "ambiance follows today" part of `f6-scenes:325` in only if both files stay in this lane.
- [x] **Step 4:** For each spec, run `FFT_DEV_PORT=5184 npx playwright test <spec> --repeat-each=2 --workers=3` on both projects: green. Record time before and after, per file. (Times recorded in research D under load; the green gate is superseded by the green CI run 49778968376, final review triage.)
- [x] **Step 5:** Run the expect-count check: the `expect(`/`expect.poll(` count per spec, before (on `origin/main`) and after, must not drop, except where research § "Removed tests" says so.
- [x] **Step 6:** Commit the two specs and `research.md` with the message "017 T3: f6 scene specs share page loads".

### Task 4: Scene specs share page loads, lane B (implementer: Opus)

**Files:** `tests/e2e/f3-robust.spec.ts`, `tests/e2e/f3-offline.spec.ts`, `tests/e2e/f3-card.spec.ts`, `tests/e2e/f3-motion.spec.ts`

- [x] **Step 1: f3-robust under reduced motion** (`:142`, `:171`, `:233`, `:250`, `:271`, `:299`, `:575`). Make one shared page, in this order: still, a11y tree, hidden tab, context loss and restore, print, loader never seen. The engine-request listener (`:271`) and `watchLoader` (`:575`) are init-script tests: they stay separate tests, or become the first test of the describe before the page loads.
- [x] **Step 2: f3-robust with motion allowed** (`:333`, `:349`, `:363`, `:385`, `:406`). Make one shared page, with the slow-frames test last (it wraps `performance.now`).
- [x] **Step 3: f3-robust dark theme** (`:311`). It only reads `--background`, so open it without WebGL.
- [x] **Step 4: Removals, recorded in research.** Delete `f3-robust:193` (covered by `:204`), `f3-robust:441` (covered by `:142`) and `f3-motion:162` (covered by `f6-cast:155-178`). Confirm first that no FR/SC is cited only there. (Amended: only `f3-robust:193` was removed; `f3-robust:441` and `f3-motion:162` were kept by the controller's ruling, see research « Removed tests ».)
- [x] **Step 5: Merges.** Merge `f3-offline` `:39` with `:49` (fonts read inside the request-recording test). Merge `f3-card` `:92` with `:141` (two festivals, one load).
- [x] **Step 6: Verify.** Run the same check as Task 3, steps 4–5, with `FFT_DEV_PORT=5185`. (Expect counts checked; the green gate is superseded by CI run 49778968376.)
- [x] **Step 7: Commit** with the message "017 T4: f3 scene specs share page loads, duplicates removed".

### Task 5: Scene and sync specs, lane C (implementer: Opus)

**Files:** `tests/e2e/f6-click.spec.ts`, `tests/e2e/f3-scenes-input.spec.ts`, `tests/e2e/f6-cast.spec.ts`, `tests/e2e/f10-top-scene.spec.ts`, `tests/e2e/f9-shirt-dot.spec.ts`, `tests/e2e/f9-shirt-dot-scenes.spec.ts`, `tests/e2e/f9-shirt-dot-legacy.spec.ts`, `tests/e2e/f7-outfit-scenes.spec.ts`, `tests/e2e/f4-sync.spec.ts`, `tests/e2e/f4-offline.spec.ts`, `tests/e2e/helpers.ts`, `tests/e2e/supabase-mock.ts`

- [x] **Step 1: Merges from research B list 1.**
  - f6-click: `:79`/`:121`/`:169`/`:201`/`:236` share one page. Merge `:309`/`:340`/`:352` together, and `:421`/`:442` together. Move `:291` into `openStage`.
  - f3-scenes-input: merge `:54`–`:148`, with delete last. Merge `:170` with `:181`.
  - f6-cast: merge `:98` with `:111`.
  - f10-top-scene: run `:111`–`:251` and `:292`, `:309` on one phone page, with slow frames last.
- [x] **Step 2: Removals, recorded in research.**
  - `f9-shirt-dot-legacy` cast 'b' (same dots as 'a').
  - `f7-outfit-scenes` `:64` and `:78` (covered by `f9-shirt-dot` `:242`, `:269`), unless one of them is the only test citing an FR/SC.
  - `f3-scenes-input:86` (covered by `f6-scenes:404`).
- [x] **Step 3: Heavy tests.**
  - `f9-shirt-dot:276`: 37 clicks becomes 23 (one lap of 22 choices plus one, to prove the wrap).
  - `f9-shirt-dot-scenes`: 4 tests take 271 s, about 34 s each. Trace one (`--trace on`), find where the time goes, and cut the work (shared page, less data, `fastForward`).
- [x] **Step 4: f4-sync and f4-offline** (12 s per test on average, no WebGL). Trace two tests. Cut the cost at its cause: `openJoined` setup, the second-device context, or real waits where an observable condition exists. Record the cause in research. (Amended: both specs left unchanged; the cost is the cold dev-build load per device, two cuts tried and reverted, research D « f4-sync and f4-offline ».)
- [x] **Step 5: Verify.** Run the same check as Task 3, steps 4–5, with `FFT_DEV_PORT=5186`. (Expect counts checked; the green gate is superseded by CI run 49778968376.)
- [x] **Step 6: Commit** with the message "017 T5: click, cast, top-scene, shirt-dot and sync specs cut".

### Task 6: CI (implementer: Opus), in parallel with Tasks 3–5

**Files:** `.github/workflows/ci.yml`; `playwright.config.ts` (reporter in CI only)

- [x] **Step 1: Jobs.**
  - `check` (typecheck, unit, SQL) stays as it is.
  - New `build` job on every event: build, then `node scripts/check-bundle.mjs`. Upload the Pages artifact only on a push to main.
  - `deploy` stays as it is. It needs `build` and runs only on a push to main.
- [x] **Step 2: e2e job.**
  - Matrix `shard: [1, 2, 3, 4]`, `fail-fast: false`.
  - Steps: `npm ci`; cache `~/.cache/ms-playwright`, keyed on the Playwright version from `package-lock.json`; `npx playwright install --with-deps chromium`; `sudo locale-gen fr_FR.UTF-8`.
  - Run `npx playwright test --grep-invert "@screenshots|@perf|@bench|@scenes|@gallery|@pwa" --shard=${{ matrix.shard }}/4`.
  - Upload `blob-report/` as `blob-<shard>`.
- [x] **Step 3: Report job.** Add `e2e-report`, with `if: always()` and `needs: e2e`. It runs `npx playwright merge-reports --reporter html ./all-blob-reports` and uploads `playwright-report`, kept 14 days.
- [x] **Step 4: Config.** In `playwright.config.ts`, set `reporter: process.env.CI ? [['blob'], ['github']] : <current>`.
- [x] **Step 5: Concurrency.**
  - At the workflow level: `group: ci-${{ github.ref }}` and `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`.
  - Move the Pages group (`pages`, `cancel-in-progress: false`) to the `deploy` job.
- [x] **Step 6: Run it.** Push the branch and open a draft PR. Watch the run (`gh run watch`). Fix env failures at their cause, per Review Focus 4. Pick the shard count so the slowest shard takes under 10 min. Record the shard times in research C.
- [x] **Step 7: Commit** with the message "017 T6: e2e on every pull request, sharded; build on pull requests".

### Task 7: Unit check, full verification, review, docs, merge (runner: Sonnet; reviewer: Opus)

- [x] **Step 1: Unit tests.** (T7a: `app.test.tsx` stubs the grid, 3.3 s → 0.45 s, research C.) If Task 1 shows a unit file over 10 s, or a load-sensitive timeout (`tests/unit/app.test.tsx`, the sync-merge timing), cut its work. Don't raise its timeout. Otherwise, record "no change" in research C.
- [x] **Step 2: Full gate.** (Done differently: the laptop was shared, load 15–21, so both local runs were load-contaminated (research E, Task 7b); CI on isolated runners is the clean gate: run 49778968376 green, 0 flaky, research E « Clean gate ».) Run `npm run typecheck`, `npm run test`, then `FFT_DEV_PORT=5183 npx playwright test --grep-invert "…" --reporter=dot,json` with JSON output to `/home/tvincent/.claude/jobs/37e51923/tmp/e2e-after.json`.
  - Write a before/after table per file in research C (wall time and test time).
  - Expected: wall time under 6 min at 6 workers, and no failure beyond the known flakes, listed apart.
- [x] **Step 3: Screenshots.** Done 2026-12-16: 220 tests, 188 passed / 20 failed / 12 skipped at 6 workers under load (9.9 min); the 20 failures all passed on a re-run at 2 workers (3.3 min). Load, not the branch. Shots checked by eye: 25 scenes across a week, 40 camp ambiance card, 21 long name on phone, 53 outfit picker.
- [x] **Step 4: Review.** (Final whole-branch review, then one fix wave: C1, I1–I3 and the minors, commits 5b861b0, dcfb3dc.) An Opus reviewer reads `git diff origin/main` and research § "Removed tests" and checks:
  - every removed or merged `expect` is accounted for;
  - Review Focus 1–3 hold.
  Fix what it finds.
- [x] **Step 5: Docs.** (tests/AGENTS.md, the testing guide, README CI line; backlog memory kept by the controller.)
  - `tests/AGENTS.md`: spec descriptions where tests were merged, removed or tagged; the shared-page pattern.
  - `book/src/specs/dev-guide/003-testing.md`: CI, shards, report artifact, `@phone`.
  - `README.md` points to CI if it lists the commands.
  - Backlog memory: item 13 done; flakes found go to item 15.
- [x] **Step 6: PR and merge.** Mark the PR ready, with the body following `.github/pull_request_template.md` and the before/after table. Merge after CI is green (owner's standing OK). (done: merged as PR #27.)

### Task 8: fix f2-participants:46 (added during execution)

- [x] **Symptom:** « the card picker sets exactly the ticked people » failed on both projects in CI run 49513799291 (first try and retry) and in a local 6-worker run: the dot titles read after `page.reload()` were `[]`.
- [x] **Cause:** test race, not app: the calendar mounts lazily after `reload` resolves, and `dotTitles()` read with `evaluateAll` (no auto-wait) before any bar existed; the reads now wait with `locator.waitFor()`, and a held chunk request proves the wait.
- [x] **Commits:** f8dea11, 8b5b081.
