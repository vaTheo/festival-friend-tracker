# Prototype engine to port (spike/shared + 7 scenarios): API, lifecycle, purity, picking, changes, scaffolding, colour literals, quality issues, gaps against spec 006, porting map

Prototype root: `/home/tvincent/code/festival-friend-tracker-spike/spike` (abbreviated `spike/` below). Opt branch: `/home/tvincent/code/festival-friend-tracker-opt-combined`. App: `/home/tvincent/code/festival-friend-tracker-006`. The spike changes nothing under `src/`: `git diff main...HEAD -- src/` is empty. It imports the feature-003 engine directly.

## 1. Scenario API (`spike/shared/types.ts`, 305 lines; README:110-228)
- **`Scenario`** (types.ts:267-305) has these fields:
  - `key`, `title`, `description`.
  - `background?: {kind: 'dancefloor'|'circus'|'river', props?}`: the real engine sky, ground and camera framing. Only swim uses a prop, `['water']` (swim.ts:156).
  - `backdrop?(ctx)`, which may return a cleanup function.
  - `accents?(ctx)`, at most 3.
  - `build(ctx): Stage`.
  - Two opt-ins, `farewell?` and `keepClicks?`. All 7 scenes set both to true (dance-circle.ts:1186-1187, camp.ts:1077-1078, swim.ts:158-159, spin-jam.ts:102-103, living-festival.ts:1126-1127, parade.ts:193-194, games.ts:1047-1048). In the app they should simply always apply, with no flags.
- **Contexts:**
  - `DecorContext` (types.ts:169-184): `key`, `bounds`, `rng(seed)`, `toon`, `flat`, `G`, `mesh`, `stretch`, `stillTime=2`. No people.
  - `BackdropContext` adds `root` (types.ts:187-190).
  - `ScenarioContext` (types.ts:219-253) adds `people` (shirt colours), `root`, `change`, `makeCharacter(colour, {seed?, accessory?, leaver?})`.
- **`Accent`** = `{object, update(time), dispose?}` (types.ts:198-205). At most 3 are allowed; a 4th is a build error (stage.ts:416).
- **`Stage`** = `{characters, update(time, clicks), dispose?}` (types.ts:255-265). `characters.length` must equal `people.length` (stage.ts:451-453).
- **`PeopleChange`** = `{previous, time, left?, joined?}` (types.ts:207-217), built by `peopleChange` (kit.ts:52-59). It is null on the first build and after a resize (stage.ts:714).
- **`ClickEvent`** = `{index, time, colour?}` (types.ts:26-30).
- **`Bounds`** (types.ts:45-77) holds: `width`, `left`, `right`, `front` 0.8, `back` -1, `horizon` -2.3, `near`, `pxPerUnit`, `depthPx`, `ceiling(z)`, `project()`, `characterScale` 1.55, `characterHeight`, px sizes, `barsPx`, and `days: 1|3|7`. It is built by `makeBounds` (stage.ts:109-145).
- **Kits:**
  - `scenery.ts` (671 lines): backdrop builders, `flower`/`flowerPatch`/`flowerBorder`, `animal`, `mergeStatic`.
  - `accents.ts` (570): `riverStrip`, `waterfall`, `flag`, `swayingBunting`, `smoke`, `flame`, `lightBeam`, `swayingFlower`, `animalAccent`.
  - `kit.ts` (320): `walkTo`, `timeline`, `peopleChange`, `peopleDiff`, `goodbye`, `sinceChange`, `HAND` props, `mark`, `swarm`.
  - `motion.ts` (60): easing, `arc`, `circle`, `lastClick`, `clickPhase`.
  - `character.ts` (201): the pose API, wrapping the real `chibi()`.

## 2. Stage lifecycle (`spike/shared/stage.ts`, 753 lines)
- **Setup:** one `WebGLRenderer` per canvas (stage.ts:185), with `antialias:false` and `MAX_PIXEL_RATIO` 1.5 (stage.ts:30, 186). ADR-0009 requires 2x and smoothed edges.
- **Three scenes:**
  - `bgScene`: real background plus backdrop, plus the accents while they are frozen.
  - `scene`: characters plus their instancing.
  - `accentScene`: live accents (stage.ts:193-213).
