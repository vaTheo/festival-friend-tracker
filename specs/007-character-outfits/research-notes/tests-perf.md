# Research notes: tests and cost (feature 007, character outfits)

Topic: how to prove the outfits work (unit, e2e, captures, pixels) and how to measure SC-004.
Read only. Nothing was run. Paths are relative to the 007 worktree.

## Q1. Unit tests: one shared outfit check, run inside every scene's existing pose sweep

**Decision**
- Add one shared test helper, `tests/unit/scenes/outfit-checks.ts`. It takes the posed characters and
  the stage `Bounds` and returns a list of problems, like the scene harnesses do today.
- It checks four things on every sampled pose:
  1. **Follows the body.** Each worn item is a child of the right body group (head, body, armR, root).
     Its offset in that group's local frame does not change between poses (only its own swing part moves).
  2. **Inside the stage.** The item's world box stays between the stage edges (`b.left - SIDE_MARGIN`,
     `b.right + SIDE_MARGIN`), with the same small tolerance as the feet check.
  3. **Below the bar band.** The top of the character's world box, items included, stays under
     `b.ceiling(z) + 0.02`. This replaces the fixed `HEAD_TOP = 0.33` for characters that wear items.
  4. **Set aside in two-hand acts.** During an act marked as two-handed, the hand item is not under an
     arm group. It sits on the ground (y near 0), inside the stage, within about one character width of
     its owner. Outside those acts it is back in the hand.
- Call the helper from the existing "inside the stage, under the bars" sweep of each of the 7 scenes,
  with a second cast: everyone in the **tallest and widest outfit** (elf hat or antennae, totem or
  didgeridoo, wings, flamingo ring, bracelets, glasses). Same sizes (tiny, narrow, medium, wide, card),
  same group sizes (1, 2, 5, 8, 12, 15), same quarter-second steps.
- Add a one-hand pass per hand item: one person per item (totem, poi, chai, didgeridoo) over a whole
  act cycle, so each item meets every two-hand act of the scene.
- Each scenario exports which of its acts are two-handed (a flag on the act, or a list). A unit test
  compares that list with a list written by hand in the test, taken from the scene's `SCENE.md`
  (FR-020). Code and `SCENE.md` then cannot drift apart.
- Small focused tests, one file `tests/unit/scenes/outfits.test.ts`:
  - each of the 17 items builds, sits on the right place, and is parented to the right group;
  - item motion: the elf hat tip and bell angle differ between two dance times; antennae, wings and poi
    move; with reduced motion (the `instant` / still path) nothing moves;
  - glow: LED ears and bracelets use an unlit or emissive look in "after" only;
  - topless: no shirt mesh in the person's colour, a torso in the skin tone;
  - "Ma couleur" shirt follows the person colour; a fixed shirt colour does not;
  - surprise look: same person id gives the same outfit on two builds; over 200 ids every item shows
    at least once (variety);
  - an unknown item id draws as "Rien" and does not throw.
- Extend `tests/unit/living-stage.test.ts`: same outfit means nothing rebuilt; an outfit change rebuilds
  the cast only, never the decor (like "a new shirt colour rebuilds the cast").
- Extend `tests/unit/scene-batching.test.ts` with a cheap cost guard (see Q5).

**Rationale**
- Every scene already has a pose sweep with the same shape: `problems()` per frame, over a cycle, for
  each size (`tests/unit/scenes/living-festival.test.ts:189-212`, `:312-327`). Adding a second cast reuses
  it at no design cost.
- The bar check is a fixed constant today: `HEAD_TOP = 0.33` in eight files
  (`living-festival.test.ts:33`, `camp.test.ts:33`, `games.test.ts:32`, `dance-circle.test.ts:34`,
  `ambiances.test.ts:43`, `parade-harness.ts:26`, `spin-jam-harness.ts:29`, `swim-harness.ts:27`).
  An elf hat tip, antennae or a raised totem go above it. A constant would hide the very bug SC-005
  is about. A measured world box does not.
