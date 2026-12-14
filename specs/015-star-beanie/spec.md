# Feature 015: the star beanie (« Bonnet étoile »)

**Created**: 2026-12-14 · **Status**: approved by the owner ("oui vas-y, construis-le") · backlog item 8

## Why

Owner: "rajoute un chapeau étoile … il faut imaginer un bonnet avec 3 points d'étoile jaunes dessus … le bonnet est blanc avec un dégradé vers le jaune". A new outfit item to dress up a character.

## Approaches

- **Chosen: a new head item built like the existing ones** (merged vertex-coloured geometry on the head anchor, with a moving part like the alien antennae). Same look, picker, storage and tests as the 17 items.
- Rejected: a texture-mapped hat (no other item uses textures; breaks batching and the Golden Hour token rule) and a reshaped elf hat (the owner wants a new item, not a change to the elf hat).

## Requirements

- **FR-001** New item key `star-beanie`, place `head`, label « Bonnet étoile », appended at the end of the item list (after « Bracelets fluo »), so the « Accessoire » row reads « Rien » then 18 items. Description for the picker's screen-reader text in the existing style (« un bonnet blanc qui jaunit vers le haut, surmonté de trois branches d’étoile. »).
- **FR-002** Look: a beanie sitting snugly on the head; white at the brim, with a vertical gradient to yellow towards the top; three yellow star points rising from the top: one upright in the middle, two leaning outwards on each side, like the top of a star. The gradient is drawn as bands of existing palette colours (white, sand, glow, sun), because colours come only from the palette (constitution V).
- **FR-003** Colours from the existing palette constants only (white and the yellow already used by items, constitution V). If the yellow is closer than the project's item rule allows to the person colour « Jaune » or « Chartreuse », nudge the item yellow as 009 did for other items.
- **FR-004** The three points sway a little when the character moves (dance, jump), like the alien antennae; still under reduced motion.
- **FR-005** Visible from the front at calendar-row size; never enters the festival bar band above a stage (f7-pixels rule); hides neither the face nor the shirt.
- **FR-006** Stored and synced like the other items; no change to the stored format; old data opens unchanged.

## Success criteria

- **SC-001** Unit tests red before the change, green after: the list has 18 unique items ending with `star-beanie`; the geometry has three points above the beanie; the points sway while dancing and are still under reduced motion.
- **SC-002** E2E: « Bonnet étoile » can be chosen in the picker, saved, and shows on the character (beanie pixels from the front in the picker and in a festival scene); the bar-band test passes for every scene with the beanie worn.
- **SC-003** Captures at 2x reviewed; docs updated where items are listed or counted (007 spec/data model/contracts, UI contract, book, `SCENE.md` outfit sections).
