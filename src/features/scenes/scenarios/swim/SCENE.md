# La baignade (the swim)

Status: prototype built and reviewed, not in the app yet · Written 2026-12-10 · Part of the [scene book](../../../../../specs/006-living-scenes/scenes.md),
which holds the rules shared by every scene.

## The idea

The lake under the waterfall: cannonballs off the jetty, splash fights, and synchronised swimming when many friends come.

## When the app picks this scene (proposal, not confirmed)

Festivals with a lake, a river or a beach in their details; summer festivals. The creator of the festival can always choose another scene.

## Still decor

Drawn once, never moves, the same whoever comes.

- A still lake over the whole front of the stage, with the far bank as its edge.
- Hills and a dense line of trees and pines along the horizon.
- On the right, a wall of rocks behind the waterfall, with pines, rocks and bushes around it.
- On the far bank, at the sides: dome tents, ridge tents and muted parasols. Behind the place where the friends play, only olive trees and bushes, so the shirts stand out.
- A string of little flags between two poles over the far bank, on the left.
- On the near bank: striped towels, cool boxes with a beach ball, rocks along the water's edge.
- Reeds with brown cattails at both ends of the lake and in the front corners, with rocks in the front corners.
- Lily pads on the water.
- A wooden jetty going out from the left bank along the lake, with posts, a white ladder on its front side and a post at its tip.
- A red lifebuoy on a post at the bank end of the jetty.

## Moving parts

Three. Frozen when nobody comes.

- The waterfall on the right, with foam at its foot.
- Slow ripples sliding along the front of the lake.
- A small mallard that paddles along the front of the lake, turns round (showing its face) and paddles back.

## Animals (ideas, not in the first prototype)

Built: the paddling mallard (a moving part) and a frog sitting still on a lily pad near the left edge.

Ideas kept:

- A duck that swims away from each splash.
- A fish that jumps.

## What the characters do

- **Nobody.** The empty lake, fully still.
- **Alone.** Climbs the ladder, walks to the tip of the jetty, dips a toe and shivers. Walks back, runs and cannonballs into the lake with a big splash. Floats on its back, drifting and spitting a little fountain. Swims back to the ladder and starts again.
- **Two.** One tiptoes up behind the other at the tip of the jetty and pushes it in. The pushed one windmills its arms, falls, comes up spitting while the other laughs, then jumps in too. A splash fight face to face: each in turn sweeps water at the other, who flinches. Then one climbs onto the other's shoulders; they wade along the lake, the rider waving its arms and wobbling, until it tumbles off backwards. Both swim to the ladder and climb out.
- **Three to five.** They queue on the jetty and on the bank behind it. Each in turn runs and jumps, each with a different silly jump: cannonball, spin, star jump, superman, pencil with the nose pinched. Those already in the water bob up facing us, hold a white card high to give marks, then clap. The queue cheers each landing. Then the jumper swims to the judges' place, judges the next one, swims back and climbs the ladder.
- **Six and more.** Synchronised swimming in a wide flat ring that slowly turns. Legs up one after the other, left to right, floating on the back. Then a fan: a row facing us, the middle one lifted onto a friend's shoulders, the others leaning outwards arms up. Then a dolphin wave: they dive one after the other, left to right, and come up facing us with their arms up.

## Click on a character

- **On the jetty or the bank, with friends.** It stumbles, windmilling its arms, and falls into the water in front of it. The nearest friend on dry land gives the push. The two nearest friends get splashed and shake the drops off their heads. It spits, then wades or climbs back.
- **Alone on the jetty or the bank.** It slips, feet up, and falls in backwards by itself, spits, and climbs back.
- **In the water.** It dives and glides under the surface (only the top of its head shows), comes up a little further and spits water at the nearest friend, who shakes its head. With nobody near, it spits ahead.
- **In the air.** A belly flop flat on the water, with a bigger splash, then it rights itself.
- **On the shoulder ride.** Clicking the one below makes it dive and the rider drops in. Clicking the rider makes it fall off backwards.
- The latest click wins; two quick clicks never break the scene.

