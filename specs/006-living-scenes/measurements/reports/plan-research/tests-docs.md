# Feature 006 living scenes: impact on tests and docs, and a test strategy

## 1. Facts from the spec that drive the test impact
- FR-032: scenes now run on phones, and a tap acts as a click (`specs/006-living-scenes/spec.md:230`). Every phone test that says "scenes off" or "engine never requested" changes. This conflicts with `specs/006-living-scenes/performance.md:200`, which says to keep the old rule (no 3D below 768 px) until a real phone has been checked.
- FR-031: 4 week rows on a laptop and 3 on a phone (`spec.md:229`).
- FR-035: every visible scene animates at 12 fps, and the hovered one at 30 (`spec.md:235`). This replaces the 003 rule "still unless hovered, plus a 2.5 s intro" (T090, `specs/001-festival-calendar-ui/contracts/ui.md:39`).
- FR-041 removes the 003 engine (three kinds, crowd counted from days) together with its tests (`spec.md:243`). FR-043 lists the docs to update (`spec.md:245`).
- 003 gags (`data-gag-at`) and the jump (`data-jump`) have no 006 FR. Click reactions (FR-019) and walk in / walk off (FR-006/007) replace them.
- The spike opt presets leave out `gov` (governor) and `onecanvas` (`festival-friend-tracker-opt-combined/src/features/scenes/engine/opt.ts:11-21`). FR-038 still asks for one shared surface. Whether the governor survives is open.

## 2. Unit tests (tests/unit), verdict per file
| File | Verdict | Why |
|---|---|---|
| `build-scene.test.ts` (925 lines) | **delete**, but port two ideas | It tests the dancefloor/circus/river props and the crowd from days (`:97-433`). Keep the ideas "person colour only on its own character" (`:145`) and "every material colour is a token or an attendee colour" (`:183`) in the new per-scenario test (FR-002). |
| `scene-spec.test.ts` (667) | **rewrite** | `sceneKind`/`isPsyStyle` (`:102-180`) become the FR-028 "Automatique" rules over 7 keys. Character counts from days and the governor cap (`:211-298`) are deleted. Determinism (`:184`) and the colour rules (`:318`) are kept. |
| `governor.test.ts` | **delete** if the governor goes (not in the presets), else keep | 003 R11 / FR-026. |
| `jump.test.ts` | **rewrite** | `addedAttendees` (`:31`) becomes the join/leave detection (spike `kit.ts:52 peopleChange`, `:75 peopleDiff`). `createJumps` (`:126-197`) is deleted. |
| `card-engine.test.ts` | **keep, adapt** | Reuse, 30 s idle, hidden tab and lost context still apply to the bigger card scene (FR-033). Delete "a stepped-down engine is not reused" (`:146`) if the governor goes. |
| `scene-engine-loop.test.ts` (669) | **rewrite** | Keep the frame-loop touch (`:124`) and "still mode redraws only when a box moved" (`:210`). Rewrite the hover T090 block (`:340-439`: intro, still when not hovered) for ambient 12 / hover 30 on one beat (`alignticks`). Rewrite "attendance change recolours" (`:237`) as a walk-in. |
| `scene-instancing.test.ts` | **rewrite** | Covers `batchall` + `fxinst` (BatchedMesh) plus the fallback without multi-draw (FR-039). |
| `scene-prewarm.test.ts` | **rewrite** | The samples must cover the program variants of all 7 scenarios. |
| `stage-renderer.test.ts` | **keep sizing** (`:92-134`), **rewrite motion** (`:189-252`) | Add the DPR cap of 2 and the rule "never lower" (FR-034). |
| `stage-layout.test.ts` | **keep** and add cases | Add the FR-005 segment rule: the cast goes on today's segment, else the longest, the first on a tie (`spec.md:157`). The min sizes 72/56 px (`:306,:322`) need checking against 4 rows and the phone. |
| `measure.test.ts`, `use-stages-layout.test.ts` | **keep** (`use-stages` needs a type change) | Generic overlay plumbing. |
| `contrast.test.ts:106` | **rewrite** | `SCENE_OUTFITS` goes away (no extras). The new guard: no scene colour (flowers `scenery.ts:418`, animals `:538`) is within reach of a person colour (FR-002). |
| `schema.test.ts`, `store-v2`-like | **add** | Scene field, "Automatique" by default, version bump, old documents read (FR-029/030). Same for `sync-diff`/`sync-merge`: the scene field syncs. |
| `seed`, `store-sharing`, `sync-fake-scenarios`, `tokens`, `no-color-literals` | **keep** | They only match on the word "scene". `no-color-literals` will catch the spike literals (`scenery.ts:418`, `stage.ts:24 PERSON_COLOURS_FALLBACK`). |

