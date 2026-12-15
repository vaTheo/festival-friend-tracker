# 013 — Sleep pile where everyone stays visible (short design)

Backlog item 9, owner 2026-12-14: "après le festival, quand tout le monde fait dodo, tout le monde est
regroupé les uns sur les autres du coup on voit pas tout le monde".

## Intent

In the "after" ambiance (006 FR-024, shared by the seven scenes), the sleepers are stacked in layers
(`pileSlots` in `src/features/scenes/engine/ambiances.ts`: up to 5 rows deep and 5 layers high), so
five friends read as one blob. The owner wants to recognise every friend at a glance after the
festival, as during it. A hidden sleeper can't be clicked either (the yawn reaction).

## Decisions (owner, 2026-12-14)

- **Look: a cuddly pile that reads** (option A of three: cuddly pile / side by side / each in a corner).
  Friends stay close and touch, nobody is covered.
- ~~**Visibility rule:** every sleeper's **head and shirt (torso)** stay visible at all times~~ (superseded by Revision 2: the face only); arms and
  legs may pass over or under someone else. Characters are not shrunk to make room.
- ~~Approach: head-to-toe rows without layers~~ (option 1, first pick). Superseded the same day, see below.
- **Revision (owner, 2026-12-14, after measuring):** the stage camera tilts only 0.25 rad, so a sleeper
  behind another barely rises on screen and stays hidden; without layers a one-day stage shows 2 sleepers
  visibly, three days 4 to 8. Owner: "J'aime bien le fait qu'il y ait des gens assis aussi, c'est pas
  grave si 12 ne rentre pas sur un jour, l'important c'est qu'on voit bien tout le monde et qu'on voit
  qu'ils se font des câlins. Les festivals d'un jour n'existent pas, il y aura toujours minimum deux jours."
  So: a pile that may rise (sleepers lying on top of others, high enough that heads below stay seen),
  with some friends **asleep sitting**, leaning on the pile, and cuddles that read (an arm over a
  friend, a head leaning on the pile). Everyone visible from two days wide and on the card, up to 12;
  a one-day stage (a two-day festival split over two weeks) shows as many as fit.

## Revision 2 (owner, 2026-12-14, after the captures)

Owner on the 12-friend captures: "some of them are flying" (upper layers hovered: a lift high enough to
keep faces seen is more than a body's thickness). Then: "Ppl can sleep more close of each other. On peut
aussi imaginer des gens qui ont la tête entre les jambes des autres couchés. C'est pas grave si on voit
pas tout leur corps non plus. J'aime pas trop qu'ils soient couchés pied contre pied, ça fait pas très
câlins." Asked face only or face + shirt: "face is fine to see, shirt is not mandatory." Then: "Sitters
could also sit behind the rest of the people."

- **Rule:** every sleeper's **face** stays visible (head at most a quarter hidden); the shirt may be hidden.
- **Nobody floats:** each friend rests on the ground or on someone (new test).
- **Spoons** replace the head-to-toe pairs: lying side by side in the same direction, pressed together,
  each one a little behind and aside so the heads make a staircase; an arm over the one in front. The
  pile's direction is drawn once per festival (seeded).
- **Heads on the others:** one friend lies the same way with its head on the front one's legs, resting on
  them (as built: a second one would lie past the feet, on nothing). Fix after the owner saw five asleep
  ("qqu qui vole un petit peu"): that friend was lifted whole, legs in the air past the front one's
  feet; now its head end is raised about its feet (which stay on the ground) onto the front one's lap.
- **Sitters behind** the lying ones (taller, so their faces show above the pile), dozing, heads dropped;
  some lean on a neighbour.
- Dropped for now (my call): a head on a sitter's lap.

## Approaches considered

1. **Head-to-toe rows (picked).** Keep the computed layout, drop the layers: sleepers lie in rows,
   head direction alternating, each row shifted so heads fall into the gaps of the row in front.
   Legs overlap the neighbour's legs; a head may rest on someone's legs. Works for any group size and
   stage width with the smallest change. Risk: looks a bit tidy, countered by pose variety.
2. **Star (feet in the middle, heads out).** Cute from above, but the scenes are seen almost from the
   front: heads at the back would hide behind the bodies in front, against the rule.
3. **Hand-made compositions per group size (1 to 12).** Prettiest, but twelve compositions to tune in
   seven decors plus a fallback above 12.

## Design (revised)

- `pileSlots` lays out head-to-toe **pairs**: a front sleeper and a back one lying the other way,
  shifted aside so the back one's head and shirt are past the front one's feet (legs overlap legs).
  Pairs sit side by side; when the width is full, the next pairs lie on top (a layer lift high enough
  that the heads below stay seen), as many layers as fit under the festival bars.
- **Sitters** (my call on the split): one or two friends doze sitting at the ends of the pile, leaning
  in, head tilted onto it; from 3 people up there is at least one sitter when the width allows.
- **Cuddles** (my call on the moves): a lying sleeper's arm over its pair partner, a top-layer sleeper's
  arm around the one below, a sitter's head and arm leaning on the pile.
- Characters keep their size.
- **Variety** (my call): per-sleeper touches drawn from the seeded rng so poses stay a pure function of
  (time, cast, change, clicks, bounds) (FR-014): an arm over the neighbour, a bent leg, a head tilted.
  Breathing, dream kick and arm-over-head stay as today.
- Unchanged: cast-change blend (stayers glide to the new layout, newcomers walk in, leavers get up),
  click yawn, floating "z", the pile spot of each scene (`ambianceSpots.pile`).

## Constraints

- Shared engine code: one change fixes the seven scenes; every scene's `SCENE.md` and the common rule
  in `specs/006-living-scenes/scenes.md` are updated in the same commit.
- 006 FR-024 wording changes from "asleep in a pile" to "asleep in a cuddly pile where each sleeper's
  head and shirt stay visible"; book page `050-scene-overlay.md` if it describes the pile.
- Group sizes 1 to 12 tested from two days wide (phone 180 px, desktop 340 px), three and seven days
  and the card; one-day stages tested up to what fits (6); D72: larger groups shown, untested; no character in the festival-bar band or off stage (006 US acceptance 4).
- ADR-0009/0010: no lower resolution, no new draw cost.

## Tests (bugfix rule: two at least, red before green)

- **Regression:** for each scene, group size 5, the screen-space boxes of each sleeper's head and torso
  (projected through the stage camera) are not covered by any nearer sleeper. Fails on today's pile.
- **Robustness:** same check for group sizes 1 to 12 at two, three and seven days wide and the card,
  1 to 6 on one-day stages (phone 90 px and desktop 170 px).
- Existing `pileSlots` unit tests follow the new layout; `npm run scenes` and `npm run screenshots`
  captures of the after ambiance are opened and checked by eye.

## Left to the builder

- Exact slot spacing, row shift and head lift; how the screen-space check models the head and torso
  boxes (from the character's measured parts, not guessed numbers).
- The set of variety touches, as long as they never cover a head or a torso.
