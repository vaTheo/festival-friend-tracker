# 014 — A sky per scene: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give each of the seven living scenes its own sky, hills, ground and sun/moon place, with a crescent moon and stars on the two night scenes.

**Architecture:** Seven sky tokens keyed by `SceneKey` in `src/domain/golden-hour.ts` replace the three `STAGE_SKIES` keyed by framing kind. Each scenario carries its sky in `Scenario.background.sky`; `LivingStage` hands it to `createBackground`, which reads the sun place and disc style from it. The sky fragment shader gains a disc mode (retro / plain / moon) and optional stars inside the existing quad (no new mesh, no new draw call).

**Tech Stack:** TypeScript strict, three.js `ShaderMaterial` (GLSL), Vitest, Playwright.

**Spec:** `specs/014-scene-skies/design.md` (approved 2026-12-14), mock-up `specs/014-scene-skies/mockup-skies.html`.

## Global Constraints

- Worktree `/home/tvincent/code/festival-friend-tracker-014`, branch `014-scene-skies`; ports `FFT_DEV_PORT=5381 FFT_PREVIEW_PORT=6381`; headless only.
- Colours only from Golden Hour tokens (`src/domain/golden-hour.ts`); no hex literal in `src/features/` (constitution V, ADR-0005).
- Le cercle (`dance-circle`) stays pixel-identical: same colours as today's `dancefloor` set, sun x 0.5, sun lift 0.08, retro disc, no stars.
- The outfit-picker portrait (`engine/portrait.ts`, kind `circus`) keeps today's `circus` sky unchanged.
- Light rig unchanged (`sceneLights`, owner 2026-12-14). Lower resolution or extra draw calls are forbidden (ADR-0009/0010).
- Ground, hill and treeline-hill colours ≥ 40 RGB from every `PERSON_COLORS` entry; any recoloured decor object ≥ 60 (in `SCENE_DECOR_COLORS`).
- Every scene change updates that scene's `SCENE.md` in the same commit; code style: 2 spaces, single quotes, no semicolons, `@/` imports, 1–2 line "why" comments.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Gates before merge: `npm run typecheck`, `npm run test`, `npm run e2e -- --workers=2`, `npm run screenshots` (open captures), `npm run scenes`, `npm run build`, `node scripts/check-bundle.mjs`, `npm run perf` before/after. Known flakes on plain main: `f2-participants.spec.ts:46`, `f6-cast.spec.ts:88` and `:106`.

## Review Focus