## 3. E2E tests (tests/e2e), verdict per file
| File | Verdict |
|---|---|
| `f3-scenes.spec.ts` | **rewrite**. Keep the overlay/state test (`:144`), one stage per cell (`:189`), reload identical (`:260`), the edit-follow tests (`:306,:335`), and 2x / 160 % / 200 % zoom (`:375-408`). Change `data-scene-kind` to the 7 keys (`:166`, `:358` "river" becomes e.g. `camp`). The attendee test (`:273`) becomes `characters == attendees` (FR-001, no cap). `phone: scenes stay off` (`:422`) is inverted, or kept until the real phone check (open question). |
| `f3-scenes-input.spec.ts` | **keep desktop** (`:55-157`, FR-021). **Rewrite phone** (`:171-190`) for scenes on, where a tap off a character reaches the calendar. Add: a click on a character shows the name bubble (FR-019/020). |
| `f3-hover.spec.ts` | **rewrite**. Intro and still-when-not-hovered (`:66`) are gone. Keep "hovered stage at 30, eases back" (`:83`) and "hover keeps clicks/drags" (`:134`). The "newly added plays once" test (`:103`) becomes the walk-in. |
| `f3-gags-card.spec.ts` | **delete the gags** (`:62-108`). **Rewrite the card stage** (`:179-216`): the bigger scene, the "Avant/Pendant/Après" buttons (FR-025), the switch kept in memory only and gone on reload (FR-026). The phone gradient test (`:216`) changes if phones get scenes. |
| `f3-motion.spec.ts` | **keep** the sunrise, dot pulse, toast, hover and phone tests (`:88-241`). **Rewrite** "Je viens makes the character jump" (`:162`) as "walks in, others wave" (FR-006). |
| `f3-robust.spec.ts` | **keep** reduced motion (`:171`), no WebGL (`:182`), context loss (`:200`), empty week (`:222-245`), hidden tab (`:262`), a11y tree (`:279`, FR-022), lazy engine (`:300`), print (`:328`), loader (`:537-565`). **Delete** `slow frames step the detail down` (`:436`) if the governor goes. **Rewrite** the phone tests (`:472,:480`). |
| `f3-offline.spec.ts`, `f3-webgl-smoke.spec.ts` | **keep**. |
| `perf.spec.ts` (SC-004, `@perf`) | **keep, adapt** `hoveredSceneSettled` (`:39-43`, which reads `data-scene-detail='2'` from the governor) and the phone `off` expectation (`:105`). |
| `perf-scenes.spec.ts` (`@bench`) | **rewrite** for 7 scenarios / the 16-scene wall (SC-005). It is out of `npm run e2e` anyway (`package.json:13,16`). |
| `screenshots.spec.ts` | **rewrite** 24-26c (`:432-464`, the 003 kinds), 31/32/34 (gag, intro, easing). **Add** the states listed in section 6. |
| `us1-scroll.spec.ts:44-58` | **rewrite**. It accepts 4-6 weeks on both projects. The phone must give 3 (FR-031), which fails `>= 4`. |
| `cross-tab.spec.ts:58` | **rewrite** (it expects `river` after a camping edit). |
| `f4-*` | **keep**. `openJoined` turns WebGL off for the whole context (`supabase-mock.ts:132-134`, commit beb9d5e: SwiftShader blocked the tab for 3-4.6 s). |

