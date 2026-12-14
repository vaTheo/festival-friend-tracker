# Research notes: characters (how to dress them)

Topic: how a scene character wears the outfit of feature 007. Read-only study of the 006 engine
(`src/features/scenes/engine/`). Paths are relative to the worktree root. Local units are chibi
units (character about 0.9 tall); world = local × `CHARACTER_SCALE` 1.55.

## What exists today (facts the decisions build on)

- A character is a tree of groups: `root` (named `character`) > `body` (y 0.2) > `head` (y 0.47),
  `armL`/`armR` pivots at the shoulders (±0.15, 0.25), `legL`/`legR` on the root
  (`characters.ts:303-336`). The torso is a capsule centred at body y 0.15 (`characters.ts:312`).
- Every pose helper only rotates or moves these groups (`characters.ts:396-533`). The stage calls
  `rest()` on every character, then `stage.update(time, clicks)`, then `updateMatrixWorld` and the
  batch sync (`living-stage.ts:302-311`). Poses are pure in time (`scenario.ts:1-5`).
- Hand props hang from a `grip-L`/`grip-R` group at the palm, +y towards the shoulder
  (`characters.ts:376-382`, `scenario.ts:124-125`, `hand-props.ts:1-4`).
- Today's look: one `Accessory` ('none' | 'crown' | 'bandana' | 'hat' | 'fringe'), drawn from
  `fnv1a('person:<id>:accessory')` with two in five bare-headed (`characters.ts:347-348`, `:369`).
  Skin, hair, pants and the accessory colours come from the `person:<id>:looks` stream in a fixed
  order (`characters.ts:299-306`). The shirt and sleeves are `toon(person.colour)` (`:312`, `:285`).
- Two scenes override the accessory per stage: spin jam (`scenarios/spin-jam/index.ts:23`, `:46-61`)
  and games (`scenarios/games/index.ts:17`, `:27-35`).
- Materials: `toon(colour)` is cached per colour and shares one program (`characters.ts:63-74`);
  `toonVertexColors()` is the same look with per-vertex colour (`characters.ts:76-85`).
- Batching: with `WEBGL_multi_draw` every plain opaque mesh under the cast root (lit toon, rim-vc
  toon, or unlit basic) is one slot of ONE `BatchedMesh` per stage, and transparent parts are one
  `InstancedMesh` per (geometry, material) (`batching.ts:293-460`, `:224-291`). Draws do not grow
  with meshes; the CPU cost does: `syncSlot` runs per slot per frame (`batching.ts:383-407`).
  Without multi-draw, opaque parts are instanced per (geometry, kind) and kind rejects any
  vertex-coloured material (`batching.ts:143-150`), so a vertex-coloured mesh gets its own draw.
- The batch is rebuilt only when the cast graph's mesh count changes (`living-stage.ts:486-499`).
  Toggling `visible` is cheap: a hidden slot is skipped (`batching.ts:395-405`).
- The still picture keeps its depth, so the ground hides what goes under it
  (`still-picture.ts:1-3`).
- Scenes already hang their own things on the same places: camp cups, pot, sticks in both hands and
  a torch on the head (`scenarios/camp/index.ts:78-90`); spin jam poi in both hands and a waist hoop
  (`scenarios/spin-jam/gear.ts:51-65`); parade frisbees, club and a belly drum
  (`scenarios/parade/index.ts:55`, `:100-120`, `parade/props.ts:17-28`); living festival cups,
  drums and a worn backpack (`scenarios/living-festival/index.ts:76-92`); the "before" ambiance
  puts a backpack on every back (`engine/ambiances.ts:375-381`).
- `sameCast` compares only person id and colour (`living-stage.ts:150-152`): an outfit change alone
  would not rebuild the cast today.
- Bar-band tests check `head.y + HEAD_TOP` with `HEAD_TOP = 0.33` world
  (`tests/unit/scenes/camp.test.ts:33`, `:160`, same in the other scene tests). That is the head
  sphere only: today's top hat (top 0.43 local = 0.67 world above the head centre) is not checked.

---

