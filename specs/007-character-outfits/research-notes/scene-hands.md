# Research notes: scene hands (007, FR-009, FR-010, FR-011, FR-020)

Topic: how the seven scenes use hands, bodies and backs, and one engine rule so outfit items
(hand: totem, poi, chai cup, didgeridoo; back: wings, unicorn backpack; waist: flamingo ring) follow
every act. Paths are relative to `src/features/scenes/` unless they start with `specs/`.

## What the engine gives today (facts the rule builds on)

- Every frame the stage calls `rest()` on every character, then `stage.update()`, then
  `live.updateMatrixWorld()` and the batch sync (`engine/living-stage.ts:302-311`). Nothing carries
  over between frames (FR-014, `engine/scenario.ts:1-5`).
- A character has two hand groups, `grip-L` and `grip-R`, at the palm (`engine/characters.ts:376-382`).
  `hold(object, side)` parents a prop to a grip (`engine/characters.ts:534-537`). Props point along -y
  from the palm (`engine/hand-props.ts:1-4`).
- `rest()` resets root height, pitch, roll, body, head, arms, legs and shadow, but not the visibility
  of held props (`engine/characters.ts:396-414`). Scenes hide and show their own props every frame
  (`scenarios/camp/index.ts:150-160`, `scenarios/spin-jam/gear.ts:98-110`, `scenarios/games/props.ts:153-175`).
- `lieDown()` is root pitch -π/2, face to the sky (`engine/characters.ts:505-510`). The shared sleep
  pile and the backpack topple use the same root pitch (`engine/ambiances.ts:253-262`, `:288-309`).
- The batcher draws a character mesh only if it and all its ancestors are visible
  (`engine/batching.ts:34-41`), and it collects every mesh under a node named `character`
  (`engine/batching.ts:49-60`). So an item copy that is simply hidden costs no draw.
- A shared backpack prop already exists and is put on the body at z -0.12 or -0.13 by the "before"
  ambiance and by Le festival vivant's first arrival (`engine/hand-props.ts:41-42`,
  `engine/ambiances.ts:374-386`, `scenarios/living-festival/index.ts:86-90`).
- The water hides what is under it through the still picture's depth (`engine/still-picture.ts:1-3`);
  La baignade hides legs by hand only for pitched falls (`scenarios/swim/body.ts:19-22`).

## Q1. Which acts need hands, lie, swim, lift or fall? (inventory)

Legend: **2H** both hands used, **1H** one hand, **G** a scene prop in a grip (the engine can see it),
**W** a prop placed at `handWorld()` in world space (the engine cannot see it), **L** lying, **S** swim,
**U** lift, **F** fall.

### Le cercle (dance-circle)
- Hand-holding ring, ring arm wave, high five on the drop: **W 2H / 1H**, as `Actor.hands` aim targets
  (`scenarios/dance-circle/acts.ts:214`, `:219-260`, `:326-336`; aimed in `scenarios/dance-circle/index.ts:118`).
- Conga: hands on the shoulders in front, **2H** (`scenarios/dance-circle/acts.ts:340-356`); the leader
  waves both arms (`scenarios/dance-circle/pose.ts:225-226`).
- Clap and seated clap: **2H** (`scenarios/dance-circle/pose.ts:183-203`).
- Solo spin with arms out and leap (`pose.ts:59-79`), ta-da, cheer, drop jump: free hands.
- Missed copy leap, on the bum legs up: **F** (`pose.ts:248-262`).
- SCENE.md says "Nothing in the hands" (`scenarios/dance-circle/SCENE.md:102-104`) and lists the idea
  "One dancer carries a totem so the others can find the group" (`SCENE.md:120`).

### Le spin jam (spin-jam)
- Cascade juggling, ball chase, club passing, club ring: **W 2H**, flyers resolved at `handWorld`
  (`scenarios/spin-jam/act-kit.ts:83-187`, `scenarios/spin-jam/gear.ts:129`); actors flagged `holds`
  (`act-kit.ts:45-55`, `group-acts.ts:68`).
- Poi spin and hula hoop: **G 2H** (`gear.ts:52-53`, `:98-110`).
- Acro bird (base lies, flyer on its feet), pyramid, collapse pile: **U L F**, actors flagged `struct`
  (`group-acts.ts:120-127`, `big-acts.ts:145`).