## 4. How e2e handles scenes today (to keep)
- SwiftShader flag (`playwright.config.ts:27`), with 6 workers maximum because of the CPU (`:12-14`). `reducedMotion: 'reduce'` by default, so scenes are one still picture (`:22`). A spec that needs motion opts in.
- Scene state is read on `scene-overlay` (`helpers.ts:90-107`, `scenesReady` waits for `data-scenes-ready="true"`), never on the canvas (`.agents/skills/e2e-test-execution/SKILL.md:80`).
- `disableWebGL(page|context)` is called before `goto` (`helpers.ts:195`). It is used in `f3-robust:183,482,597`, `f3-motion:262,274`, `f3-gags-card:207`, `screenshots:470` and `openJoined`.
- Scene time follows absolute rAF time modulo 600 s. Tests jump with `page.clock.fastForward` and then a short `runFor` (`tests/AGENTS.md:40`, SKILL.md:85). `driveUntil` counts page time, not wall time (`helpers.ts:264-276`).
- Desktop scene test budget is under ~15 s at 6 workers: `hellfestOnlyData`, `calmScenes`, `drag(...,3)` (`tests/AGENTS.md:43`, SKILL.md:82).
- Screenshots go through `shoot()`/`shootDriven()`, which wait for fonts, `scenesReady`, the card-stage ready flag and the loader gone. They take a 1920 copy on desktop (`screenshots.spec.ts:18-29,112-118`, `tests/AGENTS.md:54-58`).
- `npm run perf` builds, runs `check-bundle` (three only reachable through a dynamic import), then runs `@perf` on preview with one worker (`package.json:15`, SKILL.md:48-56).

## 5. The 16 spike tests, and where each can go in the app
The spike scenario contract is pure. Every pose is a function of (time, seed, people, clicks, change), with no state between frames (`spike/shared/types.ts:1-8`, `Stage.update` `:255-265`). Characters are three `Object3D`s, so they can be built and posed in jsdom without WebGL. The app already does this today (`build-scene.test.ts`, `scene-instancing.test.ts:1-3`). The spike suite is pixel-based, slow (10-15 min for 7 scenes, a 300 s timeout per test, `spike/tests/README.md`, `playwright.config.ts:20-22`) and drives URL params (`t`, `click`, `was`, `leave`) that the app does not have.

