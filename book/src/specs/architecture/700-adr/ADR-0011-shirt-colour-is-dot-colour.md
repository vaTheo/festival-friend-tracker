# ADR-0011 — The Shirt Colour Is the Dot Colour

Status: Accepted (feature 009 "shirt colour is the dot colour"; spec, plan and research R1 to R19 in `specs/009-shirt-dot-colour/`; owner decisions D88 to D91)

## Context

Feature 007 let a person pick a shirt colour in the outfit picker that could differ from `Person.color`,
the colour of their dots. The dot and the character then disagreed, and "Ma couleur" made a third
meaning. The owner wants one colour per person: what you see on the dot is what the character wears.

## Decision

- **One colour.** `Person.color` is the dot colour and the shirt colour. The palette grows from 12 to 20
  colours (`PERSON_COLORS`, `COLOR_NAMES`); no white swatch.
- **Topless.** "Torse nu" (`outfit.shirt = 'bare'`) keeps `Person.color` and gives a white dot
  (`dotColour`, `BARE_DOT`). A white or light dot (under 3:1 on white, `needsDotEdge`) gets a 1 px ink
  border (`DOT_EDGE`) inside its sand ring.
- **Stored shape unchanged.** `fft:data` stays at version 4 and the sync payload and server are
  untouched. Writers write `'own'` or `'bare'` only; a palette hex shirt of 007 is a legacy value read as
  the person colour by `shirtAsColour`, applied at the end of `personSchema` (local read, re-read before a
  save, every pulled row). Reading writes nothing.
- **Picker.** The "Haut" row is the 20 colours then "Torse nu" ("Ma couleur" is gone), with an `outfit-dot`
  and a `shirt-swatches` radiogroup. "Enregistrer" saves colour and outfit in one change.
- **Palette rule (FR-014).** Every person colour stays at least 60 RGB from the decor, outfit and item
  colours. Six new colours are nudged within their name; Noir passes by taking `SCENE_CLEAR` (never
  visible) out of `SCENE_DECOR_COLORS` and moving the animal `EYE`. Constitution V moves to 3.2.0 (MINOR:
  the dot colour rule is widened, no principle removed).

## Consequences

- A 007 shirt colour that differs from the person colour is lost at the next save (accepted, D91).
- A device still on 007 shows a topless person's dot in their colour, and lists 12 colours.
- Moutarde gains the dot border; a few item colours may have moved to keep the 60 RGB rule.
- Dots, bars, lists, the identity button and every scene shirt take one colour source, so they cannot
  disagree after a sync (latest save wins for the whole person).
- Amends ADR-0005 (dots) and ADR-0010 (shirt data).

## Added after 009

- The owner added the standard CSS chartreuse `#7FFF00` ("Chartreuse") as a 21st colour, after Noir;
  the "Haut" row has 22 choices. It is kept exact: it passes the 60 RGB rule with no constant moved
  (nearest: lime `#A7E22E`, 67.5), and at 1.30:1 on white its dot draws the ink edge.