- The 006 top hat already rises above 0.33 in head units (crown at y 0.3, scaled cylinder,
  `src/features/scenes/engine/characters.ts:262-269`), so the measured box is the honest check anyway.
- Today's accessories are children of the head or body groups (`characters.ts:248-279`), so "follows
  the body" is mostly a parenting test. The risk is the set-aside path, which may move an item to
  world space. The offset check catches an item left behind.
- The current tests check the shirt colour by finding the first torso mesh
  (`living-festival.test.ts:253-256`). Topless and fixed shirts break that test on purpose; it must
  change to the new rule (shirt = chosen colour, or none).
- Rules followed: 3-line Given/When/Then before each test, red before green (`tests/AGENTS.md:22-29`).

**Alternatives considered**
- Keep `HEAD_TOP` and add a per-item height table. Rejected: two sources of truth, and it misses tilted
  items (a totem leaned in a dance).
- Test every item in every scene with its own test (17 x 7 = 119 tests). Rejected: the tallest-outfit
  cast plus one pass per hand item covers the same risks in about 14 sweeps.
- Pixel checks for everything. Rejected: slow on software GL; pixels are kept for SC-005 only (Q3).

**Risks**
- `Box3.setFromObject` on 15 characters at every 60 Hz sample may slow the "60 Hz sampler" tests. Use
  the box only in the quarter-second sweeps; keep the 60 Hz sampler on positions.
- Narrow stages are tight (free height 95 of 150 px, `living-festival.test.ts:24-31`). A totem may not
  fit standing up. The test will say so early; the item design must lower or tilt it, not the test.
- The shared helper must not import the scene harnesses (they differ per scene); give it only
  characters, bounds and the act name.

## Q2. E2E: picker, scenes and sync, cheap by default

**Decision**
- `tests/e2e/f7-picker.spec.ts` (both projects, WebGL off by default, so no scene cost):
  - opens from "Personnage" on the People screen and from "Mon personnage" in the identity menu;
  - right arrow three times on the head row shows the third item name; wrap to "Rien" and back;
  - "Au hasard" changes rows but saves nothing (`storedData` unchanged);
  - "Annuler", Escape and closing save nothing; "Enregistrer" writes the outfit on the person;
  - keyboard only: arrows are buttons named like "Tête : suivant", the current choice is announced;
  - phone 375 x 812: no horizontal scroll, each arrow at least 44 x 44 px (measure the box);
  - without WebGL: names and plain text shown, save still works (FR-018);
  - person deleted in a second tab while the picker is open: the picker closes, nothing saved.
- One picker test with WebGL on checks the preview follows a change within 100 ms (FR-005). Read a
  marker on the preview (for example `data-outfit` with the current choices), not pixels.
- `tests/e2e/f7-outfit-scenes.spec.ts` (desktop, `hellfestOnlyData`, clock installed): save an elf hat
  for Théo, then `page.clock.runFor(1000)`; the stage marker shows the new outfit (SC-003, FR-008).
  Add the outfit (or a short hash of it) per character to the stage marker read by `sceneStages`
  (`tests/e2e/helpers.ts:112-140`, `src/features/scenes/SceneOverlay.tsx:88-90`), so the test needs no
  pixels.
- `tests/e2e/f7-identity.spec.ts`: two people with the same outfit and shirt; hover shows each name
  bubble in the person's own colour; attendance dots and bars keep each person's colour (SC-006,
  FR-013). The bubble colour also has a unit test next to `tests/unit/scenes/name-bubbles.test.tsx`.
- `tests/e2e/f7-sync.spec.ts` with `FakeSupabase`, `mockSupabase` and `openJoined` (WebGL off):
  an outfit saved on device A reaches device B after one cycle; two offline edits of the same person,
  the later save wins; old data opens and is not rewritten until someone saves (SC-007, FR-015);
  an unknown item from the server is kept in `fft:data` unchanged.