## Q1. How to attach an item per body place so it follows every pose

**Decision**

- New module `src/features/scenes/engine/outfits.ts`: the item table (place, geometry, colours,
  anchor, motion) and `wear(chibi, outfit, rng, glow)`, called by `chibi()` in place of
  `addAccessory`. `characters.ts` keeps the body.
- Each place has one anchor group parented to the body part that carries it. The item mesh sits in
  that anchor, so every pose helper moves it for free:

  | Place  | Parent                        | Anchor (local)                         |
  |--------|-------------------------------|----------------------------------------|
  | head   | `head`                        | (0, 0.12, 0), hats tilt back 0.2 rad   |
  | face   | `head`                        | (0, 0, 0.19), in front of the eyes     |
  | hand   | `grip-L` (held) + `body` (stowed) | palm; stowed copy on the back or belt |
  | back   | `body`                        | (0, 0.22, -0.12), the spine            |
  | waist  | `body`                        | (0, 0.02, 0), around the hips          |
  | wrists | `armL` and `armR`             | (0, -0.155, 0), above each hand        |

- The hand item goes in the character's own LEFT hand. Scenes default to the right hand for
  `hold()` and `wave()` (`characters.ts:474`, `:534`), so the left is free most often.
- `Character` gains (in `scenario.ts`):
  - `readonly wear: Readonly<Record<Place, ItemId | null>>`: scenes may read it (spin jam can give a
    poi wearer its own poi, camp can hand a didgeridoo to its wearer).
  - `stow(place)`: set the item of that place aside for this frame. Reset by `rest()`.
  - `cue(kind)` with kind `'solo' | 'sip' | 'drone'`: asks for an item's act this frame. Reset by
    `rest()`.
- The stage calls a new engine-only `dress(time)` on every character right after
  `stage.update(...)` and before `updateMatrixWorld` (`living-stage.ts:304`). `dress` poses the item
  pivots (Q4), keeps upright items upright, applies stows and the automatic hand stow (Q5), and
  fits head and hand items under the bar band (Risks). It reads only time and the pose the scene just
  set, so it stays pure in time.
- `CharacterOptions.accessory` becomes `outfit?: ResolvedOutfit` (the picker preview and tests force
  one) plus `glow?: boolean` (true in the "after" ambiance, Q4). `CastMember` gains the resolved
  outfit (or a short `look` key) and `sameCast` compares it, so a save rebuilds the cast through the
  existing `setCast` path within one frame (FR-008).
- Remove the per-scene accessory overrides in spin jam and games: the outfit must be the same in
  every scene (FR-008).

**Rationale**

- Parenting to the moving groups is how the engine already attaches things that follow poses:
  hand props in grips (`characters.ts:534-536`), the camp torch on the head
  (`camp/index.ts:81`), the hoop and backpack on the body (`gear.ts:63`, `ambiances.ts:380`).
- `rest()` already resets everything a scene may change each frame (`characters.ts:396-414`);
  putting stow and cue flags there keeps "nothing carries over between frames" (`scenario.ts:2-4`).
- One `dress` hook in the stage covers the seven scenes, the two ambiances, the card stage and the
  calendar, because they all go through `living-stage.ts` and `createCharacter`.

**Alternatives considered**

- Items as world objects that copy a part's world matrix each frame: more code, one frame late,
  and loses the free inheritance of lean, squash, lie and yaw.
- Every scene poses items itself: seven scenes to touch for every item, and new items would break
  them all. Only the hand needs scene help (Q5).
- Item in the right hand: collides with most `hold()` and `wave()` calls.

**Risks**

- `body.scale` squash (`characters.ts:450`, `:531`) also squashes back and waist items. It is small
  (about 4 %) and reads as part of the bounce.
- The head turns inside a squashed body: the batch already corrects the sheared normals
  (`batching.ts:76-82`), so items get the same fix.
- Unit tests that read looks from toon colours (`tests/unit/scene-characters.test.ts:15-21`) will
  see white for vertex-coloured items and need a new reader.

---

## Q2. How each of the 18 items is built from few shapes

**Decision**

