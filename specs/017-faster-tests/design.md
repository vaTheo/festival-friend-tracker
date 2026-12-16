# 017 – Faster tests and a better CI (design)

Backlog item 13 (owner, 2026-12-14): « Les tests sont super longs, est-ce qu'on pourrait les
optimiser ou en fusionner certains ? Peut-être certains ne sont pas très utiles. »
Owner, 2026-12-15: both the full check before a merge and the checks during work; start with
the phone trimming; « I want tests but maybe more optimize. And also make the CI better »;
« you could run tests in parallel »; decisions are left to Claude.

## Intent

Checking a change (full `npm run e2e` before each commit and merge) costs 16 to 40 min on the
laptop. Make it much shorter without losing a regression check, and let CI carry the browser
tests so a pull request proves itself.

## Goals

- Same regression coverage with less work: phone runs only where phone layout or touch matters,
  shared page loads, fewer scene frames.
- Measured before and after (per-test times from the Playwright JSON reporter).
- CI runs the browser tests on every pull request, split across parallel machines, and builds
  on pull requests (today the build and `check-bundle` run only after merge).

## Non-goals

- The quick per-commit subset (option B): separate discussion once the full run is measured.
- Screenshot, `@scenes`, `@perf`, `@bench`, `@pwa` suites (not in `npm run e2e`).

## Anti-goals

- A bug that today's suite catches slips through.
- Speed bought by raised timeouts, sleeps, retries until green, or lowered scene resolution.
- A flaky CI that people learn to ignore.

## Constraints

- `tests/AGENTS.md` rules (red before green, 1 bug = 2 tests, no `waitForTimeout`, intent block).
- A removed test names the test that still covers its check.
- SwiftShader flag stays; constitution I (no network beyond Supabase) holds in CI too.

## Approaches (phone trimming)

1. **`@phone` tag, phone project runs only tagged tests** (chosen by the owner). New tests are
   desktop-only by default; a phone-layout or touch test carries `@phone`. Rule line in
   `tests/AGENTS.md`. Risk: a forgotten tag; mitigated by the rule and review.
2. A `test.skip(project === 'phone')` line per test: hundreds of edits, noisy.
3. A list of phone files in the config: too coarse (most files mix both kinds).

## Approaches (CI)

1. **Sharded e2e job on pull requests and main** (chosen): `playwright test --shard=i/N`
   across N parallel runners, Playwright browsers cached, blob reports merged into one HTML
   report uploaded on every run (amended in the final review: on a green run too, since a flaky test passes on retry and only the report shows it), `retries: 1` (already set for CI) with flaky tests surfaced.
   Build + `check-bundle` also on pull requests. Stale pull-request runs cancelled
   (concurrency per ref, cancel only for pull requests; Pages deploy keeps queueing).
2. Single e2e job: simpler, but 4-core runners with SwiftShader would take far longer.
3. e2e nightly only: fast PRs but breakage found after merge; rejected.

## Steps

1. Measure: full e2e per-test times (6 workers), then unit per-file times; try 8 and 10 workers.
2. Search: phone runs that add nothing (done: 187 desktop-only-OK, 60 phone-needed, 13 unsure);
   merges, overlaps, heavy scene tests.
3. Apply `@phone` (unsure ones keep `@phone`) and the config change.
4. Merge same-setup scene tests into shared page loads, cut frames in heavy tests; drop only
   true duplicates, each with its covering test named.
5. Unit tests: slowest files and load-sensitive timeouts (`app.test.tsx`, sync-merge timing).
6. CI as above.
7. Verify: full run before/after, reviewer confirms no lost check; flakes that also fail on
   plain main listed apart.
8. Docs: `tests/AGENTS.md`, `book/src/specs/dev-guide/003-testing.md`,
   `.agents/skills/e2e-test-execution/SKILL.md`; PR and merge.

## Calls left to the builder

Shard count (from measured times, aim under 10 min per shard); local worker count (from the
8/10 measurement); exact merge groups (from the search report).
