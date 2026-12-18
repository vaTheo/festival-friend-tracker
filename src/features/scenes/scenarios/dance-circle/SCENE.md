# Le cercle (dancefloor)

Status: ported to the app (T107), shown on the calendar since T118 · Written 2026-12-10 · Updated 2026-12-12 · Part of the
[scene book](../../../../../specs/006-living-scenes/scenes.md), which holds the rules shared by every scene.

## The idea

A psytrance dancefloor at dusk. The more friends come, the more the dance becomes a shared figure: a mirror, an orbit, a circle, a conga line. A dog by the floor nods to the beat, so even the one who comes alone has a dance partner.

## When the app picks this scene

Automatique picks it sixth: a psytrance, trance, techno or electro style, and it is the final fallback when nothing else fits (FR-028, `src/domain/scene-pick.ts`). The creator of the festival can always choose another scene (FR-027).

## Still decor

Drawn once, never moves, the same whoever comes. From the back to the front:

- **Sky (014):** today's magenta sunset, unchanged pixel for pixel (`SCENE_SKIES['dance-circle']`, 003's dancefloor colours): retro sun in the middle (x 0.5, lift 0.08), no stars.
- Far hills in dusk colours, with small tents on their slopes.
- A stretch-tent canopy along the back: pointed cloth peaks on wooden poles, in ink, berry and dark terracotta.
- A string of round lanterns under the canopy, across the whole width.
- UV string art (a ring with a star of coloured threads) and round mandala frames, hanging in turn high at the back.
- A tall stack of four speakers at the back left.
- From three days wide: an empty DJ booth next to the speakers (a table with a cloth and a round sign on it, two turntables, a laptop, a small roof on two posts) and a smaller speaker stack beside it. Nobody stands in the booth.
- Light posts with warm globes along the back; the light beams start from them.
- Totems (a pole with three stacked diamonds and a pointed tip) in turn with still psy flags. An owl sits on top of the first totem.
- From three days wide: a small stall at the back right, a dome tent at the left edge, bushes and rocks along the horizon.
- A row of mushrooms along the back of the floor.
- The dance floor: a dark rug, and in its middle a painted mandala: a sand outline, a ring of twelve pink and gold petals, a berry centre with a gold heart. It shows where the circle dances.
- Small floor lights round the back half of the floor.
- Clusters of tall mushrooms, bushes, grass and rocks at both side edges; a mushroom and a grass tuft at each front corner.
- Flowers, bright on purpose (pink, yellow, blue, violet and white; no orange, it vanished on the orange floor), drawn half again as big as the standard flowers so they read at real size:
  - three deep patches up each side, from the back of the floor to the front corner;
  - a row of patches along the back of the floor, between the mushrooms; the back of the circle dances in front of them;
  - a row of very low patches along the front edge, low enough that the dancers' feet stay visible;
  - patches round the speakers, the booth, the dog and the stall.
- Nothing stands between the viewer and the dance area.

## Moving parts

Three. Frozen when nobody comes.

- Slow light beams, narrow, from the booth roof and the light posts. They swing slowly, stay behind the characters and above their heads, and are short enough that their tips never reach under the festival bars.
- One flag at the back right, waving.
- A cream dog sitting at the back edge of the floor, left of the middle (by the speakers on a one-day festival). It nods its head to the beat and bobs a little, twice a second.

## Animals

- The dog that nods to the beat (a moving part). The lone dancer goes to dance with it.
- An owl on the first totem, watching the dance (still).

## What the characters do

- **Nobody.** The empty dancefloor, fully still.
- **Alone.** A loop of about 17 seconds:
  1. Stomps in three-quarter view towards the speakers' side, pumping one fist then the other.
  2. Walks left with a hand over the brow, looking for friends; walks right with a "?" over the head.
  3. Shrugs, with a "?".
  4. Spots the dog: "!". Walks over to it, waves to it, and both head-bang on the same beat.
  5. Walks back to the middle.
  6. The drop: crouches lower and lower for two seconds, jumps with both arms up, cheers.