- Each rigid piece is ONE shared geometry, built once at module load: a few unit primitives (cone,
  cylinder, sphere, torus, box, dome) placed with a matrix and painted with a per-vertex colour,
  then merged. They are drawn with `toonVertexColors()`, like `bakeParts` output
  (`characters.ts:87-155`, `hand-props.ts:9-20`). A piece that moves on its own (elf-hat tip,
  wings, poi) is a separate mesh on its own pivot.
- Colours are FIXED per item (not drawn per person), so every copy of an item shares one geometry.
  The exception is the bandana: one torus in a seeded `SCENE_OUTFITS` colour, as today
  (`characters.ts:258-261`).
- Colours come from `golden-hour.ts`. All picked colours are at least 60 RGB from every person
  colour (scratch check, same metric as `tests/unit/scene-colors.test.ts`). Avoid `MAGENTA` (57),
  `TERRACOTTA` (56), `OLIVE` (60) and `TANGERINE` (50). Add a named list `OUTFIT_ITEM_COLOURS` to
  `golden-hour.ts` and include it in that test.
- A "pattern" costs no shapes: paint alternating faces of a non-indexed primitive (a small
  `paintFaces(geometry, colours)` helper in `outfits.ts`).

| # | Item (place) | Shapes (local units) | Colours | Meshes |
|---|---|---|---|---|
| 1 | Bonnet de lutin (head) | Base: torus brim r 0.19 tube 0.035; cone r 0.19 h 0.2 with two torus bands. Tip, on a pivot at the cone top: a cone r 0.06 h 0.16 bent to the side plus a ball r 0.035 (the bell). Top ≈ 0.34 above the head centre. | brim `WHITE`, cone `SCENE_OUTFITS[0]` #FF4FB5, bands `LAGOON`, tip `SCENE_OUTFITS[3]` #A7E22E, bell `SUN` | 2 |
| 2 | Chapeau champignon (head) | Dome r 1 scaled (0.3, 0.17, 0.3); flat cylinder under it (gills); 5 flattened balls on the cap | cap `CORAL`, spots `WHITE`, gills `SAND` | 1 |
| 3 | Bob à motifs (head) | Crown: cylinder top 0.17 bottom 0.19 h 0.12; brim: cylinder top 0.2 bottom 0.28 h 0.04; 8 radial faces painted in turn | `LAGOON` / `SUN` alternating, band `INK` | 1 |
| 4 | Couronne de fleurs (head) | Today's crown (`characters.ts:249-257`) merged: torus ring + 6 balls | ring `FLOWER_STEM`; flowers `SUN`, `CORAL`, `FLOWER_COLOURS[0]` #FF3EAC (replaces `MAGENTA`), `WHITE`, `SUN_GLOW` | 1 |
| 5 | Oreilles de chat lumineuses (head) | Frame: half torus headband + two flat 3-sided cones (ears). LED: two smaller flat cones just in front | frame `INK`; LED `SCENE_OUTFITS[0]` #FF4FB5 (lit by day, unlit in "after") | 2 |
| 6 | Antennes d'alien (head) | Half torus headband, two thin cylinders tilted out, two balls r 0.04 on top. Pivot at the band. Top ≈ 0.36 | band `INK`, stalks and balls `SCENE_OUTFITS[3]` #A7E22E | 1 |
| 7 | Haut-de-forme (head) | Today's hat (`characters.ts:262-269`) merged: brim, crown, band cylinders | `INK`, band `CORAL` | 1 |
| 8 | Bandana (head) | Today's `G.bandana` torus (`characters.ts:258-261`) | seeded `SCENE_OUTFITS` | 1 |
| 9 | Lunettes kaléidoscope (face) | Two thin cylinders (lenses r 0.055) at x ±0.075, each lens a 6-sector disc painted per sector; frame: two torus rims + a box bridge | sectors `SUN`, `SCENE_OUTFITS[4]` #22C3E6, `SCENE_OUTFITS[0]`, `SCENE_OUTFITS[3]`, `SCENE_OUTFITS[1]` #B388FF, `WHITE`; frame `INK` | 1 |
| 10 | Totem (hand) | Pole: cylinder r 0.014 h 0.7, held upright; topper: flat disc r 0.09 + torus rim + 3 short ribbon boxes | pole `WOOD`, disc `SUN`, rim `SCENE_OUTFITS[0]`, ribbons `LAGOON`, `SCENE_OUTFITS[1]` | 1 held + 1 stowed |
| 11 | Poi lumineux (hand) | `HAND.poi` shape (`hand-props.ts:32`): handle + string lit, ball as its own unlit mesh | handle `INK`, string `SAND`, ball `SCENE_OUTFITS[4]` #22C3E6 unlit | 2 held + 1 stowed |
| 12 | Tasse de chaï (hand) | `HAND.cup` (`hand-props.ts:36`) plus a thin disc of chai on top | cup `WOOD`, chai `BLUSH` | 1 held + 1 stowed |
| 13 | Didgeridoo (hand) | Cylinder top 0.025 bottom 0.045 h 0.75, 12 segments with dot-painted faces; 2 torus bands | `WOOD`, dots `SUN` and `WHITE`, bands `INK` | 1 held + 1 played + 1 stowed |
| 14 | Ailes de fée (back) | Four flattened spheres (upper pair (0.16, 0.22, 0.02), lower pair smaller), a small ball at the spine. Pivot at the spine | upper `SCENE_OUTFITS[1]` #B388FF, lower `SCENE_OUTFITS[6]` #5ED6C6, spine `SUN` | 1 |
| 15 | Sac licorne (back) | `HAND.backpack` boxes (`hand-props.ts:42`) + ball head + cone horn + 2 small mane balls | body `WHITE`, mane `SCENE_OUTFITS[10]` #FF8FAB and `SCENE_OUTFITS[1]`, horn `SUN`, eye dot `INK` | 1 |
| 16 | Bouée flamant rose (waist) | Fat torus (new `TorusGeometry(1, 0.3, 8, 20)` scaled 0.24) flat around the hips; neck: half torus small; head ball; beak cone | ring and neck `SCENE_OUTFITS[10]` #FF8FAB, beak `MANGO` tip `INK` | 1 |
| 17 | Bracelets fluo (wrists) | Two thin tori r 0.055 tube 0.012 stacked per wrist | `SCENE_OUTFITS[3]` #A7E22E, `SCENE_OUTFITS[0]` #FF4FB5 (left), `SCENE_OUTFITS[4]` #22C3E6 (right); unlit in "after" | 2 (one per arm) |
| 18 | Bonnet étoile (head, feature 015) | Beanie dome with a white-to-yellow vertex gradient plus three cone points on a pivot (see `specs/015-star-beanie/`) | palette constants only | 1 |