- Unit tests carry the rest: schema and store (migration, unknown item kept, `updatedAt` on save),
  sync merge (latest wins on the person), picker component (Testing Library: wrap, random, cancel).

**Rationale**
- `seed()` turns WebGL off unless asked, and a sync spec opens devices with WebGL off on purpose
  (`tests/AGENTS.md:42`, `:45`). The picker and sync flows do not need scenes, so they stay fast.
- A scenes test must stay under about 15 s with six workers (`tests/AGENTS.md:43`). Marker reads plus
  `fastForward` / short `runFor` keep it there (`tests/AGENTS.md:40-41`).
- Stage markers already expose scene, cast and characters for tests (`tests/AGENTS.md:19`); adding the
  outfit is the same pattern.

**Alternatives considered**
- Prove "within one second" by pixels. Rejected: two software-GL loads per check, about the cost of one
  `f6-pixels` test each (`tests/e2e/f6-pixels.spec.ts:114-117`).
- A sync test on two real browser contexts with WebGL on. Rejected: pays scene start-up for nothing.

**Risks**
- The preview needs a WebGL surface. If it gets its own context, the page may hold two. Assert the
  context count stays 1 if the design shares the overlay (ADR-0006), or 2 at most while the picker is
  open, in the WebGL picker test.
- The "within 100 ms" check under the fake clock measures page time, not real time. Real speed is
  covered by the bench (Q5), not by e2e.

## Q3. Pixels: SC-005 "never covers the bar band" proved per scene

**Decision**
- New opt-in suite `tests/e2e/f7-pixels.spec.ts`, tag `@scenes` like `f6-pixels`, desktop only, 2x.
- One test per scene (7): 8 friends in the tallest outfit against the same 8 friends with every place
  on "Rien". Bars hidden. Then: changed pixels in the bar band = 0 (minus the 2 px MSAA edge), and
  changed pixels on the stage above a floor (the items are drawn).
- One test for FR-013: a person with a fixed shirt colour is recoloured on the People data; the shirt
  pixels do not move. The mirror test with "Ma couleur" is the existing recolour test.

**Rationale**
- `f6-pixels` already proves "nothing of the cast in the bar band" by difference, with reduced motion
  for a still, repeatable picture (`tests/e2e/f6-pixels.spec.ts:8-12`, `:96-112`). Comparing "full
  outfit" with "no items" isolates exactly the items.
- Each test costs two software-GL loads, so one test per scene keeps each one short
  (`f6-pixels.spec.ts:114-116`).

**Alternatives considered**
- Pixel test per item per scene. Rejected: 119 double loads. The unit box check covers every item and
  pose; pixels confirm the real drawing per scene.

**Risks**
- Reduced motion shows one neutral pose. A tall item raised in a dance is only covered by the unit
  sweep. Accept: the unit sweep is the main proof, pixels are the cross-check.

## Q4. Captures: a matrix that samples 17 items x 7 scenes x 3 ambiances without exploding

**Decision** (all through `shoot()` / `shootDriven()`, at most three captures per test)

| Group | What | Count |
|---|---|---|
| A. Everyone dressed, per scene | `50-outfit-<scene>`: Hellfest, 8 friends, outfits that together cover all 17 items and the 3 shirt kinds; desktop and phone (narrow class), plus the 1920 copy on desktop | 7 tests, both projects |
| B. Every item, one at a time | `51-item-<item>`: the picker preview of one character wearing that item, cut out at 2x; desktop | 17 cut-outs in 6 tests (3 each) |
| C. Ambiances | `52-outfit-camp-<before/during/after>`: the group of A in Le camp, card stage cut-out at 2x (sleep pile at night shows the glowing ears and bracelets) | 3 tests, both projects |
| D. Picker | `53-picker` default, `53b-picker-elf-hat-topless`, `53c-picker-no-webgl`, `53d-people-personnage`, `53e-identity-mon-personnage` | 5 tests, both projects |
| E. Hand items set aside | `54-totem-planted`: one friend with a totem in a two-hand act (Le festival vivant, alone, juggling), clock driven to that act | 1 test, desktop |

