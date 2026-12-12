# Performance: Character outfits (SC-004)

**Verdict: pass.** With every character wearing one of the costliest items, the page costs about 2 to
3 % more on the main thread and 0 to 2 % more in the graphics process than the same page in feature
006. The limit is +10 %. The draw calls per picture do not change. No lever from plan.md was needed.

## Method (research R32, T164)

- Tool: `measurements/app/appbench.mjs`, a copy of the 006 T132 bench
  (`specs/006-living-scenes/measurements/app/appbench.mjs`) with a new flag `--outfits costly` and an
  optional `--plain` cell. Helpers come from `festival-friend-tracker-opt-combined/spike/bench/lib.mjs`
  (bench lock, `/proc` CPU, page probe).
- Old = 006 head `94ec6ed` (`006-living-scenes`), built in a temporary worktree that was removed
  afterwards. New = 007 at `9bb05ea` (T163). Both are production builds (`vite build`) with no Supabase
  variables, served by `vite preview` on ports 6286 (old) and 6186 (new).
- Page: 16 festivals over 4 weeks, 1 to 8 friends each, 10 people, 1280 × 800 at 2x. Hover lands on
  Festival 8 (`f7`, 8 characters). The old build gets a version 3 document. The new build gets version 4,
  with every person in `{ shirt: 'own', item }`, where the item cycles through wings, totem and poi
  (`data-outfits` confirmed on the stage, for example `p0=#DC2626|wings`). "new-plain" is the 007 build
  with the version 3 document: nobody wears anything.
- Headless Chromium on the real Intel Iris Xe through ANGLE over EGL. No window was opened (D75). Every
  cell reported `ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL ES 3.2)`. The bench now
  stops a cell if the renderer is not the Intel GPU.
- `--reps 2 --window 15000 --settle 3000`, interleaved, with the order reversed on the second repeat.
  The run was 2026-12-12 from 04:42 to 04:47 UTC. Machine load went from 2.9 down to 0.5 during the run.
  Raw data: `measurements/app/costly.json` and `costly.log`.

```bash
node specs/007-character-outfits/measurements/app/appbench.mjs --mode egl --old 6286 --new 6186 \
  --out <dir> --outfits costly --plain --reps 2 --window 15000 --settle 3000
```

## Results (mean of 2 repeats, same run)

| Case | Build | Main thread | Graphics process | Renderer process | Draw calls / picture | Pictures / s |
|---|---|---|---|---|---|---|
| ambient | old (006) | 14.98 % | 18.00 % | 27.05 % | 125.6 | 12 |
| ambient | new, costly outfits | 15.34 % | 18.35 % | 26.45 % | 125.6 | 12 |
| ambient | new, no outfits | 14.93 % | 17.35 % | 28.05 % | 125.6 | 12 |
| hover | old (006) | 19.63 % | 24.85 % | 34.40 % | 63.5 | 30 |
| hover | new, costly outfits | 20.27 % | 24.90 % | 35.20 % | 63.5 | 30 |
| hover | new, no outfits | 19.36 % | 24.15 % | 32.55 % | 63.6 | 30 |

New with costly outfits, divided by old (the limit is 1.10):

| Case | Main thread | Graphics process |
|---|---|---|
| ambient | 1.024 | 1.019 |
| hover | 1.033 | 1.002 |

Both repeats agree. The spread between them is under 0.6 points on every figure. That puts the result
well below the +7 % mark at which R32 asks for a longer rerun (`--reps 4 --window 25000`), so no rerun was
done.

## In plain words

- Wings, totems and poi on every character add no draw call: the draw count per picture is the same as in
  006 (125.6 ambient, 63.5 hovered).
- The items cost about 0.4 points of main thread when ambient and 0.6 to 0.9 points when hovered, which
  is 2 to 3 %. That is close to the noise between repeats.
- "New, no outfits" is as cheap as 006, or a little cheaper. Removing the seeded accessories (crown,
  top hat, fringe) gave back about what a plain cast had cost before.
- The levers in plan.md were not needed: merge parts, skip stowed copies, bake rigid items.

## Reference only (other runs, other method)

006 T132 (`specs/006-living-scenes/performance.md`, "In the app") gave 15.8 % / 18.0 % ambient and,
with R8 option b, 21.8 % / 25.2 % hovered, for main thread and graphics process. Those figures match
today's 006 cells within the noise between runs. Only the same-run comparison above decides SC-004.
