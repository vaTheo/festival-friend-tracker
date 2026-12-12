# Completeness critique of the feature 006 plan inputs: gaps, contradictions and proposed answers

Paths are short. `app` = /home/tvincent/code/festival-friend-tracker-006, `spike` = /home/tvincent/code/festival-friend-tracker-spike/spike. Everything here comes from reading files only.

## A. Contradictions between the six reports

**G1. "Delete the whole 003 engine" contradicts the port, which depends on that engine.**
- Report 1 says to delete `characters.ts`, `props.ts`, `instancing.ts`, `build-scene.ts`, `scene-spec.ts`, the `SKY_*` / `WATER_*` / `SUN_*` palettes and `SCENE_OUTFITS/SKIN/HAIR/PANTS`.
- The spike imports from all of them:
  - `chibi`: spike/shared/character.ts:6
  - `CHARACTER_SCALE`: character.ts:5
  - `Accessory`, `CharacterSpec`: character.ts:3
  - `G`, `mesh`, `toon`, `bakeParts`, `sceneLights`, `stretch` from engine/characters (8 imports)
  - `tipi`, `hippieTent`, `speaker`, `mandala`, `festoon`, `WOOD`, `GOLD`, `flat` from engine/props (10 imports)
  - `buildScene`, `createCharacterInstances`: spike/shared/stage.ts:11-13
- Every scene picks a 003 sky: `background: {kind:'dancefloor'|'circus'|'river'}` (parade.ts:189, living-festival.ts:1124, camp.ts:1075, dance-circle.ts:1185, swim.ts:156, spin-jam.ts:99, games.ts:1045).
- `chibi` picks from `SCENE_SKIN/HAIR/PANTS/OUTFITS` (app engine/characters.ts:14-17, 238-295).
- Proposed answer:
  - **Keep and move:** `chibi`, `toon`, `G`, `mesh`, `bakeParts`, the props the scenes use, the three skies plus water and sun, the `SCENE_*` character palettes, and `createCharacterInstances` as the FR-039 fallback.
  - **Delete:** only the crowd and kind logic (`scene-spec` kinds and count, the activities crowd, gags, jump, governor cap).
  - Re-key the skies by scene, not by 003 kind.
  - Write this keep list into the plan before task generation.

**G2. Whether the `SCENE.md` files exist.**
- Report 6 says they do not exist. They do: `git ls-files app/src/features/scenes/scenarios` lists 7 SCENE.md files, each with an "As built" part.
- `scenes.md:107-108` still marks swim and parade "waiting to start", but both are in the spike (`swim.ts`, `parade.ts`). scenes.md is stale.
- None of the SCENE.md files describes the before/after acts. They only say "Shared proposal … Nothing specific to this scene yet" (dance-circle/SCENE.md:100-101, camp/SCENE.md:122-123).
- Proposed answer: FR-010 makes SCENE.md the spec, so each SCENE.md needs a "Before / After" section before the FR-024 code. Fix scenes.md in the same batch.

**G3. Phones: spec against study.**
- FR-032 and SC-008 (spec.md:230, 266) require scenes on phones.
- performance.md:198 says to keep "no 3D below 768 px" until a real phone is checked.
- The relayed user request ("it's ok if not tested go for next step") reads as permission to go ahead without the real-phone check.
- Proposed answer:
  - Drop `SCENES_QUERY` as a gate (use-media-query.ts:24). Keep the WebGL2 and reduced-motion checks.
  - Record "phones untested on hardware" in ADR-0009 Consequences.
  - Flip the "phone: engine never requested" contract line and its tests in the same batch.

**G4. FR-038 "all scenes share one surface" against the card's second context.**
- CardStage uses its own context (`acquireCardEngine`, CardStage.tsx:86-107).
- performance.md:55 says phones probably allow about 8 contexts.
- Proposed answer:
  - Keep exactly two contexts: the calendar and one reused card context.
  - State in ADR-0006 that the card is the only allowed exception and that FR-038 is read as "every calendar stage".
  - The card takes the same dpr2 and msaa settings. At about 416×220 px its memory is small.

## B. Gaps no report covered

