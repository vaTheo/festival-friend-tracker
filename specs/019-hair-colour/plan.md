# 019 Choisir la couleur de ses cheveux : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** each person picks one of 11 hair colours with a « Cheveux » arrow row in the outfit picker; the scenes, the preview and the group (sync) show it; an unchosen person keeps today's seeded hair.

**Architecture:** same path as 012's skin. The choice is an extra key `hair` in the stored `Outfit` (kept by `keepOutfitExtras`: no document version, no migration, old devices carry it). `ResolvedOutfit` gains `hair: string | null` (null = seeded); the look key gains a 4th segment only when a hair colour is chosen, so every existing look key and `data-outfits` marker stays byte-identical. The chibi still draws its seeded hair (same stream order) and uses the chosen one when present.

**Tech Stack:** React 19 + TypeScript strict, zod 4, three.js toon chibis, Vitest + Testing Library, Playwright.

**Spec:** `specs/019-hair-colour/design.md` (owner-approved 2026-12-16). Read it first; `specs/012-skin-tone/plan.md` is the worked precedent.

## Global Constraints

- Branch `018-hair-colour` in the main checkout (no other feature in flight); headless only.
- Colours only as constants in `src/domain/golden-hour.ts` (constitution V); none in `src/features/`. Visible names live in `src/domain/outfit.ts`.
- The 11 choices, in this order, with these names: Noir `#1B1B1B`, Brun foncé `#2B1B17`, Châtain `#5A3825`, Roux `#C26A2F`, Roux clair `#F2A541`, Blond `#E8C26B`, Gris (new), Rose (new), Prune `#8E3B5B`, Bleu (new), Vert (new).
- `SCENE_HAIR` (the seeded draw list, also used for wood in `engine/props.ts` and `scenarios/swim/decor.ts`) does not change: length, order and values stay.
- No hairstyle, no hair swatches, « Au hasard » never changes the hair, « Peau » unchanged.
- An unchosen person looks exactly as before (skin, hair, pants).
- Code style: 2 spaces, single quotes, no semicolons, `@/` imports, no `any`, 1-2 line "why" comments.
- Tests follow the checklist at the top of `tests/AGENTS.md` (skill `test-creation`, 018); before a commit touching `src/` or `tests/`, `npm run quick` passes (constitution 3.4.0), the full `npm run e2e` and CI gate the merge.
- Every task: red test first. Commit subjects `019 T<n>: …`, trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01Rn4nTHobCupA5ycTv3Xn4s`. Tick the task here in the same commit.

## Review Focus

1. A stored `hair` that is not one of the 11 (lowercase hex, junk from a newer app): reads as the seeded colour, the row shows the seeded colour's name, it is saved back unchanged while the row is untouched, never crashes. Tests in T1 and T3.
2. An old device (no 019) saves the person after a 019 device chose a hair colour: the hair survives the round trip. Test in T3 (sync).
3. Both skin and hair chosen, or hair only: the look key `shirt|item||#hex` (empty skin segment) reads back with `skin: null`; skin-only keys stay 3 segments. Test in T1.
4. « Au hasard » and « Annuler » after stepping the hair: hair kept / dropped. Tests in T3.
5. Phone 375×812: the extra « Cheveux » row must not push « Enregistrer » off screen or squash the preview below 192 px. Check in T4.

---

### Task 1: Hair choices and the reading of a chosen hair (domain)

**Files:**
- Modify: `src/domain/golden-hour.ts` (beside `SCENE_HAIR`, line 250), `src/domain/outfit.ts`
- Test: `tests/unit/hair.test.ts` (new), `tests/unit/outfit.test.ts`

**Interfaces:**
- Produces:
  - `SCENE_HAIR_CHOICES: readonly string[]` in `golden-hour.ts`: the 11 hex in the Global Constraints order. Starting hex for the new ones (tuned in T4, tests stay): Gris `'#B8B9C2'`, Rose `'#FF6FAE'`, Bleu `'#3B7DD8'`, Vert `'#2FA36B'`.
  - `HAIR_NAMES: readonly string[]` in `outfit.ts`, same order as `SCENE_HAIR_CHOICES`.
  - `defaultHair(personId: string): string` = the second draw of `looksRng(personId)` (draw `SCENE_SKIN_DRAW` first, then `SCENE_HAIR`), exactly what `chibi` draws today.
  - `hairOf(value: string | undefined): string | null`: the hex in `SCENE_HAIR_CHOICES` case (case-insensitive match), else null.
  - `hairName(hex: string): string`: its `HAIR_NAMES` entry (case-insensitive); `''` for a hex outside the list (callers pass a shown value, which is always in the list).
  - `ResolvedOutfit.hair: string | null`; `resolveOutfit` fills it with `hairOf(outfit.hair)`.
  - `lookKey`: unchanged when `hair` is null; otherwise `shirt|item|<skin or ''>|<hair>`. `outfitOfLook` reads the optional 4th segment through `hairOf` (an empty 3rd segment gives `skin: null`).