- **`rebuild()`** (stage.ts:352-457) runs on every people, size or bake change and rebuilds everything:
  1. Dispose the stage and the decor.
  2. Call `buildScene()` with an empty cast at `STILL_TIME` for the sky and ground (stage.ts:373-377).
  3. Compute `makeBounds`.
  4. Run `backdrop`, then `mergeStatic` (2 draws).
  5. Run `accents`.
  6. Run `build` (skipped with 0 people unless a farewell is running; stage.ts:421-425).
- **Still picture** (`renderStill`, stage.ts:308-350): rendered once into a colour target plus a 24-bit `DepthTexture`. When accents are frozen they are posed at `STILL_TIME` and drawn into the picture (stage.ts:310-314). It is re-rendered when the accents flip between live and frozen (stage.ts:466).
- **Each frame** (`draw`, stage.ts:462-533):
  1. A full-screen blit writes colour **and** `gl_FragDepth` from `texelFetch(gl_FragCoord)` (stage.ts:148-166).
  2. `rest()` on every character, then `stage.update(clock, clicks ≤ clock)`.
  3. Characters are drawn depth-tested, then the live accents.
- **Loop** (stage.ts:535-574): one rAF loop per view, capped by `options.fps`, clock step capped at 0.25 s. It runs only if not frozen, not failed, the tab is visible, mode is live or the view is hovered, and there are people, a farewell or live accents.

## 3. How motion stays pure
- **Time:** only the harness `clock` (stage.ts:229, 542). It continues across rebuilds; `change.time` is read on that clock (stage.ts:714).
- **Seed:** `rng(seed)` = `mulberry32(fnv1a(`${key}:${seed}`))` (stage.ts:393). Character looks are seeded by `${key}:${colour}` (character.ts:20-23).
- **People:** the shirt colours plus `ctx.change`. A colour *is* the person's identity (kit.ts:52-86, stage.ts:169-180, 436).
- **Clicks:** the full list with time ≤ t is passed every frame. Reactions are recomputed from base poses at each click's time. Example: swim.ts:321-390 rebuilds reactions oldest-first, keeps at most 6 clicks within `CLICK_MEMORY_S` = 9 s (swim.ts:26, 323), and resolves poses recursively with `poseAt`.
- **Guards:** `rest()` resets the pose every frame (stage.ts:471, character.ts:50-68). There is no module-level mutable state; grep finds only the `UP` const (parade.ts:29) and a material cache (kit.ts:263). There is no `Math.random` and no `Date`. The `warm=` URL parameter checks purity (stage.ts:722-735).

## 4. Click hit-testing and name bubbles
- **`pick`** (stage.ts:645-667) projects each character's point at 0.45 × chibi height to screen and picks the nearest within `PICK_RADIUS_PX` = 34 (stage.ts:31). Leavers are never in `stage.characters`, so they cannot be picked.
- **Click** (stage.ts:682-688) pushes `{index, time: clock, colour}` and shows a bubble. A miss returns silently; nothing forwards it to an underlying calendar (FR-021 gap).
- **Bubbles** (stage.ts:576-643) are HTML divs in `host.frame`, kept 1.5 s after the last hover or click (`BUBBLE_MS`). Each sits 0.42 units above the head, projected and re-placed every draw. Pinned bubbles come from `names=`. The name comes from `host.nameOf(colour)`, which in the harness is a palette-index table (main.ts:14-15).

## 5. Joins and leaves
- **`set()`** (stage.ts:706-721) builds `peopleChange(before, after, clock)` for a same-size regroup, re-indexes clicks by colour (`remapClicks`, stage.ts:169-174), and rebuilds.
- **Join:** the scenario reads `peopleDiff` (kit.ts:75-86). The newcomer walks in from the nearest side (swim.ts:247-255 `arrival`). The others blend from `base(prevN, j)` to `base(n, i)`, then turn and wave (swim.ts:265-318).
- **Leave:**
  - A leaver is a `makeCharacter(colour, {leaver:true})` with `userData.leaver` set (stage.ts:434-441). It is posed first with `goodbye()` (kit.ts:105-126): wave 0.7 s, walk off at about 3.2 u/s, hidden once off stage.
  - Swim uses its own chest-deep version (swim.ts:192-244).
  - Last person leaving: `farewellUntil = change.time + FAREWELL_S` (2.5 s) (stage.ts:423-424); the stage is disposed after that (stage.ts:544-548).
  - If nobody can watch (hover mode or hidden tab), the farewell is dropped (stage.ts:571).

