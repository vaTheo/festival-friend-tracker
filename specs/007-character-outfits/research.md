# Research: Character outfits (feature 007)

Phase 0 of the plan. Five read-only research agents (2026-12-11) studied the characters, the scenes'
hands, data and sync, the picker UI, and tests and cost. Their full reports are kept in
[research-notes/](./research-notes/). Each decision below says what was chosen, why, and what else
was weighed. Where two reports disagreed, the decision says which one was kept and why. Paths are
relative to the repository; line numbers are at the branch base `43babe5`.

**D81 applies.** The research notes were written before the owner's answer D81 (spec, Clarifications):
one item per person chosen from all 18, no outfit until chosen (plain character, the seeded
accessories removed), and an invitation for "me". The decisions below are written for D81; where a
research note assumes one item per place or a surprise look, the decision here wins. R35 is new.

## Data and sync

### R1. Outfit shape on `Person`

- **Decision**: one optional nested object `Person.outfit = { shirt, item }`, absent = plain character
  (FR-012). Keys are stable ASCII, never the French labels: `shirt` (`'own'` | `'bare'` | a palette hex)
  and `item` (an item key or `'none'`). When present, both known keys are written. The body place is a
  property of the item in the catalogue, not a data key. Item keys: `elf-hat`, `mushroom-hat`, `bucket-hat`, `flower-crown`,
  `led-cat-ears`, `alien-antennae`, `top-hat`, `bandana`, `kaleido-glasses`, `totem`, `poi`, `chai`,
  `didgeridoo`, `wings`, `unicorn-backpack`, `flamingo-ring`, `glow-bracelets`, `star-beanie`. New pure module
  `src/domain/outfit.ts` holds the catalogue, places, keys, schema and helpers.
- **Rationale**: the spec makes the outfit part of the person, absent until first save (Key Entities,
  US4-2); an optional key gives exactly that and rewrites nothing. Keys survive a reworded label. The
  shirt hex has the same form as `Person.color` (`src/domain/palette.ts:5-18`), so `isPaletteColor`
  (`palette.ts:38`) checks it.
- **Alternatives**: two flat fields on `Person` (outfit rules spread over the person form and payload,
  no place for a newer app's extra keys); one key per place (the pre-D81 model, superseded: D81 allows
  one item in total); one encoded string (opaque, hard to keep unknown parts); a palette name instead of
  hex (two forms for colours).

### R2. Version 3 → 4

- **Decision**: bump `DATA_VERSION` to 4 (`src/domain/types.ts:45`). Readers accept 2, 3 and 4; a 2
  or 3 document is read as is and written as 4 by the next save. `> 4` stays read-only with the
  existing banner. The store check at `src/storage/store.ts:224` and its comment (`:227`) widen.
  Fixtures for "newer version" move from 4 to 5 (list in research-notes/data-sync.md Q7).
- **Rationale**: constitution I ("Every change to the stored format MUST bump `version`",
  `.specify/memory/constitution.md:46-48`); 006 did the same for `scene?`
  (`specs/006-living-scenes/contracts/storage.md:6-7`). The bump also stops a stale 006 tab on the same
  device: it opens a v4 document read-only (`store.ts:206`) instead of parsing it, stripping
  `outfit` (`src/domain/schema.ts:166`) and writing it back.
- **Alternatives**: keep version 3 because the field is optional. Rejected: breaks the rule and lets a
  stale tab erase outfits.

### R3. Tolerant schema that keeps unknown values (FR-015)

- **Decision**: `item` is `z.string().max(40).catch('none')`; `shirt` is
  `z.string().max(40).catch('own')`. Any string is kept, including an item this version does not know.
  Extra unknown keys from a newer app are kept when their value is a string of at most 40 chars, at
  most 16 extra keys; anything else is dropped. The whole field is `outfitSchema.optional().catch(undefined)`,
  and the person schema ends with `withoutAbsentOutfit`, the twin of `withoutAutoScene`
  (`src/domain/schema.ts:99-107`, `:150`). Display maps unknown keys to "Rien" (`resolveOutfit`); data
  is never changed by display.
- **Rationale**: FR-015 asks to keep the unknown item "as it was in the data". A probe on zod 4.6 showed
  `.catch(undefined)` leaves an explicit `outfit: undefined` key, hence the transform
  (research-notes/data-sync.md "Probe"). A bad outfit must never invalidate a person: a person that
  fails parsing is skipped in a pull (`src/sync/merge.ts:40-41`) and backs up the whole document
  (`store.ts:223-225`).
- **Alternatives**: `z.enum(ITEM_KEYS).catch('none')` (erases the unknown item on the next save);
  `z.looseObject` with no limit (lets nested junk in and breaks `sameRecord`, R4).

### R4. `sameRecord` compares one nested level

- **Decision**: `sameRecord` (`src/domain/document.ts:19-27`) compares plain-object values (non-null,
  non-array) with itself one level down, everything else with `===`. Its comment is updated. Unit tests:
  equal nested outfits match, a different slot does not, arrays still never match.
- **Rationale**: the comment at `document.ts:19-27` warns that a nested field "would never match and
  silently lose sharing". Every save re-parses the stored document (`store.ts:450-453`), so each person
  with an outfit would get a new identity on every save and pull: lost structural sharing (006 T092
  perf), `applySync` writing on unchanged pulls (`store.ts:513-515`), `mergePulled` no longer returning
  `data` itself (`src/sync/merge.ts:73`).