- **Two.** A loop of about 16 seconds:
  1. Mirror: they face each other and do the same move on the same beat with opposite arms (one arm up, the other arm up, a little hop with arms out, both arms up and lean back).
  2. Orbit: they turn round each other, always facing the partner.
  3. Back to back: they slide together and bump each other with the bum in turn; on the third bump a "!".
  4. They turn round to face each other.
  5. The drop: both crouch, then jump; their hands meet above their heads in a high five, with a burst of stars.
  6. They cheer and step apart.
- **Three to five.** A loop of about 20 seconds:
  1. They hold hands in a circle on the painted mandala and turn about three quarters of a turn. It stops with every dancer on a spot where a friend stood at the start, so nobody stands right behind someone when the circle stops.
  2. The circle turns back. One dancer keeps going a beat too long and bumps a neighbour: "!".
  3. One steps out to the front of the circle and does a solo: a spin with arms out, then a leap with stars. The others turn to it and clap. It walks back.
  4. A second dancer does the same. Every other loop this one ends dizzy, swaying, with a "?".
  5. The drop: all crouch, jump together with arms up and stars, cheer.
- **Six and more.** A loop of about 23 seconds:
  1. The hand-holding circle turns about a third of a turn and stops the same way, each dancer on a friend's starting spot.
  2. A wave of raised arms runs twice round the circle, hands still held.
  3. They walk into a conga line. The leader waves both arms; everyone kicks a leg out every fourth beat, left then right. The last one falls behind, "!", and runs to catch up. The line starts stretched out across the middle of the floor and snakes in a figure of eight; on a seven-day festival the figure is much longer and the line travels across the stage.
  4. They walk back into the circle.
  5. The drop, as above.
  6. The leader of the next conga is the next person.
- **One-day festival, seven and more.** Too narrow for a circle: a group photo in two rows. The front row sits and claps, the back row stands half a place aside and stomps, so every face shows. A wave of raised arms runs along the rows. On the drop the back row half crouches and jumps, the seated row throws its arms up.

## Click on a character

- **In a group.** The character runs to the front middle with a "!", spins, leaps with a burst of stars, and ends with a ta-da. The others turn to it and clap, and cheer at the ta-da. The friend who stood nearest tries the leap too and lands on its bum with a "!", legs in the air. Then everyone walks back into the act.
- **Alone.** The same show-off solo, then it bows to nobody, looks around with a "?" for the applause, shrugs and walks back.
- **During the conga.** The line stops and watches the soloist, then everyone walks back into the line.
- **In the one-day group photo.** The seated stay seated and clap, and throw their arms up at the ta-da. If the nearest friend is seated, it bounces up from its seat to try the leap and lands on its bum.
- **A second click.** The latest click wins; the new solo starts from where everyone was.
- **A click and then a friend arrives or leaves.** The solo goes on. The others do the arrival or goodbye walk, then watch the soloist from their new places.

## Arriving and leaving

- **Arriving.** The newcomer walks in from the nearest side to its place in the dance. The others walk to their new places, then turn to it and wave. In the one-day group photo, those who will sit crouch down at the end of their walk.
- **Leaving, anyone.** The friend who leaves turns to the group and waves for a moment at its place, then walks off by the nearest side, waving over its shoulder. The others wave back, walk to close the gap, then wave it off. For about two seconds there is one more character than people.
- **The last one leaving.** Same goodbye. Then the dancefloor is empty and fully still again.

## Before and after the festival

**Ambiances** (spot list `ambianceSpots` in `layout.ts`): the tents and the pile stand on the dance floor in front of the booth, the pile in its middle. Before, the friends walk in from the nearest side with backpacks, drop them, pitch small tents in pairs, wave, then sit and chat; at the end of the 30-second loop they take the tents down and walk off by the other side, to arrive again. A click topples that friend onto its backpack, legs kicking, and it gets back up (walking, it only staggers). After, they sleep in a cuddly pile where every face stays visible (013; the shirt may hide): lying the same way like spoons, pressed together, each one a little behind and towards the heads so the faces make a staircase, an arm over the one in front; one more lies the same way with its head and shoulders on the front one's lap, its body sloping down to its feet on the ground; the others doze sitting behind them, faces nodding above the pile. Nobody floats and no feet meet feet. Floating "z" rise from the lying ones. A click makes a lying sleeper sit up (only as far as the bars allow), yawn and flop back; a sitter stretches its arms out. Shared code: `engine/ambiances.ts`, on `engine/ambiance-layout.ts` (tents and pile) and `engine/ambiance-acts.ts` (poses).