**Topless torso.** "Torse nu" builds the same torso capsule and both sleeves (`G.limb`) in
`toon(skin)` instead of the shirt colour (`characters.ts:282-289`, `:312`). Nothing is added
(spec edge case). The shirt colour is resolved at build: "Ma couleur" = `person.colour`, an app
colour = that `PERSON_COLORS` entry, topless = skin. `Character.colour` stays `person.colour`, so
bubbles and pickers keep the person's colour (FR-013).

**Rationale**

- Few primitives per item match the chibi style (spheres, capsules, cones; `characters.ts:171-190`).
- One merged geometry per rigid piece = one batch slot per piece. Today's crown is 7 meshes and the
  hat 3 (`characters.ts:249-269`): merging them pays for some of the new items.
- Fixed colours let all wearers share one geometry, which matters for the no-multi-draw path (Q5).
- Low head items keep the bar band safe (Risks).

**Alternatives considered**

- Items as several plain `toon(colour)` meshes sharing `G` primitives: no new geometry and no
  vertex colours, but up to 8 slots per item (CPU sync per slot every frame).
- Per-person random item colours: more variety, but one geometry per colour variant; the bubble
  already tells people apart (FR-013).
- Translucent fairy wings: prettier, but transparent parts sort per instance by centre only
  (`batching.ts:240-244`) and would cross the body badly. Kept opaque.