**G5. SC-005's baseline is unclear and cannot hold against the 003 app.**
- SC-005 (spec.md:263) says "no more processor time than today's scenes", plus "an idle or empty page uses none".
- The 003 app is still unless hovered: ui.md:39 (T090), and renderer.ts has no ambient loop.
- The 1x figure in ADR-0009:37 ("about 11 %") is the prototype wall at 12 fps ambient with one canvas per stage (performance.md:157-161), not the app.
- FR-035 (every visible scene at 12 fps) means a page with any attended festival on screen is never idle.
- Proposed answer:
  - Define the baseline as the prototype "before" wall (performance.md:157-161), or re-measure the 003 app wall and state the expected increase.
  - Define "idle" as: tab hidden, or no visible stage with at least one attendee, or reduced motion. In those cases the loop must stop (no rAF).
  - Write both definitions into plan.md and ADR-0009.

**G6. FR-003 / FR-036 on a canvas that is cleared every frame.**
- The renderer clears every frame (`autoClear=false` plus a manual clear, renderer.ts:162, cited at 319-321), so an empty stage must be re-blitted on each canvas frame or it goes blank (SC-006).
- Proposed answer: read "draws nothing" as "no scene render, only a blit of its cached still". This costs one quad per frame.
- Unit test: an empty stage makes zero scene renders and one blit.

**G7. The FR-002 colour rule against the spike decor palette (verified numerically).**
- The existing guard requires at least 60 RGB from every person colour, but only for `SCENE_OUTFITS` (tests/unit/contrast.test.ts:110-114).
- Spike decor colours that fall inside that distance:

| Decor colour | Use | Distance | Nearest person colour |
|---|---|---|---|
| `#FF5A1F` | flower and butterfly | 28 | `#EA580C` |
| `#FF2E88` | flower | 40 | `#DB2777` |
| `#A04BFF` | flower | 44 | `#7C3AED` |
| `#2F8CFF` | flower and bird | 47 | `#2563EB` |
| `#5BC236` | frog | 52 | `#65A30D` |
| `#3E8A2E` | stem | 55 | `#16A34A` |
| `#5A3415` | heart | 58 | `#92400E` |

- Sources: spike/shared/scenery.ts:418-421, 539-549; app src/domain/palette.ts:6-17.
- Proposed answer: decide the meaning of FR-002.
  - Recommended: never exactly equal; at least 60 RGB for anything character-sized (accessories, held props, animals); flowers exempt, because they are small and never shirt-shaped.
  - Or move the 7 hues.
  - Either way, extend contrast.test.ts to all new scene constants.

**G8. Colour constants: the count and the guard.**
- About 29 new hex values (report 2).
- The skies, water, sun and character palettes stay (G1). Do not delete them as report 1 says.
- These are canvas-only constants and need no CSS mirror: golden-hour.ts:65 says "Canvas-only palettes below: no CSS token", and tokens.test.ts only checks `CSS_TOKENS`.
- `tests/unit/no-color-literals.test.ts` regex `#…|rgb(|hsl(` does **not** catch numeric `0x…` literals (the spike uses `0x` clear colours in stage.ts).
- The build-scene coverage floor "47 distinct colours" (build-scene.test.ts:182-200) dies with that test.
- Proposed answer:
  - Add `0x[0-9a-f]{6}` to the guard.
  - Replace the 47 floor with a per-scene test: every material colour is a golden-hour constant or an attendee colour, across all 7 scenes and 3 ambiances.

**G9. Name bubble layer, z-order, print and accessibility.**
- The overlay sits at z-0 under the scroller at z-10 (RollingCalendar.tsx:384-401).
- A bubble placed above a head would land in the bar band and be hidden under the bars and chips.
- The print rule lists only overlay, mandala, card-stage and loader (index.css:262-268).
- Proposed answer:
  - A separate `aria-hidden` bubble layer, `pointer-events:none`, z-20, inside the same `isolate` wrapper so FullCalendar's popover stays on top.
  - Positions are scroller-relative, updated from the engine's last projection on each drawn frame and on `onLayout`.
  - Add it to the print rule. Give it a testid (for example `scene-name-bubble`) in ui.md.

**G10. Reduced motion against FR-008 / FR-019.**
- FR-037 says "one still picture", while FR-008 says no instant change and FR-019 says a visible reaction.
- Playwright runs `reducedMotion:'reduce'` by default (playwright.config.ts:22), so most e2e tests see this mode.
- Proposed answer:
  - Under reduced motion, joins and leaves swap the still instantly (the reduced-motion preference overrides FR-008).
  - A click shows only the name bubble, with no pose animation.
  - Write this in spec Edge Cases and contracts/ui.md.