- Hoop chain: hand-holding line, **W 2H** (`index.ts:114-115`).
- Bonk and dazed sit, cartwheel, wriggle: **F**.

### Le camp (camp)
- Chai pour, clink, sip, cheers; stick to poke the fire; headtorch: **G 1H/2H**, declared by `held`
  (`scenarios/camp/state.ts:11`, `:89`, `:105`; `index.ts:78-90`, `:150-160`).
- Drum circle on decor drums (`decor.ts:145-149`): **2H** slams (`pose.ts:198-217`); no prop in hand.
- Hugs (`pose.ts:125-128`, click hug, self hug), clap (`pose.ts:238-241`): **2H**.
- Hammock lie and sleep, flung off the hammock, fall out on a click, topple in the group hug,
  jump back from the sparks: **L F** (`state.ts:30-31`, `:51`, `:70`, `:78`).

### La récré (games)
- Bubble wand: **G 1H** (`scenarios/games/props.ts:89`, `:174`).
- Ribbon: **W 1H** at the right hand (`props.ts:174-175`, `:200-203`).
- Frisbee throws and catches: **W 1H** (`props.ts:153-160`, ends resolved at `:138-142`).
- Limbo pole held by two: **W 2H** (`props.ts:162-171`); limbo lean far back, fall flat: **F**.
- Rock-paper-scissors: fists pump, loser flops on its back: **1H F**.
- Tag, mushrooms, soleil: free hands; the caller's hands over its eyes: **2H**.
- SCENE.md: "No top hats: in a crowd they hide the heads behind" (`games/SCENE.md`, "What the
  characters hold"): a precedent that tall items hide faces in crowds.

### Le festival vivant (living-festival)
- Cups at the stall, in the ola and the photo: **G 1H** (`scenarios/living-festival/index.ts:76`,
  `acts-group.ts:274`, `:299`).
- Drums at the knees in the drum circle, two-hand beats: **2H** (`index.ts:77-84`, `acts-group.ts:132-150`).
- Juggling three balls: **W 2H** (`acts-small.ts:39-43`, `:94`, `:118`).
- Club passing and the bonk: **W 1H** at the camera-side hand (`index.ts:290-321`).
- Acro lift with spotter: **U**. Ronde with arms out, twirl holding hands on a click: **1H/2H**.
- Hug at the stall, high five: **2H**. Nap lying by the fire, landing on the bottom, dive in the photo: **L F**.
- Backpack worn by the first arrival, then dropped (`index.ts:86-92`).

### La parade (parade)
- One-person band: drum on the belly, a cymbal in each grip: **G 2H** (`scenarios/parade/index.ts:55`,
  `:100-101`; beat arms `band-pose.ts:14-20`).
- Baton twirl, throw, catch: **W 1H** at the thrower's right hand (`band-pose.ts:180`).
- Dragon: each carrier holds one pole in `poleSide(i)`, the other hand is free
  (`dragon-pose.ts:45`, `:93-96`, `:174`). Trip on a click: **F** (lean, no fall to the ground).

### La baignade (swim)
- Acts (`scenarios/swim/pose.ts:8-12`): swim, tread, wade, float (**L** on the back), splash fight
  (`throw`, `flinch`), shoulder ride (`carry`, `ride`, **U**), fan lift (**U**), ladder `climb` (**2H**),
  `push`, jumps (`tuck`, `spin`, `starjump`, `superman`, `pencil` nose pinched), falls (`windmill`,
  `fall`, `slip`, `fallback`, `flop`), `dive`, `shower`.
- Judge card: **G 1H** (`scenarios/swim/index.ts:39`, shown in `body.ts:23`).
- Pose flags `wet`, `air` and `lie` are already on every Pose (`pose.ts:33-53`).

### Shared before / after (engine/ambiances.ts)
- Before: walk in with a camping backpack on the body, drop it, crouch and hammer (**1H**), wave,
  sit and chat, strike camp, pick up, walk off (`ambiances.ts:215-245`, `:264-273`).
- Click before: topple onto the backpack, legs kicking (**F**, root pitch -1.25) (`:288-309`).
- After: sleep pile, everyone lying face up (**L**), some with an arm over the head; click: sit up and
  yawn with both arms up (`:247-250`, `:311-317`, `:459-472`).

## Q2. One engine rule to set a hand item aside and take it back (FR-011)

**Decision.** The engine owns the outfit items and decides, every frame, after the scene's update,
where each item is. Scenes only say which hands are busy. One pass, `dress(character)`, runs in
`LivingStage.pose()` right after `stage.update()` and the farewells, before the batch sync
(`engine/living-stage.ts:303-311`). Per frame:

1. `rest()` clears the busy flags (both hands free, no item moment).
2. The scene poses the character as today and, where needed, calls
   `c.busyHands(side: Side | 'both' = 'both')`.
3. The engine also marks a hand busy **by itself** when its grip holds a visible scene prop (any child
   of `grip-L` / `grip-R` that is not an outfit item). Le camp's cups, pot and stick, the spin jam's
   poi and hoop, the games wand, the parade cymbals, the swim judge card and the festival cups need no
   scene change.
4. Placement of the hand item, in this order:
   - home hand R free: the item is in the right hand;
   - R busy, L free: the item is in the left hand;
   - both busy: the item goes to its **socket** on the body (set aside).
5. Sockets, all children of `body`, so they follow every pose and never float (FR-009):
   - totem and didgeridoo (long): slung across the back, shoulder to opposite hip, topper peeking
     above the shoulder but below the head top;
   - chai cup and poi (short): clipped at the hip.
6. Long items also go to the socket when the body is **not upright** (the body's world up vector has
   y < 0.5: lying, toppled, limbo lean, pitched falls). A cup stays in the hand during a fall: a
   cartoon keeps its tea up.
7. When the back lies face up (the body's back vector points down, y < -0.6: sleep pile, hammock,
   float, topple, `lieDown`), everything on the back socket is hidden: it is under the body.

Each item has two or three mesh copies made once with the character (in the hand, in the socket, and
for the totem a planted copy); the pass only sets `visible`. No re-parenting, no matrix maths, no
allocation per frame, and a hidden copy costs no draw (`engine/batching.ts:34-41`).

Optional opt-in for still acts: `c.busyHands('both', { plant: true })` puts the totem upright on the
ground beside the character (in root space, y = -root.position.y / scale). For seated circles only
(Le camp's drum circle and cushions, the "before" chat, the festival drum circle), where the
character does not move, so the "planted" pole reads as planted.

**Rationale.**
- The stage already resets every character each frame and poses everything as a pure function of
  time (`engine/scenario.ts:1-5`, `engine/living-stage.ts:303`), so a per-frame flag reset by
  `rest()` keeps FR-014 for free: same inputs, same picture.
- Every scene already hides and shows its grip props per frame, so the engine can read "this hand is
  used" from the graph without asking the scene (`camp/index.ts:156-159`, `spin-jam/gear.ts:98-110`,
  `games/props.ts:174`, `swim/body.ts:23`, `living-festival/index.ts:204`).
- Only props placed in world space at `handWorld()` and pure arm poses (holding hands, clapping,
  hugging, lifting) are invisible to the engine; those are the only places a scene must speak.
- Fixed hand preference (R, then L, then socket) means an item never jumps between hands unless the
  act itself changes which hand is busy.

**Alternatives considered.**
- *Every scene positions the item itself:* seven scenes times four hand items; FR-011 asks for one
  engine rule. Rejected.
- *Infer busy hands from arm angles:* clap, hug and hand-holding share angles with waves and cheers;
  it guesses wrong. Rejected.
- *Hide the item whenever hands are busy:* simplest, but FR-011 says "planted, hung or tucked" and
  "comes back after"; a vanishing totem reads as a bug. Kept only for the face-up back case (rule 7),
  where the item is truly under the body.
- *Smooth hand-to-socket blend with a 0..1 amount:* needs a world-matrix lerp per item per frame and a
  timing value from each scene. Kept as a later refinement: `busyHands(side, k)` can be added without
  breaking callers.
- *Re-parent one mesh between grip and socket:* changes the graph the batcher collected once; copies
  with `visible` are safer.

**Risks.**
- The item snaps from hand to socket at the first busy frame. Most busy phases start with a walk, a
  hop or a turn that hides it; check captures at the act boundaries listed in each SCENE.md
  "Best moments".
- A scene that leaves a grip prop visible by mistake (an always-shown prop) stows the item for the
  whole act. Parade cymbals are shown for the whole band act on purpose (`parade/index.ts:55`):
  correct there.
- The pass must also run on leaver copies and farewell stages (`this.made` includes leavers,
  `living-stage.ts:451-460`).
- Up to 3 copies per item add batched instances; hidden ones cost a zero matrix only. Measure against
  SC-004 (+10 %).

## Q3. How each scene declares busy hands (smallest change per scene)

| Scene | Seen by the engine (no change) | One-line declaration to add |
|---|---|---|
| Le cercle | nothing held | `index.ts:118`: for each `now[i].hands` entry call `c.busyHands(h.side)` (ring, arm wave, high five, conga shoulders). `pose.ts` `clap` and `seat` with `clap`: `c.busyHands()`. |
| Le spin jam | poi, hoop (`gear.ts:52-53`, `:110`) | `index.ts:107-110` after `poseActor`: `if (actor.holds \|\| actor.struct) c.busyHands()`; in `gear.ts:129` (`resolve` of a hand end) `characters[end.i].busyHands(end.side)`; chain members: busy both while `f.hoop` is set. |
| Le camp | cups, pot, sticks, torch (`index.ts:78-90`) | `pose.ts` `firePose` drum cases (`:198-217`), `hug`, `hugged`, `selfHug`, `laughClap`: `c.busyHands()`. Lying cases are covered by rule 6-7. |
| La récré | bubble wand (`props.ts:89`) | `props.ts` `resolve()` (`:138-142`): when `'i' in e`, `P.characters[e.i].busyHands(e.side)` (frisbee and limbo pole); `drawRibbon` (`:200`): `busyHands('R')`. |
| Le festival vivant | cups (`index.ts:76`) | drum act (`acts-group.ts:146`): `c.busyHands()` next to `fx.drum(c)`; juggling (`acts-small.ts:39-43`): `c.busyHands()`; club pass (`index.ts:300-301`, `:308`, `:320`): `busyHands(camSide(...))`; acro lift and twirl: busy both. |
| La parade | cymbals (`index.ts:55`, `:100-101`) | baton (`band-pose.ts:180`): thrower `busyHands('R')` (item moves to L); dragon (`dragon-pose.ts:93`): `c.busyHands(poleSide(i))` (item moves to the free hand when R holds the pole). |
| La baignade | judge card (`index.ts:39`) | `body.ts:applyPose` (`:14-27`): `if (p.wet \|\| p.air \|\| BUSY_ACTS.has(p.act)) c.busyHands()`, with `BUSY_ACTS` = climb, push, carry, ride, fan, throw, flinch, windmill, fall, slip, fallback, flop, dive, shower. |
| Before / after | — | `ambiances.ts:270` hammer: `busyHands(side)`; topple and sleep are covered by rules 6-7. |

**Rationale.** Each line hooks a place where the scene already knows the hand is used: an aim target,
an actor flag, a prop end, a pose flag. No act data changes.

**Alternatives.** A per-scene list of busy pose kinds read by the engine (a table in each scenario):
more code and a second source of truth next to the poses. Rejected.

**Risks.** Over-marking (a frisbee in flight marks both thrower and catcher busy) only means the item
sits in the other hand or the socket a bit longer; harmless. Under-marking shows a totem through a
hug or a hand-holding ring: the e2e captures must look at ring, conga, hug and lift moments.

## Q4. Back items (wings, unicorn backpack) in lifts, the sleep pile, swimming, and scene packs

**Decision.**
- Back items are children of `body` at the back (z about -0.13), so they follow turns, leans and lifts.
- Rule 7 above: face up (sleep pile, hammock, float, topple, acro base, `lieDown`), the unicorn
  backpack is hidden and the wings show a folded flat copy (tips peeking out at the sides), never
  standing up through the ground or through the sleeper below.
- Face down or on the side (acro flyer "bird", superman jump, belly flop, festival nap on its side):
  back items stay shown. Wings open wide when the root is in the air (root y above its ground, e.g.
  the flyer, a jump): a fun "bird" pose in the spin jam's acro act for free.
- In the water, nothing special: the water's depth hides what is under the surface
  (`engine/still-picture.ts:1-3`); the upper wings stick out behind a chest-deep swimmer. Wings
  flap small when the root is below 0 (wet wings).
- A scene's own camping backpack wins over the outfit back item: when a visible mesh tagged as a back
  prop is on the body (`handProp('backpack')` gets `userData.slot = 'back'`, one line in
  `engine/hand-props.ts:48-52`; Le festival vivant's `backpack-worn` at `index.ts:86-90` uses the same
  helper), the outfit back item is hidden. Zero change in `ambiances.ts` and the festival scene.

**Rationale.** The ambiance pack sits exactly where the outfit back item goes (`ambiances.ts:379`,
`living-festival/index.ts:88`): two packs or a pack through the wings would clash. The face-up test
covers every lying pose without each scene listing them (`ambiances.ts:260`, `characters.ts:506`,
`camp` hammock, `swim/body.ts:25`).

**Alternatives.**
- *The unicorn backpack replaces the camping pack* (the friend camps with its unicorn): charming, but
  the dropped pack on the ground is a separate world mesh with its own colour
  (`ambiances.ts:381-385`); needs a per-person pack colour and shape in two scenes. Worth an owner
  call later.
- *Back items hidden in every lift:* loses the flying flyer, which is the best moment for wings.

**Risks.** Wings are the widest item: in the pyramid and the sleep pile they can cover a neighbour's
face (`spin-jam/SCENE.md` already calls the collapse pile "a jumble"). Keep folded wings small and
check the eight-person pyramid and pile captures. A wing tip on the pyramid top must stay under the
bars (see Q6).

## Q5. The flamingo ring (waist)

**Decision.** The ring is placed at the waist but kept **level in the world**: it follows the body's
position and yaw, and cancels pitch and roll. On a stage with water (`Scenario.background.water`,
`engine/scenario.ts:217-218`), the ring's world y is `max(waist y, surface)`, at the character's own
x and z, so a swimmer floats in its ring, a floater on its back lies in it, and a diver's ring stays
on the surface right above its head ("only the top of its head shows",
`swim/SCENE.md` click "In the water").
- Sleep pile: the level ring lies flat around the hips, like sleeping in a pool ring.
- Lifts, jumps, cannonball: the ring goes with the body; cannonball with a flamingo is free fun.
- The ring is never a hand item, so it never needs setting aside.

**Rationale.** A ring fixed to the body would stand on edge through the ground when lying
(`lieDown` pitch -π/2, `characters.ts:506`) and sink with the body in the water, which breaks
FR-009 and the owner's "the flamingo ring is worn even in the water" (spec US2). The engine already
knows the stage has water.

**Alternatives.** Swim-scene-only code to float the ring: one more place to keep in sync, and the
sleep pile would still need the level rule. Rejected.

**Risks.** The surface clamp lets the ring sit up to a dive's depth above the body; FR-009 says
"never float detached". Cap the clamp: if the waist is more than about 0.5 world units under the
surface, the ring goes down with the body (hidden by the water). In the sleep pile, rings of
neighbours overlap; small cost at real size.

## Q6. Keep long items under the festival bars (FR-009, SC-005)

**Decision.** After the world matrices are updated, the pass checks the tip of a hand-held totem or
didgeridoo against `bounds.ceiling(z)` (`engine/scenario.ts:64-65`). If the tip is too high, the item
tilts outwards around the grip (up to about 70°); if that is not enough, it goes to the socket. The
back socket topper is placed below the head top, so it is never higher than a hat.

**Rationale.** Many acts raise both arms (cheer, ta-da, drop jump, wave, conga leader, yawn); scenes
already lower back-row jumps so hats stay under the bars (`dance-circle/SCENE.md` staging notes,
`dance-circle/pose.ts:169-172`). A tall totem would break that rule in every scene.

**Alternatives.** Shorter totem everywhere: reads less as a totem at 44 px. Scale it down only when
needed: shrinking items look odd. Rejected.

**Risks.** A tilted totem can cross a neighbour's face in a dense ring; check twelve on three days.

## Q7. Items that join an act for fun

**Decision.** Two engine mechanisms, so scenes stay small:

1. **Same-kind swap (automatic).** When a grip shows a scene prop of the same kind as the outfit
   hand item, the engine hides the scene's prop and shows the person's own item in that grip:
   - chai cup ↔ scene cups: Le camp's pour, clink, sip, cheers (`camp/index.ts:83-84`), Le festival
     vivant's stall, ola and photo cups (`living-festival/index.ts:76`). "My own chai."
   - glowing poi ↔ the spin jam's poi (`spin-jam/gear.ts:52-53`; name those two meshes `prop-poi`,
     one line). The poi wearer spins its own glowing poi in the lone and duo poi parts; the scene's
     trails stay.
