# Contract: what each step must prove

A step is merged only with the evidence its class requires. "Baseline" is the record made in W0 on `main` 6bba543 (see [data-model.md](../data-model.md)).

## Classes of step

| Class | The step touches | Required evidence |
|---|---|---|
| D | documentation only (book, specs, AGENTS, skills, SCENE.md) | path and command check of every statement touched; `mdbook build` |
| T | tests and test support only | `npm run typecheck`; `npm run test`; full `npm run e2e`; `npm run scenes` when a scene spec is touched; test count per suite equal to baseline minus the listed removals |
| S | `src/`, no screen or scene module | `npm run quick`; unit count check; `npm run build` + `check-bundle`; size check |
| U | a screen module (`features/calendar`, `festival`, `people`, `sync`, `shell`, `components`, `lib`, `index.css`) | class S + capture comparison (screens) |
| G | a scene module (`features/scenes/**`, `domain/motion.ts`, scene constants of `golden-hour.ts`) | class U + gallery comparison + pose record equal + `npm run scenes` + `npm run bench` counts equal |

A wave's pull request additionally needs: `npm run typecheck`, `npm run test`, full `npm run e2e`, green CI (constitution). W3 (storage) adds `npm run pwa`. W10 adds `npm run perf`, `npm run pwa`, `npm run test:sql`.

## Pass rules

- **Capture comparison** (`node scripts/compare-captures.mjs check test-results/screenshots`, pass line `N captures, 0 differ, …, 0 missing, 0 extra`): every capture classed `stable` in the baseline is byte-identical (any decoded difference fails). A capture classed `noisy` is judged by its `cause`:
  - `corner` (the gallery phone cut-out's rounded corner shows the page behind, at either top corner or down its rounded edge: every gallery phone row carries the image below row 11 as box and 15 px) and `antialias` (a few edge pixels; `42`/`43`/`44-code-*-phone` hold two states of the focus ring's edge under load): passes while the changed pixels stay inside `allowance.box` (the union of the boxes seen over the three baseline runs, plus 2 px) and are no more than `allowance.pixels` (the largest count seen);
  - `new-id` (a festival added through the form gets a random id, which seeds its bar colour pair and its stage decor: capture 28): passes whatever the pixel count while every changed pixel stays inside `allowance.box` (a random colour gives any count);
  - `scene-time` (a scene caught in another pose between runs): passes whatever the pixel count while every changed pixel stays inside `allowance.box` (where the cast moved over the three runs, plus 2 px); a change outside it fails; the scene itself is proved by `npm run poses`, and a step that touches a scene module opens these captures side by side with the baseline image. Since the re-recording, the driven captures pin the page clock (`pinClock`: a pose is a function of page time, and the number of `driveUntil` steps before readiness followed machine load), so few rows keep this cause;
  - `layout-race` (still captures under reduced motion whose stages sometimes came out another way under load): passes whatever the pixel count while every changed pixel stays inside `allowance.box`. No row carries it since 2026-12 item 3, which found the cause: a still draw paints at most 2 stills and drew the other stages directly (still accents unposed, other edge pixels), and readiness came before anything painted them, so a capture showed 1, 2 or 3 draws' worth of painting. The engine now reports ready only once every visible still is painted; eleven of the twelve rows went back to `stable`. `30-toast-undo-desktop` was folded as `antialias` instead (a 1–2 level change at the bar end over the stage's right edge, x 1259–1264), with three stable rows that showed the same change when re-recording (`08b-dots-on-calendar-desktop-1920` and both `12-storage-error-banner` desktop rows) and `13c-card-scene-line-desktop` (the « Modifier » focus ring);
  - `scroll` (phone pages of the card-sheet and scrolled-calendar tests, 35, 40, 52, 62, 64: the calendar or the sheet comes back at another scroll position): same rule, with the whole image as box. The `-stage` cut-outs guard the scene for the 40 card, 52, 62 and 64 pages (those cut-outs are `stable`), but 13 phone rows have no pixel guard: `35-scene-click-reaction-phone` (no cut-out; 35b guards the reaction on the card only), the six `40-ambiance-{camp,swim}-{before,during,after}-calendar-phone` pages and their six `-calendar-stage-phone` cut-outs (`scene-time` over the whole clip). Their scenes are guarded only by `npm run poses` (pose record, and the material-order guard where the branch has it) and by the gallery phone rows.
  A missing or extra capture is a failure. The header mandalas are frozen at 0 ms by the capture helpers (`freezeMandalas`), so the header is never noise.
- **Pose record**: exactly equal to `baseline/poses.json`. No tolerance.
- **Bench counts** (`test-results/perf-scenes.json` against `baseline/numbers.json`): exactly equal for the GL object counts (`liveGl`, `cardLiveGl`, memory `before` / `after`), stages and characters, renderer programs, geometries and textures, `glProgramsAfterLoad`, and the whole of `framesHadra`; the per-frame averages of June, Fifty and the card toggle (draw calls and triangles per frame) within 5 %; June's last-frame `rendererInfo` is not compared (a snapshot of whichever frame came last). Frame times are reported only.
- **Size**: total JS and CSS (raw and gzip) and the entry chunk within 1 % of baseline; the set of chunks reached statically from the entry unchanged.
- **Performance** (W10 and any step suspected): existing `@perf` budgets pass; medians within 5 % of baseline, measured with alternating reruns under the same load.
- **Tests**: no test removed except those listed in the step record with the duplicate they repeat or the dead code they exercised; no timeout raised, no sleep, no retry added.
- **Stored data**: the store unit tests (all stored versions) pass unchanged in content; the only edits allowed in them are import paths.

## When a comparison fails

1. Rerun once to rule out a noisy capture not yet classed; if it was noise, add it to the baseline manifest with its allowance and a named cause and say so in the step record.
2. Otherwise find the cause. A real difference is never accepted by widening an allowance.
3. If the cause cannot be removed, the step is dropped or cut smaller; the rest of the wave proceeds without it.

## Step record

One entry per step in `specs/020-codebase-tidy-up/steps.md`:

```markdown
### T0NN — <title>  (class U)
**Searched**: <patterns used> → <n> source files, <n> tests, <n> documents (list or link)
**Changed**: <what, in one or two lines>
**Kept as is**: <copies not merged, nested functions not hoisted, with the reason>
**Evidence**: quick ✔ · build + bundle ✔ (size +0.0 %) · captures 0/123 differ · poses equal · …
**Removed tests**: none | <test> duplicates <test>
```