- **Alternatives**: flat fields (R1); a deep generic equality (more than needed, slower on festivals).

### R5. Store transforms: `setOutfit`, and `updatePerson` keeps the outfit

- **Decision**: new pure `setOutfit(data, personId, outfit, now)` in `src/storage/store.ts`: stamps
  `updatedAt`, unknown id → `data` unchanged, outfit equal by `sameRecord` → `data` unchanged (no sync
  change queued). Exposed as `store.setOutfit` and in `useAppData` (`store.ts:676-693`).
  `updatePerson` changes from `{ id, name, color, updatedAt }` to `{ ...p, name, color, updatedAt }`
  (`store.ts:172-175`).
- **Rationale**: without the spread, every rename or recolour on the People screen erases the outfit
  locally and, through sync, for the group. The no-op rules make "Enregistrer" with no change and a
  save for a deleted person harmless (edge case "person deleted while the picker is open").
- **Alternatives**: a generic `updatePersonFields` (wider than needed).

### R6. Sync: no backend change

- **Decision**: widen `PersonData` to `Pick<Person, 'name' | 'color' | 'outfit'>`
  (`src/sync/types.ts:7`); `personChange` sends `outfit` only when present (`src/sync/diff.ts:15`); the
  wire schema `personData` (`src/sync/schema.ts:23`) lets the outfit pass as an opaque object, and
  `mergePulled` validates it with `personSchema` (`merge.ts:51-54`). No SQL migration, no SQL test.
- **Rationale**: `people.data` is `jsonb`, only checked as an object under 32 768 bytes
  (`supabase/migrations/20261129000000_fft_sync.sql:58-67`), stored and returned verbatim (`:240-248`,
  `:146-149`). Latest save wins per row by `updatedAt` (`:209-250`), so FR-014 holds: the outfit is in
  the same row as name and colour. A full outfit adds under 200 bytes. The `fft:sync` queue uses the same
  `changeSchema` (`src/sync/schema.ts:87`), so a queued outfit change survives a reload.
- **Alternatives**: a separate table or column (own timestamp would race against name and colour,
  against FR-014, and needs a migration).

### R7. "Ma couleur" follows the person colour (FR-013)

- **Decision**: store the sentinel `'own'`, resolve at build time: `'own'` → `person.color`, `'bare'` →
  no shirt, a hex → that hex. Dots, bars and name bubbles keep reading `Person.color`; `CastMember.colour`
  stays the person colour (`src/domain/scene-people.ts:7-11`), and the resolved outfit travels beside it.
- **Rationale**: US3-3. A colour change already rebuilds characters because `sameCast` compares
  `colour` (`src/features/scenes/engine/living-stage.ts:150-152`).
- **Alternatives**: copy the hex at save time (freezes the colour, breaks US3-3).
- **Note**: a shirt in another person's colour is the constitution V tension recorded in the plan's
  Complexity Tracking; identification never relies on the shirt (SC-006).

### R8. No outfit = plain character; seeded accessories removed (FR-012, D81)

- **Decision**: a person without `Person.outfit` wears `NO_OUTFIT = { shirt: 'own', item: 'none' }`:
  their own colour, no item. The 003/006 seeded accessories go: `Accessory`, `ACCESSORIES` and
  `addAccessory` in `src/features/scenes/engine/characters.ts` (`:30-33`, `:248-275`, `:369`), the
  `CharacterOptions.accessory` override (`engine/scenario.ts:131-132`), the spin-jam list and
  `accessoryOf` (`scenarios/spin-jam/index.ts:23`, `:46-61`), the games `lookOf` override
  (`scenarios/games/index.ts:17`, `:27-35`), and the "No top hats" note of `games/SCENE.md`. Skin, hair
  and pants keep drawing first from `person:<id>:looks` (`characters.ts:370`), so faces do not change.
  Tests that read accessories (`tests/unit/scene-characters.test.ts`) assert their absence instead.
- **Rationale**: D81: "PPl that does not chose get no outfit, they must chose". A constant needs no seed,
  is the same on every device, and is never stored (SC-007). The invitation (R35) asks "me" to dress up
  without blocking anything.
- **Superseded**: the pre-D81 "surprise look" (per-place seeded streams, research-notes/characters.md
  Q6 and data-sync.md) is dropped.
- **Alternatives**: keep the seeded accessories until a first save (against D81); one random item per
  person (same).

## Characters and items

### R9. Items hang on anchors; one `dress()` pass after the scene

- **Decision**: new `src/features/scenes/engine/outfits.ts` with the item table (place, builder,
  colours, motion) and `wear(chibi, outfit, rng, glow)`, called by `chibi()` instead of `addAccessory`.
  One anchor group per place, parented to the part that carries it:

  | Place | Parent | Anchor (local) |
  |---|---|---|
  | head | `head` | (0, 0.12, 0), hats tilt back 0.2 rad |
  | face | `head` | (0, 0, 0.19) |
  | hand | `grip-L` / `grip-R` (held), `body` (socket) | palm; socket on the back or the hip |
  | back | `body` | (0, 0.22, -0.12) |
  | waist | `body` | (0, 0.02, 0) |
  | wrists | `armL` and `armR` | (0, -0.155, 0) |

  `LivingStage.pose()` calls `dress(character, time, bounds, water)` right after `stage.update()` and the
  farewells, before `updateMatrixWorld` and the batch sync (`living-stage.ts:302-311`). `dress` reads only
  time and the pose just set. It also runs on leaver copies (`living-stage.ts:451-460`).
