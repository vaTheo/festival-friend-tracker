# Le festival vivant (a day that rotates)

Status: in the app (T115, shown on the calendar since T118) · Written 2026-12-10 · Updated 2026-12-12 · Part of the [scene book](../../../../../specs/006-living-scenes/scenes.md),
which holds the rules shared by every scene.

## The idea

A small director. The scene cycles through short acts of about 8.5 seconds. Between two acts the
friends walk from one spot of the village to the next. It mixes ideas from the other scenes.

## When the app picks this scene

Automatique picks it fourth: a festival of four days or more with none of the words above (FR-028, `src/domain/scene-pick.ts`). The creator of the festival can always choose another scene (FR-027).

## Still decor

Drawn once, never moves, the same whoever comes. The village stays compact in the middle, even on a
seven-day festival. A one-day festival squeezes the spots into two places: the speakers and the lawn
on the left, the fire and the chai stall on the right.

- **Sky (014):** pastel peach pink, its own sky token `SCENE_SKIES['living-festival']`: plum top `#7A3A6A`, pink `#F28CA0`, peach `#FFD6A8` on the horizon, hills `#9A4A78`, a warm sand ground `#D9A27A`. Retro sun (`#FFF0B8` halo) right of the middle, between the waterfall and the chai stall, over the fire (x 0.56, lift 0.155 (014 T3, approved by the owner 2026-12-14)), shown in a clearing of the tree line (`sunGap`). On the narrow phone card the cliff, the smoke and the flag line hide most of the disc; its rays still show. The tree line keeps the warm mix (olive and 003's two dusk hills).
- **Back:** low hills and a dense line of round trees and pines over the whole width.
- **The cliff:** a pile of rounded rocks in two quiet grey-violet tones, with a lower rock on each
  side. At its foot, a small blue pool, a few stones, and a flower patch on each side of the pool.
- **Tents:** dome and ridge tents in quiet cloth colours, in the band between the trees and the play
  zone. None stands in front of the waterfall.
- **Speakers:** a stack of four dark speakers at the left of the village, a yellow mandala frame
  beside it, and a flower patch at its foot (not on a one-day festival).
- **Flag line:** two wooden poles with a line of small still flags in quiet colours between them. A
  little blue bird sits on top of the right pole.
- **Chai stall:** a counter with a kettle, two cushions in front, a lantern post, and a flower patch
  beside it.
- **Campfire:** a still fire inside a ring of seven stones, with a log seat behind it.
- **Totems:** two poles with stacked coloured discs and a cone on top, one at each end of the village
  (one only on a one-day festival). Nothing on them looks like a face.
- **Edges:** on each side a big tree, a shrub, a rock and a few mushrooms. Between the back props:
  shrubs, mushrooms and small flower beds.
- **Flowers:** bright patches of pink, yellow, blue, violet, orange and white flowers (daisies, tulips,
  round pompoms, hanging bells), drawn a bit larger than life so they show at real size.
  - Two tall patches up each side of the stage.
  - The biggest patch in each front corner, where nobody stands.
  - Low patches along the very front edge, with gaps, kept low so they never hide feet.
  - Flower beds behind the village, round the pool, by the chai stall and at the foot of the speakers.
- **Wide festivals (seven days):** more camp beyond the village on both sides: big dome tents, more
  tents, lantern posts, pines, and mushrooms, rocks and flower patches along the front.

## Moving parts

Exactly three. Frozen when nobody comes.

- A small waterfall on the cliff: a strip of falling streaks that slides down.
- Smoke over the fire: four round puffs that rise, grow and shrink.
- The village dog: it trots slowly along the back of the village, from behind the lawn to past the
  fire, turns round and trots back (about nine seconds each way), with a small bounce in its step.

## Animals

Two, as the shared rules ask:

- The dog above (one of the three moving parts).
- One little blue bird, still, on top of the right flag-line pole, looking over the village.

## What the characters do

Acts come in an order picked from the festival and the group size. The group walks between acts
(one to three and a half seconds).

- **Nobody.** The empty village, fully still.
- **Alone.**
  - Arrives by the nearest way in, most often out from behind the cliff past the pool, wearing a
    backpack. Shrugs it off next to it, then does a big relieved stretch. The backpack stays on the
    ground while it is alone.
  - Dances alone by the speakers: stomps, spins round with arms up, hops with one arm up, makes a big
    final jump and lands on its bottom ("!"). Gets up with a sheepish wave.
  - Juggles three yellow balls on the lawn. One throw goes far too high and lands on its head ("!").
    The ball rolls away; it runs after it, bends down, picks it up and shows it off.
  - Naps by the fire: sits and warms its hands, lies down on its side in front of the fire, eyes closed, with two
    "z" rising, wakes with a jump ("!"), looks around and stretches its arms up.
- **Two.**
  - Face to face by the speakers: they stomp facing each other, then orbit each other once on a flat
    oval with arms out. A high five misses (one jumps, the other ducks, "?"). The second try works:
    both jump and a heart pops up. Then they clap.
  - Club passing on the lawn: an orange club flies from hand to hand five times. The next throw goes
    too high and lands on the first one's head. It sits down hard ("!", then "?"). The other covers its
    mouth, runs over to help, and claps when its friend gets up with arms high.
  - Chai and a hug at the stall: they face the stall, take a cup each, turn to each other and sip.
    One burns its tongue, hops and fans its mouth ("!"); the other laughs. They put the cups down,
    hug and sway, a heart pops up, and they wave.
- **Three to five.**
  - Ronde on the lawn: a flat ring that turns, arms out. Everyone steps in with arms up and a small
    hop, then back out. The last one goes the wrong way for a moment, bumps its neighbour and
    squashes ("!").
  - Acro lift: one squats as the base, one climbs onto its shoulders, "ta-da". The flyer wobbles
    ("!"), falls into the third one's arms (the spotter), is set down and shows a heart. Four and
    five stand at the sides: they clap, gasp at the wobble and cheer at the catch. Then the three of
    the lift bow while the others cheer.
  - Drum circle at the fire: they sit in two staggered rows on each side of the fire (never behind
    it) with small drums at their knees. One plays a wild fast solo; the others stop and stare (one
    of them shows a "?"); the soloist ends with a "!" and a tilt; all bounce.
- **Six and more.**
  - Conga line: a long line on a wide flat oval, the leader waving, kicks on the beat. The last one
    falls behind, leans and reaches, then catches up ("!"). At the end they bump into each other like
    an accordion.
  - Ola: a big flat ring (two rows on a one-day festival). An arms-up wave runs round. The late one is
    sipping a cup and misses its turn ("!"); the others look at it, the first one shows a "?". It then
    jumps up alone, and everyone claps.
  - Group photo: two rows facing the viewer, the front row seated. The late one is still at the chai
    stall with a cup ("!"); the first one points at it ("!") and all turn to look. It runs and dives
    head first in front of the group just as the flash goes off, lies there on its side, then gets
    up and waves with the others.

## Click on a character

- **Alone:** a cartwheel towards the middle of the stage, a "ta-da" with a heart, a dizzy wobble
  ("?"), then it walks back to what it was doing.
- **Two and more:** the clicked one points at its nearest free friend ("!"); the friend tilts its
  head. They meet, twirl one and a half turns holding hands under a heart, then walk back. The others
  turn their heads to watch the pair. In the club passing, the club is not shown while one of the two
  is in a click reaction.
- **While sitting, lying or lifted:** the pose blends out in about half a second before the twirl,
  and blends back in at the end. Nothing snaps.
- **A second click:** the latest click wins. The new reaction starts from where the characters are.
  A friend dropped from the old reaction walks back in about a second.
- **During a join or a leave:** a reaction under way carries on. A click made just before the change
  is played with the group of then (alone: still a cartwheel, even if a friend has just arrived).

## Arriving and leaving

- **Someone joins:** the newcomer comes in by the nearest way: from the stage side, or out from
  behind the cliff past the pool. It runs to its place. The others walk from where they were to the
  places of the next act, turn to the newcomer and wave; the newcomer waves back and hops.
- **Someone leaves (any of them, from the middle too):** the leaver gets up from what it was doing,
  turns to the group and waves, then walks off by the nearest way, waving over its shoulder: off the
  stage side, or through the back of the village and behind the cliff, where the rock hides it. The
  others wave at it for about a second, then walk to close the gap. Every leaver is gone within
  about two and a half seconds (half a second to get up, half a second of waving, the walk), so it
  runs when its way out is long. For that time there is one more character than people.
- **The last one leaves:** the same goodbye, waving at the viewer. Then the village is fully still
  again.
- Nothing teleports and nobody appears in the middle of the stage.

## Before and after the festival

**Ambiances** (spot list `ambianceSpots` in `layout.ts`): the tents stand on the front strip of the village; the pile sleeps on the lawn. Before, the friends walk in from the nearest side with backpacks, drop them, pitch small tents in pairs, wave, then sit and chat; at the end of the 30-second loop they take the tents down and walk off by the other side, to arrive again. A click topples that friend onto its backpack, legs kicking, and it gets back up (walking, it only staggers). After, they sleep in a cuddly pile where every face stays visible (013; the shirt may hide): lying the same way like spoons, pressed together, each one a little behind and towards the heads so the faces make a staircase, an arm over the one in front; one more lies the same way with its head and shoulders on the front one's lap, its body sloping down to its feet on the ground; the others doze sitting behind them, faces nodding above the pile. Nobody floats and no feet meet feet. Floating "z" rise from the lying ones. A click makes a lying sleeper sit up (only as far as the bars allow), yawn and flop back; a sitter stretches its arms out. Shared code: `engine/ambiances.ts`, on `engine/ambiance-layout.ts` (tents and pile) and `engine/ambiance-acts.ts` (poses).

## What the characters hold or play with

- A backpack, worn by the first arrival and then left on the ground beside it.
- Three yellow juggling balls, one orange club, cups at the chai stall and in the ola and the photo,
  small drums at the knees in the drum circle.
- Comic marks over heads: "!", "?", "z" and hearts.
- The photo flash: a short white blink over the whole scene below the festival bars (the bars zone
  stays as it is).

## Outfit items

Each friend wears the item chosen in its outfit (feature 007). The engine hangs it on the body and
moves it; the shared rule is in the scene book: a hand item (totem, chai) moves to the free hand when
an act uses one hand, and is set aside on the body (totem slung on the back, cup or poi at the hip)
when it uses both; poi and didgeridoo need both hands, so they are set aside as soon as one hand is
used. The scene names the acts that use the hands (code: `TWO_HAND_ACTS` in `hands.ts`; a unit test
checks this line against it):

- **Two-hand acts** (both hands, or the named hand): drum circle, juggling, club passing, acro lift, twirl, hug, high five.
- The club passing and the high five use the hand on the camera side; the juggler holds the lost
  ball up in its right hand; in the acro lift the base, the flyer and the spotter all use both hands
  until the bow. Everywhere else (the ronde, the conga leader, the ola, the photo, the dance alone)
  the item stays in a hand, and a totem raised high leans out under the festival bars.
- **Drum circle.** A drummer sets its item aside; a totem stands planted on the ground beside it. A
  didgeridoo wearer has no drum: it plays its didgeridoo (the mouthpiece at its lips, the bell on
  the ground, the body pulsing on the beat) while the others drum, and sets it aside when the drums
  stop.
- **Chai at the stall.** A chai wearer takes no stall cup: it keeps its own cup in the left hand,
  holds it out to the counter for a refill and sips from it like the other one (who burns its tongue
  just the same). The late one of the group photo, waiting at the stall, holds its own chai and sips
  it slowly now and then. The late one of the ola sips its own chai instead of a stall cup.
- Lying down (the nap by the fire, the photo dive, the flyer's fall) a totem or a didgeridoo goes on
  the back by itself; a cup stays in the hand.
- Hats (the Bonnet étoile's three star points sway a little, still under reduced motion), glasses, wings, the flamingo ring and bracelets just follow the body. The unicorn backpack
  shows from the front: the unicorn's head sits on the bag's flap above the right shoulder, beside
  the head, and rocks a little (still under reduced motion). The first arrival's backpack hides wings
  and the unicorn backpack while it is worn.

## Staging notes

- Between two acts the characters always walk; a walk lasts one to three and a half seconds.
- The group photo has no photographer: the viewer is the camera.
- The fire itself is still; only its smoke moves.
- On a seven-day festival the group stays in the village in the middle; the camp on both sides is
  decor only.
- The way out behind the cliff is also the way in: the same path for arrivals and goodbyes.
- Front flowers stay low so feet and props are never hidden; the tall flowers are at the sides and
  in the corners.

## Ideas not used yet

- A river strip in front. The acro lift does not fit under the bars with the river ground, so the
  smoke took its place.
- A dog that follows the group from spot to spot. A moving decor part cannot know where the group
  is, so the dog trots on its own path.
- The characters doing something with the dog or the flowers (pat the dog, pick a flower).
- A queue at the chai stall.
- A nap act where all lie in a star.
- The acts follow the hour of the day: yoga in the morning, dance at night.

## As built

- **App files** (T115), in this folder:
  - `index.ts`: the scenario (`livingFestival`) and its stage: one character per person, the props
    (cups, drums, backpack, juggling balls, club, comic marks, photo flash), leavers getting up,
    waving and walking off, the club flown between the two passers' hands.
  - `director.ts`: the three acts per group size in a seeded order, the walks between them, the
    settling after a join or a leave, the lone first arrival with its backpack.
  - `acts-small.ts`: the acts of one and two friends. `acts-group.ts`: three to five, six and more.
  - `reactions.ts`: clicks (pair twirl, cartwheel alone, latest click wins, walk back).
  - `pose.ts`: a pose as data (spot, yaw, lift, seat, limbs), walking along a path, blending a pose
    out and back in. `layout.ts`: the village's landmarks and the ways in and out.
  - `decor.ts`: the still village (`backdrop`) and the three moving parts (`accents`).
  - `hands.ts` (007): the acts that use the hands (`TWO_HAND_ACTS`, `handsBusy`), the stall cup
    reach and the sip that let a chai wearer use its own cup.
  - Tests: `tests/unit/scenes/living-festival.test.ts`; outfits in
    `tests/unit/scenes/living-festival-outfits.test.ts` (each hand item worn by everyone over a cycle,
    the drum circle and the stall, the tallest items worn in turn on every stage size, the list above).
- **Prototype files:** `spike/scenarios/living-festival.ts` in the spike worktree (branch
  `spike/scene-scenarios`), one file.
- **Changed in the port:**
  - People are known by their id, not their shirt colour: clicks, cups and drums follow the person.
  - The layout follows the stage's width class: "narrow" (under 260 px) is the prototype's one-day
    village. Below 170 px (a phone day, about 90 px) the narrow village is squeezed to fit, and the
    acts keep every foot on the stage (a pass, a lift spot or a cartwheel stops at the edge; the
    cartwheel's swing is held inside the edge too, so clicks on a 90 px stage stay on it).
  - Beyond twelve friends the conga dancers stand closer so the line never laps itself; the ola
    ring, the rows and the photo just get tighter.
  - The goodbye fits the app's 2 seconds (the prototype had 2.5): getting up 0.35 s, waving 0.45 s,
    then about one second of walking. A leaver with a long way out runs.
  - A second change during a first one (for example a friend who arrives and leaves again within
    two seconds) starts from where everybody really was in the first one, not from their places in
    the act: the weak point "a leaver can start a little off its real spot" is gone.
- **Dropped, and why:**
  - The river in front: the lift does not fit under the bars with that ground. Smoke instead.
  - The waving flag: it barely moved at real size. The dog took its place.
  - The striped tipis: louder than the shirts. Only quiet tents are left.
  - The second bird: with the dog that made three animals, one more than the shared rules ask.
- **Best moments to look at:** the order of the acts is drawn from the stage seed (the festival), so
  times differ from festival to festival. The test finds them with the director (`when(n, size, act, tau)` in the
  test file); the moments inside an act are those of the prototype: the ball on the head at about 5.5 s
  into "jonglage", the hug and heart at 6 s into "chai et câlin", the lift tower at 3.5 s into
  "portée acro", the photo flash at 4.3 s into "photo de groupe", the conga at 3 s into "chenille".
  A click twirl is at its best 2 s after the click; a cartwheel 0.9 s after it. A goodbye: waving
  at 0.5 s after the change, walking from 0.8 s, gone by 1.9 s.
- **Known weak points:**
  - Everything is small at real size and the background is busy; the twirl and the ronde's step-in
    still read as "a bunch moving".
  - A flyer who leaves during the lift waves behind the base for a moment. A flyer who is clicked
    during the lift comes down behind the base too, hidden for a moment.
  - Any leaver runs when its way out is long: on a seven-day festival that is a sprint, and a tall
    hat can peek over the cliff for a moment before the leaver is gone.
  - While a club passer is in a click reaction, the club is hidden.
  - In the conga, a click twirl is hard to pick out of the moving line at real size.
  - A kept click whose partner has left gets a new partner, which can make a small jump.
  - On the smallest phone day (about 90 px) the club passers and the lift stand close together.
  - On the smallest phone day the napper's head and the flyer falling into the spotter's arms reach
    past the stage edge for a moment (as in 006), and their hats with them. The photo's late one lands
    a little to the side there so that, lying, its head and a tall hat stay on the stage.
  - The still picture is heavy (prototype: about 74 000 triangles on three days and 138 000 on seven,
    about half of them flowers), painted once per build.
- **Cost per frame** (prototype): 34 draw calls at 8 people, 19 at one person, 42 at twelve on seven
  days; nobody: 1 (the still picture).
- **Sun clearing (014 T3):** `decor.ts` passes `sunGap(ctx.bounds, SCENE_SKIES['living-festival'])` to `treeline`. On the phone card (220 px, 170 free) the disc sits low, on the horizon (its lift is a share of the stage height, 014 T3: left as is by the owner's ruling): the cliff, the smoke and the flag line hide most of it, its rays still show. The clearing takes at most 40 % of the stage width (`SUN_GAP_MAX_SHARE`, ruling R5), so a ~90 px phone day cell keeps most of its back decor; there the disc may sit partly behind trees.

## Change log

- 2026-12-10: first version, from the brainstorm with the owner.
- 2026-12-11: rewritten from the prototype after its review and follow-up: flowers everywhere at the
  edges and in front, two birds and a trotting dog (the flag dropped), quiet tents only; any person who
  leaves waves and walks off by the side or behind the cliff, the last one too; newcomers come in the
  same way; clicks carry on across a join or a leave and the latest click wins; "As built" filled.
- 2026-12-11: checked against the prototype by a second reviewer. Every leaver, not only the last
  one, is now gone within about two and a half seconds (a leaver from the middle used to stay three
  and a half). One bird instead of two, so the scene has two animals. The photo flash no longer
  lights the bars zone. Sentences corrected: the one-day spots, the club throw that goes too high,
  the bow after the lift, the photo pointing, the cartwheel direction, the hidden club on a click.
- 2026-12-11: ported to the app (T115): split into director, acts, reactions, pose, layout and
  decor files; width classes; goodbye inside 2 s; chained changes start from where people were;
  feet kept on the smallest phone stage; packing beyond twelve.
- 2026-12-11: before and after the festival built (T123): the shared ambiance acts, placed by this scene's spot list.
- 2026-12-11: docs pass (T133): status and "When the app picks this scene" follow the wired app (T118) and the FR-028 rule of `src/domain/scene-pick.ts`.
- 2026-12-12: outfit items (007, T152). The acts that use the hands say so (drum circle, juggling,
  club passing, acro lift, twirl, hug, high five), so a hand item moves to the free hand or is set
  aside, and a totem is planted beside a drummer. A didgeridoo wearer plays it in the drum circle
  instead of a drum; a chai wearer uses its own cup at the stall, in the ola and in the photo (no
  stall cup) and sips it. On the 90 px phone day the photo's late one lands a little to the side so
  its head and hat stay on the stage.
- 2026-12-14: sun or moon place proposed (014 T3, waiting for the owner): the place in the Sky line above; the tree line and tall back decor leave a clearing in front of the disc (`sunGap` in `engine/treeline.ts`), so it shows whatever the festival's decor seed.
- 2026-12-14: sun or moon place approved by the owner (014 T3), as proposed above.
- 2026-12-14: the sun clearing is capped at 40 % of the stage width (014 T3 review, R5), pinned by `tests/unit/scene-sun-gap.test.ts`.
- 2026-12-14: the unicorn backpack shows from the front (feature 011): its head sits on the bag's flap above the right shoulder.
- 2026-12-14: sleep pile where everyone is seen (013): head-to-toe pairs, layers under the bars, sitters at the ends or on top; checked in `ambiances.test.ts` by a camera ray check (no head or shirt more than a quarter hidden, 1 to 12 friends from two days wide, up to 6 on one day).
- 2026-12-14: cuddles in the sleep pile (013 T2): every front sleeper reaches an arm towards its head-to-toe partner, back ones on the ground most of the time (an arm over the head, a bent leg, a tilted head vary between friends); a sitter on the ground leans on the pile, head dropped, an arm resting on it; one on top sits on a pair's crossed legs and only nods.
- 2026-12-14: sleep pile redone with the owner (013, revision 2): spoons the same way instead of head-to-toe pairs, one friend on the front one's legs, sitters behind; no more layers (they floated); faces seen, shirts may hide; checked by the ray check (faces), a "nobody floats" test and the bars test up to 12.
- 2026-12-14: the Bonnet étoile (feature 015) is worn like the other hats; its three star points sway a little (still under reduced motion).
- 2026-12-14: the friend on the front one's legs no longer floats (owner, five asleep: "qqu qui vole un petit peu"): instead of lifting its whole body (legs in the air past the front one's feet), its head end is raised about its feet, which stay on the ground, so its head rests on the front one's lap; pinned by `ambiances.test.ts` ("the one on the legs rests on them", "every lying friend rests").
- 2026-12-15: sleepers close their eyes (owner): in the sleep pile, lying or dozing sitting, each eye is a thin ink arc curving down with no white catchlight; a click's yawn opens them, then they close again. Here also the nap by the fire.