## 6. Acts by group size and stage width
- **Group size:**
  - `actOf`: swim/acts.ts:435 (`solo`/`pair`/`queue` ≤5/`synchro`) and parade/common.ts:15 (`solo`/`duo`/`dragon` ≤5/`chase`).
  - `tier`: living-festival.ts:833-837.
  - Dispatch: dance-circle.ts:455-459 (narrow and n>6 gives `rowsAct`).
  - Spacing formulas: dragon.ts:48-69, living-festival.ts:703/733-737, dance-circle.ts:70, 429.
- **Width** is read as `bounds.days` everywhere, never measured:
  - `days === 1` means narrow: dance-circle.ts:53, camp.ts:41, living-festival.ts:38, spin-jam/decor.ts:35, swim/layout.ts:22, dragon.ts:50/62, band.ts:68.
  - `days >= 7` / `=== 7` means wide: parade.ts:67, games.ts:57, dance-circle.ts:149, camp.ts:985/1135, spin-jam/decor.ts:36.
  - The tests cover 1..12 people at 1/3/7 days and rows 120/150 only (tests/scenes.spec.ts:330, 568, 586).

## 7. Spike-only scaffolding (do NOT port)
- **Harness and tools:** `spike/main.ts` (285: overview page, controls, `import.meta.glob`, NAMES), `spike/index.html`, `shot.mjs`, `diff.mjs`, `board/**`, `bench/**`, `tests/**` (16 tests × scene; port the ideas, not the files), `scenarios/*/sheet.mjs`, `scenarios/swim/check.ts` (`vite-node` dev check, `as unknown as` at :40), `scenarios/_example.ts`.
- **URL parameters:** `only`, `people`, `days`, `row`, `t`, `click`, `accents`, `alive`, `bake`, `was`, `leave`, `names`, `warm`, `bars`, `live`, `mode`, `fps`.
- **Inside stage.ts:**
  - Every `canvas.dataset.*` readout (stage.ts:317-347, 381-388, 513-532) and the readout text.
  - `freeze`/`warm` (722-735) and the `bake=0` live-background path (318-324, 488).
  - `PERSON_COLOURS_FALLBACK` (24), `DAY_PX` (20), the `host.error` / `fail` UI (235-242), `mode: 'hover'|'live'` and the `fps` option.
  - The constants copied from the engine (37-40: export them instead).
- **Opt branch:** `src/features/scenes/engine/opt.ts` (URL/env flag reader with presets `hover` = `batchall`, `fxinst`, `keepdecor`, `asyncbuild`, `freedecor`, `offscreenio`, plus `dpr2`, `stillmsaa`, `msaa`; `ambient` = `alignticks` plus the same three; opt.ts:17-22), `window.__drawlog` (opt stage.ts:111), `bench/wall-worker.ts` globals. The presets become fixed code paths, not flags.

## 8. Colour literals (grep of quoted `'#rrggbb'`, `0x`, `new THREE.Color(`)
| file | lines | hex | 0x | Color() |
|---|---|---|---|---|
| shared/stage.ts | 753 | 12 (fallback palette, drop) | 2 (clear colour) | 0 |
| shared/scenery.ts | 671 | 25 (FLOWER_COLOURS 418, STEM/HEART 419-421, ANIMAL_COLOURS 539-546, BEAK/EYE 548-549, blobParts 591-665) | 0 | 0 |
| shared/accents.ts | 570 | 0 | 0 | 1 (scratch) |
| shared/kit.ts / character.ts / motion.ts / types.ts | 320 / 201 / 60 / 305 | 0 | 0 | 0 |
| scenarios/dance-circle.ts | 1272 | 2 (998, 1195) | 0 | 2 (constants) |
| scenarios/camp.ts | 1516 | 1 (1020) | 0 | 1 (998, from a variable) |
| scenarios/games.ts | 1605 | 12 (989, 993, 1027, 1029) | 0 | 1 |
| scenarios/living-festival.ts | 1381 | 0 | 0 | 0 |
| scenarios/parade.ts (+ band 284, common 83, decor 298, dragon 228) | 855 | 1 (28) + decor 2 (15, 152) | 0 | 2 |
| scenarios/spin-jam.ts (+ acts 827, decor 311) | 568 | 1 (138) + decor 10 (64, 162, 223, 268) | 0 | 2 (159 WHITE) |
| scenarios/swim.ts (+ acts 444, decor 253, effects 97, layout 50, pose 339) | 410 | 0 + decor 18 (13, 82, 94, 109, 198-214) | 0 | 0 |
| scenarios/_example.ts / swim/check.ts | 219 / 86 | 1 / 12 | 0 | 0 |

