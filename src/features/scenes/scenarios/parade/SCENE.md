# La parade (the dragon)

Status: ported to the app (T117), shown on the calendar since T118 · Written 2026-12-10 · Updated 2026-12-12 · Part of the [scene book](../../../../../specs/006-living-scenes/scenes.md),
which holds the rules shared by every scene.

## The idea

The main alley of the festival village. Friends carry a long fabric dragon, one pole each: the length of the dragon shows how many friends come.

## When the app picks this scene

Automatique picks it first: "parade", "carnaval", "fanfare" or "arts de rue" in the festival name or notes (FR-028, `src/domain/scene-pick.ts`). The creator of the festival can always choose another scene (FR-027).

## Still decor

Drawn once, never moves, the same whoever comes. A sky on fire with sun rays.

- **Sky (014):** a red-orange sky on fire, its own sky token `SCENE_SKIES.parade`: deep red top `#4A0F18`, flame `#E25A3A`, amber `#FFB347` on the horizon, hills `#6A1A30` (the hill row now mixes this tone with the olive), an ochre ground `#D9925A`. Retro sun (`#FFE066` halo) at the right, clear of the right lantern arch (x 0.78, lift 0.155 (014 T3, approved by the owner 2026-12-14)); no village tent stands in front of it (`sunGap`), so it sets behind the stall roofs only. The dragon walks the whole alley and passes in front of it.
- Low hills on the horizon.
- A village of tents behind the stalls, over the whole width: domes, ridge tents and tipis. The stalls hide most of it; tipi poles and tent tops peek over the awnings.
- Flag lines on little poles strung between the tents, mostly hidden behind the awnings.
- A full row of market stalls along the back of the alley: wooden counter, striped awning with a valance, fruit and jars on the counter.
- Lantern posts, barrels and crates in the gaps between the stalls.
- A ginger cat sitting on the awning of one stall, a little right of the middle, looking down at the alley.
- A low kerb along the back of the alley, and the paved alley itself, a warm sand band, clear across the whole width.
- Flower beds along the back kerb, one about every two steps of the alley: pink, blue, violet, white and yellow flowers, just in front of the stalls.
- A lantern arch at each side edge: two posts, a round top, paper lanterns hanging across it.
- At both side edges: a lantern post, a potted plant, a bush, a barrel, a crate, a rock and tufts of grass.
- At both side edges, three big clumps of bright flowers: a tall one by the arch, one by the pot, a low one at the front corner. They stand outside the place where the characters walk.
- Along the front edge, a row of low flower tufts (pink, blue, violet, white, yellow daisies, balls and tulips), short enough that they never hide the feet of the front row.
- A faint row of cobbles along the front of the alley.

## Moving parts

Three. Frozen when nobody comes.

- Bunting over the stall roofs, its little flags swaying.
- One paper lantern swinging under the left arch.
- A white goose waddling to and fro along the back kerb.

## Animals

Built in the prototype:

- A white goose that waddles along the back kerb, rocking and bobbing, and turns round at the ends. It is one of the three moving parts.
- A ginger cat sitting on a stall awning, watching the alley. It is part of the still picture and never moves.

Ideas:

- A goose that walks behind the parade.
- The cat jumping off the awning when the dragon snacks at its stall.

## What the characters do

- **Nobody.** The empty alley, fully still. Nothing moves, not even the goose.
- **Alone.** A one-person band: a big drum on the belly and a cymbal in each hand. It marches up and down the alley (one way takes about nine seconds on a three-day festival), beating the drum. Every four seconds it crashes the cymbals, then jumps with surprise at its own noise, with a "!" over its head.
- **Two.** A loop of about eight seconds.
  - Both march along the alley side by side. One beats the drum, the other twirls a baton.
  - The twirler winds up and throws the baton high.
  - It misses the catch. The baton lands on the drummer's head ("!"), and the drummer squashes down.
  - The baton falls to the ground. The drummer turns to the thrower with a "?". The thrower looks away and whistles (a little note floats up).
  - The drummer bends, picks the baton up and tosses it back. They march on and it starts again.
