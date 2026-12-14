---
description: "Task list for feature 007 character outfits"
---

# Tasks: Character outfits

**Input**: design documents in `specs/007-character-outfits/` (spec.md, plan.md, research.md, data-model.md, contracts/ui.md, contracts/storage.md, quickstart.md)
**Prerequisites**: feature 006 finished and reported; branch `007-character-outfits` rebased onto the final `006-living-scenes` (T137).
**Tests**: tests first for every behaviour (project rule, `tests/AGENTS.md`): write the failing test, see it fail for the expected reason, then implement.
**Model tags (D74)**: `{opus}` for hard or reflective work (data rules, engine, items, scenes, picker logic, bench analysis, final review); `{sonnet}` for simple well-specified work, docs and every review. Each batch closes with a `{sonnet}` review; an `{opus}` agent fixes what it finds.

## Format: `[ID] [P?] [Story] {model} Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 picker, US2 outfits in the scenes, US3 recognition, US4 sync, US5 access (spec.md)
- Rules for every task: work in `/home/tvincent/code/festival-friend-tracker-007`; distinct `FFT_DEV_PORT` / `FFT_PREVIEW_PORT` per parallel agent; Playwright with `--workers=2`; never open a visible browser window (D75); stage explicit paths only; tick the task in this file in the same commit; any scene change updates that scene's `SCENE.md` in the same commit.

---

## Phase 1: Setup