There are **31 distinct hex values** in the ported files. Only `#FFFFFF` (WHITE) and `#7A2E52` (golden-hour.ts:89 `hill`) already exist in `src/domain/golden-hour.ts`, so about 29 new named constants are needed: flower ×5, stem, heart ×2, animals ×8, beak, eye, stones ×4, wood `#9C6B3F`, etc. The app engine is already literal-free (props.ts and characters.ts: 0).

Size: shared ≈ 2,880 lines. Scenes, helpers included: dance-circle 1272, spin-jam 1706, camp 1516, games 1605, living-festival 1381, swim 1593, parade 1748, about 10.8 k in total.

## 9. Prototype-quality issues to clean
- **No `any`, TODO or `@ts-` found.** The only `as unknown as` is in swim/check.ts:40 (not ported). Non-null `!` appears at swim.ts:311 and stage.ts:657.
- **Duplicated helpers:**
  - `yawTo` ×4: games.ts:94, camp.ts:124, swim/pose.ts:65, living-festival.ts:237.
  - `seg` ×2: games.ts:92, living-festival.ts:238.
  - Spot `mix`/`lerpSpot`: dance-circle.ts:133, camp.ts:126.
  - `lerpAngle` (swim/pose.ts:59) and `wrapAngle` (character.ts:15).
  - `clamp` again in main.ts:124.
  - All of these belong in motion.ts.
- **Long functions:**
  - The `scenario` object literal holds the whole `build`: camp 445 lines, games 557, parade 670, spin-jam 473, living-festival 261.
  - `applyPose` 196 (dance-circle), `groupPlan` 261 (games), `bigAct` 206 / `groupAct` 189 (spin-jam/acts).
  - `build` is a closure that defines functions inside functions (swim.ts:192-390), which the project rules discourage.
  - Four scenes are single files of 1.2-1.6 k lines; only swim, parade and spin-jam are split.
- **Fragile code:**
  - The ground is found by index: `bg.scene.children[1] as THREE.Mesh` (stage.ts:379).
  - Engine constants are copied (stage.ts:37-40).
  - The accessory is looked up by `PERSON_COLORS.indexOf(colour)` (spin-jam.ts:43-46).
- **Dead or unused:** the opt-in flags (always true), `_example.ts`, and the `bake=false` path.

## 10. What the harness lacks that the spec needs
- **Ambiances "before"/"after" (FR-023/024):** absent. grep finds no ambiance, before/after or asleep-pile code; `backpack` appears only as a hand prop (kit.ts:175, used in living-festival).
- **Segments of a festival spanning several week rows (FR-005):** absent. One view is one stage with one cast.
- **One shared canvas (FR-038):** absent in the spike (one renderer per canvas, stage.ts:185; README:506). The opt branch has `surface.ts` with the blit fix `uOrigin` (opt stage.ts:270-283, 977-980), but `onecanvas` was **left out of the presets** because it ignores the smoothing switches (opt.ts:13-14). FR-038 and ADR-0009 smoothing are not yet reconciled.
- **More than 12 people (FR-004):** absent. Harness colours are capped at 12 (main.ts:128) and all tests stop at 12. Worse, identity is the shirt colour, while app colours come from a 12-colour palette that people may share (schema.ts:168 checks palette only, uniqueness is on name). Two people with the same colour break `peopleDiff`/`peopleChange` (kit.ts:52-86), `remapClicks` (stage.ts:169-174), the leaver index (stage.ts:436), bubble lookup (stage.ts:589), and looks seeding (character.ts:20-23).
- **Phone sizes and arbitrary widths:** absent. Widths are only `DAY_PX` 170/510/1190 at rows 120/150 (stage.ts:20, README:67-69). There is no 2/4/5/6-day segment, no phone column of about 50 px per day, and no phone row height. Scene branches key on `days` 1/3/7.
- **Also missing:** reduced motion (FR-037), off-screen pause (only `document.hidden`, stage.ts:539, 689; opt has `offscreenio`), a shared 12 fps beat with 30 fps on hover and a ramp (FR-035; spike `fps` and `mode` are per view), DPR 2 + MSAA (FR-034), multi-draw fallback (FR-039, opt `batching.ts`), WebGL loss (FR-040), click pass-through to the calendar (FR-021), assistive-technology hiding (FR-022), real person names in bubbles (FR-020).