- **Three to five.** Each person carries one pole of a long fabric dragon held above the heads. The dragon's head sits on the first pole, its tail on the last, and fabric links join the pole tops. The dragon walks along a long flat loop over the whole alley and turns round at the ends. A wave runs along it: the poles rise and dip one after the other, and the carriers bob in step.
- **Three to five, the snack.** Twice a lap (once on a one-day festival), on the back side of the loop, the dragon slows down and stops in front of a market stall. The head carrier leans in and the dragon's head dives down into the stall. It comes back up with a yellow fruit in its mouth and munches it, bite by bite, under a little heart. The other carriers turn their heads to watch. After about three seconds the dragon walks on.
- **Six and more.** The dragon walks a wide flat loop with its head just behind its own tail: it chases its tail while the loop drifts slowly across the alley. About every thirteen seconds the head runs: the dragon stretches out until the head catches its own tail and bites it. The tail carrier jumps high with a "!" and looks back at the head; a jolt runs down the dragon, each carrier hopping in turn, and they all stare at the tail. The head holds on and shakes, the tail flaps. Then it lets go, the tail runs off, a "?" pops up over a carrier in the middle, and the chase goes on.
- **Six and more on a one-day festival.** There is no room for a loop, so the dragon zigzags in place on two rows, head on the right, tail on the left, every head visible. Every lap it bunches up, heads turning left and right with two "?", then spreads out again.

## Click on a character

The latest click wins, and a second click never breaks the scene.

- **Alone.** The drum falls off with a little hop and rolls away towards the side with more room (a dark patch on it turns as it rolls). The character jumps with a "!", runs after it, bends, puts it back on its belly and walks back into its march. A click during the chase sends the drum rolling on from where it is.
- **Two, click on the thrower.** It throws the baton up from wherever it is (in its hand, in the air or on the ground), finally catches it, turns to the audience and bows under a heart. The drummer claps.
- **Two, click on the drummer.** A huge cymbal crash: it throws its arms up and the cymbals swell to twice their size around its head. The thrower jumps in fright and catches the baton by accident ("!"), then the same bow and applause.
- **Three and more.** That carrier trips ("!", leans forward, its pole dips). The fabric link in front of it drops to the ground, so the dragon breaks in two. The back half stops dead, then runs to catch up, and the link rises back into place. A click on the head carrier makes the whole dragon pile into it, then spread out again. A click on the tail carrier drops only its own link, and it catches up alone.
- **During a join or a leave.** With three people and more, a trip under way goes on when someone joins or leaves: the same person keeps tripping and the dragon catches up as before, also between five and six people. When the group goes from one to two, two to one, two to three or three to two, the old act's reaction ends with the change.

## Arriving and leaving

- **Arriving.** The newcomer walks in from the side nearest its place. With one or two people, the others turn to it and wave. Dragon carriers have both hands on their pole, so they only turn their heads to look. In the dragon, a new fabric link grows from the old tail to the newcomer, and the tail slides onto the new last pole.
- **Everyone else walks.** At every change, the others walk from where they stood a moment before (a click reaction under way included) to their new places.
- **Leaving, one or two people.** The one who leaves stands and waves at the friend who stays for half a second, then walks off to the nearest side, waving over its shoulder. A leaving drummer takes its drum and cymbals along, a leaving baton thrower its baton. The one who stays looks at it and waves back.
- **Leaving the dragon.** The carrier lets go of its pole with a little hop and waves at the group, then steps out to the front of the alley and walks off along the front, so it never walks through the dragon. It is gone after about two seconds (it jogs when it is far from the side). The others turn their heads to watch it go. If it was the last carrier, the old tail link shrinks away and the tail slides onto the new last carrier. If it walked in the middle or at the head, its pole is pulled up into the fabric, and the link now joins its two neighbours, who close the gap by walking.
- **The last person leaving.** The one-person band waves at the viewer, then walks off to the nearest side with its drum. About two seconds later the alley is empty and fully still again.
- **From five to six people and back** the dragon stays: it is the same dragon, it only reshapes from the long loop to the chase (or back), while the new link grows or the old pole is pulled in.
- **When the size of the group changes the act** (one to two, two to three, and back), nothing vanishes. The new props grow in. The old ones fold away: a drum, cymbals or a baton left on someone shrinks away in about a second; a dragon that is no longer carried drops to the ground, its poles shrink and the fabric folds away.