**G11. Transitions on an ambiance switch or a scene change.**
- FR-008 forbids any instant change. FR-025 switches before/during/after, and the edge case at spec.md:164 changes the scene while the card is open.
- No report says how the cast gets from dancing to "asleep in a pile".
- Proposed answer: treat both as user-triggered whole-picture cuts with a short cross-fade of about 0.3 s, reusing the existing wake/settle mix (scene-engine.ts:76-82). Add an Edge Case line so FR-008 covers only cast changes.

**G12. What before/after means for clicks, joins and empty casts.**
- FR-019 ("every group size"), FR-006 and FR-007 are written for "during".
- Proposed answer:
  - In "after", a click wakes the sleeper, who sits up with a "z" and lies back.
  - In "before", a walk-in arrives with a backpack.
  - With 0 people, every ambiance shows decor only.
  - Shared helpers live in one module (`engine/ambiance.ts`), and each SCENE.md records the decor hooks.

**G13. FR-005 rule meeting phone decor-only stages, and the readability threshold.**
- The phone one-day column is about 49 px wide, below `MIN_STAGE_WIDTH` 72 (stage-layout.ts:30-31), so the stage is dropped entirely instead of showing decor.
- "Too narrow to show characters readably" (spec.md:159) has no number.
- Proposed answer:
  - Two thresholds: `MIN_DECOR_WIDTH` of about 40 px and `MIN_CAST_WIDTH` of about 90 px, both named constants in stage-layout.ts.
  - The cast segment is chosen among segments at or above `MIN_CAST_WIDTH` by the FR-005 rule. If none is wide enough, the stage is decor only and the cast is shown in the card.
  - Marker: `data-cast="true|false"`.

**G14. One "today" for ambiance and cast segment.**
- `today` is frozen at mount (RollingCalendar.tsx:167) and is what e2e `page.clock` drives.
- Proposed answer: pass that same value into both the FR-023 ambiance and the FR-005 segment pick, so they never disagree. No re-evaluation at midnight ("on load", FR-023).

**G15. FR-014 scenario clock.** Report 2 left this open.
- Proposed answer:
  - Scene time is page time: `performance.now()/1000` mod 600, quantised to the 12 fps beat for ambient stages, as today (tests/AGENTS.md:40).
  - `change.time` and click times are recorded on that clock. Ambiance is an input to the seed.
  - e2e uses `page.clock`, with no URL time machine.

**G16. Build cost while scrolling (SC-004, SC-006).**
- A full stage build was measured at 141-168 ms; a recast at 10-12 ms (performance.md:112).
- Scrolling through 50 festivals creates many new stages, and the reports do not say what an unbuilt stage shows.
- Proposed answer:
  - At most one decor build per frame, using asyncbuild / `compileAsync` and the existing 3 s cap (renderer.ts:137).
  - Until the still is ready, draw the scene's sky gradient (cheap), never transparent or white.
  - `data-scenes-ready` stays false until then.

**G17. Memory and context loss with msaa on phones.**
- The canvas covers the scroller box (RollingCalendar.tsx:384-386). That is about 130 MB estimated at 2x on a laptop (ADR-0009:39-40).
- `onRestored` rebuilds with no retry cap (scene-engine.ts:438-444), so an out-of-memory loss could loop.
- The 003 comment says MSAA cost about 40 % per draw under SwiftShader (renderer.ts:156-158), which hits e2e.
- Proposed answer:
  - After a second loss within 10 s, recreate with `antialias:false`. After a third, go `unsupported`; the calendar stays intact (FR-040).
  - Keep reduced motion as the e2e default so msaa is paid once per still.

**G18. Bundle size and lazy chunk.**
- `check-bundle.mjs` has no size budget, only lazy-loading checks (scripts/check-bundle.mjs:1-13).
- The port adds about 13.7 k lines (2.9 k shared plus 10.8 k scenes) to the engine chunk.
- The FR-027/028 picker and French names are needed by the form, which is in the main chunk (or the calendar chunk after 005).
- Proposed answer:
  - One engine chunk, keeping the entry path `src/features/scenes/engine/scene-engine.ts`, so check-bundle.mjs:13 and helpers.ts:240-245 stay valid.
  - `SCENE_KEYS`, the French names, the picker and the ambiance logic go in `src/domain/scenes.ts` with no three import.
  - Print the engine chunk's gzip size in `npm run perf` and record it in the PR (spike measured 275 KB, performance.md:173).