- A real flamingo shape: too many shapes for a 30 px character.

**Risks**

- Kaleidoscope glasses hide the eyes (`FACE_INK` at z 0.178, `characters.ts:208`). The face loses
  expression. Mitigation: lenses slightly smaller than the eye spacing, or placed 0.01 lower; check
  in captures.
- Mushroom hat (r 0.3) and wings (±0.3) are wider than the head: in crowded rows they overlap a
  neighbour. Acceptable, but check at narrow width.
- Vertex colours must be stored linear, as `bakeParts` does (`characters.ts:122`): build them with
  `new THREE.Color(hex)` under three's colour management, never raw hex bytes.

---

## Q3. Hand items in two-hand acts (FR-011)

**Decision**

- Each hand item has a held mesh in `grip-L` and a stowed copy on the body, hidden by default:
  totem and didgeridoo slung diagonally on the back, poi and cup hung at the belt (x 0.12, y 0.02).
  `stow('hand')` hides the held mesh and shows the stowed copy. Visibility only: no reparenting,
  no mesh count change, no batch rebuild.
- `dress` stows the hand item AUTOMATICALLY when `grip-L` holds any other visible object (a scene
  prop: cups, pot, sticks, poi, frisbees, wand). This covers most scene props with no scene change.
- `clap()` sets the same flag itself (`characters.ts:479-486`), as does `reach('L')`.
- For two-hand acts without a held prop (lifts, juggling with world balls, drumming on ground
  drums, the dragon poles), scenes call `c.stow('hand')`. Each `SCENE.md` lists these acts (FR-020).
- Body props work the same way: the "before" travel backpack (`ambiances.ts:378-380`) and the
  living festival backpack call `stow('back')`; the spin jam waist hoop and parade belly drum call
  `stow('waist')`. A stowed back item: wings fold (scale x 0.35) behind the pack, the unicorn
  backpack hides (the travel pack replaces it). A stowed flamingo ring hides.

**Rationale**

- The spec asks for "set aside (planted, hung or tucked)" and that the act still reads. Tucking on
  the body is pure in time and follows every pose; planting on the ground would need world spots
  per scene.
- The automatic rule needs no scene to know about outfits for the common case.

**Alternatives considered**

- Plant the totem in the ground next to the act: nicer, but each scene must give a spot, and the
  totem must come back to the hand at the right time. Possible later for camp only.
- Hide the item during the act: simplest, but the spec says "set aside", not "vanish".

**Risks**

- Acts that use both hands without a prop and without a `stow` call show the item in a clapping or
  lifting hand. Mitigation: a unit test per scene that steps the timeline and fails when `armL` is
  above shoulder height (or both arms reach) while the held item is visible.

---

## Q4. Item motions (FR-010) and the "after" glow

**Decision.** `dress(time)` poses the moving pieces from scene time, a per-person phase
(`fnv1a('person:<id>:wear')`) and the pose just set:

| Item | Motion in `dress` |
|---|---|
| Elf hat | Tip pivot `rotation.z = 0.25·sin(3.1·t + φ) − 0.8·head.rotation.z` (lags behind the head tilt of `bounce`, `characters.ts:453`); bell is in the tip mesh |
| Antennae | `scale.y = 1 + 0.1·sin(9·t + φ)`, `rotation.z = 0.08·sin(4.5·t + φ)` |
| Wings | `scale.x = 0.75 + 0.25·cos(6·t + φ)`: seen from the front a flap reads as wings narrowing; one mesh for both wings. Faster (10) while the root is off the ground |
| Poi | Idle: pendulum `rotation.x = 0.35·sin(2.4·t + φ)`. With `cue('solo')`: full turn `rotation.x = 10·t` |
| Chai cup | Held mesh kept upright in the body frame (inverse of the arm rotation). With `cue('sip')`: a bump every 6 s raises `armL` to the mouth for 1.2 s and tilts the head back a little |
| Didgeridoo | Carried upright like the totem. With `cue('drone')`: the held mesh hides, the "played" mesh on the body shows (mouth to ground in front, 0.9 long), cheeks puff (`head.scale.x` 1.03 at 2 Hz) |
| Totem | Upright in the body frame (follows lean, lie and yaw, not the arm swing); small sway `0.05·sin(1.7·t + φ)` |
| Flamingo | Head bob `0.06·sin(2·t + φ)` baked as a tiny `rotation.x` of the whole ring |
| LED ears, bracelets | No motion; glow only |