## Before and after the festival

**Ambiances** (spot list `ambianceSpots` in `layout.ts`): the tents and the pile stand in the alley, in front of the tent row. Before, the friends walk in from the nearest side with backpacks, drop them, pitch small tents in pairs, wave, then sit and chat; at the end of the 30-second loop they take the tents down and walk off by the other side, to arrive again. A click topples that friend onto its backpack, legs kicking, and it gets back up (walking, it only staggers). After, they sleep in a cuddly pile where every face stays visible (013; the shirt may hide): lying the same way like spoons, pressed together, each one a little behind and towards the heads so the faces make a staircase, an arm over the one in front; one more lies the same way with its head and shoulders on the front one's lap, its body sloping down to its feet on the ground; the others doze sitting behind them, faces nodding above the pile. Nobody floats and no feet meet feet. Floating "z" rise from the lying ones. A click makes a lying sleeper sit up (only as far as the bars allow), yawn and flop back; a sitter stretches its arms out. Shared code: `engine/ambiances.ts`, on `engine/ambiance-layout.ts` (tents and pile) and `engine/ambiance-acts.ts` (poses).

## What the characters hold or play with

- Alone and with two: a coral drum on the drummer's belly and a yellow cymbal in each hand.
- Alone, after a click: the same drum, rolling on the ground.
- With two: a yellow baton with white knobs, twirled, thrown, lying on the ground.
- Three and more: one wooden pole per person, teal fabric links between the pole tops with yellow knots at the joints, a teal dragon head with big eyes, yellow horns and whiskers on the first pole, a pointed tail with a yellow tuft after the last one.
- Three to five, during the snack: a yellow fruit in the dragon's mouth.
- Comic marks over the heads: "!", "?", a heart, a whistled note.

## Outfit items

What each friend chose to wear in the picker (feature 007) is worn in every act; the rules shared by every scene are in the engine (`engine/dress.ts`). Here:

- **Hand items.** A totem or a chai cup goes to a free hand, the left one first. When both hands are taken, it is set aside: the totem slung on the back, the cup clipped at the hip. Poi and the didgeridoo need both hands, so they are set aside as soon as one hand is taken.
- **The one-person band and the drummer** hold a cymbal in each hand, so their hand item is always set aside, also while the drummer claps for the bow. A leaving drummer keeps its cymbals, and its item stays set aside.
- **The baton thrower** keeps its right hand for the baton for the whole act, even with the baton in the air: a totem or a cup is in its left hand, poi and didgeridoo set aside.
- **Dragon carriers** hold their pole in one hand (the left one for the first, third, fifth carrier, the right one for the others): a totem or a cup is in the other, half-raised hand; poi and didgeridoo set aside. A carrier who lets go of its pole to leave takes its item back in hand.
- **The belly drum** takes the waist: a flamingo ring hides while the drum is on the belly and shows again while the drum rolls away after a click.
- Hats (the Bonnet étoile among them, its three star points swaying a little, still under reduced motion), glasses, wings, the unicorn backpack and the glow bracelets are simply worn. The unicorn's head sits on the bag's flap above the right shoulder, beside the head, so it shows from the front and rocks a little as the marcher moves (still under reduced motion). Nothing worn rises into the festival bars or out of the stage.
- No item has a moment of its own in this scene.

