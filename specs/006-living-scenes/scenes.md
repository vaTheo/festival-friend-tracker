# Living scenes: the scene book (feature 006)

Status: brainstorm, prototypes in progress · Started 2026-12-10 · Owner: Theo

This page holds what all scenes share: the rules, the pool of ideas, the open points.

Each scene has its own folder next to the code, `src/features/scenes/scenarios/<scene>/`,
with a `SCENE.md` that describes it in plain words: the decor, what moves, what the
characters do at each group size, what a click does, the props, the staging notes and
the ideas not used yet. That file is the place to rework a scene.

Rule: every change to a scene updates its `SCENE.md` in the same commit, including the
"As built" part and the change log. A change to a shared rule updates this page.

## Why

The owner likes the look of the characters and of the scenes of feature 003, but finds them
boring: the characters all face the same way, stay on one spot and never do anything
together. The scenes are also too small and cost too much power.

## Rules shared by every scene

**People and characters**
- Nobody comes: no character at all. The festival shows its decor only, fully still.
- One person who comes = exactly one character, with the shirt in that person's colour.
- No extra characters: no DJ, no guests, no crowd.
- The characters are anonymous little creatures. They need not look like the real person.
- A name bubble appears when a character is hovered or clicked.

**Playing together**
- Alone, a character does something funny by itself.
- Two characters face each other and do something as a pair.
- A group plays together: the moves of one are timed on the moves of the others (one
  throws, the other catches; one lifts, the other is lifted).
- Characters turn, walk across the stage, pass in front of and behind each other.
- Poses are big and clear. A viewer must understand the act at a glance at real size.
- Humour is kind: small failures and the reactions of the others. Nothing about drugs,
  nothing mocking.

**Arriving and leaving**
- A person who joins: the new character walks in from the nearest side, the others turn
  and wave.
- A person who cancels: the character waves goodbye and walks off. For those two seconds
  there is one more character than people; the owner accepts this.
- Nothing ever teleports. Every change is walked or blended.

**Click**
- Clicking a character always does something visible and funny, at every group size,
  alone included.
- A second click during a reaction must not break the scene; the latest click wins.
- On a phone, a tap is the click.

**Decor**
- Each scene owns its sky (feature 014): sky gradient, hills, ground and the place of its sun or
  moon are a token of that scene (`SCENE_SKIES`, `golden-hour.ts`), declared in its scenario next to
  its framing, and described in its `SCENE.md`. Ground and hills stay at least 40 RGB from every
  person colour. The background kind only frames the camera.
- The background is a dense still picture, drawn once: many simple objects, at the back
  and at the edges. The middle stays clear so the characters are easy to see.
- Simple means: each object is a few plain shapes in flat colours, each act is one idea.
- Two or three small parts move in front of the still picture (water, a flag, smoke, a
  light beam). They make the whole scene feel alive.
- Moving water is a strip whose pattern slides. It is never recomputed for every pixel.
- Decor colours (flowers and animals included) never come close to a person colour:
  a colour close to a person colour would read as a person (constitution V).
- Every scene has colourful flowers: patches of them in the still picture, at the edges
  and in front, in bright colours that stand out from the ground. They cost nothing
  there. One flower may sway as a moving part.
- Small animals are welcome in the decor (a bird, a dog, a duck).
- What a character moves or bends is never part of the still picture. Example: a hammock
  drawn in the still picture cannot sag.
- When nobody comes, the moving parts are frozen too. The river is still there; it just
  does not flow.

**Size and screen**
- The calendar shows four week rows per page, so a row is about 150 px tall on a laptop.
- The festival bars cover the top 55 px of a row. Heads, lifts, throws and the moving
  parts that matter stay below that line, in the remaining 95 px.
- The camera is almost level, so depth is squashed about four times. Acts are staged
  left to right and in height. A "circle" of dancers is a wide flat oval.
- A one-day festival is narrow (about 170 px): the formation is simplified there.
- A seven-day festival is wide (about 1190 px): the group stays together and may travel.
- Phones get scenes too: three week rows per page; a stage under about 90 px wide shows
  its decor only, under about 40 px nothing; the cast then shows in the card.

**Power**
- All visible scenes move at 12 pictures a second. The scene under the mouse gets 30.
- Measured on the owner's laptop (performance.md).
- Density belongs in the still picture, where it is free. Each moving part costs.
- The same inputs always give the same picture: time, the festival, the people, the
  clicks. This keeps screenshots and tests stable.

**The scene follows the calendar**
- Before the festival: the characters arrive with backpacks and pitch tents.
- During the festival: they play (the acts described in each scene file).
- After the festival: they sleep in a cuddly pile where everyone is seen (013).
- "Before" and "after" are the same for every scene, drawn in its own decor (spec 006):
  - Before: the characters walk in with backpacks, drop them, pitch small tents, then
    wave. Click: the backpack's weight topples that character, who gets back up.
  - After: the characters sleep in a cuddly pile where every face stays visible, the shirt
    may hide (013): lying the same way like spoons, pressed together, the faces in a staircase,
    an arm over the one in front; one more with its head on the front one's lap, feet on the ground; the others
    doze sitting behind, faces nodding above the pile. Nobody floats, no feet against feet.
    Every sleeper, lying or dozing, has its eyes closed (thin ink arcs curving down, no
    catchlight, owner 2026-12-15); a yawn opens them.
    Floating "z" rise from the lying ones. Click: a lying sleeper sits up (only as far as the
    bars allow), yawns and flops back; a sitter stretches its arms out. From two days wide
    everyone is seen up to 12 (the lagoon's short bank: 6 on a two-day phone stage, 7 on the
    card); a one-day stage shows as many as fit, at least 5; past that, faces may overlap.
