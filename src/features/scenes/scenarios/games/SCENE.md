# La récré (games)

Status: ported to the app (T114), shown on the calendar since T118 · Written 2026-12-10 · Updated 2026-12-12 · Part of the [scene book](../../../../../specs/006-living-scenes/scenes.md),
which holds the rules shared by every scene.

## The idea

A meadow by a lake where friends play like children: bubbles, frisbee, chat perché on the
mushrooms, and "1, 2, 3, soleil".

## When the app picks this scene

Automatique picks it last: no music style written and none of the rules above matched (FR-028, `src/domain/scene-pick.ts`). The creator of the festival can always choose another scene (FR-027).

Width classes below: narrow is a one-day cell (a phone day included), medium about three days,
wide about seven days or more. The layout reads the class, never a number of days.

## Still decor

Drawn once, never moves, the same whoever comes. From the back to the front:

- **Sky (014):** a golden afternoon, its own sky token `SCENE_SKIES.games`: clear blue top `#9ED2E6`, cream `#FBE7B0` then apricot `#FFCF8F` towards the horizon, meadow hills `#8FA05A`, a light meadow ground `#D6C483`. A plain golden sun (`#FFE070`, more golden than the mock-up's `#FFF4C8` so it reads on the cream sky: a flat disc with a soft edge and its glow, no rays or cuts) left of the middle, away from the counting tree (x 0.3, lift 0.104 (014 T3, approved by the owner 2026-12-14)), shown in a clearing of the tree line (`sunGap`); the meadow hill hides its lower part. Its glow is at 0.4 so the disc reads on the cream sky. The tree line's hills are olive and the meadow hill tone.
- Hills and a dense row of trees and pines along the horizon.
- Olive grass patches behind the play area.
- A row of tents in quiet colours (grey-mauve, olive, sand, dark terracotta), domes and ridge
  tents. No bright tent: an orange tent hid the orange shirt.
- Picnic blankets (terracotta, berry, grey-mauve) with a basket, some with a ball.
- Small still flags on poles at the back, about one every 130 px.
- Bunting on two poles over the back of the play area (medium and wide only).
- The counting tree: one tree at the back, at the right end of the soleil field. The soleil
  caller counts against it.
- The mushroom stools: a row of wide, low mushrooms along the back edge of the play area,
  dark terracotta caps with a sand rim, about one every 80 px (2 when narrow, 4 when medium, 8
  when wide). They are low enough that a character standing on one keeps its head under the bars.
  They are the safe spots of chat perché.
- Flowers at the back: a patch of 8 bright flowers between each pair of mushrooms and one at
  each end of the row, behind the players.
- The sides, outside the play area: dense meadow life on an olive patch (trees, bushes, small
  dome tents, blankets, small mushrooms, grass tufts, reeds), and in front of it big flower
  beds of 10 flowers, about one every 40 px. When narrow there is no free side: a small bed sits
  in each front corner of the meadow instead.
- Meadow flowers are pink, blue, violet and orange. Yellow and white were left out: they
  vanish on the sand-coloured ground.
- The kite post at the back left (at the back right when narrow, so the kite stays over the edge
  and not over the heads).
- The bank: a sand line, and along it a low fringe of tiny daisies and pompoms (pink, blue,
  violet, orange, white) every 35 px. They are too low to reach the feet of the front row.
- The lake across the whole front, about 20 px tall, with rocks in both front corners and reeds
  on the bank at the two ends of the play area, never inside it (more reeds and a rock near
  the corners when medium or wide).
- Water lilies on the lake: two or three flat green pads with a pink or white flower, every
  60 px, on two rows.
- The jetty on the right: planks over the lake, two posts at its end, a small coral flag on a
  still pole.
- A frog sits at the end of the jetty, facing us (about 10 px).

## Moving parts

Three. Frozen when nobody comes (drawn into the still picture).

- Ripples sliding slowly along the lake.
- A kite swaying in the sky, its tail waving, its string tied to the post. Nobody holds it.
- A duck paddling slowly along the lake, out and back, rocking a little. One length of a
  medium lake takes about 26 s.

## Animals

- The frog at the end of the jetty (still).
- The duck on the lake (moving).

## What the characters do

- **Nobody.** The empty meadow, fully still.
- **Alone** (a loop of 9.4 s). Blows bubbles with a wand: five bubbles float up. Runs and
  jumps under each one to pop it. One gets away, drifts over and lands on its nose: a "?",
  then a "!" and a shiver. Then it spins with a long magenta ribbon, and waves.
- **Two** (a loop of about 18 s). Frisbee back and forth: two plain throws; a high lob, the
  other sprints, jumps and catches it (a heart); a throw too high that lands behind the
  catcher (a "?"), who fetches it sheepishly while the thrower laughs and claps; two more plain
  throws. Then one drops the frisbee on the grass and they walk to the middle for
  rock-paper-scissors: fists pump three times, the two signs pop over the heads, the winner
  spins hopping and waves, the loser flops on its back, legs kicking (a "!"). It gets up, they
  walk back to their places and the frisbee is picked up again.
- **Three to five.** Chat perché. "It" wears a white "!", stamps, then chases one friend along a
  curve with a dodge. The tag lands every 2.7 s: the tagged one squashes, becomes "it", the
  old "it" hops. Meanwhile the other friends run to new spots. In each round about half of them,
  taking turns, run to a free mushroom near them instead, jump on it (safe!), wave and sway at
  "it" from up there, then jump down for the next round. The rest dance with their arms up.
- **Six and more, medium and wide.** "1, 2, 3, soleil" (19 s), then limbo, then back, joined by a
  walk. Roles change each loop.
  - Soleil: the caller stands at the back against the counting tree, its back to everyone,
    hands over its eyes. The others sneak in from the left in two or three staggered rows.
    The caller jumps round to face them; all freeze in silly poses. When nobody moved, a "?"
    pops over the caller. In two of the four rounds one of them wobbles: the caller points, a
    "!" pops over the wobbler, who walks back to the start. At the end the leader runs up and
    taps the caller, who jumps; everybody cheers and hops.
  - Limbo: two hold a white pole by its ends. The others queue on both sides, clapping, and
    pass one by one, leaning far back, then hop out in front. The second round has a lower
    pole: one of them falls flat on its back, legs kicking (a "!"), while the holders laugh;
    it gets up and finishes.
  - When wide the soleil field is at the left and the limbo at the right: the whole group
    walks across the stage between the two games.
- **Six and more, narrow.** Limbo only (thirteen and more too).

## Click on a character

- **Alone.** It hops under a "!", looks left and right under a "?", chases its own tail in a
  tight double loop, shakes under a "!", flops on its back (seen from the side) with its legs
  kicking under a "?", gets up, waves and walks back to its game. About 5 s.
- **Two or more.** The clicked one hops under a "!" and becomes "it". The nearest friend runs
  away and dodges; it is tagged after 3 s (a heart over it), both laugh and bounce, then
  everyone walks back to the game. With three or more, each other friend with a free mushroom
  within about 75 px
  runs and jumps on it and taunts from there; the rest run to their side of the field, spread
  in three rows so they never heap, and clap. Someone standing on a mushroom when clicked
  jumps down first. The frisbee falls and the limbo pole lies on the ground during the chase;
  both come back at the end.
- A second click during a reaction starts a new one from where everyone is; the latest wins.
- When someone joins or leaves during a reaction, the reaction goes on to its end. The others
  walk to their new places only after the laugh. A click on the person who leaves is dropped.

## Arriving and leaving

- **Someone joins.** The newcomer comes from beyond the nearest side of the stage and jogs in,
  waving, in 2 s (a run when wide). It shows no game mark until it arrives. The others walk from their old places to their new ones in 2 s, turning to it and
  waving.
- **The first one comes.** It walks in alone with its wand; no bubble or ribbon shows until it
  has arrived, so nothing floats over the empty meadow before it.
- **Someone leaves, from anywhere in the group.** It waves for a moment at its place, facing
  the group, then walks off the nearest side, still waving, moving to the open strip in front
  of the side decor so it is never hidden. Gone in under 2 s (a run when wide). The others
  close the gap by walking to their new places in 2 s, turning to it and waving.
- **The last one leaves.** The same goodbye. Then the meadow is fully still again.
- For those seconds there is one more character than people.

## Before and after the festival

**Ambiances** (spot list `ambianceSpots` in `layout.ts`): the tents and the pile stand on the play area, between the mushrooms and the lake. Before, the friends walk in from the nearest side with backpacks, drop them, pitch small tents in pairs, wave, then sit and chat; at the end of the 30-second loop they take the tents down and walk off by the other side, to arrive again. A click topples that friend onto its backpack, legs kicking, and it gets back up (walking, it only staggers). After, they sleep in a cuddly pile where every face stays visible (013; the shirt may hide): lying the same way like spoons, pressed together, each one a little behind and towards the heads so the faces make a staircase, an arm over the one in front; one more lies the same way with its head and shoulders on the front one's lap, its body sloping down to its feet on the ground; the others doze sitting behind them, faces nodding above the pile. Nobody floats and no feet meet feet. Floating "z" rise from the lying ones. A click makes a lying sleeper sit up (only as far as the bars allow), yawn and flop back; a sitter stretches its arms out. Shared code: `engine/ambiances.ts`, on `engine/ambiance-layout.ts` (tents and pile) and `engine/ambiance-acts.ts` (poses).

## What the characters hold or play with

- A yellow bubble wand and at most five bubbles (about 10 px).
- A magenta ribbon.
- A teal frisbee.
- A white limbo pole held between two hands.
- Signs over the heads for rock-paper-scissors: a round for rock, a square for paper, a V for
  scissors, white with a dark outline. Hands are too small to read.
- White "!" and "?" marks, a coral heart with a dark outline (without it, it vanished on the
  pink sky).
- Hats: only the outfit a person chose (007); a person who never chose wears none.

## Outfit items

Each friend wears the item it chose (007). Hats (the Bonnet étoile's star points sway a little), glasses, wings, the backpack, the ring and the
bracelets simply follow the body; the engine squashes a tall hat under the bars and folds the wings
when a friend flops on its back. A hand item (totem, chai cup: one hand; poi, didgeridoo: both
hands) moves to the free hand while a hand is busy, and to its place on the body (the totem and the
didgeridoo slung on the back, the cup and the poi at the hip) when both are, or as soon as one is for
poi and didgeridoo. It comes back when the act ends. The scene says which hands are busy in these
acts (`BUSY_HAND_ACTS` in `acts.ts`; the unit test compares this list with the code):

- **frisbee**: the hand holding the frisbee, the thrower's hand during the whole flight and the
  catcher's waiting hand; also while it drops for rock-paper-scissors and comes back after a click.
- **limbo pole**: both holders' hands at the pole ends (and while it comes back after a click).
- **ribbon**: the right hand that spins the ribbon when alone.
- **soleil caller**: both hands over its eyes while it counts against the tree.

The engine sees the rest by itself: the bubble wand in the right hand, every clap (the limbo queue,
the laughing thrower, the click bystanders) and every reach ("it" in chat perché, the catch, the
rock-paper-scissors throw, the statues with both arms out, the caller pointing). No item joins a
move of its own here: nobody dances a solo, leads a line or sits for a chat.

## Staging notes

- All games are fixed loops chosen from the festival, not a chase computed step by step.
- "1, 2, 3, soleil" runs left to right; the caller is at the back so that its back and its
  face read at a glance.
- The mushrooms and the counting tree are used by the characters, so they stay at the back
  edge of the play area; the middle stays clear.
- Flowers never cover feet or props: tall ones are behind the players or at the sides, the
  ones in front are tiny or float on the water.
- There is little height with the lake in front: the bubble jump is small, and a character
  on a mushroom only rises about 11 px.
- When narrow the running catch goes into depth instead of past the edge.

## Ideas not used yet

- A hand-clap game for two.
- A sack race.
- Leapfrog in a line.
- A water balloon that bursts on the catcher.
- A bubble party: one blows, all chase.
- A butterfly over the meadow (two animals already).
- The duck or the frog reacting to a click.
- Limbo crossed from left to right (the pole would then be a short slanted line).

## As built

**App files** (T114), in this folder:
- `index.ts`: the scenario (`games`) and its stage: one character per person, in its outfit, leavers
  waving off with the kit's `goodbye` along the front strip, the frame posed on the characters.
- `layout.ts`: the play area, the lake, the mushrooms, the counting tree and the kite read from the
  stage bounds (`roomy`: room for soleil, else limbo alone); small shared helpers.
- `acts.ts`: one frame as data (an act per person, marks, props in play) and the shared moves
  (run, idle, flop, kick, statues, chat perché on a mushroom).
- `small.ts` (alone: bubbles and ribbon; two: frisbee and rock-paper-scissors), `tag.ts` (three to
  five: chat perché), `group.ts` (six and more: soleil and limbo).
- `reactions.ts`: a group, the group before its change (recursively, so a chained change is walked),
  the walk of a people change, the leavers' spots.
- `clicks.ts`: the click reactions (alone, and the chase with perches and runners).
- `props.ts`: frisbee, pole, bubbles, wand, ribbon, marks and signs, posed from a frame.
- `decor.ts`: the still decor (`backdrop`) and the three moving parts (`accents`, the kite included).
- Tests: `tests/unit/scenes/games.test.ts`, and `games-outfits.test.ts` for the outfit items (busy
  hands read from the drawn props, tall items under the bars); `games-harness.ts` builds the stage
  for both.

**Prototype files.** `spike/scenarios/games.ts`, one file, in the worktree
`festival-friend-tracker-spike`, branch `spike/scene-scenarios`. Throwaway code.

**Changed in the port:**
- People are known by their id, not their shirt colour: looks, clicks and leavers follow the
  person; two friends in one colour are two players.
- The layout follows the stage's width class, not a number of days: soleil needs a play area of
  half-width 3 or more (a medium or wide stage), the two games at the two ends only on a wide stage.
  On stages smaller than the prototype's one day (a phone day, about 90 px) the play area shrinks to
  the stage, the frisbee pair stands closer, and every foot stays on the stage.
- Arrivals and goodbyes take the app's 2 seconds (the prototype: up to 5 s on 7 days, the farewell
  2.5 s). On a wide stage it is a run. Keeping every change walk inside 2 s means a change made during
  another one always finds it still running, and continues its walk (a chained change).
- The first one to come no longer shifts the bubble loop to its arrival: the bubbles and the ribbon
  are hidden until it has arrived. The shift was lost at the next change and made it jump.
- Two dashes were faster than a frame step allows (a teleport in the 60 Hz check): the third bubble
  pops 1.1 aside instead of 1.4, and in the click chase "it" eases into the tag distance instead of a
  step at 2 s.
- Beyond twelve friends the soleil rows and the limbo queue just get tighter.

**Dropped, and why.**
- Engine tipis and orange tents: as loud as the shirts; an orange shirt vanished.
- The waving flag on the jetty: replaced by the duck (three moving parts at most). The jetty
  flag is now still.
- Tagging a mushroom when alone: it read poorly. The tail chase and flop replaced it.
- A butterfly: two animals is enough.
- Limbo crossed sideways: see the ideas above.

**Best moments to look at** (medium stage, row 150 unless said).

Times kept from the prototype (its three days are a medium stage, seven days a wide one, one day
a narrow one).

| What | People | Time and settings |
|---|---|---|
| Nobody | 0 | any time |
| Alone | 1 | t 2 (bubbles), 5 (bubble on the nose), 7 (ribbon) |
| Two | 2 | t 4.3 (running catch), 13.9 (signs up), 14.6 (winner spins, loser flops) |
| Group | 4 | t 1.6 (chase), 7.2 (friends on the mushrooms) |
| Big group | 8 | t 1 (sneaking), 2.6 (caller turned, "?"), 7.4 (wobbler sent back), 17.3 (tap on the caller), 23 (limbo pass), 31.5 (limbo fall) |
| Big group, wide | 12 | t 3.5 (soleil at the left), 45 (limbo at the right) |
| Narrow | 6 | t 5, 9 (limbo) |
| Click, alone | 1 | click on 0 at 4; t 4.2, 6.3, 7.6 (the flop) |
| Click, group | 8 | click on 3 at 6; t 6.3, 7.6 (chase and perches), 9 |
| Join | 3 | was 2 at 4; t 4.6, 5.4 |
| First one comes | 1 | was 0 at 4; t 5.2 (walks in, no bubbles yet), 7.5 (bubbles) |
| Tag with the heart | 2 | click on 1 at 4; t 7.2 |
| Click during a join | 3 | click on 0 at 3.5, was 2 at 4; t 4.6, 6.0, 7.3 (tag, heart) |
| Goodbye from the middle | 3 | leave 1 at 4; t 4.3, 5.0, 5.8 |
| Last goodbye | 0 | leave 0 at 4; t 4.3, 5.0, 5.8; still again at 7 |

**Known weak points.**
- On day cells of about 90 px and narrower (small phones) the off-centre sun or moon disc can touch the window edge: it is not clamped, to stay on its clearing and the owner-approved place (014 R7).
- Limbo: the pass under the pole is a move in depth of only about 12 px; the lean-back pose
  and the white pole carry the idea.
- Twelve people on a narrow stage make a wall of people, though every head shows.
- A character on a mushroom rises only about 11 px: chat perché reads best while they jump.
- Flowers are 4 to 5 px dots of colour; they read as a colourful frame, not as single flowers.
- The still picture is heavier: about 55 000 triangles on a medium stage (more than half
  of it flowers) and 116 000 on a wide one, about 0.15 to 0.2 s to draw once in software rendering.
  Nothing per frame.
- When people change, the frisbee, pole or ribbon jump to the new game as the group starts
  walking (only the props, never a character).
- If the clicked person leaves, its reaction stops at once and the friends it involved jump
  back to the game.
- A click reaction running at a change delays the others' walk until its laugh (up to 4 s). A
  change within 2 s of the first is chained and walked; a second change made later, while the
  others still wait for the laugh, no longer finds the first one (the stage keeps a running
  change for 2 s only), and the others can jump to the game.
- A goodbye or an arrival on a wide stage from the middle is a run: it must fit in 2 s.
- A frisbee thrown to a newcomer who is still walking in flies to the edge of the stage; for
  the first instant it can hang in the air at the edge before the newcomer shows.
- A newcomer on a wide stage runs in at its game depth and can pass behind the side bushes for a
  moment.
- A click with 12 people on a narrow stage is a heap: the chase and the perches are hard to follow.
- On a narrow stage the kite still flies at head height, at the right edge.

**Cost** (measured on the prototype; not measured again on the calendar; the scene is on the calendar now). Draw calls per frame: 1 with nobody; 15 to 16 alone; 30 at 8 people (picture 1,
characters and props 26, moving parts 3); 38 to 39 at 12. One more while a heart shows (its
outline).
- **Sun clearing (014 T3):** `decor.ts` passes `sunGap(ctx.bounds, SCENE_SKIES.games)` to `treeline`. On the phone card (220 px, 170 free) the disc sits low, on the horizon (its lift is a share of the stage height, 014 T3: left as is by the owner's ruling): a group of five or more often stands in front of it. The clearing takes at most 40 % of the stage width (`SUN_GAP_MAX_SHARE`, ruling R5), so a ~90 px phone day cell keeps most of its back decor; there the disc may sit partly behind trees.

## Change log

- 2026-12-10: first version, from the brainstorm with the owner.
- 2026-12-11: rewritten from the prototype. Added flowers everywhere (back row, side beds,
  bank fringe, water lilies), a frog on the jetty and a duck on the lake (the duck replaces
  the waving jetty flag). Mushroom stools for chat perché in the group game and in the click.
  The soleil caller counts against a tree with its back to us. On 7 days the two group games
  are played at the two ends. Goodbyes for anyone, the last one included. A click reaction
  survives a join or a leave. Newcomers walk in from beyond the edge. Bigger bubbles.
- 2026-12-11: checked by a second reader against the frames and the code. The first person to
  come now starts the bubbles when it arrives (bubbles floated over the empty meadow before).
  The heart has a dark outline. The reeds on the bank moved to the ends of the play area (on 7
  days they hid feet). On 1 day the kite flies over the right edge. Description corrected: back
  flower patches at both ends, no grass tufts on the bank, the lake about 20 px, two more plain
  throws and the dropped frisbee before rock-paper-scissors, half of the bystanders perch in
  turns, the alone click shakes under a "!", goodbyes take 2 to 3 s on 3 days, newcomers up to
  5 s on 7 days.
- 2026-12-11: ported to the app (T114): split in ten files, people known by id, width classes, the
  play area shrunk on the smallest stages, arrivals and goodbyes in 2 s, chained changes walked, two
  dashes slowed; checked by the scene's unit test (cast and looks, the game per width, inside the stage
  and under the bars, same inputs same picture, frisbee hand to hand, signs, tag and perches, soleil
  caller, limbo pole, clicks, arrivals and goodbyes, a 60 Hz sampler with chained changes). Not on the
  calendar yet (T118).
- 2026-12-11: review fixes (T114): decor and staging restated with width classes instead of days;
  the weak point on a second change narrowed to the click-reaction delay; the rock-paper-scissors
  draws come from the stage seed (eight draws replayed in turn); the test now covers clicks, walk-ins
  and goodbyes at every width, bounds on every frame of a reaction, nobody, and fifteen people.
- 2026-12-11: before and after the festival built (T123): the shared ambiance acts, placed by this scene's spot list.
- 2026-12-11: docs pass (T133): status and "When the app picks this scene" follow the wired app (T118) and the FR-028 rule of `src/domain/scene-pick.ts`.
- 2026-12-12: seeded hats removed (007 T145, FR-012): the "No top hats" rule went with the bandana and crown drawn from the person id; people wear the outfit they chose, the engine fits tall hats under the bars (research R15).
- 2026-12-12: outfit items in the games (007 T151, FR-009, FR-011, FR-020): the frisbee, the limbo
  pole ends, the ribbon and the counting caller's hands are declared busy, so a hand item moves to the
  free hand or to the body; "Outfit items" above.
- 2026-12-14: plain sun drawn by the sky shader (014 T2): `disc: 'plain'`, a flat disc with its glow, no rays or cuts.
- 2026-12-14: sun or moon place proposed (014 T3, waiting for the owner): the place in the Sky line above; the tree line and tall back decor leave a clearing in front of the disc (`sunGap` in `engine/treeline.ts`), so it shows whatever the festival's decor seed.
- 2026-12-14: sun place approved by the owner (014 T3); the sun more golden (`#FFF4C8` → `#FFE070`) after the capture review, so it reads on the cream sky.
- 2026-12-14: the sun clearing is capped at 40 % of the stage width (014 T3 review, R5), pinned by `tests/unit/scene-sun-gap.test.ts`.
- 2026-12-14: sleep pile where everyone is seen (013): head-to-toe pairs, layers under the bars, sitters at the ends or on top; checked in `ambiances.test.ts` by a camera ray check (no head or shirt more than a quarter hidden, 1 to 12 friends from two days wide, up to 6 on one day).
- 2026-12-14: cuddles in the sleep pile (013 T2): every front sleeper reaches an arm towards its head-to-toe partner, back ones on the ground most of the time (an arm over the head, a bent leg, a tilted head vary between friends); a sitter on the ground leans on the pile, head dropped, an arm resting on it; one on top sits on a pair's crossed legs and only nods.
- 2026-12-14: sleep pile redone with the owner (013, revision 2): spoons the same way instead of head-to-toe pairs, one friend on the front one's legs, sitters behind; no more layers (they floated); faces seen, shirts may hide; checked by the ray check (faces), a "nobody floats" test and the bars test up to 12.
- 2026-12-14: the Bonnet étoile (feature 015) is worn like the other hats; its three star points sway a little (still under reduced motion).
- 2026-12-14: the friend on the front one's legs no longer floats (owner, five asleep: "qqu qui vole un petit peu"): instead of lifting its whole body (legs in the air past the front one's feet), its head end is raised about its feet, which stay on the ground, so its head rests on the front one's lap; pinned by `ambiances.test.ts` ("the one on the legs rests on them", "every lying friend rests").
- 2026-12-15: sleepers close their eyes (owner): in the sleep pile, lying or dozing sitting, each eye is a thin ink arc curving down with no white catchlight; a click's yawn opens them, then they close again.
- 2026-12-18: `gameOf` removed from `layout.ts` (020 T024): only tests called it; `reactions.ts` picks the plan from the group size and `group.ts` reads `roomy` itself. No change on screen.