Busy hands: `one-person band: both hands (cymbals)`, `drummer: both hands (cymbals)`, `baton thrower: right hand (baton)`, `dragon carrier: pole hand`.

## Staging notes

- The carriers stay fully visible under the dragon; the fabric is above their heads and below the festival bars.
- The dragon has exactly one pole per person.
- The dragon's head, the thrown baton and every mark stay under the festival bars at every width. A baton caught from high in the air after a click is held under the same ceiling as the throw.
- Carriers walk one step apart (a little more in the big loop), so their heads do not overlap at three to five people.
- In the big loop the back row walks between the front ones, so the heads behind show between the heads in front.
- The snack happens on the back side of the loop, so the head dives in front of the stalls and in front of its own carriers, where it can be seen.
- The alley stays clear: everything tall stands at the back or at the side edges. The flowers in front are kept low so the feet of the front row always show.
- Checked against the brief and the test page on 2026-12-11: nobody means a fully still picture, the same moment always gives the same picture (also across joins, leaves, the last goodbye and clicks), exactly one character per person except during a goodbye, nobody off stage at one, three and seven days up to twelve people.
- Verified again on 2026-12-11 by someone who did not build it: the sixteen checks of the scene test suite pass, and about 260 frames (clicks at one, two, four and eight people, the snack, joins, leaves and the last goodbye, at one, three and seven days) show nothing in the bars band.
- Review fixes on 2026-12-11: clicks on the first, middle and last person at one, two, four, eight and thirteen people, walk-ins and goodbyes at one, two, three, six and thirteen people, all at one, three and seven days, keep everyone on stage and every mark and the baton under the bars; the empty alley is checked still at every size. After a click the duo's march pauses and its gag starts over, so it does not pick up where it would have been.

## Ideas not used yet

- A two-person pantomime horse where the back half gets out of step.
- A fanfare with a tuba that blows bubbles.
- Giant puppets on poles.
- Lanterns carried at night.
- A few drifting confetti as a moving part (the goose took that place).
- A dragon that weaves visibly towards and away from the viewer: the camera squashes depth, so the snaking shows only as the wave in pole height.
- A figure-eight knot for six and more: it read as a confused bunch, so the tail bite replaced it.
- The one-person band using the decor too (drumming on a barrel, scaring the cat).
- A click reaction that survives a change of act (a drum still rolling when a second person arrives).

## As built

- **App files** (feature 006, T117), in this folder: `index.ts` (build, leavers, overlays, update),
  `group.ts` (where everyone stands and the walk of a people change), `band.ts` and `band-pose.ts`
  (one-person band and baton duo), `dragon.ts` and `dragon-pose.ts` (the dragon's path and its
  poles, links, head and tail), `props.ts`, `decor.ts` (still picture and the three moving parts),
  `common.ts`, `state.ts`. Test: `tests/unit/scenes/parade.test.ts` (its harness in
  `parade-harness.ts`). Shown on the calendar since T118.
- **What changed from the prototype.**
  - Stage sizes are width classes: the prototype's one-day stage is a narrow stage, its seven-day
    stage a wide one.
  - People are known by person id, not by colour; a click on anyone outside the cast is ignored.
  - A change during a running change (someone joins while another still walks in) goes on from where
    everyone really was: the group before a change is worked out with its own running change.
  - A carrier leaving the dragon is gone in about two seconds on every width (the app stops drawing a
    leaver after two seconds): it jogs along the front lane when it is far from the side.
  - On the smallest phone cell (90 px), the dragon of three to five walks a small ring instead of a
    long loop, its carriers a little closer.
  - Beyond twelve people the big loop grows with the group while the stage has room, so the carriers
    keep the same distance as at twelve; on a small stage they close up evenly. On a narrow stage the
    zigzag's sway shrinks with the group, so a long zigzag never folds over itself.
  - Outfits (feature 007, T153): the baton thrower's right hand and each carrier's pole hand are
    declared busy (`busyHands` in `band-pose.ts` and `dragon-pose.ts`), the belly drum takes the waist
    slot (`props.ts`), and `HAND_ACTS` in `index.ts` is the "Busy hands" list above. On the smallest
    phone cell the duo marches nearly in place (same tempo) so wide items stay inside the stage.
    Test: `tests/unit/scenes/parade-outfits.test.ts`.

