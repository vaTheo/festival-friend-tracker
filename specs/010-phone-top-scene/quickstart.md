# Quickstart: validate "phone top scene runs smooth" (feature 010)

Prerequisites: worktree `/home/tvincent/code/festival-friend-tracker-010` on branch
`010-phone-top-scene`; `npm ci`; Playwright browsers installed
(`.agents/skills/e2e-test-execution/SKILL.md`). Run commands from the worktree root. Use dedicated ports
so no other checkout's server is hit: `FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183`. Check they are free with
`ss -ltnp | grep -E ':5183|:4183'`. Never open a headed browser on the owner's screen.

## 1. Gates (every batch)

```bash
npm run typecheck
npm run test
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npm run e2e -- --workers=2
```

Before closing the feature, also:

```bash
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npm run screenshots -- --workers=2   # open the phone scene captures
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npm run perf                         # 001 SC-004 still green
FFT_DEV_PORT=5183 npm run scenes                                             # @scenes pixel suite unchanged
npm run build
```

Focused runs:

```bash
npx vitest run tests/unit/stage-layout.test.ts tests/unit/scene-engine-loop.test.ts tests/unit/use-stages-layout.test.ts
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npx playwright test tests/e2e/f10-top-scene.spec.ts --project=phone
FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npx playwright test tests/e2e/f10-top-scene.spec.ts --project=desktop
```

## 2. Requirement checks

Every FR and SC maps to at least one check. "f10" is `tests/e2e/f10-top-scene.spec.ts`. Its data: three
festivals on three week rows with one to three friends each, plus one empty festival, all in the weeks
shown on 1 June 2027. The page clock is installed and frames are driven with `driveUntil`. "Settle"
means `driveUntil` past 300 ms of page time with no scroll. The oracle computes the expected key from the
marker boxes, the weekday header bottom and the scroller bottom.

| Covers | Check | Expected |
|---|---|---|
| FR-001, US1-1, SC-001 | unit `stage-layout.test.ts` "topmost", "leftmost on a tie"; f10 phone "at load" | the picker returns the smallest `top`, then the smallest `left`; on the phone page `data-boost-mode="touch"`, exactly one marker has `data-boosted`, the oracle's one, and it has `data-smooth`; the others have neither |
| FR-001, SC-001 (positions) | f10 phone "scroll positions": five scroll offsets, settle after each | at every offset the `data-boosted` marker is the oracle's (or none when the oracle says none) |
| FR-002, US1-3 | unit "none fully visible", "taller than the band"; f10 phone "nothing whole" | the picker returns null; with every row cut by the header or the bottom, no `data-boosted` and no `data-smooth`; scene state stays `running` |
| FR-003, US1-2 | unit `scene-engine-loop.test.ts` "focus moves A to B" | A eases down within 0.5 s, B up within 0.3 s; after 1 s only B is on the 30 beat; no stage time goes backwards |
| FR-004, SC-002 | f10 phone "flick": 8 steps of `scrollBy(0, 30)` with `runFor(100)` between, a `MutationObserver` counting `data-boosted` and `data-smooth` changes per stage | no `data-boosted` change during the steps; no stage's `data-smooth` changes more than once over the whole scroll and settle; after the last step the oracle's stage holds `data-boosted` within 1 s of page time, after exactly one change |
| FR-004 (settle delay) | f10 phone "settle": one scroll, then `runFor(200)`, then `runFor(200)` | `data-boosted` unchanged at 200 ms, on the oracle's stage at 400 ms (`BOOST_SETTLE_MS = 300`) |
| FR-004 (layout) | f10 phone "rotate": `setViewportSize(812, 375)`, settle, then back | `data-boosted` follows the oracle after each settle |
| FR-005, US2-1, SC-003 | f10 desktop "mouse only": `mouse.move(1, 1)`, scroll, settle; `hoverStage` on a stage | `data-boost-mode="mouse"`; never a `data-boosted`; the hovered stage has `data-smooth`, no other; with the pointer away no `data-smooth` anywhere; same at 640 × 400 (where `TOUCH_QUERY` matches by width) |
| FR-005 (cost) | phone benchmark cell 7 (old, laptop, hovered) against cell 4 (new, laptop, hovered) | inside the 006 noise rule |
| FR-005 (hybrid) | f10 phone "mouse wins": `page.mouse.move` over another stage, then away | the hovered stage gets `data-smooth`, the boosted one loses it; when the mouse leaves, the boosted stage gets `data-smooth` back |
| SC-003 | full `npm run e2e` on the desktop project, `npm run scenes`, and the existing hover unit tests (`scene-engine-loop.test.ts` "frame scheduling (R8)", `card-engine.test.ts`) | pass with no test changed (`git diff --stat ed344c8 -- tests/` shows no edited desktop assertion) |
| FR-006, US2-2, SC-004 | f10 phone, reduced motion (project default) | `data-scene-state="still"`; a `data-boosted` may show, never a `data-smooth`; `rafCallsOver500ms` (moved to `helpers.ts`) is 0 |
| FR-006, US2-3, SC-004 | unit "hidden page", "off canvas"; f10 phone "hidden" with `setTabHidden` | no draw while hidden or off screen; `paused`; `rafCallsOver500ms` is 0 while hidden |
| FR-006, US2-4 | unit "governor still"; f10 phone "slow frames" (`performance.now` jumping 20 ms a call, as `f3-robust.spec.ts:430-450`) | `data-scene-detail="2"`, state `still`, no `data-smooth`; the rate never above `HOVER_FPS` |
| FR-006, US2-5, SC-004 | unit "focused empty stage", "gains a friend"; f10 phone "empty on top" | the empty stage has `data-boosted`, no `data-smooth`, no frame asked for it; once a friend joins it wakes to 30 |
| FR-007, US1-4 | f10 phone "taps": `touchscreen.tap` on a head of the boosted stage, then of another stage | `data-reaction` and `scene-name-bubble` as before; no card opens |
| FR-008 | unit "one focus"; f10 phone every check | never more than one `data-boosted`; at most one `data-smooth` once easing is over |
| FR-009 | unit "covered by a bottom box", "by a right box"; f10 phone "card open": tap a bar, settle | no stage under the sheet keeps `data-boosted`; on close and settle the oracle's stage gets it back |
| FR-010, US3-1, SC-005 | phone benchmark (section 3), cells 1-4 | `specs/010-phone-top-scene/performance.md` gives, in plain words, the phone delta, the laptop hover delta, frames per second, stages in view, `data-scene-detail` and the verdict ("within 10 %", "over", or "inside the noise") |
| US3-2 | phone benchmark cells 5 and 6 (one festival, new and old) | the one-scene delta is at most 1.1 × the laptop hover delta, with its own verdict |
| Edge: two segments of one festival | unit "two segments" | only the whole segment wins, cast or not |
| Edge: stage taller than the screen | unit "taller than the band" | never picked |
| Engine gaps (research R2) | unit "set before its stage exists", "reduced motion ends", "farewell ends" | the focus wakes when its stage moves; the loop returns to 12 when it stops |