## What the characters hold or play with

- Nothing of the scene's own. The ring dancers hold each other's hands, the conga dancers hold the shoulders in front.

### Outfit items

Each friend wears the outfit chosen in the picker (feature 007). The shared rule is in the scene book: a hand item (totem, chai) moves to the free hand when the act uses one hand, and is set aside on the body (totem slung on the back, cup or poi at the hip) when it uses both; poi and didgeridoo need both hands, so they are set aside as soon as one hand is used. The scene names the acts that use the hands (code: `TWO_HAND_ACTS` and `ONE_HAND_ACTS` in `pose.ts`; a unit test checks these lines against them):

- **Two-hand acts** (both hands held or clapping): `ring`, `arm-wave`, `conga`, `clap`, `seated-clap`.
- **One-hand acts** (the high five's camera-side hand, the hand over the brow): `high-five`, `search`.
- **Moments.** In a solo (the front solo of the circle and the click solo) a poi wearer spins the poi round its hands and a totem is swung high; the conga leader raises its totem instead of waving both arms ("One dancer carries a totem so the others can find the group"). A dizzy soloist does not play.
- Everything else (hats, the Bonnet étoile and its swaying star points among them, glasses, wings, the flamingo ring, bracelets) just follows the dance. The drop jump raises the arms: a held totem leans out under the festival bars, or goes on the back when even leaning it would reach them.

## Staging notes

- There is no sound, so the "drop" is shown: everyone crouches lower and lower for two seconds, then all jump together with arms up. The high five lands on that jump. Dancers at the back jump a little lower, so their hats stay under the festival bars.
- In the hand-holding circle the hands of neighbours visibly meet: the arms stretch like rubber and get thinner when long.
- The circle is a wide flat oval on the painted mandala, so dancers pass in front of and behind each other.
- A character is never seen from the back for more than a second.
- Solos happen at the front: in the middle of the circle the soloist hid behind the front dancers.
- The comic marks ("!", "?") are dark ink: light ones vanished in the pink sky.

## Ideas not used yet

- Hand waves "snakes" in front of the face.
- A pile of shoes in the middle of the circle.
- The last one still dancing alone at 9 am, when the others sit down.
- The dog asleep by the speakers, waking up when the drop comes.
- The owl turning its head to follow the conga (it would take a moving-part slot).

## As built

- **App files** (T107), in this folder:
  - `index.ts`: the scenario (`danceCircle`) and its stage: one character per person, leavers waving off
    with the kit's `goodbye`, comic marks and star bursts.
  - `layout.ts`: landmarks read from the stage bounds, the ring, the conga's figure of eight, the
    group photo rows.
  - `acts.ts`: what each group size does, as pure data of one frame (`actOf`, `groupActors`).
  - `reactions.ts`: the walk of a people change and the click solo, around the act.
  - `pose.ts`: how a character takes each pose; arms aimed at held hands.
  - `decor.ts`: the still decor (`backdrop`) and the three moving parts (`accents`).
  - Test: `tests/unit/scenes/dance-circle.test.ts`.
- **Prototype files:** `spike/scenarios/dance-circle.ts` in the spike worktree (branch `spike/scene-scenarios`), one file.
- **Changed in the port:**
  - People are known by their id, not their shirt colour: two friends in the same colour are two
    dancers, clicks follow the person, and each friend keeps its own beat when someone joins.
  - The layout follows the stage's width class (narrow, medium, wide), not a number of days. A
    "medium" stage too small for the booth (the phone card) is laid out as a narrow one.
  - On the smallest narrow stages (a phone day, about 90 px), three to six friends also take the
    two-row group photo: the circle had no room.
  - Beyond twelve friends: the conga dancers stand closer so the line never laps itself; the rows
    and the circle just get tighter. Every dancer stays on the stage.
  - After a click, the walk back into the act takes longer when the act moved far meanwhile (a conga
    goes on while the others watch): it was a dash of up to ten world units in under a second on a
    wide stage.
  - The goodbye lasts the app's 2 seconds (the prototype had 2.5).
- **Dropped, and why:**
  - The drifting sparkles: they were the weakest moving part, and the dog took their place. The floor still has its own still sparkle dust.
  - The solo in the middle of the circle: it was hidden behind the front dancers; solos are at the front now.
  - Orange flowers: invisible on the orange floor.
  - A circle turn of exactly three quarters: with three or five friends it stopped with one dancer hidden right behind another for about two seconds.
  - A conga that started bunched in the right-hand turn: it now starts stretched across the middle.
  - Flower leaves: invisible at real size, and they cost drawing time.
- **Best moments to look at** (three days wide unless said; time in seconds):
  - Nobody: any time, the picture never changes.
  - Alone: stomp 2, "?" 7, shrug 7.6, "!" at the dog 8.4, waves to the dog 10, head-bang with the dog 11.3, drop jump 15.6.
  - Two: mirror 2, orbit 6.5, back to back 10, crouch 13.3, high five 14.05.
  - Four: circle 2.5, bump 5.8, front solo 10.8, drop jump 18.45.
  - Eight: arm wave 6.5, conga line 10.5, the one left behind 13.6, drop jump 21.65.
  - Twelve on seven days: arm wave 7, conga across the stage 14.
  - One day, six: circle 3, conga 13.
  - Click in a group: four friends, click on the first at 2.6 while a fourth friend arrives at 3; look at 3.4 and 4.6 (leap while the newcomer walks in).
  - Click alone: click at 3.5; look at 4.6 (spin), 6.5 (bow to nobody).
  - Arriving: five friends, the fifth arrives at 3; look at 3.4 and 4.2.
  - Goodbye in the middle: seven friends, the fourth of eight leaves at 4; look at 4.3 (waves), 5.0 and 5.7 (walks off, the others close the gap), 6.4 (gone).
  - Last goodbye: the last one leaves at 4; look at 4.3, 5.0, 5.8; at 6.7 the picture is still again.
- **Best moments in the app:** the same times (the acts kept the prototype timings); three days is a medium stage, seven days a wide one, one day a narrow one.
- **Known weak points:**
  - At real size the circle of eight to twelve still reads a bit as a chain with long rubber arms; the painted mandala helps it read as a circle.
  - Twelve in a conga on three days still bunch up in the turns (fixed on seven days only). Depth is only about 13 px, so a turn folds the line on itself.
  - Twelve on three days: the back half of the circle is mostly hidden behind the front half; at some moments one friend (Jade, light blue) shows only a few pixels.
  - The soloist at the front middle can overlap a dancer of the front of the circle, who stands almost as far forward.
  - The one-day crowds are cramped, and the dog hides behind them from seven friends.
  - After the crouch at the end of a walk, the seated pose still snaps in a little.
  - If a friend arrives or leaves while someone sits on its bum after a missed leap, it stands up at once.
  - If the soloist itself leaves in the middle of its solo, it jumps back to its place in the dance and waves from there: the stage forgets the click of a friend who left, so the scene cannot know it was at the front.
  - On a wide stage, a friend who leaves from the middle rushes off: the goodbye must end within 2 seconds, whatever the distance to the edge.
  - Only the friends of the latest change wave goodbye: if someone leaves and someone else arrives less than 2 seconds later, the first one's goodbye is cut.
  - The front flowers are small dots, kept low so the feet stay visible.
  - Name bubbles overlap when heads are close (the overlay draws them, not the scene).
  - The still picture now has about 55 thousand triangles on three days (about 103 thousand on seven days) and takes 120 to 170 ms to draw once on the test machine, depending on its load (it was 31 thousand and 126 ms); nothing more per frame.
- **Cost:** 31 draw calls per frame at eight people (picture 1, characters 27, moving parts 3); 14 alone; 39 to 40 at twelve on seven days.

## Change log

- 2026-12-10: first version, from the brainstorm with the owner.
- 2026-12-11: second round of the prototype. Bright flowers everywhere at the edges, a dog that nods to the beat (it replaces the sparkles) and an owl on a totem, a painted mandala on the floor. The lone dancer goes to dance with the dog. Anyone who leaves, the last one too, waves and walks off while the others close the gap. A click solo goes on when someone arrives or leaves. Solos at the front of the circle, high five above the heads, a longer conga on seven days. "As built" filled in.
- 2026-12-11: checked by a second pair of eyes. The circle turn now stops with each dancer on a friend's starting spot, so with three or five friends nobody hides behind another at the stop. The conga starts stretched across the middle instead of bunched in a turn. Back-row dancers jump a little lower and the light beams are shorter, so nothing reaches under the festival bars. A seated copycat in the one-day photo bounces up from its seat instead of standing up at once. Weak points and best moments brought up to date.
- 2026-12-11: ported to the app (T107): split in six files, people known by id, width classes, rows on the smallest stages, packing beyond twelve, a slower walk back after a click; checked by the scene's unit test (cast, inside the stage and under the bars, same inputs same picture, acts timing, clicks, arrivals and goodbyes, a 60 Hz sampler).
- 2026-12-11: shown by the overlay on the calendar and in the card (T108): every festival shows Le cercle until the seven scenes are wired; the friends stand on one segment of the festival, the other rows show the decor alone.
- 2026-12-11: before and after the festival built (T123): the shared ambiance acts, placed by this scene's spot list.
- 2026-12-11: docs pass (T133): status and "When the app picks this scene" follow the wired app (T118) and the FR-028 rule of `src/domain/scene-pick.ts`.
- 2026-12-12: outfit items (007, T148). The acts that use the hands say so (circle, arm wave, conga, claps, high five, hand over the brow), so a hand item moves to the free hand or is set aside; solos play the poi or swing the totem, the conga leader raises the totem. On the smallest phone stage the back-to-back bump leans less at the stage edge, so the bumped one's head and hat stay on the stage. Checked by the scene's unit test: the tallest items worn in turn, each hand item worn by everyone, the acts' hands, the two lists above.
- 2026-12-12: final review (007 T167): a held totem that leans under the bars at the left end of the one-day photo rows now leans inwards (or goes on the back) instead of leaving the stage at the drop jump; the engine does it (`engine/dress.ts`), the scene's known-failure test is a plain test.
- 2026-12-14: sky unchanged, now declared as the scene's own sky token (014).
- 2026-12-14: sleep pile where everyone is seen (013): head-to-toe pairs, layers under the bars, sitters at the ends or on top; checked in `ambiances.test.ts` by a camera ray check (no head or shirt more than a quarter hidden, 1 to 12 friends from two days wide, up to 6 on one day).
- 2026-12-14: cuddles in the sleep pile (013 T2): every front sleeper reaches an arm towards its head-to-toe partner, back ones on the ground most of the time (an arm over the head, a bent leg, a tilted head vary between friends); a sitter on the ground leans on the pile, head dropped, an arm resting on it; one on top sits on a pair's crossed legs and only nods.
- 2026-12-14: sleep pile redone with the owner (013, revision 2): spoons the same way instead of head-to-toe pairs, one friend on the front one's legs, sitters behind; no more layers (they floated); faces seen, shirts may hide; checked by the ray check (faces), a "nobody floats" test and the bars test up to 12.
- 2026-12-14: the Bonnet étoile (feature 015) is worn like the other hats; its three star points sway a little (still under reduced motion).
- 2026-12-14: the friend on the front one's legs no longer floats (owner, five asleep: "qqu qui vole un petit peu"): instead of lifting its whole body (legs in the air past the front one's feet), its head end is raised about its feet, which stay on the ground, so its head rests on the front one's lap; pinned by `ambiances.test.ts` ("the one on the legs rests on them", "every lying friend rests").
- 2026-12-15: sleepers close their eyes (owner): in the sleep pile, lying or dozing sitting, each eye is a thin ink arc curving down with no white catchlight; a click's yawn opens them, then they close again.