## 11. Porting map (spike → app)
- `shared/types.ts` → `src/features/scenes/engine/scenario.ts`:
  - Identity becomes the person id: `people: {id, colour, name}[]`, `ClickEvent{personId, time}`, `PeopleChange.previous` as ids.
  - Drop the `farewell`/`keepClicks` opt-ins (always on) and the URL/data-* doc header.
  - Replace `Bounds.days: 1|3|7` with a width class derived from `width` (or `days: 1..7`).
  - Add `ambiance` and `castHere` (segment) to the contexts.
- `shared/stage.ts` → split:
  - `engine/bounds.ts`: pure `makeBounds`, using exported engine constants and a named ground.
  - `engine/still-picture.ts`: colour + depth target with MSAA paint (opt `stillmsaa`), blit with `uOrigin`.
  - `engine/living-stage.ts`: rebuild, change, farewell, click-keeping; rendered by the app's single `engine/renderer.ts` with viewport/scissor; scheduling in the app's governor/scheduler with `alignticks`, hover 30, off-screen and reduced motion.
  - `engine/picking.ts`: projection pick plus fall-through to the calendar.
  - Name bubble as React (e.g. `features/scenes/NameBubble.tsx`), name from the person.
  - Drop: readout, data-*, freeze/warm, bake=0, fallback palette, DAY_PX, error UI.
- `shared/character.ts` → merge into `engine/characters.ts` (or `engine/character.ts`); seed looks by person id; `MAX_PIXEL_RATIO` 2.
- `shared/kit.ts`:
  - Pure people/time parts (`peopleChange`, `peopleDiff`, `sinceChange`, `timeline`, `FAREWELL_S`) → `src/domain/scene-people.ts`, keyed by id, unit-tested.
  - THREE parts → `engine/kit.ts` (`walkTo`, `goodbye`, `swarm`), `engine/hand-props.ts` (`HAND`), `engine/marks.ts`.
