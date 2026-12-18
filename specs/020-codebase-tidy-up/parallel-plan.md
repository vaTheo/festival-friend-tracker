# Parallel execution plan (revision of 2026-12-18)

Owner request 2026-12-18: run work in parallel wherever it does not overlap, with verification steps on Sonnet agents. This page overrides the "strictly sequential" order of `tasks.md` (Dependencies section) and the "Execution notes" of `plan.md`; task contents are unchanged.

## Rules that make parallel safe

1. **Disjoint ownership.** Each lane owns a written list of files. A file in two lanes' lists belongs to the lane that merges first; the other lane rebases onto it and only then touches the file. The search phase of every step produces the list before any edit.
2. **One worktree and one branch per lane.** Worktrees live under `.claude/worktrees/<lane>`, share the main `node_modules` by symlink, and use their own dev-server port (`FFT_DEV_PORT=5190+n`).
3. **Shared bookkeeping files have one writer.** Implementers never edit `specs/020-codebase-tidy-up/steps.md` or `tasks.md`; they put their step record in their report file. The controller appends the records and ticks the tasks when it merges a lane.
4. **Two kinds of verification.**
   - *Light* (typecheck, related unit tests, `npm run quick` without e2e, `npm run poses`, build + `check-bundle` + sizes): run inside each lane, in parallel.
   - *Heavy* (capture runs, gallery, full e2e, `@scenes`, `perf`, `bench`): one **verify queue**, one run at a time on the laptop, because parallel browser runs raise the load and make captures noisy and e2e flaky (seen 2026-12-18 at load 15). Each heavy run waits for a 1-minute load below 8.
5. **Models.** Implementers: Opus (judgment) or Sonnet (a step the brief specifies in full). Reviewers and verifiers: Sonnet. A Sonnet verifier runs the class evidence of `contracts/verification.md` for a step and writes the result into the step record; it changes no code.
6. **Merges are sequential.** One lane at a time: rebase on `main`, light checks, heavy checks from the queue, pull request, CI green, merge. The next lane rebases after.

## Lanes

```text
time ─────────────────────────────────────────────────────────────────────────►

W0  [C baseline, heavy ]──┐
    [D layout guard    ]──┴─► W0 PR
DOCS-1 [early docs: T067 T068 T069 T070* T075 T077] ─────► PR (any time)

after W0:
    T  [W1 tests: lanes T-a T-b T-c by spec file] ──► PR
    S1 [W2 dead code, files not owned by T]       ──► PR ─► (rebase) remaining dead tests
after W2:
    S2 [W3 storage]  ─┐
    S3 [W4 loops]    ─┴─► two PRs, S3 rebases on S2 (shared: quick-select.mjs, 010 page)
after W4:
    S4 [W5 scenes: engine helpers first, then one lane per scene folder] ──► PR
    S5 [T054 RollingCalendar split] (calendar only, parallel with S4)   ──► PR
after W5:
    S6 [W6: T052 first; then T047 T048 T049 T050 T053 in parallel; then T051; T055 T056 T057] ──► PR
after W6:
    S7 [W7 comments: four folder lanes] ──► PR
after W7:
    D2 [W8 docs vs code]  ─┐
    D3 [W9 agent docs]    ─┴─► two PRs (disjoint file lists)
    W10 close (sequential)
```

`T070*`: in DOCS-1 only the plan ticks and the README command list; the README structure follows the final tree in W8.

## Lane details

| Lane | Tasks | Owns | Starts after | Parallel with |
|---|---|---|---|---|
| W0-C | T006, T008, T009 (T007 done) | `baseline/*`, `.tidy-baseline/`, `scripts/bundle-sizes.mjs` | — | W0-D, DOCS-1 |
| W0-D | T010 | `tests/unit/layout-rules.test.ts`, `tests/support/import-graph.ts` | — | W0-C, DOCS-1 |
| DOCS-1 | T067, T068, T069, T070 (ticks, commands), T075, T077 | the named book pages, `specs/001-…/contracts/storage.md`, `data-model.md`, merged features' `plan.md`, `README.md` commands, `supabase/AGENTS.md`, `.github/pull_request_template.md`, the two test skills, `global-rules` | — (branch off `main`) | everything; light checks only |
| T-a, T-b, T-c | W1 (T013–T021) | e2e spec files split in three groups; `helpers.ts` additions written first by T-a, then T-b and T-c migrate their specs | W0 merged | S1 |
| S1 | W2 (T024–T026) | `src/` files of the dead symbols; their tests unless owned by T | W0 merged | T |
| S2 | W3 (T027–T032) | `src/storage/**`, `src/domain/edits.ts`, `src/features/shell/use-app-data.ts`, `CalendarApp.tsx`, `src/sync/engine.ts`, store tests | W2 merged | S3 |
| S3 | W4 (T033–T039) | `src/lib/**`, `src/components/Mandala.tsx`, `src/features/scenes/**` moves, `festival/card-engine.ts`, importers in calendar, festival, people, sync | W2 merged | S2 |
| S4 | W5 (T040–T046) | `engine/kit.ts`, `domain/motion.ts` first (one agent), then `scenarios/<scene>/` one lane each | W4 merged | S5 |
| S5 | T054 | `src/features/calendar/RollingCalendar*`, `src/lib/grid-dom.ts` | W4 merged | S4 |
| S6 | W6 rest | engine files per task; `characters.ts` split (T052) alone first, `ambiances.ts` (T051) alone after | W5 merged | — |
| S7 | W7 (T058–T064) | four folder groups of T059–T062 | W6 merged | — |
| D2 | W8 rest (T065, T066, README structure) | book architecture pages, README structure | W7 merged | D3 |
| D3 | W9 rest (T071–T074, T076, T078) | `AGENTS.md`, `tests/AGENTS.md`, `003-testing.md`, `src/features/scenes/AGENTS.md`, skills | W7 merged | D2 |

## Per step, in a lane

1. Implementer (Opus, or Sonnet when the brief is complete) in the lane's worktree: search → modify → light checks → commit → report with its step record.
2. Reviewer (Sonnet): spec compliance and quality on the step's diff.
3. Verifier (Sonnet), through the verify queue when the class needs heavy checks: captures and gallery compared with the baseline, poses, `@scenes`, bench counts; writes the evidence into the report.
4. Controller: appends the record to `steps.md`, ticks the task, keeps the lane ledger.
