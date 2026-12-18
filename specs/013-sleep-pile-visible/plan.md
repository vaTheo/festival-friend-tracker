# 013 Visible sleep pile — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. This file is also the feature's task list: tick each task here in the commit that finishes it.

**Goal:** In the "after" ambiance, sleepers lie in a cuddly head-to-toe pile where every sleeper's head and shirt stay visible.

**Architecture:** One pure layout function (`pileSlots` in `src/features/scenes/engine/ambiances.ts`) is rewritten: no stacking layers, rows in depth, alternating head side, rows shifted so heads fall into gaps. A unit check projects each sleeper's head and torso through the stage camera and ray-casts which character is seen first. Pose variety is seeded per sleeper. Shared by all seven scenes.

**Tech Stack:** TypeScript strict, three.js (scene graph only in tests, no renderer), Vitest, Playwright.

**Spec:** `specs/013-sleep-pile-visible/design.md` (owner-approved 2026-12-14); parent requirement 006 FR-024 in `specs/006-living-scenes/spec.md`.

## Global Constraints

- Worktree `/home/tvincent/code/festival-friend-tracker-013`, branch `013-sleep-pile-visible`; Playwright/vite ports `FFT_DEV_PORT=5371 FFT_PREVIEW_PORT=6371`; headless only.
- Visibility rule: every sleeper's head and torso (shirt) visible; arms and legs may overlap others; characters keep their size (`bounds.characterScale` unchanged).
- Poses stay a pure function of (time, cast, change, clicks, bounds) (006 FR-014): randomness only through `ctx.rng(label)`.
- Group sizes 1 to 12 must pass the visibility check; 15 must still lay out on stage (D72: shown, untested for looks).
- No hard-coded colours (Golden Hour tokens only), no new draw cost, no lower resolution (ADR-0009/0010).
- Code style: 2 spaces, single quotes, no semicolons, `@/` imports, no `any`, 1-2 line "why" comments.
- Every scene change updates its `SCENE.md` in the same commit; tests red before green; no sleeps or longer timeouts.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; subjects `013 Tn: ...`.

## Review Focus

1. **12 people on the tiny stage (90 px phone one-day cell):** depth may not hold enough rows; expected: still passes by using the whole ground depth (`roomy` ground, `bounds.back..front`), never by shrinking. If it truly cannot pass, stop and report to the owner instead of loosening the rule. Pinned by Task 1's robustness test.
2. **The card stage (343×220):** a different aspect from calendar stages; expected: same rule. Pinned by Task 1 (`SIZES.card`).
3. **Cast change mid-pile (a friend joins or leaves):** stayers glide to new slots without crossing through heads for long; expected: no jumps (existing 60 Hz test) and the settled pile passes the check. Pinned by Task 1 step adding a settled-after-change case.
4. **Outfit items (hats, backpack on the back, hand items):** a neighbour's hat may poke over a head; expected: still counted as covering, so slots leave room. Pinned by Task 1 (ray-cast hits include every mesh under a character root, items included, using a cast with outfits from `ambiance-outfits.test.ts`'s helper).
5. **Variety touches (arm over neighbour):** an arm reaching across must not land on a head or torso; expected: check passes at the times sampled. Pinned by Task 2 (same check after variety).

---

### Task 1: Head-to-toe pile with a screen-space visibility check — done (revised: layers + sitters, see design.md "Revision")

**Files:**
- Create: `tests/unit/scenes/sleep-visibility.ts`
- Modify: `tests/unit/scenes/ambiances.test.ts` (expose the camera from `direct`, new tests, replace the "a heap" layout test)
- Modify: `src/features/scenes/engine/ambiances.ts` (`pileSlots`, `PileSlot`, `sleeperPose`, constants)
- Modify: `src/features/scenes/engine/characters.ts:274` (name the torso mesh `'torso'` so tests find it)

**Interfaces:**
- Produces: `interface PileSlot extends Spot { lift: number; dir: -1 | 1 }` (replaces `layer`); `pileSlots(ground: Ground, pile: Spot, n: number, body = 1.4): PileSlot[]` (same signature).
- Produces (tests): `hiddenParts(characters: readonly Character[], camera: THREE.Camera, tag: string): string[]` in `tests/unit/scenes/sleep-visibility.ts`, returning one message per head or torso more than `MAX_COVERED = 0.25` covered.

- [x] **Step 1: Write `hiddenParts`.** For each visible character A and each of its two parts (`A.head`, the mesh named `'torso'` under `A.body`): take the part's world `Box3`, project its 8 corners to NDC with `camera`, sample a 7×7 grid over the projected rect; for each point `raycaster.setFromCamera(ndc, camera)` and `intersectObjects(all character roots, true)`; skip points that hit nothing or hit only invisible meshes; the point is covered when the first visible hit's owning character (walk `.parent` up to a root) is not A. Covered fraction = covered / hit points. Report `${tag} #${i} head 0.41 covered` style messages when fraction > 0.25 (AABB grid corners outside the silhouette are why 0 is not the bar).