| Spike test (`spike/tests/scenes.spec.ts`) | App port |
|---|---|
| 1 nobody comes (`:311`) | **Unit**: 0 people builds no stage, or the farewell stage ends after FAREWELL_S. **E2E** (cheap): 0 attendees gives `data-characters=0`, and the overlay shows `still`/no frame (FR-003, FR-036). |
| 2 one per person, 1/3/7 days (`:330`) | **Unit**: `stage.characters.length == people` for 1..12 and widths 170/510/1190 (`stage.ts:20`). **E2E**: marker `data-characters` (SC-001), one fixture. |
| 3 shirt colours (`:340`) | **Unit** on materials, not pixels: each character's shirt material equals its person colour, and no other mesh uses a person colour (FR-002). Drop the pixel classifier and its cyan/teal workaround. |
| 4 it moves (`:370`) | **Unit**: head/hand world transforms differ between t=5 and t=6. |
| 5 same inputs, same picture (`:381`) | **Unit**: snapshot the world matrices of all nodes at (t, clicks), build twice, compare (FR-014). |
| 6 still background (`:402`) | **Unit**: at most 3 accents (MAX_ACCENTS `stage.ts:29`); backdrop matrices are the same at every t; no node moved in `update` is inside the backdrop (FR-016/018). |
| 7 click (`:419`) | **Unit**: the pose at t+0.5 with a click differs from no click, and equals no click at t+12 (SC-003). **E2E**: one real click on a character changes a marker attribute and shows the name bubble. |
| 8 quick clicks / double click (`:448`) | **Unit**: no throw, count unchanged, the latest click wins (`motion.ts:36 lastClick`). **E2E**: one real mouse double click, no console error. |
| 9 join (`:500`) | **Unit**: count right at sampled t; head delta between t and t+1/12 is at most 0.6 sideways and 1 in all (FR-008). |
| 10 goodbye (`:529`) | **Unit**: people+1 until about 2.5 s, then exactly people (FR-007). |
| 11 nothing under the bars (`:568`) | **Unit**: project the bounding box of each character and its props with the stage camera (pure three maths); none enters the top 55 px (`BAR_ZONE_PX` `stage.ts:23`, FR-013). Keep one pixel check in the opt-in scene suite. |
| 12 nobody off stage (`:586`) | **Unit**: head x inside bounds plus 0.45 for 12 people at 1/3/7 days. This is more exact than the spike's clamped bubbles. |
| 13 no errors (`:610`) | **Unit**: build and update across 0..12 people × 1/3/7 days × joins/leaves/clicks without a throw. **E2E**: the existing console-error guard on scene specs. |
| 14 cost (`:643`) | **Unit**: count draw items after batching (BatchedMesh/instances) ≤ 45 for 8 people, and 1 still item for 0 people. Real `renderer.info` stays in `@bench`. |

## 6. Docs and contracts to update (FR-043)
- `book/src/specs/architecture/050-scene-overlay.md` (107 hits): a full rewrite.
- `book/src/specs/architecture/030-ui-contract.md` (11 hits).
- `book/src/specs/architecture/010-source-layout.md` (22 hits): add `src/features/scenes/scenarios/<scene>/`.
- `001-overview.md`, `040-design-system.md` (30 hits), `040-golden-hour-tokens.md` (14 hits: new scene colours as tokens).
- `ADR-0005` (6 hits).
- `ADR-0006`: one surface, now on phones too.
- `ADR-0007`: batching moves from instancing to `batchall`/`fxinst` plus a fallback.
- `ADR-0009`: status "Proposed" becomes Accepted (`ADR-0009:3`); record the governor decision.
- `800-limits-roadmap.md:22-24,33`: "desktop only" and "capped per row" are now false.
- `book/src/specs/dev-guide/003-testing.md:69-72,110-118`.
- `book/src/SUMMARY.md`: no new page is required if the scene overlay page is rewritten. Any new page (e.g. "Living scenes" or ADR-0010 for the governor or phone decision) must be listed there.
- `specs/001-festival-calendar-ui/contracts/ui.md:30-50,104`: `data-scene-kind` values, remove `data-gag-at`/`data-gag`/`data-jump`, change "below 768 px off", T090 intro text. Add the name bubble, the ambiance buttons and the form scene field.
- `specs/001-festival-calendar-ui/data-model.md` and `contracts/storage.md`: scene field and version bump.
- `.specify/memory/constitution.md` (9 hits) if it names desktop-only scenes.
- `tests/AGENTS.md:14,19,35-43,54-58`: unit file list, helper list, gag/jump/T090 rules, capture names 24-26c.
- `.agents/skills/e2e-test-execution/SKILL.md:74-87`: loader, T090, gags, T093 budget.
- `AGENTS.md:18` already carries the SCENE.md rule (one folder per scene, update SCENE.md in the same commit). Check that `tests/AGENTS.md` points to it.
- `specs/006-living-scenes/plan.md` is still the unfilled template (`plan.md:27` "Testing: [e.g., pytest...]").
- `specs/006-living-scenes/scenes/` is empty. The `SCENE.md` files linked from `scenes.md:102-108` do not exist yet in the app tree.
- 003 docs (`specs/003-golden-hour-design/*`) stay as history. Do not edit them.

