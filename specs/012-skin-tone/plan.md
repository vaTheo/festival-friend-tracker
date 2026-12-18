# 012 Choisir sa couleur de peau : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** each person picks one of 8 skin tones (covering the Monk scale) in the outfit picker; the scenes, the preview and the group (sync) show it; an unchosen person keeps today's seeded tone.

**Architecture:** the choice is an extra key `skin` in the stored `Outfit` (kept by `keepOutfitExtras`, so no document version, no migration, old devices keep it). `ResolvedOutfit` gains `skin: string | null` (null = seeded); the look key gains a third segment only when a skin is chosen, so every existing look key and `data-outfits` marker stays byte-identical. The chibi still draws its seeded skin (same stream order) and uses the chosen one when present.

**Tech Stack:** React 19 + TypeScript strict, zod 4, three.js toon chibis, Vitest + Testing Library, Playwright.

**Spec:** `specs/012-skin-tone/design.md` (owner-approved 2026-12-14). Read it first.

## Global Constraints

- Worktree `/home/tvincent/code/festival-friend-tracker-012`, branch `012-skin-tone`; ports `FFT_DEV_PORT=5361 FFT_PREVIEW_PORT=6361`; headless only.
- Colours only as constants in `src/domain/golden-hour.ts` (constitution V); none in `src/features/`.
- No visible tone names anywhere. Screen-reader name of a skin swatch: `Teinte N sur 8` (N from 1, lightest first). Never an origin, country or "race" word, even hidden.
- No skin random button; the existing « Au hasard » button never changes the skin.
- An unchosen person looks exactly as before (skin, hair, pants), except the dropped tone `#F2C7A5`, which reads `#EDBB91`.
- Code style: 2 spaces, single quotes, no semicolons, `@/` imports, no `any`, 1-2 line "why" comments.
- Every task: red test first. Commit subjects `012 T<n>: …`, trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01Rn4nTGQbpFixHQf3q5z1EC`. Tick the task here in the same commit.

## Review Focus

1. A stored `skin` that is not one of the 8 (lowercase hex, removed tone, junk from a newer app): reads as the seeded tone, is kept as is on save, never crashes or blanks the head. Tests in T1 and T3.
2. An old device (no 012) saves the person after a 012 device chose a skin: the skin survives the round trip. Test in T3 (sync).
3. « Au hasard » after choosing a skin, and « Annuler » after choosing one: skin kept / dropped respectively. Tests in T3.
4. Deep tones at night (`after` ambiance, toon dark band): eyes and smile stay readable, skin not grey. Test (contrast) in T2 (replaced in T4b: one face for everyone; the deepest tone's ink contrast is guarded in `skin.test.ts`), eye check in T4.
5. Phone 375×812: the extra « Peau » row must not push « Enregistrer » off screen or squash the preview below its 12 rem minimum. Check in T4 (e2e + screenshot).

---

### Task 1: Tones and the reading of a chosen skin (domain)

**Files:**
- Modify: `src/domain/golden-hour.ts` (line 136), `src/domain/seed.ts`, `src/domain/outfit.ts`
- Test: `tests/unit/skin.test.ts` (new), `tests/unit/outfit.test.ts`

**Interfaces:**
- Produces:
  - `SCENE_SKIN: readonly string[]` — now the 8 choosable tones, lightest first: `['#F7D7B8', '#EDBB91', OLIVE, '#D39A6A', '#A86B45', '#7A4A2E', DEEP, DEEPEST]`.
  - `SCENE_SKIN_DRAW: readonly string[]` — the seeded draw list, same length and order as the old one so the stream is unchanged: `['#F7D7B8', '#EDBB91', '#D39A6A', '#A86B45', '#7A4A2E', '#EDBB91']`.
  - `looksRng(personId: string): Rng` in `seed.ts` = `mulberry32(fnv1a(\`person:${personId}:looks\`))`.
  - `defaultSkin(personId: string): string` in `outfit.ts` = `pick(looksRng(personId), SCENE_SKIN_DRAW)`.
  - `skinOf(value: string | undefined): string | null` in `outfit.ts` — the tone in `SCENE_SKIN` case (case-insensitive match), else null.
  - `ResolvedOutfit.skin: string | null`; `resolveOutfit` fills it with `skinOf(outfit.skin)`.
  - `lookKey` → `shirt|item` when `skin` is null, `shirt|item|<hex>` otherwise. `outfitOfLook` reads the optional third segment through `skinOf`.

Starting hex for the 3 new tones (tuned in T4 against the screenshots, the tests below stay): `OLIVE = '#C9A26B'`, `DEEP = '#4A2E20'`, `DEEPEST = '#2E1C14'`. T4 retune: `DEEP` → `'#5A3524'` (L* 22.0 → 26.3; in the scene it read almost as dark as `DEEPEST`). T4b retune: `DEEPEST` → `'#3C251A'` (L* 12.4 → 17.3; ink contrast 1.07 → 1.22, so the dark-ink smile shows at 2x).

- [x] **Step 1: Write the failing tests** in `tests/unit/skin.test.ts` (a local `labOf(hex): { L: number; hue: number }`, CIE L*a*b*, D65, as in the design's check):
  - `SCENE_SKIN` has 8 distinct tones, sorted by L* descending except the olive, which may sit within 3 L* of its neighbour.
  - Coverage: max L* ≥ 85; min L* ≤ 18; one tone with 18 ≤ L* ≤ 28 (Monk 9); one tone with hue ≥ 75° and 55 ≤ L* ≤ 75 (olive); no gap of more than 18 L* between consecutive tones.
  - `SCENE_SKIN_DRAW` ⊂ `SCENE_SKIN`, length 6.
  - `defaultSkin(id)` for 300 ids `p0..p299` equals the old draw (`['#F7D7B8','#EDBB91','#D39A6A','#A86B45','#7A4A2E','#F2C7A5']` picked from `looksRng(id)`) with `#F2C7A5` replaced by `#EDBB91`.
  - In `outfit.test.ts`: `resolveOutfit(person({ shirt: 'own', item: 'none' })).skin` is null; with `skin: '#7a4a2e'` it is `'#7A4A2E'`; with `skin: '#F2C7A5'` or `'pink'` it is null. `lookKey({ shirt: '#16A34A', item: 'elf-hat', skin: null })` is `'#16A34A|elf-hat'`; with `skin: '#2E1C14'` (or the final DEEPEST) it is `'#16A34A|elf-hat|#2E1C14'`. `outfitOfLook` round-trips every shirt × item × (null or each tone). Update the existing `toEqual` expectations to carry `skin: null`.
- [x] **Step 2: Run** `npx vitest run tests/unit/skin.test.ts tests/unit/outfit.test.ts` — expected FAIL (missing exports).
- [x] **Step 3: Implement** the interfaces above. Keep `SCENE_SKIN_DRAW` beside `SCENE_SKIN` with a one-line comment (the old order keeps every unchosen face).
- [x] **Step 4: Run** the same command, then `npm run typecheck` — expected PASS (fix callers' types only; behaviour comes in T2).
- [x] **Step 5: Commit** `012 T1: eight skin tones and the chosen-skin reading`.

### Task 2: Characters wear the chosen skin; faces stay readable

**Files:**
- Modify: `src/features/scenes/engine/characters.ts` (`ChibiLooks`, `chibi`, `createCharacter`, face ink), `book/src/specs/architecture/050-scene-overlay.md` (lines 180 and 395-396), `specs/007-character-outfits/data-model.md` (line 67 note)
- Test: `tests/unit/scene-characters.test.ts`, `tests/unit/scenes/outfits.test.ts` (line 217 expectation)

**Interfaces:**
- Consumes: `SCENE_SKIN_DRAW`, `looksRng`, `ResolvedOutfit.skin`, `outfitOfLook` (T1).
- Produces: `ChibiLooks = { shirt: string | null; skin: string | null }`; `chibi` draws `pick(rng, SCENE_SKIN_DRAW)` first (always, so hair and pants keep their draw), then uses `looks.skin ?? drawn`. `createCharacter` passes `outfit.skin` and uses `looksRng(person.personId)`.

- [x] **Step 1: Write the failing tests:**
  - a member whose look carries `|#2E1C14` (the final DEEPEST) has head, both hands and, topless, the torso in that hex; hair and legs equal those of the same id without a chosen skin.
  - for 50 ids without a chosen skin, the head colour equals `defaultSkin(id)`.
  - face ink: `faceInkOf(skin: string): string` exported from `characters.ts` returns `INK`, or `SAND` when `contrast(INK, skin) < 2`. Tests: `faceInkOf(t) === INK` for every tone of `SCENE_SKIN_DRAW` (today's faces unchanged; `#7A4A2E` is 2.35 with INK); `contrast(faceInkOf(t), t) >= 2.3` for every tone of `SCENE_SKIN` (starting hex: DEEP 11.1, DEEPEST 14.6 with SAND). Replaced in T4b (owner, 2026-12-14): one face for everyone, `INK` plus a white catchlight per eye; `faceInkOf` and the SAND material are gone.
- [x] **Step 2: Run** `npx vitest run tests/unit/scene-characters.test.ts tests/unit/scenes/outfits.test.ts` — expected FAIL.
- [x] **Step 3: Implement** (replaced in T4b: one face for everyone). Two shared ink materials (`INK`, `SAND`) picked per character by `faceInkOf`; check that `batching.ts` still merges the face (ink kind keys on the material colour per instance) — `npm run scenes` must show the same draw counts per scene as on main (note them before/after in the commit body).
- [x] **Step 4: Run** the tests, `npm run typecheck`, `npm run test` — expected PASS.
- [x] **Step 5: Update the book and 007 note** (replaced in T4b: one face for everyone, no lightening) (skin = chosen tone, else seeded `person:<id>:looks`; face ink lightens on deep skin). **Commit** `012 T2: characters wear the chosen skin`.

### Task 3: « Peau » row in the picker, save and sync

**Files:**
- Create: `src/features/people/SwatchGroup.tsx` (roving radiogroup extracted from `ShirtSwatches.tsx`), `src/features/people/SkinSwatches.tsx`
- Modify: `src/features/people/ShirtSwatches.tsx` (thin wrapper, same DOM and test ids), `src/features/people/OutfitPicker.tsx`, `src/features/people/OutfitPreview.tsx` (`ShownLook.skin`), `specs/007-character-outfits/contracts/ui.md` (Outfit picker), `specs/007-character-outfits/contracts/storage.md` (`skin` key)
- Test: `tests/unit/outfit-picker.test.tsx`, `tests/unit/store-v4.test.ts`, `tests/unit/sync-outfit.test.ts`

**Interfaces:**
- Consumes: `SCENE_SKIN`, `defaultSkin`, `skinOf` (T1).
- Produces:
  - `SwatchGroup({ labelId, groupTestId, swatchTestId, choices, value, nameOf(choice, index), colourOf(choice), onSelect })` — Home/End/arrows, roving tabindex, `role="radiogroup"` named by `labelId`; the shirt passes `shirt-swatches` / `shirt-swatch` so its DOM is unchanged.
  - `SkinSwatches({ labelId, value, onSelect })`: `data-testid="skin-swatches"`, radios `data-testid="skin-swatch"`, `data-value=<hex>`, `aria-label="Teinte N sur 8"`, `PersonDot` in the tone.
  - `ShownLook.skin: string` (always a hex: chosen, else `defaultSkin(person.id)`).
- UI (contracts/ui.md, new « Peau » subsection): first row, above « Haut »; a wrapper `data-testid="skin-row"` with the visible label `Peau` (same small uppercase style as the other row labels) and the 8 swatches; no arrows, no text, no announcement (the radio speaks). Draft: `skin` untouched → not written (an existing stored value is kept by the outfit spread); touched → `outfit.skin = <hex>`.

- [x] **Step 1: Write the failing tests** in `outfit-picker.test.tsx`: the « Peau » group comes before « Haut » in DOM order, has 8 radios named `Teinte 1 sur 8` … `Teinte 8 sur 8` and no visible text besides `Peau`; unchosen person → the radio of `defaultSkin(id)` is checked; picking `Teinte 8 sur 8` then « Enregistrer » calls `onSave` with `skin: SCENE_SKIN[7]`; « Au hasard » after picking keeps `skin`; « Annuler » after picking saves nothing; untouched row saves no `skin` key; a stored `skin: 'pink'` is saved back unchanged when untouched and checks the default radio. In `store-v4.test.ts`: `setOutfit` with only the skin changed writes once; the same skin again returns the same `data`. In `sync-outfit.test.ts`: device A sets `skin`, device B (stores the payload through `mergePulled`) then saves its own item change; A pulls back and still has `skin`.
- [x] **Step 2: Run** `npx vitest run tests/unit/outfit-picker.test.tsx tests/unit/store-v4.test.ts tests/unit/sync-outfit.test.ts` — expected FAIL.
- [x] **Step 3: Implement** the extraction (shirt tests must stay green untouched), `SkinSwatches`, the row, the draft and the preview's `skin`.
- [x] **Step 4: Run** `npm run typecheck && npm run test` — expected PASS.
- [x] **Step 5: Update** both 007 contracts. **Commit** `012 T3: skin row in the outfit picker`.

### Task 4: End to end, screenshots and the owner's look check

**Files:**
- Create: `tests/e2e/f12-skin.spec.ts`
- Modify: `tests/e2e/screenshots.spec.ts` (new states), possibly the 3 new hex in `golden-hour.ts`
- Read first: `tests/AGENTS.md`, `.agents/skills/e2e-test-execution/SKILL.md`, `tests/e2e/f7-picker.spec.ts` (picker helpers)

- [x] **Step 1: Write the failing e2e** (desktop and phone projects): open « Mon personnage », pick `Teinte 7 sur 8`, save; the calendar stage's `data-outfits` contains `|<SCENE_SKIN[6]>`; reload keeps it; on phone 375×812 « Enregistrer » is in the viewport without scrolling and the preview box is at least 192 px high.
- [x] **Step 2: Run** `FFT_DEV_PORT=5361 FFT_PREVIEW_PORT=6361 npx playwright test tests/e2e/f12-skin.spec.ts` — expected FAIL before T3 is merged in the branch, PASS after; confirm PASS.
- [x] **Step 3: Add screenshot states:** the picker with the « Peau » row (desktop 1280×800, phone 375×812); one scene with 8 people, one per tone, in the `during` and the `after` ambiances. Run `npm run screenshots`, open every capture at 2x: deep tones warm (not grey), faces readable, olive distinct from its neighbours. Tune the 3 new hex if needed (T1 tests must stay green).
- [x] **Step 4: Owner checkpoint:** send the 8-tone captures (day and night) to the owner and wait for their OK on the tones before going on. (Owner OK on the tones and on the one-face change, 2026-12-14: « c'est chouette comme ça ».)
- [x] **Step 5: Commit** `012 T4: skin e2e and screenshots`.

### Task 5: Gates, docs and delivery

- [x] **Step 1:** `npm run typecheck`, `npm run test`, `npm run e2e -- --workers=2` (known flakes: `f2-participants.spec.ts:46`, `f6-cast.spec.ts:88`, `:106`; rerun any other failure alone and on main), `npm run scenes`, `npm run build`, `node scripts/check-bundle.mjs` — all green. (done: merged as PR #18, CI green.)
- [x] **Step 2:** Whole-branch review (opus) against `design.md` and this plan; fix what it confirms.
- [x] **Step 3:** Merge `origin/main` if it moved, rerun typecheck, unit and the touched e2e; push; PR from `.github/pull_request_template.md` with test counts and captures; wait for the check; `gh pr merge --merge`; pull the owner's checkout only if clean on main.
- [ ] **Step 4:** Mark item 6 done in the backlog memory, update `parallel-012.md`, remove the worktree and branch. (not done here: backlog memory and worktree upkeep live outside the repository, not checkable from git.)