- **Rationale**: parenting is how the engine already makes things follow poses (grips
  `characters.ts:534-536`, the camp torch `scenarios/camp/index.ts:81`, the hoop and backpack
  `spin-jam/gear.ts:63`, `engine/ambiances.ts:380`). Every frame starts from `rest()` and poses are pure
  in time (`engine/scenario.ts:1-5`), so one pass after the scene keeps FR-014 of 006 and covers the seven
  scenes, both ambiances, the card stage and the preview.
- **Alternatives**: items in world space copying a part's matrix (one frame late, loses inherited lean
  and yaw); every scene poses items itself (seven scenes per new item).

### R10. Few shapes, one merged geometry per rigid piece, fixed colours

- **Decision**: each rigid piece is ONE shared geometry built at module load from a few primitives with
  per-vertex colour, drawn with `toonVertexColors()` like `bakeParts` (`characters.ts:76-155`). A piece
  that moves on its own (elf-hat tip, wings, poi ball) is its own mesh on a pivot. Colours are fixed per
  item, named in a new
  `OUTFIT_ITEM_COLOURS` list in `src/domain/golden-hour.ts`, each at least 60 RGB from every person
  colour (same metric as `tests/unit/scene-colors.test.ts`, which gains the list). Today's crown (7 meshes)
  and top hat (3) are merged into one each (`characters.ts:249-269`). Shapes per item: table in
  research-notes/characters.md Q2. Head items top out at 0.36 local above the head centre (the star
  beanie alone at 0.6, its points shrinking first under the bars: specs/015-star-beanie). Vertex
  colours are built through `THREE.Color` so they are stored linear (`characters.ts:122`). Wings are
  opaque. The bandana gets one fixed colour from `OUTFIT_ITEM_COLOURS` (no more seeded colour), so every
  wearer shares its geometry.
- **Rationale**: one geometry per piece = one batch slot; fixed colours let all wearers share it, which
  matters for the fallback path (R19). Chibi style is spheres, capsules and cones (`characters.ts:171-190`).
  Transparent parts sort by centre only (`engine/batching.ts:240-244`) and would cross the body.
- **Alternatives**: plain toon meshes sharing primitives (up to 8 slots per item); per-person item
  colours (one geometry per variant); translucent wings.

### R11. Topless and shirt colour

- **Decision**: "Torse nu" builds the same torso capsule and sleeves in `toon(skin)` instead of the shirt
  colour (`characters.ts:282-289`, `:312`); nothing is added. The shirt colour is resolved at build (R7).
  `Character.colour` stays `person.colour`.
- **Rationale**: spec edge case ("a plain cartoon torso in the character's skin tone, nothing more");
  bubbles read `Character.colour` (FR-013).
- **Alternatives**: a separate chest mesh (more slots, no visible gain at 30 px).

### R12. Hand items in two-hand acts: busy hands, sockets (FR-011)

- **Decision**: per frame, `rest()` clears busy flags; the scene calls
  `c.busyHands(side: Side | 'both' = 'both')` where a hand is used without a held prop; the engine also
  marks a hand busy by itself when its grip holds a visible scene prop (any grip child that is not an
  outfit item). Placement of a one-hand item (totem, chai): in the LEFT hand if free, else the right
  hand if free, else its socket on the body (set aside). A two-hand item (poi: one in each hand;
  didgeridoo: held in both) shows in the hands only when both are free, else goes to its socket. Sockets are children of `body`: totem and didgeridoo slung across
  the back with the topper below the head top, chai cup and poi clipped at the hip (x 0.12, y 0.02). Each
  hand item has a held copy per grip and a socket copy, made once; `dress` only sets `visible`. Optional
  `busyHands('both', { plant: true })` plants the totem upright beside a seated, still character (camp
  drum circle and cushions, "before" chat, festival drum circle). `clap()` and `reach('L')` mark busy by
  themselves. The per-scene lines are listed in research-notes/scene-hands.md Q3.
- **Rationale**: scenes already hide and show their grip props every frame (`camp/index.ts:150-160`,
  `spin-jam/gear.ts:98-110`, `games/props.ts:153-175`), so the engine reads most busy hands from the
  graph. Only world-space props at `handWorld()` and pure arm poses (hand-holding, claps, hugs, lifts) need
  a scene line. A hidden copy costs no draw (`batching.ts:34-41`); no re-parenting keeps the batch intact.
- **Reconciled**: research-notes/scene-hands.md preferred the right hand first;
  research-notes/characters.md Q1 the left. The left is kept: `hold()` and `wave()` default to the
  right (`characters.ts:474`, `:534`), so the left is free most often and the item moves less. The
  `busyHands` / `itemMoment` API of scene-hands.md replaces the `stow` / `cue` names of characters.md.
  tests-perf.md's "item on the ground" check becomes "item in its socket" (R28).
- **Alternatives**: every scene positions items (28 cases); infer busy hands from arm angles (clap and
  cheer share angles); hide the item (spec says "set aside"); re-parent one mesh (breaks the batch graph).

### R13. Body posture rules: lying, face up, scene backpacks

