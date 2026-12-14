# Feature 011: the unicorn backpack shows from the front

**Created**: 2026-12-14 · **Status**: approved by the owner ("oui vas-y, construis-le et merge") · backlog item 3

## Why

Owner: "le sac licorne n'est pas ok … oui c'est ça le problème et la tête n'est pas sur le sac à dos". From the front (how every character is seen) only two violet straps show; the unicorn head sits behind the character's head and floats instead of being part of the bag (capture: picker, Léa, before this feature).

## Approaches

- **A. Taller bag, unicorn head on top of it (chosen by the owner).** The bag rises above the right shoulder; the head grows out of its flap, beside the character's head. Keeps a backpack and reads at calendar size.
- B. Bag worn on the front: fully visible but no longer a backpack, and it hides the shirt colour, which is the dot colour (009).
- C. Slung on one hip: visible but takes a hand, so it must be set aside in two-hand acts.

## Requirements

- **FR-001** Seen from the front (picker preview, festival card, calendar scenes), the unicorn is visible: its white head, yellow horn and mane show beside the character's head, above the right shoulder (the character's right, as today).
- **FR-002** The head is attached to the bag: it sits on the top of the bag (its flap); there is no gap between head and bag.
- **FR-003** The head is about a third of the character's head (head radius 0.2 → unicorn head radius about 0.065 to 0.075).
- **FR-004** Colours unchanged: white bag and head, yellow horn, pink and violet mane, ink eyes, white muzzle, violet straps, pink pocket.
- **FR-005** It sways a little with the character's motion (dance, walk); with reduced motion it is still.
- **FR-006** It never enters the festival bar band above a stage (same rule as the other items, f7-pixels "no item in the bar band").
- **FR-007** It hides neither the character's face nor the shirt front (the shirt colour is the dot colour, 009).
- **FR-008** Nothing stored changes: item id `unicorn-backpack`, label "Sac licorne", place `back`. Existing behaviour stays: hidden while lying face up, hidden when another back item takes the slot, the picker portrait still turns its back for about 1.2 s.

## Success criteria

- **SC-001** A test that fails on main shows unicorn pixels visible from the front in the picker preview and in at least one festival scene.
- **SC-002** The bar-band pixel test passes for every scene with the unicorn worn.
- **SC-003** Before/after captures reviewed at 2x; the `SCENE.md` files that mention the unicorn backpack are updated.