- Cues are set by the scenes where the spec puts them: spin jam and dance circle solos
  (`cue('solo')`), camp sips and the "before" chat (`cue('sip')`), camp drum circle
  (`cue('drone')`). Without a cue, items only do their idle motion, so scenes that ignore cues stay
  correct.
- Glow: LED ears' LED mesh, the poi ball and the bracelets use an unlit vertex-colour material when
  `glow` is true ("after" ambiance), and lit toon otherwise. The poi ball is always unlit. A
  change of ambiance already rebuilds the stage (`living-stage.ts:260-264`), so no material swaps
  per frame. Optional soft halo in "after": one small `flat(colour, 0.35)` additive ball per glowing
  piece (`props.ts:27-33`); it goes through the transparent instancing, one draw per (geometry,
  material) per stage.
- Reduced motion: the engine already freezes every stage (`scene-engine.ts:249-250`, `:372`), so
  item motions, being functions of time, freeze too. For the picker preview, `dress(time, { still:
  true })` sets every amplitude to 0 (tip straight, wings open, poi hanging): the neutral pose of
  the spec edge case.

**Rationale**

- Sine motions in scene time are how the engine animates (`bounce`, `wave`, `characters.ts:446-477`)
  and keep FR-014 of 006 (same time, same pose).
- Wing flap as x scale needs one mesh instead of two mirrored pivots.
- Unlit parts are already drawn by the stage batch with the per-instance unlit mark
  (`batching.ts:83-85`, `:299-305`): glowing costs no draw.

**Alternatives considered**

- Physics-like lag (spring) for the elf-hat tip: needs state between frames, against the 006 rule.
- Emissive toon material for glow: `plainToon` rejects any emissive (`batching.ts:71`), so each
  glowing part would get its own draw.
- Per-frame ambiance check in `dress`: not needed, the ambiance is fixed for a built stage.

**Risks**

- `cue('sip')` changes `armL` after the scene pose. Only scenes that set the cue get it, so a
  scene's choreography is never overridden without asking.
- Upright hand items when the arm goes up (cheer, `armsUp`) rise above the head: see the bar-band
  risk below.

---

## Q5. Impact on batching: 16 stages of up to 12 characters

**Decision**

- Keep the 006 drawers. With multi-draw, items add NO draw call (they join the stage batch); halos
  add at most 2 transparent draws on an "after" stage.
- Budget per character today: 10 opaque slots (torso, head, hair, face ink, 2 sleeves, 2 hands,
  2 legs) + 2 transparent (blush, shadow) + the accessory (0 to 7). Worst case with every place
  filled: head 2, face 1, hand 3 (held, stowed; poi ball), back 1, waist 1, wrists 2 = 10 more
  slots, so about 20 opaque slots per character. Merging today's crown (7 → 1) and hat (3 → 1)
  pays back part of it.
- Worst page (SC-004): 16 stages × 12 characters × 10 new slots = 1,920 extra slot syncs and about
  the same number of extra `updateMatrixWorld` nodes per synced frame. At about 0.5 µs each that is
  around 2 ms per frame on the stages that sync; ambient stages sync at 12 fps on the shared beat
  and copy their last beat in between (006 research R8). Measure against 006 before going further.
- Hidden stowed copies cost only the `shown()` walk (`batching.ts:33-40`); they never re-upload.
- Fallback without multi-draw: add a `'rim-vc'` kind to `createCharacterInstances`
  (`batching.ts:131-150`): an `InstancedMesh` with a white `vertexColors` toon (the same
  `whiteToon` helper, `batching.ts:117-127`) times the per-instance colour. Then each item geometry
  costs one draw per stage, not one per wearer. Without it, 12 wearers × ~8 vertex-coloured meshes
  would add about 100 draws per stage in Firefox.