- [x] **Step 1: Write the failing tests** in `tests/unit/hair.test.ts`:
  - `SCENE_HAIR_CHOICES` has 11 distinct values and contains every `SCENE_HAIR` value; `HAIR_NAMES` has 11 distinct names equal to the Global Constraints list in order.
  - Each of the 4 new colours is at least 60 apart (Euclidean RGB) from every other choice.
  - `defaultHair(id)` for 300 ids `p0..p299` equals the hair `chibi` draws today: `const r = looksRng(id); pick(r, SCENE_SKIN_DRAW); pick(r, SCENE_HAIR)`.
  - `hairOf('#5a3825') === '#5A3825'`; `hairOf('pink')`, `hairOf('')`, `hairOf(undefined)` are null.
  - In `outfit.test.ts`: `resolveOutfit(...)`.hair is null without `hair`, `'#FF6FAE'` (or the T4 Rose) with `hair: '#ff6fae'`. `lookKey({ shirt: '#16A34A', item: 'elf-hat', skin: null, hair: null })` is `'#16A34A|elf-hat'`; with hair Rose only `'#16A34A|elf-hat||<Rose>'`; with skin and hair `'#16A34A|elf-hat|<skin>|<Rose>'`. `outfitOfLook` round-trips every item × (skin null or `SCENE_SKIN[7]`) × (hair null or each choice). Update existing `toEqual` expectations to carry `hair: null`.