- **Decision**: long hand items go to the socket when the body is not upright (body world up y < 0.5);
  a cup stays in the hand. When the back faces down (body back vector y < -0.6: sleep pile, hammock,
  float, topple, `lieDown`), the unicorn backpack hides and the wings show a folded flat copy. Wings open
  wide when the root is in the air. A scene's own backpack wins: `handProp('backpack')` gets
  `userData.slot = 'back'` (`engine/hand-props.ts:48-52`) and the outfit back item hides while one is
  visible on the body (`ambiances.ts:374-386`, `scenarios/living-festival/index.ts:86-90`). The spin jam
  hoop and the parade belly drum mark the waist busy, which hides the flamingo ring.
- **Rationale**: `lieDown` and the sleep pile use root pitch -π/2 (`characters.ts:505-510`,
  `ambiances.ts:253-262`); a back item would stand through the ground or the sleeper below. FR-009.
- **Alternatives**: hide back items in every lift (loses the flying flyer, the best wing moment); the
  unicorn pack replaces the camping pack (charming, needs per-person pack art in two scenes; later).

### R14. Flamingo ring stays level, floats on water

- **Decision**: the ring follows the body's position and yaw, cancels pitch and roll. On a stage with
  water (`Scenario.background.water`, `engine/scenario.ts:217-218`) its world y is
  `max(waist y, surface)` at the character's x and z, unless the waist is more than 0.5 world units
  under the surface, then it goes down with the body.
- **Rationale**: spec US2 "the flamingo ring is worn even in the water"; a body-fixed ring would stand
  on edge when lying and sink with a swimmer. The cap keeps "never float detached" (FR-009).
- **Alternatives**: swim-only code (the sleep pile would still need the level rule).

### R15. Under the bar band (FR-009, SC-005)

- **Decision**: head items top at most 0.36 local above the head centre (below today's top hat at
  0.43); one exception, the star beanie (0.6), whose points shrink first (specs/015-star-beanie). After world matrices update, `dress` checks the tip of a held totem or didgeridoo against
  `bounds.ceiling(z)` (`engine/scenario.ts:64-65`): it tilts outwards around the grip up to about 70°
  (inwards when outwards would cross a stage side, T167), then goes to the socket if still too high. A head item over the ceiling squashes in y (the elf-hat tip
  flops). Scene tests replace the fixed `HEAD_TOP = 0.33` with the measured world box of all character
  meshes (R28).
- **Rationale**: `HEAD_TOP` checks the head sphere only (`tests/unit/scenes/camp.test.ts:33`, `:160`,
  same in seven other files); today's top hat already rises above it. Many acts raise both arms
  (`dance-circle/pose.ts:169-172`).
- **Alternatives**: a shorter totem everywhere (does not read at 44 px); shrink items on demand (looks odd).

### R16. Item motion, moments and glow (FR-010)

- **Decision**: `dress` poses moving pieces from scene time, a per-person phase
  `fnv1a('person:<id>:wear')` and the pose just set: elf-hat tip swings and lags the head tilt; antennae
  bounce (`scale.y`, `rotation.z`); wings flap as `scale.x` (faster in the air); poi swing idle; totem sways
  upright in the body frame; flamingo head bobs. Moments: `c.itemMoment(kind, time): boolean` with kinds
  `music` (didgeridoo in Le camp's drum circle, `camp/pose.ts:198-217`, and Le festival vivant's,
  `acts-group.ts:146-150`), `solo` (poi spin, totem swung high: dance-circle solos `pose.ts:59-79`, spin jam
  solos), `lead` (totem raised by the conga leader, `dance-circle/pose.ts:225-226`), `quiet` (chai sip:
  the "before" chat `ambiances.ts:235`, `:272`, camp `chat`, `sitRelax`). When it returns true the engine
  poses both arms and the item; the scene skips its own arm pose. Glow: LED ears' LED, poi ball and
  bracelets use an unlit vertex-colour material when the stage ambiance is "after"; the poi ball is always
  unlit. No halo in the first pass; add one `flat(colour, 0.35)` ball per glowing piece only if captures
  say the glow does not read. Reduced motion: stages already freeze (`scene-engine.ts:249-250`, `:372`); the
  preview's still mode sets every amplitude to 0 (neutral pose).
- **Rationale**: sine motion in scene time is how the engine animates (`characters.ts:446-477`). An
  ambiance change already rebuilds the stage (`living-stage.ts:260-264`), so materials never swap per
  frame. Unlit parts are already batched with a per-instance mark (`batching.ts:83-85`, `:299-305`).
  `plainToon` rejects emissive (`batching.ts:71`).
- **Alternatives**: spring physics for the tip (state between frames, against 006); emissive toon (one
  draw per glowing part); per-scene item poses (duplicated across scenes).

### R17. Same-kind swaps

- **Decision**: when a grip shows a scene prop of the same kind as the outfit hand item, the engine hides
  the scene prop and shows the person's item in that grip: chai ↔ scene cups (`prop-cup`,
  `engine/hand-props.ts:50`; `camp/index.ts:83-84`, `living-festival/index.ts:76`); poi ↔ the spin jam's
  poi (name those two meshes `prop-poi`, `spin-jam/gear.ts:52-53`).
- **Rationale**: "my own chai" and "my own poi" for free; no act data changes. Glowing poi keeps the spin
  jam's no-magenta rule.