**G19. Removal order so the app never breaks between batches.**
1. **Domain, no engine change:** `src/domain/scenes.ts` (keys, FR-028 picker, ambiance from dates, FR-005 rule), data v3 with the v2 read branch, and the form field. The app keeps running on the 003 engine.
2. **Extract the reused pieces:** move chibi, props, skies and instancing to their final names (for example `engine/background.ts`, `engine/character.ts`) while the 003 engine still imports them. Tests stay green.
3. **Swap the engine behind the same `SceneOverlay` shell and entry path.** Delete `scene-spec` kinds, activities, gags, jump, gag-mirror and the governor cap in the **same** batch, with their tests (FR-041), and update the book and ui.md in that batch too (FR-043).
4. **Rows 4/3 and phones** (gate, tap claim, bubble layer).
5. **Card:** larger stage and ambiance buttons.
6. **Scenes one at a time:** port each scene with its SCENE.md "As built" in its own commit.

Each batch runs typecheck, test and e2e.

**G20. The 005-lazy-calendar branch (aaa42f2, pushed, not merged).**
- Besides App.tsx and check-bundle.mjs, it also edits `AGENTS.md` and `book/src/specs/architecture/040-golden-hour-tokens.md` (`git diff --stat main...005-lazy-calendar`). 006 will edit 040-golden-hour-tokens for the new constants, so a doc conflict is certain there.
- check-bundle.mjs becomes `assertLazy(ENGINE, true)`, which keeps the ENGINE path. Keeping the entry path (G18) makes the code merge clean.
- Proposed answer:
  - Merge 005 first if it is ready, then rebase 006. Otherwise keep 006 out of App.tsx (ambiance in a module store, as report 5 proposes).
  - Make PageLoader gate changes inside PageLoader.tsx, not App.tsx; 005 moves the PageLoader usage out of App.tsx.

**G21. Phone hover and the 30 fps rate.**
- FR-035 ties 30 fps to "under the mouse", and phones have no hover.
- Proposed answer: a tap on a character raises that stage to 30 fps for the reaction window (at most 5 s, SC-003), then it eases back. The card stage runs at 30 while open. The calendar behind the sheet stays at 12.

**G22. Accessibility of the new controls.**
- The Avant/Pendant/Après group needs `role="group"`, `aria-pressed` and keyboard order, outside the aria-hidden stage (FestivalCard.tsx:95-102).
- The form scene field needs a label, and the "Automatique: <scene>" hint must be text, not colour.
- Capture-phase claim listeners must never touch keyboard events.
- Extend the existing a11y test (f3-robust:279) to cover the bubble layer and the switch.

**G23. Person colour as identity.** Report 2 covered it; confirming it is not fully specified.
- Spin-jam looks up the accessory with `PERSON_COLORS.indexOf(colour)` (spike/scenarios/spin-jam.ts:43-46).
- Proposed answer: seed looks by person id. The FR-002 shirt is still `Person.color`. Two people in the same colour then differ by looks, and their bubbles tell them apart (spec.md:162).

