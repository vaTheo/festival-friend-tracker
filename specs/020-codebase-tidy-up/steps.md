# Steps: Whole-codebase tidy-up

One record per step (task), in task order. Classes, required evidence and pass rules: [contracts/verification.md](./contracts/verification.md).

## Record format

```markdown
### T0NN — <title>  (class U)
**Searched**: <patterns used> → <n> source files, <n> tests, <n> documents (list or link)
**Changed**: <what, in one or two lines>
**Kept as is**: <copies not merged, nested functions not hoisted, with the reason>
**Evidence**: quick ✔ · build + bundle ✔ (size +0.0 %) · captures 0/123 differ · poses equal · …
**Removed tests**: none | <test> duplicates <test>
```

## Records

### T001 — Working records and baseline folder  (class T)
**Searched**: `steps.md`, `exceptions.md`, `baseline/`, `.tidy-baseline` in the repository → none existed
**Changed**: created `steps.md` (this file), `exceptions.md` (the two empty tables of data-model.md), `baseline/` (kept by `.gitkeep`); `.tidy-baseline/` added to `.gitignore`
**Kept as is**: nothing
**Evidence**: no source or test touched; `git check-ignore .tidy-baseline/run-1` ✔
**Removed tests**: none

### T002 — Capture comparison script  (class T)
**Searched**: `pixelmatch`, `pngjs`, `toHaveScreenshot`, `compare` under `scripts/` and `tests/` → no comparison tool; decode method in `tests/support/pixels.ts`; capture names in `tests/e2e/screenshots.spec.ts` (`shotPath`)
**Changed**: new `scripts/compare-captures.mjs`: `save <dir>`, `classify <run1> <run2>`, `check <dir> [--baseline] [--images]`; hash first, differing files decoded in one headless Chromium; report in `test-results/compare-report.{json,md}`; exit 1 on a capture over allowance, missing, extra or without its reference image; no new dependency
**Kept as is**: `tests/support/pixels.ts` (typed for Playwright tests, a 12-step threshold; the script needs its own copy of the decode, with a 1-step threshold and no colour conversion)
**Evidence**: `npm run typecheck` ✔; behaviour proved in T003
**Fix (review round 1)**: a size change fails `check` whatever the allowance; `classify` names it on stderr (`cause: "size differs: AxB vs CxD"`), says the manifest is incomplete and exits 1; a flag without a value is a usage error. Proved on the T003 fixture (size-mismatch pair, allowance 1e9/255 still fails)
**Removed tests**: none

### T003 — Prove the comparison script  (class T)
**Searched**: a capture set: 4 real captures of `test-results/screenshots/` (desktop, phone, desktop-1920, one gallery stage), copied twice (`run-1`, `run-2`) into a scratch folder
**Changed**: nothing in the repository; the one-pixel change was planted by decoding a capture in a browser canvas, changing the red channel of pixel (640, 400) by 128, and re-encoding it to PNG
**Kept as is**: nothing
**Evidence**:
- two copies of one set → zero differences:
  `classify run-1 run-2` → `4 captures: 4 stable, 0 noisy, 0 in one run only` (exit 0);
  `check run-2` → `4 captures, 0 differ, 0 failed, 0 missing, 0 extra` (exit 0)
- planted one-pixel change → reported with its position:
  `check fresh` → `4 captures, 2 differ, 1 failed, 0 missing, 0 extra` (exit 1); report row
  `| 01-empty-calendar-desktop.png | stable | over allowance | 1 | 128 | 0 / 0 | 1×1 at (640, 400) |`;
  the second differing file, re-encoded with no pixel change, is `within allowance` (0 pixels, delta 0)
- a change of 1 on one channel of a stable capture fails (`over allowance`, 0 pixels, max delta 1); a missing and an extra capture → `3 captures, 0 differ, 0 failed, 1 missing, 1 extra` (exit 1); `classify` names files present in one run only and exits 1
**Removed tests**: none