- [x] **Step 2: Run** `npx vitest run tests/unit/hair.test.ts tests/unit/outfit.test.ts`: expected FAIL (missing exports).
- [x] **Step 3: Implement** the interfaces above; one-line comment on `SCENE_HAIR_CHOICES` (every seeded colour stays choosable so the row can always name it).
- [x] **Step 4: Run** the same command, then `npm run typecheck`: expected PASS (fix callers' types only).
- [x] **Step 5: Commit** `018 T1: eleven hair colours and the chosen-hair reading`.

### Task 2: Characters wear the chosen hair

**Files:**
- Modify: `src/features/scenes/engine/characters.ts` (`ChibiLooks`, `chibi`, `createCharacter`), `book/src/specs/architecture/050-scene-overlay.md` (lines 180 and 396-398), `specs/007-character-outfits/data-model.md` (the 012 looks note)
- Test: `tests/unit/scene-characters.test.ts`

**Interfaces:**
- Consumes: `ResolvedOutfit.hair`, `outfitOfLook`, `defaultHair` (T1).
- Produces: `ChibiLooks = { shirt: string | null; skin: string | null; hair: string | null }`; `chibi` still draws `pick(rng, SCENE_HAIR)` every time (so pants keep their draw), then uses `looks.hair ?? drawn`. `createCharacter` passes `outfit.hair`.

- [x] **Step 1: Write the failing tests** in a `describe('chosen hair (019)')`:
  - a member whose look is `bare|none||<Bleu>` has the hair mesh in Bleu; head, hands and legs equal those of the same id with look `bare|none`.
  - a member with look `bare|none|<SCENE_SKIN[7]>|<Rose>` has head in `SCENE_SKIN[7]` and hair in Rose.
  - for 50 ids without a chosen hair, the hair colour equals `defaultHair(id)`.
- [x] **Step 2: Run** `npx vitest run tests/unit/scene-characters.test.ts`: expected FAIL.
- [x] **Step 3: Implement.** `npm run scenes` must show the same draw counts per scene as on main (note them before/after in the commit body).
- [x] **Step 4: Run** `npm run typecheck && npm run test`: expected PASS.
- [x] **Step 5: Update the book and the 007 note** (hair = chosen colour, else seeded `person:<id>:looks`, drawn even when chosen). **Commit** `018 T2: characters wear the chosen hair`.

### Task 3: « Cheveux » row in the picker, save and sync

**Files:**
- Modify: `src/features/people/OutfitPicker.tsx` (`Draft`, `shownLook`, `RowProps.place`, new row, `save`), `src/features/people/OutfitPreview.tsx` (`ShownLook.hair`), `specs/007-character-outfits/contracts/ui.md` (new « Cheveux » subsection after « Peau », keyboard order), `specs/007-character-outfits/contracts/storage.md` (`hair` key, worded like `skin`)
- Test: `tests/unit/outfit-picker.test.tsx`, `tests/unit/store-v4.test.ts`, `tests/unit/sync-outfit.test.ts`

**Interfaces:**
- Consumes: `SCENE_HAIR_CHOICES`, `defaultHair`, `hairOf`, `hairName` (T1); `stepChoice` (existing).
- Produces: `ShownLook.hair: string` (always a hex: chosen, else `defaultHair(person.id)`); `Draft.hair: string | null` (null until the row is stepped).
- UI: a `ChoiceRow` with `place="hair"`, label `Cheveux`, no dot, between the « Peau » row and the « Haut » row. Arrows `Cheveux : précédent` / `Cheveux : suivant` step `SCENE_HAIR_CHOICES` with wrap-around from the shown value; the name is `hairName(shown.hair)`; announcement `Cheveux : <name>`. Focus still opens on « Haut : précédent ». Keyboard order in the contract: Peau swatch, Cheveux précédent, Cheveux suivant come after « Fermer » (DOM order, same as 012's swatch). Save: untouched row writes nothing (a stored `hair`, even outside the 11, is kept by the outfit spread); stepped → `outfit.hair = <hex>`.

- [x] **Step 1: Write the failing tests** in `outfit-picker.test.tsx`: the rows' DOM order is Peau, Cheveux, Haut, Accessoire; no radio group for hair; unchosen person → `outfit-row[data-place=hair]` has `data-value` `defaultHair(id)` and shows its name; « Cheveux : suivant » from Vert shows Noir (wrap) and announces `Cheveux : Noir`; stepping then « Enregistrer » calls `onSave` with `hair: <hex>`; « Au hasard » after stepping keeps `hair`; « Annuler » after stepping saves nothing; untouched row saves no `hair` key; a stored `hair: 'pink'` shows the default's name and is saved back unchanged when untouched; focus opens on « Haut : précédent ». In `store-v4.test.ts`: `setOutfit` with only the hair changed writes once; the same hair again returns the same `data`. In `sync-outfit.test.ts`: device A sets `hair`, device B pulls it then saves its own item change; A pulls back and still has `hair`.
- [x] **Step 2: Run** `npx vitest run tests/unit/outfit-picker.test.tsx tests/unit/store-v4.test.ts tests/unit/sync-outfit.test.ts`: expected FAIL.
- [x] **Step 3: Implement** the row, the draft and the preview's `hair`.
- [x] **Step 4: Run** `npm run typecheck && npm run test`: expected PASS.
- [x] **Step 5: Update** both 007 contracts and the picker's header comment. **Commit** `018 T3: hair row in the outfit picker`.

### Task 4: End to end, screenshots and the owner's look check

**Files:**
- Create: `tests/e2e/f19-hair.spec.ts`
- Modify: `tests/e2e/screenshots.spec.ts` (new states), possibly the 4 new hex in `golden-hour.ts`
- Read first: `tests/AGENTS.md`, `.agents/skills/e2e-test-execution/SKILL.md`, `tests/e2e/f12-skin.spec.ts` (closest precedent)

- [x] **Step 1: Write the e2e** (desktop; tag `@phone` the layout check, per 017): open « Mon personnage », step « Cheveux : suivant » to Rose, save; the calendar stage's `data-outfits` contains `|<Rose>`; reload keeps it. Phone 375×812: with the « Cheveux » row, « Enregistrer » is in the viewport without scrolling and the preview box is at least 192 px high.
- [x] **Step 2: Run** `npx playwright test tests/e2e/f19-hair.spec.ts`: expected PASS.
- [x] **Step 3: Add screenshot states:** the picker with the « Cheveux » row (desktop 1280×800, phone 375×812); one card stage with 11 people, one per hair colour (some with hats), in the `during` and the `after` ambiances, at 2x like 012's `62 skin tones`. Run `npm run screenshots`, open every capture: each colour reads as hair, the 4 new ones distinct from each other and from the 7 old ones, Gris not white-ish against the sky. Tune the 4 new hex if needed (T1 tests must stay green).
- [x] **Step 4: Owner checkpoint:** send the 11-colour captures (day and night) and the phone picker to the owner and wait for their OK before going on. (Owner OK on the 4 new colours, 2026-12-16: « perfect ».)
- [x] **Step 5: Commit** `018 T4: hair e2e and screenshots`.

### Task 5: Gates, docs and delivery

- [x] **Step 1:** `npm run typecheck`, `npm run test`, `npm run e2e`, `npm run scenes`, `npm run build`: all green (rerun any failure alone and on main before blaming the branch).
- [x] **Step 2:** Whole-branch review (opus) against `design.md` and this plan; fix what it confirms.
- [x] **Step 3:** Merge `origin/main` if it moved, rerun typecheck, unit and the touched e2e; push; PR from `.github/pull_request_template.md` with test counts and captures; wait for the checks; `gh pr merge --merge`. (Merged origin/main with the quick test run, which is also numbered 018, so this feature became 019.)
- [x] **Step 3b:** Audit the branch against the 018 test rules (`tests/AGENTS.md` checklist, skill `test-creation`): Given/When/Then on the new screenshot states, module headers, inventory lines for `hair` and `f19-hair`, `npm run quick` selects `f19-hair` for a picker change (a `src/domain/outfit.ts` change is a full run, imported by the store). Commit `019: follow the quick-run test rules from 018`.
- [ ] **Step 4:** Mark item 12 done in the backlog memory; switch the checkout back to an up-to-date `main` and delete the branch. (not done here: backlog memory and branch upkeep live outside the repository, not checkable from git.)