- **Alternatives**: cast chai wearers into specific acts (breaks person-seeded casting).

### R18. Outfit reaches every stage within one second (FR-008)

- **Decision**: `CastMember` gains `look`, the resolved outfit's key string (`lookKey`, data-model);
  `castOf` fills it (`src/domain/scene-people.ts:40-46`); `sameCast` compares it
  (`living-stage.ts:150-152`); `CardStage` keys its cast on it (`CardStage.tsx:50-52`). A save then
  rebuilds the cast batch through `setCast` without a walk-in (`living-stage.ts:236-257`). The per-stage
  accessory overrides are removed with the seeded accessories (R8).
- **Rationale**: today an outfit change alone would not rebuild anything. One string compares cheaply.
  FR-008 asks for the same outfit in every scene.
- **Alternatives**: compare the outfit object (needs nested equality in the hot path).

### R19. Draw and CPU cost

- **Decision**: keep the 006 drawers. With multi-draw, items join the stage `BatchedMesh` (no extra
  draw). Without it, add a `'rim-vc'` kind to `createCharacterInstances` (`batching.ts:131-150`): an
  `InstancedMesh` with a white vertex-colour toon times the per-instance colour, so each item geometry
  costs one draw per stage, not one per wearer. Cost guard in `tests/unit/scene-batching.test.ts`: 8
  and 15 people each wearing a costly item (wings, totem, poi) add no draw with multi-draw, at most one
  per item kind without, and at most six scene-graph nodes per character for its item (held and socket
  copies included). If SC-004 fails, levers in order: skip socket copies whose
  stow is "hide", bake body-attached rigid items with the torso.
- **Rationale**: 006 R7 cut 35 → 9 draws per scene (`specs/006-living-scenes/research.md:95-102`); the
  batch's cost is per slot on the CPU (`batching.ts:383-407`). With one item per person (D81), the worst
  page is 16 stages × 12 characters × at most about 3 visible new slots (wings: 2 wings + joint; poi: 2
  handles + 2 balls, of which the stowed copies are hidden) ≈ 580 more slot syncs per synced frame,
  minus the removed accessories (crown 7 meshes, top hat 3, fringe 11). Hidden slots are skipped
  (`batching.ts:395-405`).
- **Alternatives**: bake each character into one geometry (no sharing, moving parts cannot bake).

## Picker

### R20. A dialog, full screen on phones

- **Decision**: one `OutfitPicker` on the shadcn `Dialog` (`src/components/ui/dialog.tsx`), classes set at
  the call site. From 640 px: centred, about 40 rem, two columns (preview left, rows right). Below 640 px:
  full screen (`inset-0`, `h-dvh`, no radius): title bar, preview fixed at the top, rows scroll, footer
  pinned.
- **Rationale**: it opens over the People sheet and from the header popover alike; dialogs over sheets
  already exist (`src/features/people/PeopleScreen.tsx:182-207`). Default `sm:max-w-sm` (`dialog.tsx:62`)
  is too narrow. Phone budget at 375 × 812 with two rows: 580 px (R24), so nothing scrolls.
- **Alternatives**: a second Sheet (85svh, sheet on sheet); inline in People (cannot open from the
  identity menu); a route (no router).

### R21. State and mounts

- **Decision**: each entry point mounts its own picker: `PeopleScreen` holds `outfitId` beside
  `editingId` and `deletingId` (`PeopleScreen.tsx:136-139`); `IdentityPicker` holds `outfitOpen` beside
  `open` (`IdentityPicker.tsx:48`). Both get `onSaveOutfit(personId, outfit): boolean` from App, like
  `onUpdate` (`PeopleScreen.tsx:26`). The draft lives in the picker; nothing reaches the store before
  "Enregistrer" (FR-005). If the person disappears, the picker closes without saving (same pattern as
  `App.tsx:207-211`).
- **Rationale**: keeps `App.tsx` light. Only one can be open: the header is under the People sheet's
  modal overlay.
- **Alternatives**: one picker in App (App grows); a module store (too much for an open flag).

### R22. Live preview on the warm card engine, `portrait` scenario

- **Decision**: the preview is one more owner of the warm card engine, renamed `acquireWarmEngine`
  (`src/features/festival/card-engine.ts`). It draws one stage (`segment = -1`, `festivalId =
  'outfit-preview'`, cast of one with the draft, ambiance `during`) with a new preview-only scenario
  `portrait` (`engine/portrait.ts`): one character centred, slight three-quarter view, gentle sway,
  zoom ×1.6 through a new optional `Scenario.zoom` (×1.18 with the star beanie, through
  `Scenario.zoomFor`, specs/015-star-beanie). When the "Accessoire" row lands on a back item
  (wings, unicorn backpack), the character turns to show its back for about 1.2 s; under reduced motion
  it stands still in three-quarter view. `portrait.ts`, `Scenario.zoom` and `StageScene` are engine
  files and ship with the items (plan step 2); the React side only leases the engine. The engine
  side uses `StageScene = SceneKey | 'portrait'`, so `portrait` never appears in the festival form
  (`src/domain/scene-pick.ts:8-17`). While open, the preview is driven like a hovered stage (30 fps),
  which meets 100 ms (FR-005). `afterOpenAnimation` (`CardStage.tsx:31-35`) moves to a shared module and
  also waits for `[data-slot="dialog-content"]`. The mount sequence copies `CardStage`.
