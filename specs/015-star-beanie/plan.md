# Star beanie Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** add the « Bonnet étoile » as an 18th outfit item.

**Architecture:** add the key to the item list in `src/domain/outfit.ts`; add geometry `STAR_BEANIE` (beanie with a white-to-yellow vertex gradient) and `STAR_POINTS` (three cones on a pivot) in `src/features/scenes/engine/outfits.ts` mounted on `HEAD_ANCHOR`; sway the points in `src/features/scenes/engine/dress.ts` the way `alien-antennae` sways (around line 278).

**Tech Stack:** three.js, Vitest, Playwright.

**Spec:** `specs/015-star-beanie/spec.md`

## Global Constraints

- Key `star-beanie`, place `head`, label « Bonnet étoile », last in the list.
- Colours only from existing palette constants (`C.*` / `golden-hour.ts`); no hard-coded colour in `src/features/`.
- Tests first (red before green); no sleeps or longer timeouts to stabilise tests.
- Visible French text in inclusive French (no gendered wording is involved here).
- Every count of "17 items" in code, tests, contracts, book and specs becomes 18 in the same commit as the list change.

## Review Focus

- Other head items: wearing the beanie replaces the hat slot; nothing else changes (existing head-item tests stay green).
- A jumping or lifted character: the points stay under the bar band (f7-pixels over every scene).
- The picker's wrap-around: « Bracelets fluo » → « Bonnet étoile » → « Rien » (picker e2e wrap test updated).
- Sync and legacy data: an outfit with `star-beanie` round-trips; an unknown key from an older device still reads as no item (existing sync-outfit tests).
- Contrast: the white brim reads on light skins and against bright skies; checked by eye in the captures.

---

### Task 1: The item in the list (domain, picker, storage)

**Files:** `src/domain/outfit.ts`; tests `tests/unit/outfit.test.ts`, `tests/e2e/f7-picker.spec.ts` (wrap and count), plus any test asserting 17.

- [x] Change the tests to expect 18 items ending with `star-beanie` and the new wrap order; run: they fail.
- [x] Add `item('star-beanie', 'head', 'Bonnet étoile')` last and its description; update every "17" count found by `grep -rn "17 items\|\b17\b" src tests specs/007-character-outfits specs/001-festival-calendar-ui book/src`.
- [x] Tests pass; commit `015: Bonnet étoile in the item list`.

### Task 2: Geometry and sway

**Files:** `src/features/scenes/engine/outfits.ts`, `src/features/scenes/engine/dress.ts`; tests in `tests/unit/scenes/outfits.test.ts` and `tests/unit/scenes/dress.test.ts`; e2e `tests/e2e/f15-star-beanie.spec.ts` (`@scenes`, desktop, 2x: beanie pixels from the front in the picker and one festival scene, pack-on vs pack-off like `tests/e2e/f11-unicorn.spec.ts`).

- [x] Write the unit tests (three points above the beanie top, the middle one upright and the side ones leaning out; points sway while dancing and are still under reduced motion) and the e2e; run: they fail.
- [x] Implement; f7-pixels bar band over every scene stays green.
- [x] Commit `015: Bonnet étoile geometry and sway`, with the `SCENE.md` outfit sections that list items.

### Task 3: Proof and docs

- [x] Gates: `npm run typecheck`, `npm run test`, `npm run e2e -- --workers=2`, `npm run screenshots` (add the item to the outfit capture states if they list items), `npm run scenes`, `npm run build`, `node scripts/check-bundle.mjs`.
- [x] Captures at 2x (picker, one card scene, one calendar row) in `/tmp/ratatouille/bootstrap-fft-t/star-beanie/`, opened and checked.
- [x] Docs: 007 spec/data-model/contracts item lists, `specs/001-festival-calendar-ui/contracts/ui.md`, book pages that list items.
- [x] Commit `015: captures and docs`.

## As built (see spec.md) (owner feedback, 2026-12-14)

- **Star points**: side points 0.29 long leaning ±0.95 rad, middle point 0.35 long, upright and the tallest (base radii 0.06 and 0.067); the owner chose these after seeing captures (first version 0.11/0.13, then 4×, then a third less). Colours stay in palette bands (white, sand, glow, sun).
- **Head-item ceiling**: the star beanie alone tops out at 0.6 local above the head centre (the other items stay at 0.36, `tests/unit/scenes/outfits.test.ts` "head items stay low"). FR-005 still holds through `dress` (`engine/dress.ts`): the points shrink first (on all axes, so they stay a star), then the whole item squashes as R15 did; the beanie keeps its shape.
- **Stage sides**: the long side points also shrink until the item is back inside the stage sides (SC-005); the scene sweeps' tallest-item lists include the beanie.
- **Picker framing**: the preview draws the character at ×1.18 instead of ×1.6 while the star beanie is worn (`engine/portrait.ts` `STAR_ZOOM`, through the new optional `Scenario.zoomFor(cast)` in `engine/scenario.ts`; the living stage refits when the zoom a cast needs changes), so the star shows whole at full size. Other items and the festival scenes keep their framing.