## 7. Recommended test strategy
**Unit, the bulk.** One generic Vitest suite, `tests/unit/scenarios.test.ts`, with `describe.each` over the 7 scenario keys. It ports spike tests 1-14 onto the scene graph (section 5), using a small pure harness: `buildStage(key, people, days)`, `pose(t, clicks)`, `heads()`, `projectBox()`.

Keep it fast:
- Build the backdrop once per scene and width.
- Sample few times (t = 3, 5, 8, 13).
- Use 1, 2, 5, 8, 12 people.
- Skip `mergeStatic` except in one test.

Also unit-test:
- the FR-028 auto-pick rules;
- the ambiance from dates (FR-023);
- the FR-005 segment rule;
- the schema/migration for the scene field;
- the colour guard (FR-002, flowers and animals vs the person palette);
- the scheduler beat (ambient 12 / hover 30 / easing, off-screen and empty draw nothing) with a fake clock;
- the batching fallback (FR-039).

**E2E, few and cheap.** About 10 to 15 desktop scene tests on one-festival fixtures (the `hellfestOnlyData` pattern), in reduced motion unless motion is the subject:
- markers show the 7 kinds and `data-characters == attendees`;
- a click on a character shows the bubble with the right name;
- a click off a character reaches the calendar;
- "Je viens" walks in and "Je ne viens plus" walks off (paused clock plus `driveUntil`);
- the card ambiance buttons switch the calendar, and the switch is gone after reload;
- the form scene field is saved; sync to a second device runs with WebGL off and asserts stored data;
- 4 rows on desktop and 3 on phone; no horizontal scroll at 375 px;
- the existing robust tests (no WebGL, context loss, hidden tab, a11y, print).

Phone scene tests: 2 or 3 only (a tap on a character, scenes drawn).

**Screenshots.** Rework `npm run screenshots` around one capture per scene at 5 people (desktop and phone), plus:
- one scene at 1 / 2 / 8 people;
- before / during / after on one scene;
- the card with the ambiance buttons;
- the name bubble;
- 2x close-ups for SC-007.

The full gallery for SC-002 (7 scenes × 1/2/5/8 people × 3 ambiances, about 84 states) goes under a separate opt-in tag (e.g. `@scene-gallery`). It runs before a scene commit, not in the default loop.

**Pixel checks.** Keep a small `@scenes` opt-in Playwright set, out of `npm run e2e` like `@bench`. It holds the shirt-pixel and bar-band pixel checks (spike tests 3 and 11) on 2 or 3 scenes, with the msaa allowance (`opt-combined spike/tests/scenes.spec.ts:45-50`).

**Keep the suite fast.**
- Turn WebGL off by default in `seed()`. Only specs that test scenes opt in (`scenes: true`). Phones currently cost nothing because scenes are off; FR-032 would add SwiftShader to every phone test.
- Keep the 6-worker cap and `reducedMotion: 'reduce'` by default.
- Never use the URL-param time machine in app code. Use `page.clock.fastForward` plus a short `runFor`.
- Keep `npm run perf` (SC-004) as is, after adapting the governor/phone waits.
- Move SC-005 (16-scene wall, CPU) to `npm run bench`. It is measured on real hardware, as ADR-0009 says, not SwiftShader.