- **Rationale**: at most two WebGL contexts (`card-engine.ts:1-4`); a third costs about 100 MB
  (`specs/006-living-scenes/research.md:86-92`). Card and picker are never visible together; a newer
  owner already takes over safely (`card-engine.ts:93-111`), and the engine stays warm 30 s
  (`card-engine.ts:31`, `:100`). A character is about 46 % of stage height (`characters.ts:38-40`,
  `background.ts:31`, `:84-88`): 93 px in a 200 px preview; ×1.6 gives about 150 px.
- **Alternatives**: an existing scene with one person (small, off centre); a third context; SVG or CSS
  (second drawing of every item, no motion).

### R23. No WebGL (FR-018)

- **Decision**: when the engine import or lease fails (same path as `CardStage.tsx:69`, `:84-86`), the
  preview keeps the sunset gradient and shows the person's dot and name, then
  "Haut : Torse nu · Accessoire : Bonnet de lutin" and one short plain-text description of the item
  (spec edge case "a short plain-text description"), `aria-hidden`, `data-preview="text"`. Rows and
  buttons work the same. The 17 descriptions live in the catalogue next to the French names.
- **Rationale**: the spec edge case; e2e runs with WebGL off by default, so most picker specs use this
  mode.
- **Alternatives**: hide the preview (empty half screen on phone).

### R24. Rows, arrows, wrap-around

- **Decision**: two rows, "Haut" and "Accessoire" (US1, FR-004). Each row is
  `[‹] [label over choice name] [›]`, arrows `size-11` (44 × 44) outline buttons with lucide chevrons.
  Index `(i ± 1 + n) % n`. "Haut" options: "Ma couleur", the 12 `COLOR_NAMES` in palette order
  (`palette.ts:23-36`), "Torse nu"; it shows a `PersonDot` swatch. "Accessoire" options: "Rien" at index
  0, then the 18 items in the FR-003 order, so three nexts from "Rien" give the third item and next from
  the last item wraps to "Rien" (US1-1, US1-2). An unknown stored value shows "Rien" ("Ma couleur" for
  the shirt); next goes to the first item, previous to the last; an untouched row saves its stored value
  unchanged (FR-015).
- **Rationale**: label above name leaves about 207 px for the longest name at 375 px
  ("Oreilles de chat lumineuses", about 190 px at 14 px). Two rows free height on phones: the preview
  can be about 300 px tall at 375 × 812 (52 title + 300 preview + 2 × 64 rows + 68 footer + 32 gaps =
  580 px), so the item reads at that size.
- **Superseded**: the pre-D81 seven rows (one per place, research-notes/picker-ui.md).
- **Alternatives**: a label column (names squeezed to 135 px); thumbnails (17 extra renders, not
  "arrows"); one row per place (against D81).

### R25. Footer and closing

- **Decision**: footer row: "Au hasard" (outline, lucide `Dices`, left), "Annuler" (outline) and
  "Enregistrer" (primary) right, all `h-11`. "Au hasard" draws both rows uniformly from their lists,
  "Rien" and "Ma couleur" included, with `Math.random`, redrawing once if the result equals the draft;
  nothing is saved. "Enregistrer" closes on `true`, stays open on `false` (the app banner explains, as
  `PeopleScreen.tsx:196-197`). "Annuler", Escape, "Fermer" and an overlay click go through
  `onOpenChange(false)` and drop the draft. A sync change to the person keeps the draft; "Ma couleur" in
  the preview reads the live colour. "Enregistrer" with the untouched `NO_OUTFIT` draft for a person
  without outfit still writes it: choosing the plain look is a choice and ends the invitation (R35).
- **Rationale**: FR-006 and acceptance 1.3, 1.5. `Math.random` is fine here: the random outfit is a user
  action, not a seeded look (`src/domain/seed.ts:1-2` concerns derived visuals); component tests stub it.
- **Alternatives**: a confirm before discarding (not asked, adds a step).

### R26. Keyboard and screen reader

- **Decision**: `DialogTitle` "Personnage de <nom>", `aria-describedby={undefined}` as
  `FestivalPanel.tsx:28`. Each row `role="group"` labelled by its place label; arrows named
  "<Ligne> : précédent" / "<Ligne> : suivant" ("Haut : suivant", "Accessoire : précédent"). One
  visually hidden `role="status"` live region: "<Ligne> : <choix>" after an arrow, "Tenue au hasard :
  <haut>, <accessoire>" after "Au hasard". Focus opens on "Haut : précédent"; tab order rows, footer,
  "Fermer". On close, focus returns to the opener; from the
  identity menu, `onCloseAutoFocus` focuses the identity button (`App.tsx:122-127`). The magenta focus
  ring of buttons (`button.tsx:10`). No extra Left/Right key handling.
- **Rationale**: acceptance 5.3 (its example label "Tête : suivant" predates D81 and was corrected in
  the spec to "Accessoire : suivant"). One live region avoids two announcements after "Au hasard".
- **Alternatives**: `role="spinbutton"` per row (weak mobile support, no wrap by convention, hides the
  named buttons).

### R27. Entry points