- [x] **Step 2: Write the failing tests** in the `after: the sleep pile` describe of `ambiances.test.ts`; add `camera: THREE.Camera` to `Direct` (the `background.camera`, `updateMatrixWorld()` after `fit`).

```ts
// Regression (backlog 9): five friends asleep in every scene, nobody's head or shirt covered
test.each(KEYS)('%s: five sleepers, every head and shirt visible', (key) => {
  const d = direct(key, 'after', castOf(5), SIZES.medium)
  const found: string[] = []
  for (const t of [1, 4.2, 7.7]) { d.pose(t); found.push(...hiddenParts(d.characters, d.camera, `t=${t}`)) }
  expect(found.slice(0, 8)).toEqual([])
})

// Robustness: 1 to 12 sleepers, every stage size (tiny phone cell to wide, the card)
test.each(KEYS)('%s: 1 to 12 sleepers at every size, every head and shirt visible', (key) => {
  const found: string[] = []
  for (const [name, size] of Object.entries(SIZES))
    for (let n = 1; n <= 12; n++) {
      const d = direct(key, 'after', castOf(n), size)
      for (const t of [1, 7.7]) { d.pose(t); found.push(...hiddenParts(d.characters, d.camera, `${name} n=${n} t=${t}`)) }
    }
  expect(found.slice(0, 8)).toEqual([])
})
```

Also: a settled-after-change case (`joining(6, 3)` and `leaving(6, 0, 3)` on `tiny` and `medium`, posed at `3 + 4`, `hiddenParts` empty), and an outfits case (5 sleepers wearing hats and backpacks, built with the outfit cast helper used by `ambiance-outfits.test.ts`). Replace `pile slots: one per person, a heap` with `pile slots: one per person, on the ground, heads alternate` asserting `slots.length === n`, every `lift <= 0.12`, and neighbours in a row having opposite `dir`, for `n` in `[1, 2, 3, 4, 6, 10, 12, 15]`.

- [x] **Step 3: Run and see red.** `npx vitest run tests/unit/scenes/ambiances.test.ts` → the five-sleeper and 1-to-12 tests FAIL with "head … covered" messages; the slots test fails on `lift`.

- [x] **Step 4: Rewrite `pileSlots`.** Drop `LAYER_Y`, `MAX_ROWS` and layers. Per row, bodies lie along x at a pitch below `body` (head-to-toe lets them overlap at the legs); slots per row = what fits the ground width; rows = `ceil(n / perRow)`, spaced in depth over the whole ground depth (`ground.back..ground.front`) as far apart as it allows; odd rows shifted by half a pitch so a head sits over the gap of the row in front; `dir` alternates along a row and flips between rows; the pile stays centred on `pile` clamped to the ground. `lift` is a small height (≤ 0.12) only where the layout puts a head on a neighbour's legs. `sleeperPose` uses `y: slot.lift`. Tune pitch and spacing until the tests of Step 2 pass; keep the existing on-stage, under-the-bars and 60 Hz tests green.

- [x] **Step 5: Run and see green.** `npx vitest run tests/unit/scenes` → all PASS. `npm run typecheck` → no errors.

- [x] **Step 6: Scene notes in the same commit.** In `specs/006-living-scenes/scenes.md` (lines ~92-96, ~126) and each of the seven `src/features/scenes/scenarios/<scene>/SCENE.md`: the "after" description becomes "asleep in a cuddly head-to-toe pile, every head and shirt visible", plus a journal line `2026-12-14 (013): sleep pile head-to-toe, every head and shirt visible`.

- [x] **Step 7: Commit** (tick Task 1 here): `git add` the four files above, `scenes.md`, the seven `SCENE.md` and this plan, `git commit -m "013 T1: head-to-toe sleep pile, every head and shirt visible"`. Task 2 adds its own `SCENE.md` journal line if it changes what a viewer sees.

### Task 2: Seeded pose variety in the pile — done (cuddles: arms to the partner, sitters lean)

**Files:**
- Modify: `src/features/scenes/engine/ambiances.ts` (`sleep()` and the per-sleeper seed next to `phases`)
- Modify: `tests/unit/scenes/ambiances.test.ts`

**Interfaces:**
- Consumes: `PileSlot` from Task 1 (`dir` tells which side the neighbour is on).
- Produces: nothing used elsewhere.