- Outfit split for group A (8 people x 6 places): head — the 8 head items, one each; face — glasses on
  4; hand — totem, poi, chai, didgeridoo, twice each; back — wings on 4, backpack on 4; waist — ring on
  4; wrists — bracelets on 4. Shirts: "Ma couleur" on 3, an app colour on 3, topless on 2.
- Total: about 7x2 + 6 + 3x2 + 5x2 + 1 = 37 tests, about 60 pictures with the 1920 copies. The full
  matrix would be 17 x 7 x 3 = 357.

**Rationale**
- Items hang on body groups, so an item looks the same in every scene; what changes per scene is the
  pose and the acts. Group A covers pose per scene, group B covers each item's shape, group C covers
  light per ambiance, and the unit sweep covers the rest numerically.
- Sizes: the calendar stage on desktop is medium, the phone is narrow, the card and the 1920 copy are
  wide (`tests/AGENTS.md:54`, `:57`; `tests/unit/scenes/living-festival.test.ts:24-31`).
- 006 already follows this shape: one capture per scene key on both projects, and ambiances only on two
  scenes with 2x cut-outs (`tests/e2e/screenshots.spec.ts:496-504`, `:606-638`).
- The three-captures rule (`tests/AGENTS.md:60`) sets the split of group B.
- The picker preview is the cheapest close-up: one page load, arrows switch the item, no scene to drive.

**Alternatives considered**
- One capture per item inside a scene (17 page loads with scene start-up). Rejected: slower, and a crowd
  or a pose can hide the item; the preview shows it plain.
- All three ambiances for every scene (21 tests). Rejected: ambiance changes light and decor, not items;
  only the glow items differ, and Le camp's sleep pile shows them.

**Risks**
- The preview pose is neutral, so group B does not show motion. Motion is in the unit tests and in
  group A (driven clock, not reduced motion).
- In group A, 8 dressed people may overlap on a narrow phone stage. That is the real case; look at the
  card cut-out when an item is hidden.
- Some captures read random acts. Use `fiveFriendsAt`-style fixed data and a fixed driven time so a
  re-run gives the same picture.

## Q5. SC-004: measure "+10 % at most" with the existing appbench, short, headless on the real GPU

**Decision**
- Copy `specs/006-living-scenes/measurements/app/appbench.mjs` to
  `specs/007-character-outfits/measurements/app/appbench.mjs`. Change only the data and the labels:
  - "old" = the 006 build (the 007 branch base, `43babe5`, or `main` once 006 is merged);
    "new" = the 007 build. Both production builds, served by `vite preview` on two ports.
  - Same page: 16 festivals over four weeks, 1 to 8 friends each, 10 people, 1280 x 800 at 2x.
  - New flag `--outfits full`: on the new build every person wears an item in every place, with the
    heaviest choices (wings, totem or didgeridoo, elf hat or antennae, glasses, flamingo ring, bracelets).
  - Seed each build with a document it reads without a banner: the old build gets the same document
    without outfits (version 3); the new build gets its own version with outfits.
  - Abort the cell if the renderer string does not contain "Iris" (a silent fall back to software
    would make the numbers meaningless).
- Cases: ambient (pointer away) and hover (one stage at 30 fps), as in T132. Optional third engine
  "new, no saved outfit" (surprise looks), to split the cost of the feature from the cost of full
  outfits.
- Short run: `--reps 2 --window 15000 --settle 3000`, interleaved, order swapped on the second repeat.
  About 2.5 to 3 minutes for 8 cells (T132 took 4 min 40 s with 25 s windows:
  `specs/006-living-scenes/measurements/app/option-b.json`, `started` 21:19:04, `finished` 21:23:44).
  If the result lands between +7 % and +13 %, run again with `--reps 4 --window 25000`.