## Decisions
- Keep and move the 003 building blocks the spike uses (chibi, toon, G, mesh, bakeParts, props such as tipi and hippieTent, the skies, water and sun, the SCENE_* character palettes, createCharacterInstances). Delete only the crowd, kind, gag, jump and governor-cap logic. — The spike imports these modules directly (spike/shared/character.ts:3-6, stage.ts:11-13, scenario imports of engine/props x10 and engine/characters x8), and every scene uses a 003 sky kind (for example camp.ts:1075). Deleting them as report 1 proposes would break the port. (alt: Rewrite the characters and props from scratch (large, changes the look the owner approved).)
- Keep the engine entry path src/features/scenes/engine/scene-engine.ts and the SceneOverlay shell. Swap the engine and delete the old code in one batch. — check-bundle.mjs:13 (also on 005) and tests/e2e/helpers.ts:240-245 pin this path. Keeping it avoids merge conflicts with 005 and keeps the app working between batches. (alt: A new entry name, which needs check-bundle, the helpers and 005 changed together.)
- Define the SC-005 baseline as the prototype 'before' wall (performance.md:157-161), and define 'idle' as: tab hidden, no visible stage with attendees, or reduced motion. — The 003 app is still unless hovered, so FR-035's 12 fps ambient can never match it. The ADR-0009 numbers come from the prototype wall. (alt: Re-measure the 003 app and accept a stated increase.)
- Read FR-003/FR-036 'draw nothing' as 'no scene render; blit the cached still'. — The single canvas is cleared every frame (renderer.ts:162). Skipping the blit would blank the stage (SC-006). (alt: Use preserveDrawingBuffer with scissor (rejected in performance.md:140).)
- Reduced motion overrides FR-008 and FR-019: joins and leaves swap the still instantly, and a click shows only the bubble. — FR-037 requires one still picture, and e2e runs in reduced motion by default (playwright.config.ts:22). (alt: A single short animation even under reduced motion (breaks FR-037).)
- Ambiance switch and scene change are cut with a short cross-fade of about 0.3 s; FR-008 covers only cast changes. — No walk can carry a cast from dancing to asleep. The existing wake/settle mix (scene-engine.ts:76-82) can be reused. (alt: Scripted transitions per scene and ambiance pair (7 scenes x 6 transitions).)
- Use two stage width thresholds, MIN_DECOR_WIDTH (about 40 px) and MIN_CAST_WIDTH (about 90 px). The FR-005 cast segment is picked only among segments that are wide enough; otherwise the stage is decor only and the cast is in the card. — A phone one-day stage is about 49 px wide, so today's 72 px minimum (stage-layout.ts:30) drops it, while spec.md:159 wants it shown as decor only. (alt: Keep one minimum and lose the decor on phones.)
- Put the name bubbles in their own aria-hidden, pointer-events:none layer at z-20 inside the isolate wrapper, and add it to the print rule. — A bubble in the z-0 overlay would be hidden under the bars (RollingCalendar.tsx:384-401). The print rule lists only the existing nodes (index.css:262-268). (alt: Draw the bubbles in WebGL (text rendering cost, no French typography).)
- Phones get scenes now, untested on a real phone, per the relayed user request. On repeated context loss, fall back to antialias:false, then to unsupported. — FR-032 is a MUST, and the user accepted going ahead untested. msaa memory on phones is unmeasured, and onRestored has no retry cap (scene-engine.ts:438-444). (alt: Keep the 768 px gate until a real-phone check (performance.md:198).)
- Batch order: domain and data v3 first; then extract the reused blocks; then swap the engine and delete the old one with its docs; then rows and phones; then the card; then one scene per commit with its SCENE.md. — The app stays green after every batch, and FR-041/FR-043 are met inside the swap batch. (alt: A big-bang replacement (hard to review, the app is broken between commits).)

## Risks
- 7 of the 16 spike decor colours are within 60 RGB of a person colour (for example #FF5A1F is 28 from #EA580C). If FR-002 is enforced with the existing 60 RGB rule, the flower and animal palette must change.
- no-color-literals.test.ts does not catch numeric 0x colours. Spike literals of that form would pass the guard.
- SC-005 cannot pass against the 003 app baseline (still unless hovered) while FR-035 has every visible stage at 12 fps.
- msaa costs about 40 % per draw under SwiftShader (renderer.ts:156-158). Combined with scenes on phones and 12 fps ambient, it may make the 6-worker e2e run flaky outside reduced motion.
- The 005 branch also edits 040-golden-hour-tokens.md and AGENTS.md, which 006 docs will touch, so a documentation merge conflict is certain.
- Before/after ambiances have no prototype and no SCENE.md content. They are new design work in 7 decors, and SC-002 review of them is not scheduled.
- An unbuilt stage during a fast scroll (builds take 141-168 ms) may show blank unless a sky placeholder is drawn (SC-006).
- A context-loss restore loop on low-memory phones with msaa: onRestored rebuilds with no retry cap.
- Phone stages at 3 rows (about 215 px tall and about 49 px per day) have an aspect ratio never tested in the spike, which was tested only at rows of 120/150 px and 1/3/7 days.

## Open
- What does FR-002 mean for the decor: exact-colour ban only, or the 60 RGB distance for every scene element? Are flowers exempt?
- Which SC-005 baseline applies: the prototype 'before' wall, or the 003 app? Is 'idle' defined as hidden tab, no visible attended stage, or reduced motion?
- Are click reactions and walk-ins required in the before/after ambiances, and what do they look like (for example, a sleeper wakes)?
- Is a short cross-fade acceptable for ambiance switches and scene changes under FR-008?
- Will 005-lazy-calendar merge before 006 starts its code batches?
- Does the relayed 'ok if not tested' cover only phones, or also the unmeasured msaa memory of about 130 MB and groups above 12?
- Are the values of MIN_CAST_WIDTH (about 90 px) and MIN_DECOR_WIDTH (about 40 px) acceptable to the owner as the phone readability rule?