- [x] **Step 1: Write the failing test** `after: sleepers do not all lie the same way`: 8 sleepers on `medium`, posed at t=4.2; collect per sleeper the rounded tuple (`armL.rotation.z`, `armR.rotation.z`, `legR.rotation.x`, `head.rotation.z`); expect at least 3 distinct tuples. Built twice → identical (the existing "same inputs, same picture" covers positions; this test also compares the tuples).

- [x] **Step 2: Run and see red** (today only arm-over-head varies): `npx vitest run tests/unit/scenes/ambiances.test.ts -t "do not all lie"` → FAIL.

- [x] **Step 3: Implement** in `sleep()`: from `ctx.rng(\`sleep:${id}\`)` pick per sleeper one touch among: an arm reaching towards the neighbour's side (`dir`) lying over its legs, the top leg bent, the head tilted towards the neighbour; keep breathing, dream kick and arm-over-head. Amplitudes small enough that Task 1's visibility tests stay green.

- [x] **Step 4: Run and see green.** `npx vitest run tests/unit/scenes` → all PASS (visibility included).

- [x] **Step 5: Commit** (tick Task 2): `git commit -m "013 T2: seeded pose variety in the sleep pile"`.

### Task 3: Spec and book follow the new pile — done (book has no pile text)

**Files:**
- Modify: `specs/006-living-scenes/spec.md` (FR-024, the US acceptance "they sleep in a pile", the clarification line 43)
- Modify: `book/src/specs/architecture/050-scene-overlay.md` only if it describes the pile (grep `pile`)
- Modify: `/home/tvincent/.claude/projects/-home-tvincent-code-festival-friend-tracker/memory/backlog-tasks.md` item 9 when merged (outside the repo)

- [x] **Step 1:** Replace "asleep in a pile" with "asleep in a cuddly head-to-toe pile where each sleeper's head and shirt stay visible (013)" in FR-024, and the same meaning in the other lines. No visible UI text changes, so `contracts/ui.md` is untouched.
- [x] **Step 2:** `grep -rn -i "pile" specs/006-living-scenes src/features/scenes/scenarios book/src` → every hit matches the new behaviour.
- [x] **Step 3: Commit** (tick Task 3): `git commit -m "013 T3: spec and book follow the visible sleep pile"`.

### Task 4: Captures and gates

**Files:**
- Modify: `tests/e2e/screenshots.spec.ts` (a twelve-friend "after" capture next to test `40 ambiance`)

- [x] **Step 1:** Add test `41 sleep pile twelve ${scene}` for `swim` and `camp`, same flow as `40 ambiance` with `ambiance = 'after'` and a twelve-friend variant of `fiveFriendsAt(scene)`, shooting `41-sleep-pile-twelve-${scene}-card-stage` and the calendar stage, `deviceScaleFactor: 2`.
- [x] **Step 2:** Run gates in the worktree: `npm run typecheck`, `npm run test`, `FFT_DEV_PORT=5371 FFT_PREVIEW_PORT=6371 npm run e2e -- --workers=2`, `npm run screenshots`, `npm run scenes`, `npm run build`, `node scripts/check-bundle.mjs`. Known flakes: `f2-participants.spec.ts:46`, `f6-cast.spec.ts:88`, `:106`; rerun any other failure alone and on plain main.
- [x] **Step 3:** Open `40-ambiance-*-after-*` and `41-sleep-pile-twelve-*` captures (desktop and phone); every face and shirt colour readable, the pile looks like a cuddle, not a parade. Fix and repeat until clean.
- [x] **Step 4: Commit** (tick Task 4): `git commit -m "013 T4: twelve-friend sleep pile captures"`, then the push/PR/merge flow of the session brief. (done: test `41 sleep pile twelve` is in `tests/e2e/screenshots.spec.ts`; merged as PR #19.)

### Task 5: Revision 2 — spoons, nobody floats (owner, after the captures) — done

Owner on the 12-friend captures: layers floated; then spoons the same way, a head on the others' legs,
sitters behind, face only (design.md "Revision 2"). Owner calls on the way: hats may cover a little more
("kind of fun"); the lagoon's short bank holds 6 to 7 on its smallest stages, past that faces may overlap
(option B; the jetty seats tried in between were removed: a seated friend there hid the pile's faces).

- [x] Tests first: "nobody floats" (red on the layers), "spoons the same way", "an arm over the one in
  front", face-only ray check (costumes up to 35 %), "swim: no face behind the waterfall cliff" (red).
- [x] `pileSlots`: spoons in a face staircase, at most one on the front one's legs (a second lay past the
  feet, on nothing; that one is pitched, feet on the ground and head on the front one's lap, not lifted whole), sitters behind the bodies with an adaptive step, faces kept near the clear strip,
  a squeezed fallback that never puts two friends on one spot.
- [x] Swim `ambianceSpots` stops before the waterfall's cliff.
- [x] scenes.md, the seven SCENE.md, spec 006 FR-024 follow.