- `shared/motion.ts` → `src/domain/motion.ts` (pure scalars, plus the deduplicated `yawTo`/`seg`/`lerpAngle`/`mixSpot`). `arc`/`circle` (Vector3) stay in the engine kit.
- `shared/scenery.ts` → `engine/scenery.ts` + `engine/flowers.ts` + `engine/animals.ts`; every hex becomes a constant in `golden-hour.ts` (mirrored in `src/index.css` where it is a token).
- `shared/accents.ts` → `engine/accents.ts`, unchanged apart from imports.
- Background: the spike calls `buildScene` (build-scene.ts:152-198), which pulls in `activities/{dancefloor,circus,river}` + `gags` + `jump` + `jump-request`. Extract sky, ground, `fitCamera`, `stageFrame`, river `water`, and dancefloor dust into `engine/background.ts`, then delete activities/gags/jump (FR-041).
- `scenarios/<key>.ts` (+ folder) → `src/features/scenes/scenarios/<key>/` next to the existing `SCENE.md`:
  - Files: `index.ts`, `layout.ts`, `acts.ts`, `reactions.ts`, `decor.ts`, following the swim split.
  - Split dance-circle, camp, games and living-festival.
  - Hoist the closures in `build` into module functions taking a typed context.
  - Replace `days` checks with width checks.
  - Add the before/after ambiance acts (shared helpers, drawn in each scene's decor).
  - Add packing beyond 12 people.
- Opt branch: port the logic of `batching.ts` (`batchall` + `fxinst`, multi-draw with fallback) and the hover ramp / off-screen / reduced-motion parts of `scheduler.ts`. Do not port `opt.ts`, `pixels.ts`, `lod.ts`, `blend-instances.ts` (= `fxinst`), or the bench files.
- Tests: rewrite the 16 spike checks (tests/scenes.spec.ts:311-643) as app e2e with `page.route` plus screenshots at 1280×800 and 375×812. Turn `swim/check.ts` (60 Hz jump / ceiling / off-stage sampler) into a Vitest per scene. Add >12, segment, ambiance and phone cases.

## Decisions
- Person identity in the ported engine must be the person id, not the shirt colour — App colours come from a 12-colour palette with no uniqueness rule (schema.ts:168); FR-004 needs more than 12 people, so colours repeat. Every colour-keyed lookup in the spike breaks: kit.ts:52-86, stage.ts:169-180, stage.ts:436, stage.ts:589, character.ts:20-23 and spin-jam.ts:43-46. (alt: Keep colour identity and forbid duplicate colours (contradicts FR-004 and the current data model); key by index (breaks walk-ins and kept clicks).)
- Drop the farewell and keepClicks opt-ins: make both always-on behaviour of the stage — All 7 scenarios set both to true, and the spec requires the goodbye (FR-007) and the latest-click rule (FR-019) everywhere. The flags would be dead branches. (alt: Keep the flags (dead code against FR-041/042).)
- Extract the sky, ground, camera fit and water from build-scene and activities/* into a new background module before deleting the old engine — The spike's still picture comes from buildScene() with an empty cast (stage.ts:373), and buildScene imports activities, gags and jump (build-scene.ts:9-14, 176-198). FR-041 removes those. (alt: Keep buildScene and activities (leaves dead crowd code, violates FR-041).)
- Port the stage onto the app's single shared renderer using the opt branch's uOrigin blit, not one renderer per canvas — FR-038 and ADR-0006 require one surface. The spike blit reads texelFetch(gl_FragCoord), which is only correct at the canvas origin (stage.ts:156); opt stage.ts:281 already subtracts uOrigin. (alt: One canvas per stage as in the spike (browsers cap at about 16 contexts; violates FR-038).)
- Replace bounds.days (1|3|7) branching with width-based classes — App segments can be 1 to 7 days wide, and phone columns are far narrower than the spike's 170 px per day. Thirteen sites key on days===1 or days>=7. (alt: Keep days and map it from segment length (a phone 7-day row would still use the wide layout at about 350 px).)

## Risks
- onecanvas was excluded from the opt presets because the shared surface ignores the smoothing switches (opt.ts:13-14). FR-038 (one surface) and FR-034 (MSAA, 2x) have not been shown to work together, and ADR-0009 estimates about 130 MB of GPU memory for the single surface, which the owner has not accepted.
- PICK_RADIUS_PX 34 (stage.ts:31) around every character will swallow calendar clicks near characters. FR-021 needs a tighter hit area or a hit test on the actual silhouette, especially on phones.
- Nothing is tested above 12 people, on 2/4/5/6-day widths, on phone sizes or on 120 Hz screens. Formulas such as ringRx (dance-circle.ts:70), the dragon spacing (dragon.ts:63) and the crowd rows (living-festival.ts:733) may overlap or overflow there.
- Every people change rebuilds the background, backdrop and still picture (stage.ts:352-457, about 20-45 ms in SwiftShader). Dozens of stages on one page could stutter unless keepdecor/asyncbuild from the opt hover preset are ported.
- The spike clock is per view and pauses when stopped (stage.ts:229, 542). The app needs one shared beat (FR-035) and determinism (FR-014). Change times and kept-click times must stay on a consistent per-stage scenario clock, or walk-ins will replay or jump.
- Reaction recomputation is recursive (swim.ts:384-390) and bounded only by slice(-6) and a 9 s memory. Other scenes need the same bound with large casts at 30 fps.
- Before/after ambiances (FR-023/024) have no prototype at all. They are new design and code work in each of the 7 decors, not a port.

## Open
- What scenario clock does the app use per stage (wall time since page load, or per-stage time since first shown)? FR-014 needs it defined so that the same inputs always give the same picture.
- On a non-cast segment of a multi-row festival (FR-005), should the stage show the backdrop with accents live, or frozen like 0 people? And how does a walk-in behave when 'today' moves the cast to another segment?
- Should name bubbles live in React (SceneOverlay) or stay DOM nodes managed by the engine? This touches FR-022 (hidden from assistive technologies).
- For more than 12 people sharing colours, should looks (accessory, hair) be seeded by person id, so that two people in the same shirt still look different?
- Are the flower colours (#FF2E88 and others) acceptable as golden-hour tokens under constitution V, given FR-002 forbids person colours elsewhere? None collide with PERSON_COLORS today, but the rule should be checked by a test.