- Anyone can switch a festival's ambiance in its card (Avant / Pendant / Après); the
  switch lasts until reload and is never shared. The switch cross-fades in about 0.3 s.

**Outfit items (feature 007)**
- Each friend wears the outfit chosen in the picker: a shirt and at most one item. With no
  outfit chosen, the character is plain in its own colour. The engine hangs the item on the
  body (`engine/dress.ts`), so it follows every pose and never floats on its own.
- Hand items: a one-hand item (totem, chai cup) is held in the left hand; when the act uses
  that hand it moves to the free one, and when the act uses both hands it is set aside on the
  body: the totem slung on the back, the cup at the hip. A two-hand item (poi, didgeridoo)
  is in the hands only when both are free; as soon as one hand is used it is set aside (poi
  at the hip, didgeridoo on the back). It comes back to the hands after the act.
- A still, seated act may plant the totem upright beside its friend instead of slinging it.
- A prop of the scene held in a hand makes that hand busy by itself; each scene only names
  the acts that use its hands without a prop, in the "Outfit items" part of its `SCENE.md`.
  If the scene hands out an item of the same kind (a chai cup, a poi), the friend's own one
  takes its place.
- Posture: lying, toppled or bent far over, a long item (totem, didgeridoo) goes off the
  hands; face up it is hidden under the body. A cup stays in the hand. The unicorn backpack
  hides when lying face up and the wings fold flat; a scene's own backpack hides the back item.
- The unicorn backpack reads from the front (feature 011): a tall bag whose flap bulges over the
  right shoulder, the unicorn's head (about a third of the friend's head) sitting on it beside the
  friend's head, rocking a little with the motion, still under reduced motion.
- Moments: a scene may give an item its own move: the didgeridoo is played in a drum circle,
  the poi spun and the totem swung in a solo, the totem raised by a leader, the chai sipped in
  quiet moments. LED ears and glow-stick bracelets glow in the "after" ambiance. Reduced motion
  stops every item move.
- Nothing drawn reaches the festival bars: a held totem or didgeridoo leans outwards, or goes on
  the back; a hat too high is squashed.
- Before and after (`engine/ambiances.ts`, the same for every scene):
  - **One-hand acts** (the arm that hammers the tent pegs): `hammer`.
  - Topple and sleep pile: the posture rule above, nothing more.
  - **Moments.** The chat by the pitched tents is a quiet moment: a chai cup is sipped. A
    toppled friend does not sip.

**Which festival gets which scene**
- The app picks the scene from the festival's details (rule in spec 006, FR-028).
- The person who creates or edits the festival can change it in the form.

## The scenes

| # | File | Idea in one line | Prototype |
|---|---|---|---|
| 1 | [Le cercle](../../src/features/scenes/scenarios/dance-circle/SCENE.md) | A dancefloor where friends mirror, orbit and form a circle | in progress |
| 2 | [Le spin jam](../../src/features/scenes/scenarios/spin-jam/SCENE.md) | Juggling, club passing, acro lifts and a wobbly pyramid | in progress |
| 3 | [Le camp](../../src/features/scenes/scenarios/camp/SCENE.md) | Camp life: lost tent, chai, drum circle, group hug | in progress |
| 4 | [La récré](../../src/features/scenes/scenarios/games/SCENE.md) | Playground games: bubbles, frisbee, tag, "1, 2, 3, soleil" | in progress |
| 5 | [Le festival vivant](../../src/features/scenes/scenarios/living-festival/SCENE.md) | A day that rotates through short acts, walked from spot to spot | in progress |
| 6 | [La baignade](../../src/features/scenes/scenarios/swim/SCENE.md) | Cannonballs, splash fights and synchronised swimming | waiting to start |
| 7 | [La parade](../../src/features/scenes/scenarios/parade/SCENE.md) | A fabric dragon with one pole per friend | waiting to start |

## Pool of ideas not placed in a scene yet

From the research on psytrance festivals (sources in the research notes of 2026-12-10;
items marked * come from general knowledge, not from a source):

- Solo: hand waves "snakes" in front of the face*, closed-eye slow spin*, levitation
  wand*, diabolo*, unicycle in wobbly circles*, yoga tree pose, painting a mandala,
  watching the sunrise with arms up, dipping a toe in the lake, dancing next to a pile
  of shoes.
- Pair: mirror dance*, partner poi*, hand-clap game*, sharing a hammock*.
- Group: wave of arms around a circle*, passing a hoop over a hand-holding chain*,
  bubble party where one blows and all chase*, pottery or basket workshop, mud bath.
- Click ideas*: confetti burst, a random trick for three seconds, a heart or teapot
  bubble, a photo pose with a flash, blowing bubbles, pointing at a friend to start a
  pair act.
- Kind running jokes: finding the tent at 5 am, the friend who paces and the one who
  crashes on day four, the pile of shoes on the dancefloor, the one still dancing alone
  at 9 am*, the friend asleep in a hammock.
- Owner's own: a private joke or ritual of the group. Asked on 2026-12-10, no answer yet.

## Open points

- Performance: what the scenes cost, what was tried and the settings to choose, see [performance.md](performance.md).
- A real-phone test: phones get scenes in 006 without it (owner accepted); check after release.
- The group's private joke or ritual (asked 2026-12-10, no answer).

## Where the prototypes are

Throwaway code, never merged: worktree `../festival-friend-tracker-spike`, branch
`spike/scene-scenarios`, one file per scene under `spike/scenarios/`. Screenshots under
`/tmp/ratatouille/bootstrap-fft-t/spike/<scene>/`.