- **Decision**: People screen: a "Personnage" button before "Modifier" on each line
  (`PeopleScreen.tsx:157`), lucide `Shirt`; icon only below 640 px with the text visually hidden, so the
  accessible name is always "Personnage". It keeps the line's `sm` size like its neighbours. Identity menu:
  "Mon personnage" between the people list and "Gérer les personnes" (`IdentityPicker.tsx:69-86`), only
  when an identity is chosen; the popover closes, then the picker opens for `me`.
- **Rationale**: FR-007, acceptance 5.1, 5.2. FR-016's 44 px rule targets the picker's controls.
- **Alternatives**: open by tapping a character (scenes are `aria-hidden`, clicks already react);
  "Personnage de Léa" as the name (neighbours carry no name).

## Tests, proof and docs

### R35. Invitation to dress "me" (FR-021)

- **Decision**: a small `OutfitInvite` button "Habille ton personnage", shown while an identity is
  chosen and that person has no `outfit`: in the header right after the identity button (same chip
  style; icon only below 640 px, accessible name kept), and as a link-style button under the name on
  "me"'s People line. Both open the picker for "me". Nothing opens by itself, nothing is modal. It is
  derived (`me` + `person.outfit === undefined`), so a pulled outfit hides it too. `App.tsx` renders the
  header one (it already holds `person` for `IdentityPicker`, `App.tsx:252-256`) and passes `me` to
  `PeopleScreen`.
- **Rationale**: FR-021 asks for the invitation on "the identity button and that person's line on the
  People screen". A button nested inside the identity button would be invalid HTML (button in button),
  so the header one sits right after it. The People one cannot be the "Personnage" button itself, which
  every line already has and which carries no invitation text.
- **Alternatives**: a badge only (no French text, FR-021 names the text); a toast on load (blocks
  attention, comes back every reload); opening the picker on first visit (blocks, against D81).

### R28. Unit tests: one shared outfit check in every scene sweep

- **Decision**: new helper `tests/unit/scenes/outfit-checks.ts` taking posed characters, bounds and the
  act; it checks: (1) the worn item is under the right body group with a fixed anchor offset; (2) its
  world box stays inside the stage (`b.left - SIDE_MARGIN`, `b.right + SIDE_MARGIN`); (3) the top of the
  character's world box, items included, stays under `b.ceiling(z) + 0.02`; (4) no visible hand item sits
  in a busy hand; a two-hand item is in its socket when either hand is busy, a one-hand item when both
  are. Each scene's existing sweep runs a second cast where each person wears one of the tallest or
  widest items in turn (elf hat, antennae, mushroom hat, totem, didgeridoo, wings, ring), same sizes,
  group sizes (1, 2, 5, 8, 12, 15) and quarter-second steps, plus one pass per hand item (all four, worn
  by everyone) over a whole act cycle. Each scenario exports its two-hand acts; a test compares them with a list
  copied from its `SCENE.md` (FR-020). `tests/unit/scenes/outfits.test.ts`: the 18 items build on the
  right place and parent; motion differs between two times and stops in still mode; glow only in "after";
  topless; "Ma couleur" follows; a person without outfit wears no item and no accessory; an unknown item
  key draws as nothing. `living-stage.test.ts`: same look rebuilds nothing, a new look rebuilds the cast only.
  Tests that read the shirt from the first torso mesh (`living-festival.test.ts:253-256`) and looks from
  toon colours (`tests/unit/scene-characters.test.ts:15-21`, `:36-50`) move to a looks reader.
- **Rationale**: every scene already sweeps `problems()` per frame and size
  (`living-festival.test.ts:189-212`, `:312-327`). `HEAD_TOP` is a constant in eight files and would hide
  the very bug SC-005 is about. `Box3.setFromObject` only in the quarter-second sweeps, never in the 60 Hz
  sampler.
- **Alternatives**: a per-item height table (two truths, misses tilted items); 119 item × scene tests.

### R29. E2E: picker, scenes, identity, sync

- **Decision**: `f7-invite.spec.ts` (both projects, WebGL off): the invitation for "me" without
  outfit in the header and on the People line, absent without identity and for others, opens the
  picker, gone after a save and after a pulled outfit. `f7-picker.spec.ts` (both projects, WebGL off):
  both entry points, arrows and wrap,
  "Au hasard" saves nothing, cancel paths save nothing, save writes the person, keyboard names and live
  region, phone fit and 44 px boxes, no-WebGL text, person deleted in a second tab closes the picker. One
  WebGL test checks `data-outfit` follows a change within 100 ms of page time and the context count stays
  at most 2. `f7-outfit-scenes.spec.ts` (desktop, clock installed): save, `runFor(1000)`, the stage's
  `data-outfits` shows the new look (SC-003). `f7-identity.spec.ts`: same outfit for two people; bubbles,
  dots and bars keep each colour (SC-006). `f7-sync.spec.ts` with `FakeSupabase` and `openJoined`: A →
  B after one cycle; two offline edits, latest wins; v3 data opens unrewritten (SC-007); an unknown item
  from the server is kept. Picker component tests in Testing Library.
- **Rationale**: `seed()` turns WebGL off unless asked and sync specs open devices without it
  (`tests/AGENTS.md:42`, `:45`); stage markers already expose scene facts for tests
  (`tests/e2e/helpers.ts:112-140`, `SceneOverlay.tsx:88-90`). A scenes test stays under about 15 s
  (`tests/AGENTS.md:43`).
- **Alternatives**: pixels for "within one second" (two software-GL loads per check).

### R30. Pixels: SC-005 per scene