1. **Sun or moon behind the festival bars.** The sky above the free height is drawn behind the bars; a high lift on a short stage would hide the disc. Expect the disc fully inside the free height at the smallest free height (40 px). Test in Task 1.
2. **Phone width (375 px) and very wide stages (1920 px).** A sun at x 0.8 must stay inside the rounded window; stars must not stretch or cluster with aspect. Tests in Task 1 (window) and Task 2 (star cell size in CSS pixels).
3. **Reduced motion / still picture.** Stars and moon must be identical across two captures of the same data (no time-driven change at `STILL_TIME`). Test in Task 2.
4. **Zoomed stages (`scenario.zoom`).** The sun place follows the horizon after zoom, as today. Covered by the Task 1 test running every scene with its own zoom.
5. **Le cercle and the portrait unchanged.** Test in Task 1 (token equality) and Task 2 (retro mode is the default and the shader branch keeps today's maths).

---

### Task 1: Sky tokens per scene, wired through the scenario

**Files:**
- Modify: `src/domain/golden-hour.ts` (types `SunDisc`, `Sky`, `SceneSky`; `SCENE_SKIES`, `PORTRAIT_SKY`; delete `STAGE_SKIES`)
- Modify: `src/features/scenes/engine/scenario.ts` (`Scenario.background.sky`)
- Modify: `src/features/scenes/engine/background.ts` (`createBackground` reads place and lift from the sky)
- Modify: `src/features/scenes/engine/living-stage.ts` (drop `SUN_X`; use `scenario.background.sky`)
- Modify: `src/features/scenes/engine/scenery.ts` (`treeline` takes its hill colours)
- Modify: the seven `src/features/scenes/scenarios/*/index.ts` and `engine/portrait.ts` (declare `sky`), `parade/decor.ts:127`, `dance-circle/decor.ts:177`, callers of `treeline` (`camp`, `games`, `swim`, `living-festival` decor)
- Modify: unit harnesses that import `STAGE_SKIES` (`tests/unit/bounds.test.ts`, `background.test.ts`, `scene-kit.test.ts`, `tests/unit/scenes/*`): use `SCENE_SKIES[...]` or `PORTRAIT_SKY` with the same kind
- Create: `tests/unit/scene-skies.test.ts`
- Docs: every scene's `SCENE.md` (decor: sky colours), `book/src/specs/architecture/050-scene-overlay.md` (`background.ts` row), `specs/006-living-scenes/scenes.md` (common rule: each scene owns its sky)

**Interfaces:**
- Produces, in `src/domain/golden-hour.ts`:
  ```ts
  export type SunDisc = 'retro' | 'plain' | 'moon'
  export interface Sky { top: string; mid: string; low: string; sun: string; hill: string; ground: string }
  /** A scene's sky: colours, disc style, stars, sun place (x in [0,1] of the width, lift above the horizon in stage-height fractions) and the treeline hill mix. */
  export interface SceneSky extends Sky { disc: SunDisc; stars: boolean; sunX: number; sunLift: number; hills: readonly [string, string, string] }
  export const SCENE_SKIES: Record<SceneKey, SceneSky>
  export const PORTRAIT_SKY: SceneSky   // today's circus colours, retro, no stars, sunX 0.5, sunLift 0.06, hills = today's HILLS
  ```
- `Scenario.background: { kind: BackgroundKind; water?: boolean; sky: SceneSky }`
- `createBackground(root: THREE.Object3D, kind: BackgroundKind, sky: SceneSky): Background` — sun x and lift come from `sky` (the `sunX` parameter goes away; `fitCamera` takes `lift: number` as a new last parameter instead of reading `SUN_LIFT[kind]`, and `SUN_LIFT` is deleted).
- `treeline(parent, rng, x0, x1, z0?, z1?, every?, hills: readonly string[] | null = null)` — `null` means no hills (today's `false`); callers pass `SCENE_SKIES.<scene>.hills`. Keep `pick` over a 3-entry list so the rng stream is unchanged.

- [ ] **Step 0: Perf baseline.** On this branch before any change: `FFT_DEV_PORT=5381 FFT_PREVIEW_PORT=6381 npm run perf`; save the output in `/home/tvincent/.local/state/ratatouille/tasks/bootstrap-fft/parallel-014.md`.

- [ ] **Step 1: Write the failing tests** in `tests/unit/scene-skies.test.ts`:
  - `every scene key has a sky` — `SCENE_KEYS.every((k) => SCENE_SKIES[k])`.
  - `le cercle keeps today's sunset` — `SCENE_SKIES['dance-circle']` toEqual `{ top: '#3D1A3A', mid: '#B5179E', low: '#FF8A4C', sun: '#FFC93C', hill: '#5B1E4E', ground: '#A84A3E', disc: 'retro', stars: false, sunX: 0.5, sunLift: 0.08, hills: [OLIVE_DEEP, '#6E2B55', '#5B1E4E'] }`.
  - `approved colours` — table test of the six other scenes' `top/mid/low/sun/hill/ground` against the design table; `disc` is `moon` for `camp` and `spin-jam`, `plain` for `games` and `swim`, `retro` for the others; `stars` true only for `camp` and `spin-jam`.
  - `ground, hill and treeline hills stay readable` — every `ground`, `hill` and `hills[i]` of every scene is ≥ 40 RGB from every `PERSON_COLORS` entry (reuse the `distance` helper shape of `scene-colors.test.ts`).
  - `sun place stays in the free sky` — for each scene and its `background.kind`/`zoom` (import the scenarios), at sizes `{ width: 375, height: 120, freeHeight: 40 }` and `{ width: 1920, height: 200, freeHeight: 120 }`: after `createBackground(...).fit(size, zoom)`, `uSun.x ± uSunR/uAspect` lies in `[inset/width, 1 − inset/width]` and `uSun.y + uSunR` ≤ the free-height top in uv (`freeHeight / height`, after `MIN_FREE_RATIO`), and `uSun.y − uSunR ≥ uHorizon` minus the dunes allowance 0.02.
  - `portrait keeps the circus sky` — `PORTRAIT_SKY` colours equal today's circus set.

- [ ] **Step 2: Run** `npx vitest run tests/unit/scene-skies.test.ts` — expected FAIL (`SCENE_SKIES` not exported).

- [ ] **Step 3: Implement** the types and tokens above. Starting sun places (to be tuned with the owner in Task 3): camp `{ sunX: 0.78, sunLift: 0.16 }`, games `0.28 / 0.1`, living-festival `0.68 / 0.06`, parade `0.84 / 0.05`, spin-jam `0.2 / 0.14`, swim `0.26 / 0.12`. Starting `hills`: today's `[OLIVE_DEEP, river.hill, dancefloor.hill]` for scenes that keep a warm horizon; for the others `[OLIVE_DEEP, sky.hill, sky.hill]`. Wire scenario, background, living-stage (water glint x is `(sky.sunX − 0.5) * width`), scenery, the two decor hill reads and the test harnesses. Update the token comment and the three docs listed above.

- [ ] **Step 4: Run** `npx vitest run` and `npm run typecheck` — expected all green. If a sun-place assertion fails, lower that scene's `sunLift` (the test is the rule, the starting values are guesses).

- [ ] **Step 5: Commit** `014 T1: a sky token per scene, wired through the scenario` (code, tests, seven `SCENE.md`, book row, `scenes.md`).

### Task 2: Moon, plain sun and stars in the sky shader

**Files:**
- Modify: `src/features/scenes/engine/shaders.ts` (`skyFS`, `SkyUniforms`, `skyUniforms`)
- Modify: `src/features/scenes/engine/background.ts` (pass `sky` to `skyUniforms`)
- Test: `tests/unit/background.test.ts` (uniforms), `tests/e2e/f6-pixels.spec.ts` (`@scenes` pixels)
- Docs: `book/src/specs/architecture/050-scene-overlay.md` (`shaders.ts` description), `SCENE.md` of `camp` and `spin-jam` (moon and stars), `games` and `swim` (plain sun)

**Interfaces:**
- Consumes: `SceneSky` (Task 1).
- Produces: `skyUniforms(sky: SceneSky, seed: number): SkyUniforms` with two new uniforms `uDisc: IUniform<number>` (0 retro, 1 plain, 2 moon) and `uStars: IUniform<number>` (0 or 1).

- [ ] **Step 1: Write the failing tests.**
  - Unit `tests/unit/background.test.ts`: `disc mode and stars come from the scene sky` — `skyUniforms(SCENE_SKIES.camp, 0)` has `uDisc.value === 2`, `uStars.value === 1`; `SCENE_SKIES.swim` → `1`, `0`; `SCENE_SKIES['dance-circle']` → `0`, `0`.
  - E2E `@scenes` in `tests/e2e/f6-pixels.spec.ts` (desktop, reduced motion, deviceScaleFactor 2, same setup as the existing camp test):
    - `camp night sky: dark, with stars and a crescent` — sample the sky band above the horizon: its median pixel is within 40 RGB of `SCENE_SKIES.camp.top`/`mid` mix (darker than 80 luma), at least 3 pixels brighter than 200 luma away from the moon's place (stars), and at the moon place (`sunX`) a pixel near `SCENE_SKIES.camp.sun` with a darker pixel just right of it (the bite).
    - `still sky is identical across captures` — two captures of the camp stage, same data: byte-equal sky band (stars do not move at `STILL_TIME`).
    - `le cercle sky unchanged` — the cercle stage's sky band matches a capture taken on `origin/main` before this task (store it under `tests/e2e/__fixtures__/014-cercle-sky.png`, compared with a ≤ 1 per channel tolerance).

- [ ] **Step 2: Run** `npx vitest run tests/unit/background.test.ts` and `FFT_DEV_PORT=5381 npx playwright test --grep @scenes --project desktop --workers 1 f6-pixels` — expected FAIL (no `uDisc`; no stars).

- [ ] **Step 3: Implement** in `skyFS`: keep today's maths when `uDisc < .5`. `uDisc` plain: a flat disc in `cSun` with a soft 1 px edge, the glow kept, no rays and no cuts. `uDisc` moon: disc in `cSun` minus a disc of the same radius offset by `(+0.35 uSunR · aspect-corrected, +0.2 uSunR)` (the bite shows the sky colour), soft glow at half strength, no rays. Stars when `uStars > .5`: hash on a cell grid sized in CSS pixels (`vUv * uSize / 14.`), one star per cell with probability ~0.18, radius 0.6–1.2 px, only where `y > uHorizon + 0.12`, faded by `smoothstep(uHorizon + .12, uHorizon + .3, y)`; twinkle `0.75 + 0.25 * sin(uTime * 1.3 + h * 40.)` (fixed at `STILL_TIME`, so still pictures are stable). No new texture, mesh or pass.

- [ ] **Step 4: Run** the two commands of Step 2 — expected PASS; `npm run typecheck`.

- [ ] **Step 5: Perf check.** `FFT_DEV_PORT=5381 FFT_PREVIEW_PORT=6381 npm run perf` — must stay within the baseline's noise (SC-004 green, frame cost of the night scenes not above the retro scenes by more than the run-to-run spread). Record numbers in `parallel-014.md`.

- [ ] **Step 6: Commit** `014 T2: moon, plain sun and stars in the sky shader`.

### Task 3: Sun places and decor checked against each scene (owner checkpoint)

**Files:**
- Modify: `src/domain/golden-hour.ts` (`sunX`, `sunLift`, `hills` per scene; recoloured decor tokens if any, added to `SCENE_DECOR_COLORS`)
- Modify: the decor files of scenes whose pieces vanish on the new sky (expected candidates: `spin-jam` props chosen against magenta, `dance-circle/index.ts:50` sign — only if it is no longer cercle-identical, otherwise untouched; dark-ink pieces on `camp` and `spin-jam`)
- Modify: each touched scene's `SCENE.md` (decor + "As built" + journal line)

**Interfaces:**
- Consumes: Tasks 1–2. Produces nothing new.

- [ ] **Step 1: Capture the gallery.** `FFT_DEV_PORT=5381 npm run screenshots -- --grep @gallery` (desktop and phone), open every scene capture with Read, at 8 people and at 1 person.

- [ ] **Step 2: Choose each sun/moon place** so the disc is never behind a large element (parade's dragon, spin-jam's big top, camp's tents and fire, swim's cliff and waterfall, games' play zone, living-festival's stage and speakers) and never under a bar; list the proposal per scene with its capture path.

- [ ] **Step 3: Owner checkpoint.** Show the owner the seven captures (paths) and the place per scene; apply their changes. Do not continue before their OK.

- [ ] **Step 4: Fix vanishing decor.** For any piece or hill mix that disappears on its new sky, recolour it per scene with a new Golden Hour token (≥ 60 RGB from person colours: run `npx vitest run tests/unit/scene-colors.test.ts tests/unit/scene-skies.test.ts`). Optional per owner: a slight per-scene light tint only if it needs no renderer change — otherwise skip and note it in the PR's known limits.

- [ ] **Step 5: Re-capture and check** desktop 1280×800 and phone 375×812 (`npm run screenshots`), every person readable on every scene; then `npx vitest run` and `npm run typecheck`.

- [ ] **Step 6: Commit** `014 T3: sun places and decor tuned per scene` (tokens, decor, `SCENE.md` of each touched scene).

### Task 4: Gates, review, pull request

**Files:**
- Modify: `/home/tvincent/.claude/projects/-home-tvincent-code-festival-friend-tracker/memory/backlog-tasks.md` (item 10 → done with spec folder and PR)

- [ ] **Step 1: Whole-branch review** by a fresh opus reviewer (design + plan + diff); fix confirmed findings.
- [ ] **Step 2: Gates** (Global Constraints list) — all green except the known flakes, each rerun alone and checked on plain main.
- [ ] **Step 3: Merge `origin/main`** if it moved; rerun typecheck, unit and the touched e2e (`f6-pixels`, `f6-scenes`, `screenshots`).
- [ ] **Step 4: PR** with `.github/pull_request_template.md` (problem, how, tests with counts, before/after captures of the seven scenes, perf numbers, known limits), wait for GitHub's check, `gh pr merge --merge`, pull the owner's checkout only per the brief, remove the worktree and branch, update the backlog line.