## 3. Phone benchmark (SC-005)

Only one timed benchmark at a time on the machine. Build the old version in a detached worktree, so no
other checkout moves:

```bash
git worktree add --detach /home/tvincent/code/festival-friend-tracker-010-base ed344c8
npm --prefix /home/tvincent/code/festival-friend-tracker-010-base ci
VITE_SUPABASE_URL= VITE_SUPABASE_KEY= npm --prefix /home/tvincent/code/festival-friend-tracker-010-base run build
VITE_SUPABASE_URL= VITE_SUPABASE_KEY= npm --prefix /home/tvincent/code/festival-friend-tracker-010 run build
```

Serve both in the background, each from its own worktree folder:

```bash
npx vite preview --port 6286 --strictPort    # in festival-friend-tracker-010-base: old
npx vite preview --port 6186 --strictPort    # in festival-friend-tracker-010: new
```

Run:

```bash
node specs/010-phone-top-scene/measurements/phonebench.mjs --mode egl --old 6286 --new 6186 --out /tmp/ratatouille/bootstrap-fft-t/010/phone --reps 2 --window 25000 --settle 5000
node specs/010-phone-top-scene/measurements/phonebench.mjs --mode idle --new 6186 --out /tmp/ratatouille/bootstrap-fft-t/010/phone
```

Then copy the `.json` and `.log` files into `specs/010-phone-top-scene/measurements/`, stop both preview
servers by pid, and remove the base worktree with `git worktree remove`.

Cells (research R12): 1 old phone, 2 new phone, 3 new laptop pointer away, 4 new laptop hovered, 5 new
phone one festival, 6 old phone one festival, 7 old laptop hovered.

Pass rules, main thread, same run: SC-005 (cell 2 - cell 1) ≤ 1.1 × (cell 4 - cell 3); US3-2 (cell 5 -
cell 6) ≤ 1.1 × (cell 4 - cell 3); FR-005 cell 7 and cell 4 inside the 006 noise rule. Cells 2 and 5
have exactly one `data-boosted` and one `data-smooth`; cells 1 and 6 have none. `data-scene-detail` stays
0 in every cell. The idle check counts 0 WebGL pictures.

## 4. Screenshots

No screen changes. Re-shoot the phone states that show scenes (`npm run screenshots`) and open each. A
different pose on the boosted stage is expected; anything else is a bug.
