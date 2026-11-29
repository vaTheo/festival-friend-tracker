# Quickstart: Multi-device sync

How to run and validate feature 004. Contracts: [storage](./contracts/storage.md),
[Supabase API](./contracts/supabase-api.md), [UI](./contracts/ui.md). Owner setup:
`book/src/specs/dev-guide/004-supabase-setup.md` (written by the tasks).

## Prerequisites

- `npm install`; Playwright browsers installed (`.agents/skills/e2e-test-execution/SKILL.md`).
- Docker running for the SQL tests; port **54329** free (`ss -ltnp | grep 54329`). Never use port
  5432 or the `armtek-postgres` container.
- Ports 5173 and 4173 free before e2e (`ss -ltnp | grep -E ':5173|:4173'`); another worktree's dev
  server would be reused by Playwright. In a second worktree run e2e, screenshots and perf with
  `FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183`.
- No `.env.local` is needed for any automated check.

## Automated checks

```bash
npm run typecheck
npm run test          # unit: store v2, diff, queue, merge, transport, engine, fake scenarios, UI units
npm run test:sql      # starts postgres:17 as fft-sql-test on 127.0.0.1:54329, runs tests/sql, stops it
npm run e2e           # 001–003 specs (local-only) + f4-* specs (sync mocked with page.route)
npm run screenshots   # adds states 40–47 and 47b under test-results/screenshots/
npm run build && node scripts/check-bundle.mjs   # no sb_secret_ / service_role in dist
```

Expected: all green; `npm run test:sql` leaves no container behind (`docker ps -a | grep fft-sql-test`
is empty).

Batch 9 run (2026-11-29, T056): typecheck OK; unit 646 passed; SQL 59 passed, container removed;
e2e 302 passed, 102 skipped, 0 failed; screenshots 86 passed, 12 skipped (40–47 opened at
1280×800, 1920×1080 and 375×812, 47b at 768×1024); build OK and `check-bundle` OK;
`git ls-files | grep -E '(^|/)docs/|\.env\.local'` empty. Every scenario below ✅.

## Scenario checks (what the tests prove, also usable by hand)

| # | Scenario | Proof | Batch 9 |
|---|---|---|---|
| 1 | Local-only build: no code screen, no indicator, no request off the origin | `f4-local-only`, `f3-offline`, all 001–003 specs | ✅ |
| 2 | Code screen: hidden field, eye toggle, empty / wrong / offline / locked messages, nothing shared before `ok` | `f4-code-screen`, `code-screen.test.tsx`, states 40–44 | ✅ |
| 3 | First join backs up a non-empty local calendar and shows only shared data | `f4-code-screen`, `store-sync.test.ts` | ✅ |
| 4 | Two devices see each other's adds, edits, moves, deletes, people and dots within one cycle | `f4-sync` (two contexts, `page.clock.runFor(30_000)`) | ✅ |
| 5 | Same festival edited on both → last save wins; different festivals → both kept | `f4-sync`, `sync-engine.test.ts`, SQL `pull-push` | ✅ |
| 6 | Offline: changes show at once, survive reload, "Hors ligne · N modifications en attente", sent on `online` | `f4-offline`, state 47 | ✅ |
| 7 | Deleted festival never revived by an offline edit | `f4-offline`, SQL `pull-push`, shared scenarios | ✅ |
| 8 | Code changed → code screen with notice, data and queue kept, backup then push after new code | `f4-code-changed`, `sync-engine.test.ts`, state 45 | ✅ |
| 9 | Lockout: 5 wrong → locked even with right code; brake at 100; tokens keep syncing | SQL `check-lockout`, `f4-code-screen` (message) | ✅ |
| 10 | Tables unreachable with the public key; `fft_set_code` owner only | SQL `access` | ✅ |

## Manual check against a real project (owner, after setup)

1. Follow the owner guide on a fresh Supabase project; set the code with `select fft_set_code('…');`.
2. Put the URL and publishable key in `.env.local`, run `npm run dev`, open
   `http://localhost:5173` in two browsers (or one normal and one private window).
3. Enter the code in both; add a festival in one; within 30 s it appears in the other.
4. In DevTools, set one window offline; edit a festival and mark "Je viens"; the header says
   "Hors ligne · 2 modifications en attente"; go back online; the other window gets both changes.
5. In the SQL editor run `select fft_set_code('<new code>');`; at the next sync both windows show
   "Le code du groupe a changé : entre le nouveau code."; enter the new code; data is intact.
6. With 50 festivals, scroll and open cards on the deployed site: still under 1 s (SC-009).
7. In the deployed site's sources, search for the group code and for `sb_secret_`: nothing found.