### Prototype (spike)

- **Prototype files** (spike branch `spike/scene-scenarios`): `spike/scenarios/parade.ts`, with
  helpers in `spike/scenarios/parade/` (`common.ts`, `decor.ts`, `band.ts`, `dragon.ts`, and
  `sheet.mjs` for the contact sheet). This file is the only description of the scene.
- **Dropped, and why.**
  - Confetti: the goose was more fun as the third moving part.
  - The visible front-to-back weave of the dragon: it does not read with the squashed depth.
  - A true loop for six and more on a one-day festival: not every head would show, so it zigzags in place instead.
  - The figure-eight knot for six and more: it read as a confused bunch; the tail bite reads better.
  - The sleeping cat curled on a counter: it was a few pixels of orange; the cat now sits on an awning, bigger.
- **Best moments to look at** (three days unless said):
  - Alone: 1 person, t=3.5 (crash jump); click on person 0 at 2, look at t=3 (drum rolling, chase).
  - Two: t=4.2 (throw), t=5 (bonk), t=5.5 (glare and whistle); click on the thrower at 4.2, look at t=5.5 (bow); click on the drummer at 4, look at t=4.2 (huge crash).
  - Group: 4 people, t=6 (dragon), t=12.6 (snack: fruit and heart); click on carrier 2 at 3, look at t=3.6 (break) and t=4.5 (catching up).
  - Big group: 8 people, t=6 (chase), t=11 (bite, tail carrier jumps); 12 people on seven days, t=6.5.
  - Join: 3 to 4 people at 4, look at t=4.4 and t=5. A click on carrier 2 at 3.8 and a join (4 to 5) at 4: the trip carries on at t=4.6. Five to six at 4: the same dragon reshapes, t=4.7.
  - Middle goodbye: person 2 of 5 leaves at 4, look at t=4.3 (hop and wave), t=4.9 (front lane), t=5.6.
  - Last goodbye: the last person leaves at 4, look at t=4.3 (wave), t=5 and t=5.8 (walking off); at t=6.6 the alley is still.
- **Known weak points.**
  - The tail bite at six and more is readable mostly by the jump and the "!": the head and the tail overlap in the middle of the bunch.
  - In the dragon, the one leaving is still not easy to tell apart from the carriers during its half second of waving, even with its little hop.
  - Twelve people on a one-day festival: the back row's heads show only in part.
  - A click reaction ends when the group size changes the act (one, two, three and more).
  - The baton in the air when a third person arrives disappears with the duo's props; it does not fall.
  - A click during the snack makes the back half step backwards for a moment (the head is already standing).
  - The one-person band and the duo walk in front of the decor but do not use it; only the dragon does.
- **Draw calls at 8 people:** 36 per frame (picture 1, characters and props 31, moving parts 4);
  37 during the bite; about 18,500 triangles. The still picture costs 16 calls and about 47,000
  triangles (about 24,000 of them flowers), drawn once.
- **Scores (1 to 5, verification of 2026-12-11):** characters play together 4, funny 3,
  readable at real size 3, background dense and alive 4, flowers 4, simple and in style 4, empty when nobody comes 5,
  description true to the code 4 (5 after this check).
- **Sun clearing (014 T3):** `decor.ts` scatters the village tents into a group and keeps only those outside `sunGap(b, SCENE_SKIES.parade, 0.3)` (`addOutside`). The clearing takes at most 40 % of the stage width (`SUN_GAP_MAX_SHARE`, ruling R5), so a ~90 px phone day cell keeps most of its back decor; there the disc may sit partly behind trees.