- Pass rule: for both cases, mean main thread (new) <= 1.10 x mean main thread (old) **from the same
  run**, and graphics process (new) <= 1.10 x old. Report draw calls per picture too; they should
  hardly move (batching).
- Do not compare with the T132 table in `performance.md`. Re-measure the 006 build in the same run.
  The T132 numbers (ambient 15.8 %, hover 21.8 % main thread;
  `specs/006-living-scenes/performance.md:230-236`) only say what order of size to expect.
- Run it alone on the machine. The script already takes the shared bench lock (`appbench.mjs:211`);
  also check the load average before starting and stop if another build or test run is going.
- Results: append a section "In the app (007)" to a 007 `performance.md` (or the 006 page), with the
  `.log` and `.json` next to the copied script.
- Cheap guard in `npm run test`: in `tests/unit/scene-batching.test.ts`, 8 people in full outfits add
  at most one draw per item kind without multi-draw, none with multi-draw (one `BatchedMesh` for every
  opaque part), and each item adds at most two scene-graph nodes per character. This catches a costly
  item at once, without the GPU.

**Rationale**
- The tool exists and was trusted for 006: headless Chromium with ANGLE over EGL reaches the real Intel
  card without a window (`appbench.mjs:182-184`), which fits the owner's rule of no browser window. It
  measures main thread and processes from CDP and /proc, and counts multi-draw calls
  (`appbench.mjs:49-76`, `:142-180`).
- Its data builder is one small function (`appbench.mjs:24-40`), so full outfits are a few lines.
- The noise rule says never to compare two runs or two days, and under 10 % on the main thread is noise
  (`performance.md:47-48`, `:313-314`). SC-004's 10 % is at the noise edge, so only an interleaved
  same-run comparison can decide it. T132's two repeats agreed within 3 %, so 2 repeats are enough
  for a clear result (`option-b.log`: new ambient 15.61 / 15.97 %, new hover 21.89 / 21.73 %).
- 006 unknown fields are dropped when read (`src/domain/schema.ts:196-205`), but a document with a
  newer version opens read-only with a banner (`src/storage/store.ts:206-212`). A banner would change
  the page, hence one document per build.
- Most of the cost is three.js updating every small object each picture (`performance.md:24-27`). So
  the number of item nodes per character matters more than triangles. Items built as one merged
  geometry per kind, like the hand props, batch into one draw (`src/features/scenes/engine/hand-props.ts:1-4`).
- The SwiftShader `@bench` in `tests/e2e/perf-scenes.spec.ts` only reports, never fails
  (`perf-scenes.spec.ts:8-17`); it can get a full-outfit case later, but it does not measure the real
  card, so it cannot decide SC-004.

**Alternatives considered**
- The prototype method (visible window, `--gpu hw`). Rejected: refused by the session check and by the
  owner's no-window rule (`performance.md:221-226`).
- The SwiftShader `@bench` only. Rejected: software numbers are not the laptop's numbers.
- 25 s windows by default. Kept only as the second step when the result is close.

**Risks**
- `appbench.mjs` imports its helpers by absolute path from another worktree
  (`appbench.mjs:9`: `festival-friend-tracker-opt-combined/spike/bench/lib.mjs`). If that worktree is
  removed, the bench breaks. Check it exists before the run; if it is gone, copy `lib.mjs` next to the
  script.
- The page dates come from the real date (`appbench.mjs:24-28`); a run near a month edge still works
  ("Aujourd'hui" jumps there), but the hovered festival must still be `f7` with 8 friends.
- The 006 numbers were taken before 006 was merged. The "old" build must be the exact 006 head that 007
  starts from, or the comparison mixes two changes.
- If items push the hover case over +10 %, the first lever is item node count (merge parts), then the
  ambient rate (`performance.md` "If more optimisation is needed later").
- Phones are not measured (as in 006). The owner checks a real phone after release (spec Assumptions).