## Arriving and leaving

A newcomer walks in on the bank, or wades in, from the nearest side. The others turn towards it and wave; swimmers bob up while waving. Then everyone moves calmly from the old places to the new ones.

A person who cancels waves goodbye where it stood, then walks or wades off to the nearest side, in about two seconds on a normal width. The others turn to that side and wave.

## Before and after the festival

Shared proposal for all scenes: before, the characters arrive with backpacks and pitch
tents; after, they sleep in a pile. Nothing specific to this scene yet.

## What the characters hold or play with

- White judging cards.
- Splashes, drops, little fountains spat from the mouth, water swept at a friend, drops shaken off a head.
- Rings on the water where someone splashed in or dives.

## Staging notes

- A swimmer is sunk to the chest; the still lake hides the lower body.
- Nobody dives towards us: a dive tips sideways, so no body shows under the bottom edge of the stage.
- In the dolphin wave some friends are under water at the same time, never all of them, and each for under a second.
- Jumps, the shoulder ride and the lift stay under the festival bars.
- On a one-day width the act is narrower: at most the next jumper stands on the jetty, the others wait on the bank behind it.
- Reviewed against the brief on 2026-12-11: still when nobody comes, same picture for the same moment, nothing under the bars.

## Ideas not used yet

- A human tower in the water that topples.
- A mud bath on the bank.
- A paddle board with too many people on it.
- A towel fight.
- A drifting rubber ring, and a rubber ring a character can sit in (the third moving part became the duck).
- A star in the water with all heads to the centre (seen from our low angle it flattens into a blob; replaced by the fan with a lift).
- All diving and coming up together (everybody would vanish at once; replaced by the dolphin wave).

## As built

- Prototype files: `spike/scenarios/swim.ts` and `spike/scenarios/swim/` (`layout.ts`, `decor.ts`, `acts.ts`, `pose.ts`, `effects.ts`, `check.ts`, `sheet.mjs`) on the branch `spike/scene-scenarios`.
- Dropped and why: the rubber ring (only three moving parts, the duck reads better); the star (unreadable from this camera); the dive all together (everyone gone at once, and a dive towards us showed bodies under the stage edge).
- Best moments at a three-day width: alone, t=3.5 shiver, t=6.0 cannonball, t=8.5 float with fountain; two, t=2.4 the push, t=7.0 splash fight, t=11 shoulder ride, t=13.1 tumble; five, t=4 a jump, t=7.5 judges with cards; eight, t=5 legs up, t=8.5 fan with lift, t=10.5 to 11.5 dolphin wave; twelve, t=9 fan with lift. Clicks: four people, click 3@6.0 then t=7.1; two people, click 0@7.0 then t=8.7.
- Known weak points: the waterfall stays at the far right and nobody plays with it; on a week width the group stays in the middle; on a one-day width with twelve people the heads overlap. Alone, the click in the water is small at real size. When the last person leaves, nobody walks off (the harness does not rebuild for zero). A join or leave cuts a running click reaction, and crossing a group-size step replaces the act at once (characters still walk from their old places). The walk-off is longer than two seconds on a week width.
- Draw calls at 8 people, running: 25 (picture 1, characters and props 20, moving parts 4); about 37,500 triangles. The still picture costs 6 calls and about 45,700 triangles, once.
- Scores (1 to 5): characters play together 4; funny 3; readable at real size 3; background dense and alive 4; simple and in style 4; empty when nobody comes 5.

## Change log

- 2026-12-10: first version, from the brainstorm with the owner.
- 2026-12-11: rewritten from the reviewed prototype: real decor, duck and frog, each group size step by step, clicks, arriving and leaving; the dolphin wave replaces the dive all together; "As built" filled.