## Change log

- 2026-12-10: first version, from the brainstorm with the owner.
- 2026-12-11: rewritten to match the reviewed prototype: decor object by object, goose and sleeping cat, every group size, clicks, arriving and leaving, staging, As built.
- 2026-12-11: follow-up: flower beds at the back, sides and front; the cat moved onto an awning; the dragon snacks at the stalls (three to five) and bites its own tail (six and more, replacing the knot); the one-person band marches faster; leavers wave and walk off, from the middle of the dragon by the front lane and the last one too; clicks carry on across joins and leaves in the dragon; old props fold away when the act changes.
- 2026-12-11: verified by someone who did not build it: from five to six people and back the dragon no longer vanishes and grows again, it reshapes; a baton caught from high in the air after a click no longer touches the bars band; a carrier leaving on a seven-day festival is gone in about three seconds instead of four; the leaving carrier hops as it lets go; the drummer's click crash shows (the cymbals swell); the tents and flag lines behind the stalls are described as mostly hidden, as they are.
- 2026-12-11: ported into the app (T117): As built lists the app files and what changed from the prototype.
- 2026-12-11: before and after the festival built (T123): the shared ambiance acts, placed by this scene's spot list.
- 2026-12-11: docs pass (T133): status and "When the app picks this scene" follow the wired app (T118) and the FR-028 rule of `src/domain/scene-pick.ts`.
- 2026-12-12: outfit items (T153): hand rules for the band, the baton thrower and the dragon carriers, the belly drum hides the flamingo ring, the duo marches nearly in place on the smallest phone cell.
- 2026-12-14: sun or moon place proposed (014 T3, waiting for the owner): the place in the Sky line above; the tree line and tall back decor leave a clearing in front of the disc (`sunGap` in `engine/treeline.ts`), so it shows whatever the festival's decor seed.
- 2026-12-14: sun or moon place approved by the owner (014 T3), as proposed above.
- 2026-12-14: the sun clearing is capped at 40 % of the stage width (014 T3 review, R5), pinned by `tests/unit/scene-sun-gap.test.ts`.
- 2026-12-14: the unicorn backpack shows from the front (feature 011): its head sits on the bag's flap above the right shoulder.
- 2026-12-14: sleep pile where everyone is seen (013): head-to-toe pairs, layers under the bars, sitters at the ends or on top; checked in `ambiances.test.ts` by a camera ray check (no head or shirt more than a quarter hidden, 1 to 12 friends from two days wide, up to 6 on one day).
- 2026-12-14: cuddles in the sleep pile (013 T2): every front sleeper reaches an arm towards its head-to-toe partner, back ones on the ground most of the time (an arm over the head, a bent leg, a tilted head vary between friends); a sitter on the ground leans on the pile, head dropped, an arm resting on it; one on top sits on a pair's crossed legs and only nods.
- 2026-12-14: sleep pile redone with the owner (013, revision 2): spoons the same way instead of head-to-toe pairs, one friend on the front one's legs, sitters behind; no more layers (they floated); faces seen, shirts may hide; checked by the ray check (faces), a "nobody floats" test and the bars test up to 12.
- 2026-12-14: the Bonnet étoile (feature 015) is worn like the other hats; its three star points sway a little (still under reduced motion).
- 2026-12-14: the friend on the front one's legs no longer floats (owner, five asleep: "qqu qui vole un petit peu"): instead of lifting its whole body (legs in the air past the front one's feet), its head end is raised about its feet, which stay on the ground, so its head rests on the front one's lap; pinned by `ambiances.test.ts` ("the one on the legs rests on them", "every lying friend rests").
- 2026-12-15: sleepers close their eyes (owner): in the sleep pile, lying or dozing sitting, each eye is a thin ink arc curving down with no white catchlight; a click's yawn opens them, then they close again.
