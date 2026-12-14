# Unicorn backpack Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** make the "Sac licorne" read as a unicorn backpack from the front, with the head attached on top of a taller bag.

**Architecture:** geometry change in `UNICORN_BACKPACK` (`src/features/scenes/engine/outfits.ts`), split into a bag part and a head part hung from a pivot on the bag top so it can sway; `dressBack` in `src/features/scenes/engine/dress.ts` drives the sway and keeps the existing hide rules.

**Tech Stack:** three.js, Vitest, Playwright.

**Spec:** `specs/011-unicorn-backpack/spec.md`

## Global Constraints

- Colours only from the existing palette constants `C.*` already used by the item (no hard-coded colours in `src/features/`, constitution V).
- Item id `unicorn-backpack`, label "Sac licorne", place `back` unchanged; no stored-format change.
- Tests first: each new test fails on main before the change.
- No sleeps to stabilise tests; wait for observable conditions.
- Every changed scene behaviour updates the matching `src/features/scenes/scenarios/*/SCENE.md` in the same commit.

## Review Focus

- A character jumping or lifted: the taller bag and head must still stay under the bar band (covered by f7-pixels for every scene).
- Characters lying face up (camp "after" sleep pile): the pack stays hidden as today (existing dress/ambiance unit tests must stay green).
- Wings or another back item in the slot: the unicorn stays hidden (existing `slotTaken`).
- Reduced motion: no sway (unit test in Task 2).
- Hats on the same character (elf hat, top hat): the unicorn head must not merge into them; checked by eye in the Task 3 captures.

---

### Task 1: Red tests for the front view

**Files:** Test: `tests/unit/scenes/outfit-geometry.test.ts` (new) or the existing outfit geometry test file if one exists; `tests/e2e/f7-pixels.spec.ts` (add a case) or a new `tests/e2e/f11-unicorn.spec.ts`.

- [x] Unit: build a character wearing `unicorn-backpack`, update world matrices, and assert (a) the unicorn head's world bounding box centre is in front of or level with the character head's back (z ≥ head centre z − 0.05) and above the right shoulder (x > 0.15, y between shoulder top and head top), (b) its radius is within 0.065–0.075, (c) the head box touches the bag box (gap ≤ 0.005).
- [x] E2E (WebGL, desktop, 2x): picker opened on Léa with "Sac licorne", after the 1.2 s back turn has ended, count pixels of the unicorn's white and horn yellow in the preview beside the head: > 0 required. Same in one festival card scene with Léa wearing it.
- [x] Run both on the unchanged code: both fail.

### Task 2: Geometry and sway

**Files:** Modify `src/features/scenes/engine/outfits.ts` (`UNICORN_BACKPACK` → bag part + head part on a pivot at the bag top), `src/features/scenes/engine/dress.ts` (`dressBack`: sway the head pivot with `amp`, zero when reduced motion gives `amp = 0`; keep `faceUp` and `slotTaken` hiding). Test: extend `tests/unit/scenes/dress.test.ts` with "unicorn head sways while dancing and is still under reduced motion".

- [x] Implement until Task 1 unit tests and the new dress test pass; existing dress, ambiance-outfits and portrait tests stay green.
- [x] Commit `011: taller unicorn backpack, head on the bag, visible from the front`.

### Task 3: Proof and docs

- [x] Run the Task 1 e2e (green), `tests/e2e/f7-pixels.spec.ts` (bar band, all scenes), `npm run typecheck`, `npm run test`, `npm run e2e`, `npm run screenshots`, `npm run scenes`, `npm run build`, `node scripts/check-bundle.mjs`.
- [x] Before/after captures at 2x (picker, one card scene, one calendar row) in `/tmp/ratatouille/bootstrap-fft-t/unicorn/`, opened and checked.
- [x] Update `SCENE.md` lines that describe the unicorn backpack (parade, living-festival, any other match of `grep -rl unicorn src/features/scenes/scenarios`) and `specs/007-character-outfits` item description if it states the head position.
- [x] Commit `011: captures, SCENE.md and spec notes`.

## As built

- Geometry (`outfits.ts`): bag 0.22 × 0.3 × 0.1 shifted to the right on the back, a white flap
  bulging over the right shoulder (plus a small bridge to the bag top); the head (radius 0.07) is the
  copy's second mesh `outfit-unicorn-backpack-head`, its origin on the flap (body frame about
  (0.28, 0.37, -0.03)), clear of the head and hair. Two meshes, within the R19 budget.
- Sway (`dress.ts`, `dressBack`): the head rotates on its pivot, ±0.14 rad side to side and ±0.08
  nodding, per-person phase, zero in still mode. Hide rules unchanged.
- Pixel test `tests/e2e/f11-unicorn.spec.ts` (@scenes, desktop, 2x, reduced motion): changed pixels in
  unicorn white or horn yellow, pack on against pack off. On main: picker 8, card 49, row 24; after:
  681, 180, 82 (bars 200, 100, 50). The scene is `dance-circle`: in `living-festival` Léa sits in profile
  with her right side away from the camera, so the head is hidden there (as any back item is in profile).
- Reduced motion has no back turn, so the picker test reads the still three-quarter view, the pose the
  turn ends in.
- Before/after captures (2x): `/tmp/ratatouille/bootstrap-fft-t/unicorn/` (`before-*`, `after-*`,
  `zoom-*`, `after-turn-sheet.png` for the back turn).