### T004 — Pose record  (class T)
**Searched**: `tests/unit/scenes/*-harness.ts` (four harnesses, each builds one scenario's `build` only, `during` only), `createLivingStage` (builds any scenario, all three ambiances through `ambianceStage`, clicks and cast changes, no renderer; already used by `swim.test.ts`), `SCENARIOS` in `scene-engine.ts` (seven scenes + `portrait`), `Character` in `engine/scenario.ts` and `chibi` in `engine/characters.ts` (limb groups `body`, `head`, `armL`, `armR`, `legL`, `legR`), `vite.config.ts` test include (`tests/unit/**/*.test.{ts,tsx}`)
**Changed**: new `tests/unit/scenes/pose-record.ts` (one Vitest test, outside the `*.test.ts` pattern), `vitest.poses.config.ts`, `scripts/poses.mjs` (Vitest refuses unknown flags: `--write` becomes `POSES_WRITE=1`), npm script `poses`, `tsconfig.node.json` include; the seven scenes on a living stage (510 px, seed `fest-1`) × casts 1, 2, 5, 8 × before/during/after × t = 1, 6, 12.6, 14, 21.5, 40.8, 42.5, 47 (click on `p0` at 12, the (n+1)th person joins at 20 and leaves at 40): per character (leavers as `leaver-<k>`) root world position, local Euler (YXZ) and scale, visibility, and position/Euler/scale of the six limb groups; per sample mesh / instanced-mesh counts, drawn triangles and an fnv1a digest of the whole live graph; rounded to 1e-4, -0 as 0, sorted keys, one line per array (672 samples, about 1.0 MB). Inventory line in `tests/AGENTS.md`, command section in `book/src/specs/dev-guide/003-testing.md`
**Kept as is**: the four scene harnesses (one scenario and `during` only; the living stage covers all scenes and ambiances with less code); `portrait` not recorded (the people-screen preview, not one of the seven stages)
**Evidence**: `npm run quick` ✔ (full run: package.json changed; 393 e2e passed) · `npm run poses -- --write` then `npm run poses` → `poses: equal`; `npx vitest list --filesOnly` (the `npm run test` set, 104 files) does not contain `pose-record.ts`; every (scene, cast, ambiance) has a leaver at t = 40.8 and n + 1 characters at t = 21.5; with the click removed every (scene, cast, ambiance) differs from t = 12.6 on (84/84); proof of exactness in T005
**Fix (review round 1)**: the record now also covers what is drawn, not only node transforms: per sample an fnv1a digest of each instanced mesh's `instanceMatrix` + `instanceColor` and of each `BatchedMesh`'s matrices, colours and visibility (`instances`, keyed by `index:name` path); per top-level child digests of the live graph (`live`, replacing the single `graph` hash) and of the still part (`still`: geometry positions, vertex colours, material type and colour, transforms); once per scene × ambiance at 510 px a digest per still mesh (`<scene>/510/<ambiance>/still`, 21 entries of 721 to 953 meshes). Widths 170 and 1190 px added (times 6, 12.6, 21.5, 40.8 there, record size); cast 5 replayed with `multiDraw: true` at 510 px (`/multi`, the batch builds without a renderer). One Vitest test per scene (`pose record: <key>`, each compares its own keys; write mode writes once in `afterAll`), so no test runs past the 5 s default. 1533 entries, 4.09 MB. Docs: same Node major for write and check, « arrivée d'une personne »
**Evidence (round 1)**: `npm run quick` ✔ · two writes sha256 `8f910a9c7e16bf8e88f87caf0b635377f7c464bbf5373834f614471a53c17615` both · `poses: equal`; dance-circle `/multi` samples hold `cast-batch` and `character-fx-instances` digests
**Fix (review round 2)**: a mesh's look now digests, for every material, opacity, `transparent`, `vertexColors`, `side` and `map`, and for a `ShaderMaterial` (sky, water) every uniform in key order (numbers, booleans, `toArray()` of colours, vectors and matrices, arrays of those; a texture as its size and a digest of its pixels when they are in memory (`DataTexture`), else its class and data type; no shader uniform holds a texture today). Texture digests are cached per texture version. Tests are now one per scene × width (21, plus a check that the baseline holds no other scene or width): on a slower machine the per-scene test ran past the 5 s default; the longest is now 2.6 s. Write mode writes only when all 21 stages ran, otherwise exits 1 naming the missing stages. 1533 entries, 4.09 MB
**Evidence (round 2)**: `npm run quick`: types ✔, 104 unit files / 2343 tests ✔, e2e 382 passed and 6 failed under load average 15 (f12-skin, f4-code-screen, f4-sync, f6-click hover, two f6-scenes; no file they load changed), the 6 rerun alone → 9 passed (desktop + phone) · two writes sha256 `6e24e6f47eaf40bff33c275202cabbf1a7ae6fb17e9a97b2e7d9319aa97bdeee` both · `poses: equal` · `POSES_WRITE=1 npx vitest run --config vitest.poses.config.ts -t camp` → `poses: not written, stages missing from this run: dance-circle/170, …` (exit 1, sha unchanged) · planted sky colour (`SCENE_SKIES.camp.top` `#15123A` → `#15123B`, reverted) → only `camp/170`, `camp/510`, `camp/1190` fail (48, 123, 48 values), every listed line a `still.0:background` digest (no pose, no instance), e.g. `camp/170/1/after/t=12.6.still.0:background: "c5a3115" -> "4ebf3f85"`; after the revert `poses: equal`
**Removed tests**: none

### T005 — Prove the pose record  (class T)
**Searched**: the easings of `src/domain/motion.ts` (`smoothstep`, used by `easeInOut` and the scenes' walks, settles and reactions)
**Changed**: `baseline/poses.json` written on this branch's unchanged scene code (`8967427` + T004, no `src/` change since `main`) and committed, so T007 has nothing left to write; the planted change was never committed
**Kept as is**: nothing
**Evidence**:
- two writes identical: `npm run poses -- --write` twice → sha256 `f8551d0f502f11191ec75d64ef912e7b8398c2148f45f9b68a2ff7bf529b380d` both times (1 030 701 bytes, 672 samples); then `npm run poses` → `poses: equal`
- planted change `u * u * (3 - 2 * u)` → `u * u * (3.001 - 2.001 * u)` in `smoothstep` (same ends 0 and 1, at most 1.5e-4 inside): `npm run poses` exits 1, `poses: 1496 values differ`, first lines `camp/1/after/t=1.graph: "63b5b70f" -> "da052f0e"`, `camp/1/before/t=14.p0.armL.3: 0.0853 -> 0.0852`, `camp/1/before/t=14.p0.root.3: -0.3241 -> -0.3239`
- `git checkout -- src/domain/motion.ts` → `npm run poses` → `poses: equal`; `git status` clean under `src/`
**Fix (review round 1)**: proofs redone on the new record, each planted change reverted with `git checkout` before anything else, `src/` equal to `main` at every write
- planted `smoothstep` change (as above) → exit 1, every scene fails (camp 1178, dance-circle 497, games 1253, living-festival 748, parade 1339, spin-jam 769, swim 968 values), e.g. `dance-circle/1190/1/during/t=12.6.p0.root.4: 0.5726 -> 0.5727`
- planted instance-only change (`batching.ts` `createCharacterInstances`: `mesh.setColorAt(i, colorOf(…).clone().offsetHSL(0, 0, 0.001))`) → exit 1, every scene fails (1216 to 1408 values), every listed line an `instances.…/character-instances/<k>:` digest, none a pose
- planted still-colour change (`golden-hour.ts` `FLOWER_STEM` `#3E722A` → `#3E722B`) → exit 1, every scene fails (771 to 1176 values), first lines `camp/1190/1/after/t=6.still.1:backdrop: "204cb6b" -> "f6a27931"`, no pose line
- after each revert `npm run poses` → `poses: equal`; `baseline/poses.json` rewritten and committed with the fix, T007 still has nothing to write
**Removed tests**: none

### T007 — Pose baseline  (class T)
**Searched**: `git log -- specs/020-codebase-tidy-up/baseline/poses.json` → written and committed in T004 review round 2 (`9f7ef3d`), on scene code equal to `main` 6bba543 (`git diff --stat 6bba543 -- src` empty)
**Changed**: nothing written; the committed baseline is the T007 record
**Kept as is**: `baseline/poses.json` as committed (sha256 `6e24e6f47eaf40bff33c275202cabbf1a7ae6fb17e9a97b2e7d9319aa97bdeee`, 1533 entries)
**Evidence**: `npm run poses` → 22 tests passed, `poses: equal` (2026-12-18, load average ~6 to 29 during the run: another project's jest)
**Removed tests**: none

### T009 — Test baseline  (class T)
**Searched**: the format of `specs/017-faster-tests/baseline-e2e.json` (one row per test and project, with timings); the tag filter of `npm run e2e` (`--grep-invert "@screenshots|@perf|@bench|@scenes|@gallery|@pwa"`) and the phone project's own `grep` in `playwright.config.ts`
**Changed**: new `baseline/tests.json`: `{ suites: { <suite>: { count, titles } } }`, titles `file > describe > title` sorted (repo-relative paths), one per line; no timings (not a baseline that a tidy-up has to hold)
**Kept as is**: nothing
**Evidence** (2026-12-18, on this branch, `git diff --stat 6bba543 -- src` empty):
- unit: `npx vitest run --reporter=json` → exit 0, 2343 tests passed (2 titles appear twice: `contrast.test.ts > dot edge … ≥ 3 on #FFB4A2`, `person-dot.test.tsx > … #FFFFFF gets the ink border`, parameterised rows with the same title)
- e2e desktop: `npx playwright test --list --reporter=json --grep-invert "<npm run e2e tags>" --project desktop` → 338
- e2e phone: same, `--project phone` → 92 (the `@phone` tests)
- scenes: `npx playwright test --list --reporter=json --grep @scenes --project desktop` → 40
- sql: docker available, `npx vitest run --config vitest.sql.config.ts --reporter=json` → exit 0, 59 passed
**Removed tests**: none

### T006 — Capture baseline  (class T)
**Searched**: first attempt (two runs, report in `.superpowers/sdd/tasks/unitC-report.md`) → 98/600 noisy, a third run → 120; causes seen in the images: the header and code-screen mandalas (CSS `spin`, real clock, `page.clock` cannot hold them), scene page time reached by `driveUntil`, the gallery phone cut-out's rounded corners, a few antialiased edge pixels, and capture 28's festival added through the form (random id → bar colour pair and stage decor)
**Changed**: `tests/e2e/screenshots.spec.ts`: `freezeMandalas` pins every running `spin` CSS animation (not the loader's) at 0 ms, called at the end of `settled` and before each `shootDriven` capture (test-only; `src/` untouched); `scripts/compare-captures.mjs`: `classify` takes 2 or more runs (run-1 is the reference), a noisy row's allowance carries the union box of the diffs plus 2 px and the largest pixel count; `check` judges noisy rows by `cause` (`scene-time` must stay inside its box with any pixel count (fix round 1), `corner` / `antialias` / `new-id` inside the box and under the count), pass line `N captures, 0 differ, …`; contracts/verification.md, quickstart.md, data-model.md, research.md R2, tests/AGENTS.md updated; `baseline/captures.json` written from three runs after the freeze
**Kept as is**: scene captures driven by `driveUntil` (making their page time fixed would change the tests' waiting logic; the pose record proves the scenes exactly); the `rAF` wait in `settled` that times out on 53 / 56 / 37 under load (pre-existing, same tests before the freeze)
**Evidence** (2026-12-18, `git diff --stat 6bba543 -- src` empty, every pass started at load < 8):
- freeze proof: `36-scene-hover-name-desktop`, `-desktop-1920`, `30-toast-undo-desktop-1920` byte-identical over two runs (header strip differed before); mandala still drawn (crop checked); over the three runs no capture differs in the header strip (rows 0–61, 0–131 at 2×) except `11-delete-confirmation-desktop` (2 px at the dialog's « Modifier » button edge, drawn over that strip)
- runs (screens `--workers 4`, gallery `--workers 4` then 2, timeouts rerun with `--last-failed`, last pass at 1 worker; never a raised timeout): run-1 screens 6 → 2 → 0, gallery 14 → 12 → 12 → 0; run-2 screens 21 → 10 → 10 → 3, the 3 (53 outfit picker, 56 white dots, 37 ambiance switch) rerun alone (12.8 s each) and copied in, gallery 13 → 12 → 12 → 0; run-3 screens 9 → 0, gallery 56 passed at 2 workers; 600 captures each
- `classify run-1 run-2 run-3` → `600 captures over 3 runs: 447 stable, 153 noisy, 0 not in every run, 0 with a size change`; causes: scene-time 79, corner 62, antialias 9, new-id 3, unexplained 0; gallery desktop all stable
- `check` run-1 → `600 captures, 0 differ, 0 within allowance, 0 scene-time …`; run-2 → `0 differ, 27 within allowance, 67 scene-time`; run-3 → `0 differ, 69 within allowance, 67 scene-time` (all exit 0)
- planted one-pixel changes (red + 128) in a copy of run-3: `01-empty-calendar-desktop` (stable), `42-code-wrong-desktop` (antialias, outside its box), `gallery/camp-1-after-phone` (corner, outside its box) → `3 differ`, exit 1
**Fix (review round 1)**: `scene-time` now fails when a changed pixel falls outside its `allowance.box` (pixel count still unbounded): `check` of run-1 / run-2 / run-3 → `0 differ` (exit 0); planted one pixel outside the box of the whole-page `32-fifty-festivals-desktop` (at 100, 100) and `64-hair-colours-during-desktop` (at 100, 1500) → `2 differ`, both `scene-time | over allowance`, exit 1. Contract wording: a stable capture fails on any decoded difference; `freezeMandalas` also stops the sync and toast spinners (comment and tests/AGENTS.md say so)
**Re-recorded (2026-12-18 afternoon, branch 020-w1-tests-e2e, `src/` equal to origin/main)**: the W0 images no longer matched on unmodified main (s1 gate: 19 then 29 differ). Cause (`.superpowers/sdd/tasks/drift-report.md`): a scene pose is a function of absolute page time, and `shootDriven` captured at whatever page time the load-dependent number of 100 ms `driveUntil` steps reached; `32-fifty-festivals-phone` matched W0 only at 803 ms out of 603–1904 ms seen, and pinned to one time it came out identical 6/6. Fix (test-only): `pinClock` in `screenshots.spec.ts` moves the paused clock to the next 10 s checkpoint after the readiness waits and before `freeze` (the first pin fails if overrun); waits on the card stage and `hellfestCastBox` moved before `shootDriven`; 28, 29, 34, 35, 35b, 36 pin before their timed action and pass `{ pin: false }`, as do 38 and 39 after 37's pin; 41 and the gallery pin before their `runFor(600)`; 54c fast-forwards 13.1 s after the pin (the circle's acts loop every 20.2 s: 3 s into the next ring; 2.8 s on the 1920 pass, pinned at 30 s); 28 and 29 still drive load-dependent readiness steps after their pin (29 stable over 9 runs, 28 under its `new-id` box). `compare-captures.mjs`: new causes `layout-race` and `scroll`, and `new-id` judged by box only (all three: any count inside `allowance.box`). Runs: run-1 to run-3 (screens 214 passed first try each, gallery 56), then each fresh `check` failing only on noise was added as run-4 to run-9 (contract rule 1): 22 → 8 → 1 → 3 → 1 → 1 differ, all in the families below. `classify run-1 … run-9` → `490 stable, 110 noisy, 0 not in every run, 0 with a size change`, then rows forced noisy from evidence (42/43/44-code-*-phone and 05, 08 antialias; 24-scenes-june-phone `layout-race`; every phone page of 35/40/52/62/64 `scroll` with the whole image as box; the eight 40/41 calendar-stage phone cut-outs `scene-time` over the whole clip; so 13 phone rows have no pixel guard — 35-scene-click-reaction-phone, the six 40-ambiance-*-calendar-phone pages and their six -calendar-stage-phone cut-outs — and rely on `npm run poses` and the gallery phone rows, contracts/verification.md; every gallery phone row `corner`, box below row 11, 15 px) → 458 stable, 142 noisy: corner 75, scene-time 22 (8 phone calendar-stage cut-outs, 31-card-stage-desktop at max delta 4, 13 gallery « before » rows at max delta ≤ 41, none a pose change of a pinned desktop capture), scroll 20, antialias 14, layout-race 8 (24, 25, 26-scene-dance-circle-desktop, 26-scene-parade-desktop, 26-scene-swim-phone, 26b-full-outfit-cast-phone, 30-toast-undo-desktop and -1920; root cause not found), new-id 3; W0 had 447 stable, 153 noisy with scene-time 79. Reference images: `.tidy-baseline/run-1` (run-1 … run-9 beside it, W0's in `.tidy-baseline/w0-old/`).
**Evidence (re-recording)**: drift proof — 32-phone at page time 803/804 ms byte-identical to W0, 603/703/903/1103/1904 ms differ; pinned: 6/6 identical on 3 workers, 40-camp-during-card-phone and 62-skin-tones-after-phone 3/3. Last fresh check (run 9, against the 8-run manifest): `600 captures, 1 differ` — `18b-long-people-list-scrolled-desktop-1920` with 0 pixels over 1 (max delta 1, same pixels, other PNG bytes), folded in as `antialias`; `check` of run-9 and of run-5 against the final manifest → `600 captures, 0 differ` (exit 0). Planted one pixel (red + 128) in a copy of run-9 in three now-stable scene captures (`32-fifty-festivals-phone` at 150,400, `62-skin-tones-after-stage-phone` at 300,200, `54c-totem-set-aside-desktop` at 400,250) → `3 differ`, each `stable | over allowance`, exit 1. Timeouts under load (51 items picker, 30 toast, 45–47 phone) rerun alone at 1 worker, never a raised timeout
**Removed tests**: none

### T008 — Numbers baseline  (class T)
**Searched**: `scripts/check-bundle.mjs` (reads the manifest, no sizes), `dist/.vite/manifest.json` (entry `index.html`, no static imports), `test-results/perf-scenes.json` keys, `perf.spec.ts` `record()` lines
**Changed**: new `scripts/bundle-sizes.mjs` (sizes of a build as JSON: every `.js` / `.css` of `dist/` raw and gzip with zlib's default level, the entry chunk, the chunks it reaches statically, names without hash; optional build directory argument); `baseline/numbers.json` (sorted keys); research.md R4 and contracts/verification.md: bench exact only for GL objects, stages and characters, renderer programs / geometries / textures, `glProgramsAfterLoad` and the Hadra case, per-frame averages within 5 %, June's last-frame `rendererInfo` not compared
**Kept as is**: `perf.spec.ts` (its SC-011 gate stops the test before scroll, open and toggle when the load median is over budget; recorded as « not measured (gate) »)
**Evidence** (2026-12-18, `src/` equal to 6bba543):
- sizes after `npm run build` (`check-bundle: OK`): JS 1 819 802 B raw / 545 537 B gzip (includes `sw.js`, `workbox-*.js`), CSS 94 859 / 17 868, entry `index` 428 874 / 132 165, `entryStaticChunks` []
- perf, each run started at 1-minute load < 3 (2.88 and 2.92; the run itself lifts it to 5–7); numbers.json keeps the per-run medians, the gate verdict of each run and a note, no means: desktop run 1 load 808 ms, SC-011 failed (≤ 694), scroll / open / toggle not measured; run 2 passed: load 608, scroll 592, open 428, toggle 92 (single sample); phone run 1 passed: load 605, scroll 365, open 474, toggle 254; run 2 passed: load 499, scroll 201, open 483, toggle 151 (up to 45 % apart, so the 5 % median rule cannot be applied to them; compare with alternating reruns at equal load). Earlier, at load 6–7: desktop 699 / 705 and phone 733 / 833, both failing the gate (unit C round 1)
- bench: two `npm run bench` runs (11:47 and 11:49, load ~7, same `src/`): every exact field equal; within-5 % fields: Fifty draw calls per frame 32.8 / 33.7, triangles per frame 10 376 / 10 769 (3.8 %), June 16.1 / 16.1 and 5179 / 5178, card toggle calendar calls 54 / 53, card 6 / 6 and 3439 / 3442
- `npx tsc -b` ✔
**Fix (review round 1)**: `perf` in numbers.json holds per-run values with each run's gate verdict and a `note` per project (single samples on desktop; phone runs too far apart for the 5 % rule), no means
**Removed tests**: none

### T010 — Layout guard test  (class T)
**Searched**: `import.meta.glob` guards (`no-color-literals`, `parade-outfits`), import parsers under `tests/` and `scripts/` (none reusable; `check-bundle.mjs` reads built chunks), `localStorage`/`getItem`/`fft:` outside `src/storage/`, module-level declarations of the 9 singletons, file names and line counts under `src/` → 2 test files, 1 support folder, 0 documents to change
**Changed**: new `tests/unit/layout-rules.test.ts` (the ten rules of contracts/layout.md, rules 2 and 3 each split along T027/T033, plus 2 scanner self-tests); new `tests/support/source-scan.ts` (comment splitter, import edges, colour scanner); `no-color-literals.test.ts` imports the shared `colorLiterals`; fix round 1: contracts/layout.md rule 3 amended (`lib` and `components` import `domain` and `lib`), rule 7 binds each singleton to its file's basename, rule 5 asserts both roots exist, rule 1 keeps strings on purpose (comment)
**Kept as is**: `no-color-literals.test.ts` scope (T033 widens it); rule 5's bundle half stays in `scripts/check-bundle.mjs`
**Evidence**: commits `b913159`, `e80650c` · violations today: rule 1: 0 · 2a (domain/sync/storage): 1 → `test.fails` T027 · 2b (engine/scenarios): 0 · 3a (domain/sync/storage): 1 → `test.fails` T027 · 3b (lib/components): 0 · 4: 26 edges → `test.fails` T033 · 5: 0 · 6: 12 files → `test.fails` T057 · 7: 0 · 8: 3 → `test.fails` T056 · 9: 0 · 10: 361 lines / 102 files (437 matches) → `test.fails` T064. Each live rule was proved red by a temporary `src/` change (1, 2b, 3b, 5, 7, 9); fix round 1: a planted `components/` file importing `@/lib/utils` and an unrelated `const slot` stay green, a second `slot` in another `card-engine.ts` turns rule 7 red. `vitest run layout-rules` 8 ✔ + 6 expected fail (10 ✔ with no-color-literals) · typecheck ✔ · full unit suite (`--maxWorkers=4`) 2351 ✔ + 6 expected fail
**Removed tests**: none

### T011 — Stale worktree  (class T)
**Searched**: `git worktree list`, branch log and status of `.claude/worktrees/agent-a9c27f73d0e2664fd` → fully merged, clean
**Changed**: worktree removed by the controller
**Kept as is**: nothing
**Evidence**: no unmerged commit, no uncommitted file
**Removed tests**: none

### T067 — Stale book statements  (class D)
**Searched**: `scenesOn`, "until the seven scenes", "no editor", `useStages(` → 4 book pages, 1 source file read
**Changed**: 040-design-system, 050-scene-overlay, 040-golden-hour-tokens, 800-limits-roadmap, specs/README
**Kept as is**: nothing
**Evidence**: every cited path and name grepped in `src/`; mdbook absent
**Removed tests**: none

### T068 — Implementation index and CI jobs  (class D)
**Searched**: `git log --merges origin/main`, `specs/*/`, `.github/workflows/ci.yml`
**Changed**: implementation/README (001-020), 001-getting-started CI paragraph
**Kept as is**: 005 and 008 listed as folder-less
**Evidence**: PR numbers from git log; links point to existing files
**Removed tests**: none

### T069 — Storage contract and data model to version 4  (class D)
**Searched**: `DATA_VERSION`, `load` in store.ts, 006/007/009/012/019 data-model and design files
**Changed**: feature 001 contracts/storage.md and data-model.md
**Kept as is**: version 1 to 2 migration text as history
**Evidence**: version numbers match `src/domain/types.ts` and `src/storage/store.ts`
**Removed tests**: none

### T070 — Plan steps and command lists  (class D)
**Searched**: unticked boxes in plans 012-019, `git log`, `package.json`
**Changed**: five plan files, README.md, AGENTS.md
**Kept as is**: three upkeep steps untouched, annotated
**Evidence**: `grep -c "\- \[ \]"` before and after; script names in package.json
**Removed tests**: none

### T075 — supabase/AGENTS.md  (class D)
**Searched**: migration file, `tests/sql/*`, `vitest.sql.config.ts`
**Changed**: new supabase/AGENTS.md; root AGENTS.md two lines
**Kept as is**: nothing
**Evidence**: port, container name, replay test, grants verified in tests/sql and the migration
**Removed tests**: none

### T077 — Reconcile duplicated rules  (class D)
**Searched**: capture sizes, `bypass-lock`, `--port`, gate lists in AGENTS.md, two skills, PR template, constitution
**Changed**: AGENTS.md, global-rules skill, e2e skill, PR template
**Kept as is**: tests/AGENTS.md untouched
**Evidence**: grep shows no remaining `5174` / two-size capture statements
**Removed tests**: none

### T012 — Wave 0 gate  (class T)
**Searched**: `git diff --stat origin/main -- src` → empty
**Changed**: nothing (gate only); branch rebased on origin/main (includes PR #33)
**Kept as is**: n/a
**Evidence**: typecheck ✔ · unit 2351 ✔ + 6 expected fail (layout guard) · e2e 393 ✔ + 37 skipped = 430, equal to baseline/tests.json (338 desktop + 92 phone) · load ~1 during the run
**Removed tests**: none