- [x] T137 {sonnet} Rebase `007-character-outfits` onto the final `006-living-scenes` (spec commits only, no conflict expected), then record baseline gates in Notes below: `npm run typecheck`, `npm run test`, `npm run e2e` (counts, failures, duration).
- [x] T138 {sonnet} Constitution amendment (plan step 0, owner D81 approved shirts in any of the 12 colours): through the `speckit-constitution` procedure amend principle V in `.specify/memory/constitution.md` (a person MAY dress their own character's shirt in any palette colour; dots, bars and name bubbles keep `Person.color`), Sync Impact Report, version 3.0.0 → 3.1.0. No code.

---

## Phase 2: Foundational — outfit data and sync (plan step 1, blocks every story)

**Purpose**: the stored outfit, its reading rules and its sync; unit tests only.

- [x] T139 {sonnet} Item catalogue in `src/domain/outfit.ts` per data-model.md "Item catalogue" (18 keys, place, French name, one- or two-hand) plus `NO_OUTFIT`, `resolveOutfit` and `lookKey` per data-model.md "No outfit", "Resolved outfit" and "Look key"; unit tests `tests/unit/outfit.test.ts` (order of the "Accessoire" row, 12 shirt colours in `COLOR_NAMES` order, wrap).
- [x] T140 {opus} Stored shape: tolerant `outfitSchema` for data-model.md `Person.outfit`, `Outfit.shirt` and `Outfit.item` (validation summary rows, unknown items ≤ 40 kept, extra keys kept) in the zod schemas; `DATA_VERSION` 4 and the reading of versions 2 and 3 per data-model.md "Versioning" and contracts/storage.md; nested `sameRecord`; `setOutfit` and `updatePerson` keeping the outfit in `src/storage/store.ts`; old-version fixtures moved 4 → 5; unit tests first (`tests/unit/store*.test.ts`, migration, unknown item round-trip, rename keeps outfit).
- [x] T141 {sonnet} Sync: `PersonData` and `personChange` carry `outfit` inside the person's `data` (`src/sync/**`), wire schema tolerant like T140, latest save wins on the whole person; unit tests with the fake transport (two devices, offline edits, unknown item preserved). No SQL change (confirm `supabase/migrations` untouched).
- [x] T142 {sonnet} Review T139-T141 (FR-001..003, FR-012 data side, FR-013..015, contracts/storage.md), typecheck and unit gates.

**Checkpoint**: an outfit can be stored, read, migrated and synced; nothing visible yet.

---

## Phase 3: User Story 2 — items on the characters (plan step 2, P1)

**Goal**: the 18 items and the three shirt kinds render on every character and follow every pose.
**Independent Test**: quickstart section 2 rows for FR-008..FR-010 and FR-012 on the engine unit harness.

- [x] T143 [US2] {opus} `src/features/scenes/engine/outfits.ts`: the 18 items as merged vertex-colour geometries of 1 to 3 meshes each, hung on body anchors (head, face, grips, back, waist, wrists), topless torso, colours as `OUTFIT_ITEM_COLOURS` in `src/domain/golden-hour.ts` added to `tests/unit/scene-colors.test.ts` (≥ 60 RGB from every person colour); unit tests `tests/unit/scenes/outfits.test.ts` (each item attached, follows the anchor in sample poses, mesh count).
- [x] T144 [US2] {opus} `dress()` pass in `engine/living-stage.ts` after `stage.update` plus `Character.wear`, `busyHands(side|'both')`, `itemMoment(kind, t)`: item motions (FR-010), glow in "after", one-hand vs two-hand placement and body sockets (research R12), level flamingo ring and water float (R14), ceiling fit under the bar band, reduced motion and still mode stop motions; unit tests first in `tests/unit/scenes/dress.test.ts` and `living-stage.test.ts`; scene tests switch the bar-band check to a box over all character meshes.
- [x] T145 [US2] {opus} Remove the seeded accessories (`Accessory`, `ACCESSORIES`, `addAccessory`, `CharacterOptions.accessory`, spin-jam `accessoryOf`, games `lookOf`, the games "No top hats" note in its `SCENE.md`) and update the 006 tests that read them; `CastMember.look`, `sameCast` and `CardStage` keyed on `lookKey` so a save rebuilds the cast; `data-outfits` stage marker per contracts/ui.md "Calendar and card stages"; people without an outfit are plain (FR-012).
- [x] T146 [US2] {opus} Batching fallback kind `rim-vc` in `engine/batching.ts` (no extra draws without multi-draw) with a guard test; preview-only `portrait` scenario, `Scenario.zoom` and `StageScene` changes, and the rename `acquireCardEngine` → `acquireWarmEngine`, with unit tests.
- [x] T147 [US2] {sonnet} Review T143-T146 (FR-008..010, FR-012, FR-013 engine side, constitution V), gates incl. full e2e and screenshots of one scene with a full-outfit cast.

---

## Phase 4: User Story 2 — the seven scenes wear the outfits (plan step 3, P1)

**Goal**: hand items set aside in two-hand acts, items joining acts, each `SCENE.md` updated (FR-009..FR-011, FR-020).
**Independent Test**: per scene, the outfit sweep (tallest cast, one pass per hand item) in its unit test; plan.md "Hand rule per scene".

- [x] T148 [P] [US2] {opus} Le cercle `scenarios/dance-circle/`: busy-hand declarations and `solo` / `lead` moments per plan.md table; exported two-hand act list compared with `SCENE.md` (R28); outfit sweep in `tests/unit/scenes/dance-circle.test.ts`; "Outfit items" paragraph in its `SCENE.md`.
- [x] T149 [P] [US2] {opus} Le spin jam `scenarios/spin-jam/`: same, `holds` / `struct` actors, gear hand ends, the person's poi replaces the scene poi (R17).
- [x] T150 [P] [US2] {opus} Le camp `scenarios/camp/`: same, `music` (didgeridoo in the drum circle) and `quiet` (chai) moments, chai swap.
- [x] T151 [P] [US2] {opus} La récré `scenarios/games/`: same (frisbee and limbo pole ends, ribbon, caller's hands).
- [x] T152 [P] [US2] {opus} Le festival vivant `scenarios/living-festival/`: same, drum act, juggling, lifts, `music` and `quiet` moments, stall chai swap.
- [x] T153 [P] [US2] {opus} La parade `scenarios/parade/`: same (baton thrower, dragon pole side).
- [x] T154 [P] [US2] {opus} La baignade `scenarios/swim/`: same, every `wet` / `air` pose and the listed acts; flamingo ring floats.
- [x] T155 [US2] {sonnet} Before / after acts in `engine/ambiances.ts` (hammer one hand, topple and sleep pile by posture, `quiet` chai in "before") and the shared rule written once in `specs/006-living-scenes/scenes.md`; then review of T148-T155 per scene against its `SCENE.md`, gates incl. full e2e and one full-outfit capture per scene.

**Checkpoint**: every scene wears outfits correctly; MVP behaviour is visible once T156-T158 add the picker.

---

## Phase 5: User Story 1 + User Story 5 — the picker and its entry points (plan step 4, P1/P3)

**Goal**: dress up in the picker, open it from the People screen and the identity menu, with keyboard, screen reader and phone.
**Independent Test**: quickstart rows for FR-004..FR-007, FR-016..FR-019; `f7-picker`, `f7-identity`.

- [x] T156 [US1] {opus} e2e first `tests/e2e/f7-picker.spec.ts` (desktop and phone), then `src/features/people/OutfitPicker.tsx` per contracts/ui.md "Picker": preview through the warm engine and `portrait`, rows "Haut" and "Accessoire" with wrap-around arrows, live region, "Au hasard", "Enregistrer", "Annuler", every close path = cancel, deleted person closes, no-WebGL text; draft per data-model.md "Picker draft"; component tests `tests/unit/outfit-picker.test.tsx`; captures of the picker at 1280 × 800 and 375 × 812.
- [x] T157 [US5] {sonnet} Entry points: "Personnage" on each person in `PeopleScreen.tsx`, "Mon personnage" in `IdentityPicker.tsx`, App wiring `onSaveOutfit` to `setOutfit`; e2e `tests/e2e/f7-identity.spec.ts`; keyboard path and 44 px targets per contracts/ui.md "Keyboard and touch".
- [x] T158 [US1] {sonnet} Invitation `src/features/people/OutfitInvite.tsx` per contracts/ui.md "Invitation" and data-model.md "Invitation" (derived from `fft:me`, never stored, ends on first save, never blocks); unit `tests/unit/outfit-invite.test.tsx`, e2e `tests/e2e/f7-invite.spec.ts`; contract lines merged into `specs/001-festival-calendar-ui/contracts/ui.md`.
- [x] T159 [US1] {sonnet} Review T156-T158 (FR-004..007, FR-016..019, FR-021, SC-001), gates incl. full e2e and screenshots of the picker, the invitation and both entry points at desktop and phone.

---

## Phase 6: User Story 3 + User Story 4 — recognition and sync end to end (P2)

- [x] T160 [P] [US3] {sonnet} e2e `tests/e2e/f7-outfit-scenes.spec.ts`: a save shows on every stage of that person within 1 s without reload (SC-003 local half); two friends in the same outfit keep their own dot, bar and name-bubble colours (SC-006); "Ma couleur" follows a later colour change (FR-013).
- [x] T161 [P] [US4] {sonnet} e2e `tests/e2e/f7-sync.spec.ts` with the fake Supabase (`page.route`): an outfit saved on one device shows on the other after a sync; offline edits on both, latest save wins; old data opens plain and unchanged (SC-007).
- [x] T162 {sonnet} Review T160-T161 (FR-013..015, SC-003, SC-006, SC-007), gates.

---

## Phase 7: Polish and proof (plan step 5)

- [x] T163 [P] {sonnet} Capture matrix per research R31 in `tests/e2e/screenshots.spec.ts` (two casts per scene covering all 18 items, three ambiances, captures 54-55) and the opt-in `@scenes` suite `tests/e2e/f7-pixels.spec.ts` (no item in the bar band, shirt pixels per shirt choice); copy captures to `/tmp/ratatouille/bootstrap-fft-t/007/` and open a sample per scene.
- [x] T164 {opus} SC-004 per research R32 and quickstart section 4: same-run comparison of 006 and 007 (16 festivals, every character in a costly item, one hovered), headless on the real GPU like T132, short and smart (owner D77); numbers and plain-words verdict in a new `specs/007-character-outfits/performance.md`; if over +10 %, apply the levers listed in plan.md and measure once more.
- [x] T165 [P] {sonnet} Docs: book pages and ADR-0010 per research R33 (index and `SUMMARY.md`), every scene's `SCENE.md` checked, `AGENTS.md` scene rules; no `docs/` folder.
- [x] T166 {sonnet} Dead code and size sweep (no accessory leftovers, no unused exports, no colour literal, no `any`), `scripts/check-bundle.mjs` green, `npm run build`; `scene-engine` chunk size before/after in Notes.
- [x] T167 {opus} Whole-branch review against spec.md (every FR and SC), plan.md, contracts and the constitution, with fresh eyes; findings fixed, then final gates alone on the machine: typecheck, test, full e2e, screenshots, build; per-FR/SC verdict table in Notes.

---

## Dependencies and execution order

- T137 → T138 → Phase 2 (T139 → T140 → T141 → T142) → Phase 3 (T143 → T144 → T145 → T146 → T147).
- After T147: Phase 4 (T148-T154 in parallel, one scene folder each, then T155) and Phase 5 (T156 → T157 → T158 → T159) run in parallel; their files are disjoint (scenarios and engine/ambiances vs React files).
- Phase 6 after Phases 4 and 5. Phase 7 last; T163 and T165 in parallel, then T164, T166, T167.

## Parallel examples

```text
Phase 4: T148, T149, T150, T151, T152, T153, T154 at once (seven scene folders).
Phase 4 with Phase 5: the scene lane and the picker lane at once.
Phase 6: T160 and T161 at once.
Phase 7: T163 and T165 at once.
```

## Implementation strategy

1. MVP = Phases 1-3 + T156-T158: data, items on characters, the picker; outfits show in every scene with the engine's automatic rules.
2. Then the per-scene hand rules (Phase 4), recognition and sync proof (Phase 6), polish and the cost check (Phase 7).
3. Stop and fix at each review; never leave the app red between commits.

## Notes

- Session calls to list in the final report (owner may change them): constitution V amendment, invitation placement (button beside the identity button, link on "me"'s People line), saving the plain look counts as choosing, scenes look barer at release until people dress up, top hat and bandana kept as items, SC-004 compared in the same run.
- T137 baseline (rebased onto final `006-living-scenes`, no conflict, 5 commits replayed; `npm ci` needed in the worktree): typecheck clean; `npm run test` 78 files, 1373 tests passed, 0 failed (31 s); `npm run e2e` (--workers=2, ports 5186/6186) 415 passed, 81 skipped, 0 failed (19.8 min under machine load).
- T144 for the next tasks: the pass lives in `engine/dress.ts` (`dress`, `handPlace`, `momentHand`, `poseMoment`); `Character.wear` is the `WornItem` (copies with their `home` transform), `Character.dressing` the frame's busy flags and moment; `createCharacter(person, index, options, glow)` gets `glow` from the stage ("after"); `LivingStageInput.still` freezes items in their neutral pose (for the preview, T146/T156). Not done here: the same-kind swaps of R17 (chai and poi, scene lanes T149/T150/T152) and per-scene `busyHands`/`itemMoment` lines (Phase 4). Scene harnesses check the bars with `overBars` of `tests/unit/scenes/outfit-checks.ts` (drawn top, 2 px edge slack); they do not run `dress` yet: the Phase 4 outfit sweeps call it after each pose. Le camp and La baignade harnesses force `accessory: 'none'` (seeded top hats breach the band): T145 drops that override with the accessories.
- T145 for the next tasks: `CastMember.look` (look key) is required; build members with `castMember(person)` (`src/domain/scene-people.ts`), never by hand; `createCharacter` reads the outfit back with `outfitOfLook(look, colour)` (`src/domain/outfit.ts`), `CharacterOptions.outfit` stays as an override for harnesses and sweeps. `data-outfits` = `outfitsMarker(cast)` on the cast `scene-stage` (absent on decor-only segments) and on `card-stage`; e2e helper `SceneStageMarker.outfits`. Le camp and La baignade harnesses no longer force anything. Book page `book/src/specs/architecture/050-scene-overlay.md` (lines ~167, ~381) still describes the seeded accessories: T165. Under machine load the games "12 people over one loop" unit test can pass 5 s in the full suite (1.3 s alone, same before T145).
- T146 for the next tasks: the warm engine is `acquireWarmEngine` (`src/features/festival/card-engine.ts`; `CardOwner`, `CardLease`, `disposeCardEngine`, `CARD_IDLE_MS` keep their names). The preview leases it with one `SceneStage` whose `scene` is `'portrait'` (`SceneStage.scene: StageScene` = `SceneKey | 'portrait'`, `engine/scenario.ts`), segment −1, ambiance `during`, a cast of one built with `castMember`. `engine/portrait.ts`: circus ground, character centred, three-quarter yaw 0.45, gentle bounce, `zoom` 1.6 (`Scenario.zoom`, `fitCamera(…, zoom)` puts a standing character's middle at `ZOOM_ANCHOR_AT` 0.45 of the free height); every item fits a 320 × 220 stage (unit test); a much narrower preview would clip the wings. Back turn: `ScenarioContext.restyle` (`{ at, before }` of the latest non-instant `setCast`) lets the portrait turn its back for `TURN_S` 1.2 s when the look's item changes to wings or the unicorn backpack; reduced motion (instant cast, frozen STILL_TIME) never turns. Fallback without multi-draw: kinds `rim-vc` and `ink-vc` in `createCharacterInstances` (one instanced draw per item geometry and lit/unlit class); guard tests in `tests/unit/scene-batching.test.ts` ("outfit items cost no draw per wearer"). `background.ts` must not read `characters.ts` exports at module level (cycle characters → dress → background; a module-level read broke every scene in the browser while vitest passed).
- T147 for the next tasks: T146 was committed by the T147 fix run (0c57668) after the gates on its tree; full e2e 417 passed, 81 skipped; `npm run screenshots` 123 passed, 11 skipped. New capture `26b full-outfit cast` (`tests/e2e/screenshots.spec.ts`, `OUTFIT_CAST`: eight friends, eight items, one topless, one in another colour, Le cercle, calendar and card "Pendant"). T146's code got no separate review pass: the Phase 4/5 reviews should read `engine/portrait.ts` and the `rim-vc`/`ink-vc` fallback. Book page 050 (~167, ~381) still describes the seeded accessories: T165.
- T154 for the next tasks: La baignade marks both hands busy in `swim/body.ts` `applyPose` for every `wet` or `air` pose and `TWO_HAND_ACTS` (exported, compared with SCENE.md "Outfit items" in `tests/unit/scenes/swim-outfits.test.ts`, read through `?raw`: there is no `@types/node`, so `node:fs` in a unit test fails `tsc -b`). The swim harness now runs `dress` after each pose (`direct(..., outfitOf)`). Engine finding for T155/T167: R15's tilt of a held totem (`fitsTilted`, up to 70°) ignores the stage sides, so a totem raised near an edge of a phone day (90 px) sticks out sideways past it; La baignade avoids it locally (the queue's cheer keeps a totem down), other scenes may not. `fitsTilted` checks the ceiling at the item's z while `overBars` checks at the head's z: an item held forward can pass the engine and fail the test. In the floating ring on narrow stages lying heads (and their hats) already pass the side edges (pre-existing).
- T148 for the next tasks: Le cercle declares its hands in `dance-circle/pose.ts` `applyPose` (every `Actor.hands` entry, `applause` for clap and seated clap, the brow hand of `search`); `TWO_HAND_ACTS` and `ONE_HAND_ACTS` are exported there and compared with the SCENE.md "Outfit items" lines (`?raw`). Moments: `solo` in `solo()` (front and click solos, not the dizzy end), `lead` for the conga leader. The back-to-back lurch leans less when the bumped one stands at a stage edge (90 px phone day: its head and hat left the stage). Same engine finding as T154, kept as a `test.fails` in `tests/unit/scenes/dance-circle.test.ts` ("known engine case"): at the drop jump the left end of the one-day photo rows (and the lone dancer on a 90 px day) tilts its totem off the left edge; when `fitsTilted` is fixed, that test turns red: drop it and the `tilted` exemption of the sweep's side check.
- T151 for the next tasks: La récré declares `heldHands(frame)` (`games/acts.ts`: every hand a frisbee or pole end is tied to, the ribbon's right hand) and `busyHands()` for the counting caller; `BUSY_HAND_ACTS` checked against SCENE.md. `games-outfits.test.ts` reads busy hands from the drawn props (nearest hand to each prop grip, hands over the face), not from `dressing`. Engine findings left for T155/T167 (outside the scene lane): (1) `dress` tilts a held totem or didgeridoo outwards under the ceiling with no side check: on tiny (90 px) and narrow stages a friend perched with arms up near the left edge pokes it up to ~1 world unit past the stage edge (clipped by the scissor); the sweep leaves held long items out of the side check. (2) `overBars` measures every mesh at the head's depth while `dress` fits a held long item at its own depth: a totem held towards the camera reads up to 0.09 "over" though it is under the band at its depth; the games sweep checks held long items at their own depth. The games 60 Hz sampler tests are now one per width (the 12-person loop and "changes and clicks" passed 5 s under load).
- T155 implementation part (not ticked, the review ticks it): `engine/ambiances.ts` marks the hammering arm busy (`apply`, exported `ONE_HAND_ACTS = ['hammer']`, checked against the scene book's "Outfit items (feature 007)" block in `specs/006-living-scenes/scenes.md`, which now holds the shared hand rule once) and plays `quiet` in the "before" chat (`p.chat > 0.5`, not while toppled). Topple and sleep pile need no line: the engine's posture rule (R13) sets long items aside and hides them face up; `tests/unit/scenes/ambiance-outfits.test.ts` guards it (those guards passed before the change), plus a tallest-items bar sweep over the seven scenes, five sizes, before and after. Left for the review: the full e2e and one full-outfit capture per scene; the hammer and chat captures were checked in a scratch spec only (camp, six hand/back items, desktop and phone). Under load (load average 11-17) `f6-scenes` "friends animate without hover" failed 2 of 3 runs alone (`sceneState` 'still' vs 'running', a Hellfest "during" stage, no ambiance code involved).
- T156 for the next tasks: `OutfitPicker({ person, onSave, onClose })` (`src/features/people/OutfitPicker.tsx`) is open while `person` is defined (undefined = closed, so a deleted person closes it); it keeps the draft, returns focus to the element focused when it opened (`onCloseAutoFocus`; nothing when that element is gone: T157 adds the identity-button fallback). `OutfitPreview` leases the warm engine with `CardOwner.hovered` (new: 30 fps, `card-engine.ts`); `afterOpenAnimation` moved to `src/features/scenes/after-open.ts` (sheet or dialog). The "Personnage" button on each People line and App's `onSaveOutfit={setOutfit}` are wired already (T157: "Mon personnage", `f7-identity`, keyboard/44 px of the entry points). Item descriptions: `ITEM_DESCRIPTIONS` in `src/domain/outfit.ts`; `isItemKey` exported. Engine fix: under reduced motion a new cast or look kept the old frozen picture (calendar and preview); `LivingStage.castVersion` now moves on every cast build and the renderer repaints a frozen picture of an older cast. Picker lines merged into the base contract. Captures 53, 53b, 53c, 53d (both projects). `f6-scenes` "friends animate without hover" failed alone on the shared tree at T156 time, also with T156's engine change reverted: not T156's.
- T164 SC-004 (details in `performance.md`): same interleaved run, headless on the Intel Iris Xe (ANGLE over EGL, D75), 006 head `94ec6ed` vs 007 `9bb05ea`, every person in wings / totem / poi, 2 repeats, 15 s windows. New ÷ old, main thread / graphics process: ambient 1.024 / 1.019, hover 1.033 / 1.002 (limit 1.10). Draw calls per picture unchanged (125.6 ambient, 63.5 hovered). "New, no outfits" is as cheap as 006. No lever needed, no rerun (under +7 %). Bench: `measurements/app/appbench.mjs --outfits costly [--plain]`; it now stops a cell off the Intel GPU. It still imports `lib.mjs` from the `opt-combined` worktree: keep that worktree, or copy `lib.mjs` here before removing it.
- T166 sweep: no accessory leftover (the `accessory` stored field and `ACCESSORY_CHOICES` stay by contract), no colour literal in `src/features` or `App.tsx`, no `any`; three 007 exports used only in their own file were made private (`handPlace`, `OutfitMounts`, `HandAct`); no other unused export added by 007 (older ones in `schema.ts`, `store.ts`, `sync/schema.ts`, `card-engine.ts`, `scene-engine.ts` predate it). New 007 files stay under 400 lines. `npm run build` and `check-bundle` green. Chunk sizes, 006 head `94ec6ed` to 007 (minified / gzip): `scene-engine` 898.51 / 263.71 kB to 915.14 / 270.02 kB (+16.6 kB, +1.9 %; +6.3 kB gzip); entry `index` 855.96 / 261.13 to 869.07 / 265.44 kB (+13.1 kB). `npm run test` 1905 passed, 1 expected fail.
- T167 final review (fixes, each its own commit): (1) `dress` tilts a held long item inwards when outwards would cross a stage side and mirrors a slung long item across the back at an edge (the Le cercle `test.fails` known case is a plain test, the games sweep checks held long items at the sides too); (2) the ceiling fit measures each item box at the depth of its own nearer and farther faces (exact on screen; a hat on a head leaning back rose 0.2 px into the band, a still totem touched the band in the camp pixel check); (3) frozen pictures (reduced motion, still mode) dress items in their neutral pose (`pose(t, true)` reached `dress`; the unused `LivingStageInput.still` removed); (4) the header picker closes for good when "me" is deleted or switched (it reopened by itself for the next identity); (5) base UI contract lists "Mon personnage". Final gates, alone on the machine (load 4-5): typecheck clean; `npm run test` 93 files, 1919 passed; full e2e (--workers=2) 481 passed, 82 skipped, 1 failed: `f6-scenes` "friends animate without hover" (desktop), pre-existing flake, 2 of 4 runs fail on the pre-T167 source too; screenshots 179 passed, 11 skipped; `npm run build` and `check-bundle` green; `@scenes` f7-pixels 18 passed. Verdict: FR-001..FR-021 met; SC-002, SC-003, SC-005, SC-006, SC-007 met by automated checks; SC-004 met (T164, +3.3 %); SC-001 partly (no timed check, two presses to the elf hat; real-phone check by the owner). Left: warm-engine prewarm has no outfit items (first item shader compile on first appearance, not measured as a hitch); the `f6-scenes` flake.