## Decisions
- Port the 16 spike tests mainly as Vitest unit tests on the scene graph, not as pixel e2e — Scenarios are pure functions of (time, seed, people, clicks, change) over three Object3Ds (spike/shared/types.ts:1-8, 255-265). jsdom can pose and measure them without WebGL, as the app's build-scene and instancing tests already do. The spike pixel suite takes 10-15 min on SwiftShader. (alt: Copy spike/tests/scenes.spec.ts as a Playwright suite (slow, needs URL time params the app does not have). Or drop the checks (loses FR-001/002/008/013 coverage).)
- Keep a small opt-in @scenes pixel suite (shirt pixels, bar band) out of npm run e2e — Only pixels can prove the rendered picture matches the scene graph, for example msaa fringe at the bars line (opt-combined scenes.spec.ts:45-50). As opt-in it costs nothing on every commit. (alt: Put the pixel checks in npm run e2e (SwiftShader cost on 6 workers). Or no pixel check at all.)
- Disable WebGL by default in e2e seed(); scene specs opt in — FR-032 brings scenes to phones, so every phone test would pay the SwiftShader start-up. That start-up already blocked the tab for 3-4.6 s in f4 (commit beb9d5e, supabase-mock.ts:132-134). (alt: Keep WebGL on everywhere and add disableWebGL test by test (the current pattern, 8 call sites).)
- Delete the 003 gag, jump, intro and kind tests; rewrite the overlay, hover, card and phone tests; keep the generic overlay, layout and robustness tests — FR-041 removes the 003 engine. The 006 spec has no gags, jumps or intro. Overlay plumbing (measure, stage spans, context loss, a11y, print) is unchanged. (alt: Keep the 003 tests behind a flag (dead code, against FR-041/042).)
- Put the SC-002 per-scene gallery under a separate screenshot tag, and keep npm run screenshots to one capture per scene plus the key states — 7 scenes × 4 group sizes × 3 ambiances is about 84 states, plus 1920 copies. That is too long for the mandatory frontend loop. (alt: Put the whole gallery in npm run screenshots.)

## Risks
- The phone rule conflicts: spec FR-032 says scenes on phones, but performance.md:200 says keep 'no 3D below 768 px' until a real-phone check. Phone e2e, perf.spec.ts:105, f3-robust:480 and f3-scenes:422 depend on which rule wins.
- The governor's fate is undecided: the presets leave out 'gov' (opt.ts:11-14), but governor.test.ts, f3-robust:436, card-engine.test:146 and perf.spec hoveredSceneSettled (data-scene-detail '2') depend on it.
- FR-038 requires one shared surface, but the opt-combined presets leave out 'onecanvas', and that surface ignores the smoothing switches (opt.ts:13-14). Unit and e2e tests of DPR/msaa on the single app surface have no measured baseline.
- Scenes on phones plus ambient 12 fps on every visible stage (instead of still-unless-hovered) raise SwiftShader load in e2e. Without WebGL off by default, the 6-worker runs may become flaky, as f4 did.
- us1-scroll.spec.ts:57 accepts 4-6 weeks; with 3 phone rows (FR-031) it fails on the phone project.
- Spike scenery uses literal colours (scenery.ts:418 FLOWER_COLOURS, :538 ANIMAL_COLOURS, stage.ts:24). no-color-literals and contrast tests will fail until these become golden-hour tokens (FR-042).
- Pixel tests were relaxed for msaa (opt-combined commit 63bb49f). Porting them as-is to the app may need the same allowances.
- Unit-projecting heads and props to screen space in jsdom depends on the stage camera framing being pure and identical to the renderer's. A mismatch would give false greens for FR-013.

## Open
- Do phones get scenes in this feature (FR-032), or only after the real-phone check (performance.md:200)? This sets the phone e2e and screenshot scope.
- Is the frame-time governor kept (003 FR-026) or removed (not in the presets)?
- Does the card stage on phone become a real scene (FR-033), replacing the gradient that f3-gags-card:216 tests?
- Which test-only hook freezes scene time in the app for screenshots: page.clock only, or an equivalent of the spike's t/click URL params? The spec forbids extra network use but says nothing on test hooks.
- Should a new book page (e.g. 'Living scenes' or ADR-0010 for the governor/phone decision) be added to SUMMARY.md, or is a rewrite of 050-scene-overlay enough?
- Which new stage-marker attributes replace data-gag-at/data-gag/data-jump (for example data-reaction, data-walking, data-ambiance) in contracts/ui.md, so that e2e can observe clicks, joins and leaves without reading pixels?