2. **Item moments (one call where the scene has a natural slot).** `c.itemMoment(kind, time)` returns
   true when the person's item has a move for that kind; the engine then poses both arms and the item,
   and the scene skips its own arm pose. Kinds:
   - `music`, didgeridoo (FR-010 asks for it): Le camp's drum circle poses `drum`, `drumWatch`,
     `drumIdle`, `drumAll` (`camp/pose.ts:198-217`): the didgeridoo goes from the mouth to the ground
     in front, both hands on it, the body pulses on the beat. Same call in Le festival vivant's drum
     circle (`acts-group.ts:146-150`).
   - `solo`, poi spin and totem: Le cercle's solo spin with arms out (`dance-circle/pose.ts:59-79`,
     used by the act solos and the click solo), the lone dancer at the festival's speakers. Poi spin
     round the hands; a totem is swung high (tilt rule of Q6 applies).
   - `lead`, totem: the conga leader in Le cercle (`dance-circle/pose.ts:225-226`) and Le festival
     vivant raises the totem instead of waving both arms: the SCENE.md idea "One dancer carries a
     totem so the others can find the group" (`dance-circle/SCENE.md:120`).
   - `quiet`, chai: the "before" chat (`ambiances.ts:235`, `:272`), Le camp's `chat`, `sitRelax`
     (`camp/state.ts:66`, `:72`), the swim queue standing on the jetty: a slow sip every few seconds,
     phase from the person seed.
   - The flamingo ring in La baignade and wings in lifts and jumps need no call (Q4, Q5).

