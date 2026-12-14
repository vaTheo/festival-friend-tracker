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
- **Visibility rule:** every sleeper's **head and shirt (torso)** stay visible at all times; arms and
  legs may pass over or under someone else. Characters are not shrunk to make room.
- **Approach: head-to-toe rows** (option 1 of three, below).

## Approaches considered

1. **Head-to-toe rows (picked).** Keep the computed layout, drop the layers: sleepers lie in rows,
   head direction alternating, each row shifted so heads fall into the gaps of the row in front.
   Legs overlap the neighbour's legs; a head may rest on someone's legs. Works for any group size and
   stage width with the smallest change. Risk: looks a bit tidy, countered by pose variety.
2. **Star (feet in the middle, heads out).** Cute from above, but the scenes are seen almost from the
   front: heads at the back would hide behind the bodies in front, against the rule.
3. **Hand-made compositions per group size (1 to 12).** Prettiest, but twelve compositions to tune in
   seven decors plus a fallback above 12.

## Design

- `pileSlots` becomes a head-to-toe layout: no stacking layer (all sleepers on the ground, a small lift
  only where a head rests on legs), rows in depth, alternating `dir`, rows shifted by half a slot so
  heads and torsos never sit in front of or behind another's head and torso as seen by the camera.
  More rows in depth when the stage is narrow; characters keep their size.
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
- Group sizes 1 to 12 tested (D72: larger shown, untested); stages one, three and seven days wide, on
  desktop and phone; no character in the festival-bar band or off stage (006 US acceptance 4).
- ADR-0009/0010: no lower resolution, no new draw cost.

## Tests (bugfix rule: two at least, red before green)

- **Regression:** for each scene, group size 5, the screen-space boxes of each sleeper's head and torso
  (projected through the stage camera) are not covered by any nearer sleeper. Fails on today's pile.
- **Robustness:** same check for group sizes 1 to 12 at one, three and seven days wide, desktop and
  phone 375 px (the hardest: 12 people on a one-day phone stage).
- Existing `pileSlots` unit tests follow the new layout; `npm run scenes` and `npm run screenshots`
  captures of the after ambiance are opened and checked by eye.

## Left to the builder

- Exact slot spacing, row shift and head lift; how the screen-space check models the head and torso
  boxes (from the character's measured parts, not guessed numbers).
- The set of variety touches, as long as they never cover a head or a torso.