- **Decision**: `tests/e2e/f7-pixels.spec.ts`, tag `@scenes`, desktop, 2x, reduced motion: per scene, 8
  friends each wearing one of the tallest items (elf hat, antennae, mushroom hat, top hat, totem,
  didgeridoo, wings, poi) against the same 8 with "Rien", bars hidden; changed pixels
  in the bar band = 0 (minus the 2 px edge), changed pixels on the stage above a floor. One more test: a
  fixed shirt colour does not move when the person is recoloured (FR-013).
- **Rationale**: same method as `tests/e2e/f6-pixels.spec.ts:8-12`, `:96-112`.
- **Alternatives**: per item per scene (119 double loads).

### R31. Captures

- **Decision**: through `shoot()` / `shootDriven()`, at most three captures per test:
  A `50-outfit-<scene>-a` and `50-outfit-<scene>-b` (7 scenes; cast a: 9 friends with the 9 head and
  face items, cast b: 9 friends with the 9 other items; each cast mixes "Ma couleur", a fixed colour
  and "Torse nu"; both projects + 1920 copy: narrow, medium and wide stages, SC-002); B `51-item-<item>`
  (17 preview cut-outs at 2x, 6 tests); C `52-outfit-<ambiance>` (before, during, after; the shared
  ambiance stages are the same for every scene, so one capture each covers SC-002's three ambiances;
  the sleep pile shows the glow; both projects); D `53-picker`, `53b-picker-elf-hat-topless`,
  `53c-picker-no-webgl`, `53d-people-personnage` (both projects); E `54-invite-header`,
  `54b-invite-people` (both projects); F `54c-totem-set-aside` (a totem wearer in a two-hand act,
  driven clock); G `55-crowd-costly` (15 friends in wings, totems and poi on one stage, desktop and
  phone). About 45 tests, 75 pictures.
- **Rationale**: items look the same in every scene; poses change. Constitution IV and the three-capture
  rule (`tests/AGENTS.md:60`). With one item per person, covering the 18 items needs two casts per scene.
- **Alternatives**: the full 17 × 7 × 3 = 357 matrix.

### R32. SC-004 measurement

- **Decision**: copy `specs/006-living-scenes/measurements/app/appbench.mjs` to
  `specs/007-character-outfits/measurements/app/`. "Old" = the exact 006 head 007 starts from; "new" = the
  007 build; both production builds on two `vite preview` ports, each seeded with a document it reads
  without a banner. Same page as T132 (16 festivals, 1-8 friends, 10 people, 1280 × 800 at 2x). New flag
  `--outfits costly`: every person gets an outfit whose item is wings, a totem or poi, in turn (SC-004's
  costliest items). Cases ambient and hover; optional "new, no outfits" to show the gain from the
  removed accessories. `--reps 2 --window
  15000 --settle 3000`, interleaved; rerun with `--reps 4 --window 25000` if the result lands between +7
  and +13 %. Abort a cell if the renderer is not the Intel GPU. Pass: new ≤ 1.10 × old on main thread
  and graphics process, from the same run. Headless, run alone, check `lib.mjs` still exists
  (`appbench.mjs:9`). Results in a 007 `performance.md`.
- **Rationale**: the tool was trusted for 006 and needs no window (`appbench.mjs:182-184`); under 10 % is
  noise across runs (`specs/006-living-scenes/performance.md:47-48`, `:313-314`), so only a same-run
  comparison decides.
- **Alternatives**: a headed window (owner rule); SwiftShader `@bench` (not the real card).

### R33. Docs

- **Decision**: book pages updated in the batch that ships each part: `020-data-and-storage.md`
  (version 4, `Person.outfit`), `065-sync-client.md` and `060-multi-device-sync.md` (person data carries
  `outfit`), `050-scene-overlay.md` (outfits, `dress`, busy hands, preview owner), `040-golden-hour-tokens.md`
  (`OUTFIT_ITEM_COLOURS`), `030-ui-contract.md`; new ADR-0010 "Outfit items in the scene engine"
  (engine-owned items, one item per person, busy hands, sockets, seeded accessories removed) declared
  in `book/src/SUMMARY.md` and the ADR index `700-adr/README.md`. The shared rule goes once
  into `specs/006-living-scenes/scenes.md`; each scene's `SCENE.md` gets an "Outfit items" paragraph
  under "What the characters hold" (Le cercle's "Nothing in the hands" line,
  `scenarios/dance-circle/SCENE.md:102-104`, is rewritten). Contract deltas merge into
  `specs/001-festival-calendar-ui/contracts/`.
- **Rationale**: AGENTS.md: durable decisions become ADRs, docs only in the book, SCENE.md beside code.
- **Alternatives**: the engine rule repeated in seven SCENE.md files.

### R34. Stale 006 devices

- **Decision**: accept the risk, as 006 R14 did for `scene`: a 006 device still syncing drops `outfit`
  on pull (`src/sync/schema.ts:23` strips it) and, when it renames or recolours that person, pushes a
  person without it (`src/sync/diff.ts:15`), erasing it for the group. The release note asks everyone to
  reload.
- **Rationale**: a static site; every device gets 007 on its next reload. A server-side guard would need
  a migration for a short window.
- **Alternatives**: a server rule keeping `outfit` when a push lacks it (breaks "latest save wins on the
  whole person", needs SQL).