- GPU: each item geometry is added once per stage batch (`batching.ts:420-437`); a dozen geometries
  of a few hundred vertices each. Negligible.

**Rationale**

- R7 of 006 cut 35 → 9 draws per scene (`specs/006-living-scenes/research.md:95-102`); items must
  not undo it, and the batch's cost model is per slot on the CPU, not per draw.

**Alternatives considered**

- Bake each character (body + rigid items) into one geometry per person: fewest slots, but one
  unique geometry per person (no sharing in the fallback, more vertex memory) and the head, arms and
  legs move, so only body + back + waist could be baked. Keep as the next lever if SC-004 fails.
- Unmerged primitive meshes: free in fallback draws, costly in slots (Q2).

**Risks**

- SC-004 (+10 % at most) is a page-wide measurement; with every place filled on every person, the
  slot count nearly doubles. Mitigations in order: merge crown and hat (already planned), skip the
  stowed copy for items whose stow is "hide", bake body-attached rigid items with the torso.

---

## Q6. The seeded accessory becomes the surprise look (FR-012)

**Decision**

- `surpriseLook(personId): Outfit` in `src/domain/outfit.ts` (pure, no three), one seeded stream
  per place so adding an item to one list never reshuffles another place:
  `mulberry32(fnv1a('person:<id>:wear:<place>'))`.
- Head keeps continuity: the head draw first reuses today's stream `person:<id>:accessory`
  (`characters.ts:369`). If today's pick is bandana, crown or hat, the person keeps bandana, flower
  crown or top hat. If it was "none" (two in five), a second stream picks from the 8 head items with
  one chance in three of staying bare-headed.
- Other places: face 20 %, hand 20 %, back 15 %, waist 5 %, wrists 25 % chance of an item, then an
  even pick in that place's list. Shirt: "Ma couleur" always (so the scenes look as in 006).
- The surprise look is used whenever the person has no saved outfit; it is never written to data
  (FR-015, SC-007).
- The colour stream `person:<id>:looks` keeps drawing skin, hair and pants first
  (`characters.ts:304-306`), then the bandana colour, so skin, hair and pants do not change.
- Hand items in the surprise look: allowed, but the picker's "Au hasard" and the surprise draw use
  the same per-place lists, so the plan can lower hand odds if captures look busy.

**Rationale**

- `fnv1a` + `mulberry32` are the app's seeded, cross-platform randomness (`src/domain/seed.ts:1-26`):
  same look on every device and reload, as FR-012 asks.
- Reusing the old stream keeps today's hats, crowns and bandanas on the same people ("nobody loses
  a look", spec clarification).
- Low odds for big items (wings, ring) keep scenes readable with 12 people.

**Alternatives considered**

- One stream for the whole outfit: a new item in any list would change everyone's look.
- Everyone gets every place filled: scenes become noisy and the slot budget is used up for people
  who never chose anything.

**Risks**

- Today's `fringe` accessory is not in any list (`characters.ts:270-278`) and no scene uses it: drop
  it.
- Tests that compare looks by person (`tests/unit/scene-characters.test.ts:36-50`) must move to the
  new looks reader.

---

## Cross-cutting risk: items over the festival bar band (FR-009, SC-005)

- Scene tests check only the head sphere (`HEAD_TOP = 0.33` world). A head item adds up to 0.15
  local (0.23 world) above that, and an upright totem in a raised hand much more.
- Decision: (1) design head items with their top at most 0.36 local above the head centre (below
  today's top hat at 0.43); (2) in `dress`, when the world top of the head item or of the upright
  hand item is above `bounds.ceiling(z)`, squash the item in y (the elf-hat tip flops sideways, the
  totem slides down through the hand). That needs the stage bounds in `dress`;
  (3) the scene tests switch from `HEAD_TOP` to the world bounding box of all character meshes.
- Measure first: re-run the scene unit tests with `HEAD_TOP` raised to 0.56 to see how many acts
  have less headroom than the tallest item (not run here: the task forbids editing tests).