**Rationale.** FR-010 names exactly these moments (poi in solos, chai in quiet moments, didgeridoo in
Le camp's drum circle). A moment call is one line at a pose the scene already has; the item-specific
arm pose lives with the item in the engine, so the next item does not touch seven scenes.

**Alternatives.** Scene-specific item poses in each scene's `pose.ts`: duplicates the didgeridoo and
chai poses across scenes. Casting chai wearers as Le festival vivant's "late one sipping": changes
who does the act, which breaks the person-seeded casting; skipped.

**Risks.** Two cups in one friend's hands when the scene cup is in L and the own chai in R if the swap
misses (prop not named `prop-cup`): `handProp('cup')` already names it `prop-cup`
(`engine/hand-props.ts:50`). Camp's pot is not a cup: no swap there. Glowing poi must keep the
spin jam's yellow poi colour rule (no magenta, `spin-jam/SCENE.md` "Dropped").

## Q8. FR-020: what each SCENE.md says about hand items

**Decision.** Add a short "Outfit items" paragraph under "What the characters hold or play with" in
each SCENE.md, from Q3 and Q7: which acts set a hand item aside, where it goes, which act it joins.
Le cercle's line "Nothing in the hands" (`dance-circle/SCENE.md:104`) becomes "Nothing of the scene's
own; outfit items go to the other hand or the back in the ring, the conga and claps".

**Risks.** The book page `specs/006-living-scenes/scenes.md` holds the shared rules; the engine rule
of Q2 belongs there once, not seven times.

## Q9. Tests the rule needs (for the plan)

- Unit, engine: busy flags reset by `rest()`; grip-prop detection; R → L → socket order; long item
  stowed when not upright; back items hidden face up; level ring; tip under `ceiling(z)`.
- Unit, per scene (existing harnesses, e.g. `tests/unit/scenes/spin-jam-harness.ts`): at the "best
  moments" of each SCENE.md, a character with a totem never has a visible outfit item in a busy hand,
  and every outfit mesh stays inside the stage and under the bars (the scenes' tests already check
  bounds for bodies).
- Captures: ring, conga, hug, lift, pyramid, sleep pile, swim float and dive, camp drum circle.

## Summary of the engine API proposed

```ts
// Character (engine/scenario.ts)
busyHands(side?: Side | 'both', options?: { plant?: boolean }): this   // reset by rest()
itemMoment(kind: 'music' | 'solo' | 'lead' | 'quiet', time: number): boolean
// LivingStage.pose(): dress(character, bounds, water) after stage.update(), before syncInstances()
```
