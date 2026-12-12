# ADR-0010 — Outfit Items in the Scene Engine

Status: Accepted (feature 007 "character outfits"; plan and research R1 to R33 in `specs/007-character-outfits/`)

## Context

Feature 006 drew every friend with a shirt in their colour and an accessory drawn from a seed on the
person id: nobody chose it. The owner wants each person to dress their own character, and to see it in
every one of the seven scenes, in every ambiance, on every stage size, without the scenes getting more
expensive or the items poking into the festival bars (owner decisions D78, D81, D82).

## Decision

- **Data.** One optional `outfit` per person: `{ shirt, item }`, shirt = `own` (worn in the person's colour) or `bare` (topless; amended by [ADR-0011](ADR-0011-shirt-colour-is-dot-colour.md): "Ma couleur" and the per-shirt hex are gone, the person colour is the shirt colour); item = `none` or one of 17. One item per
  person. No outfit means a plain character; nothing is derived from a seed. `fft:data` goes to
  version 4 with tolerant reading, and the outfit travels inside the person's sync data (server unchanged).
- **Items belong to the engine, not to the scenes.** The engine draws the 17 items on body anchors and a
  `dress` pass places them each frame. A scene only says which hands it uses (`busyHands`) and when an item
  has a move (`itemMoment`); everything else (sockets for a busy hand, posture, level ring, ceiling fit)
  is an engine rule shared by the seven scenes.
- **Busy hands and sockets.** A hand item is held when a hand is free and goes to a body socket otherwise
  (a two-hand item needs both hands free).
- **Under the bars.** Tall items are fitted under the festival bar band by the engine (tilt, then set aside).
- **Cost.** Each item is one merged vertex-colour geometry shared by all wearers, batched with the cast:
  no draw call per wearer on either drawing path. The cost against 006 is measured in the same run
  (`specs/007-character-outfits/performance.md`).
- **Seeded accessories are removed.** The `person:<id>:accessory` stream and the scene overrides that
  forced or banned accessories are gone; skin, hair and pants keep their stream, so faces do not change.
- **Colour.** A shirt is a person colour or topless, which amends constitution V (3.1.0). Item colours are
  constants in `src/domain/golden-hour.ts`.
- **Picker preview** is a scenario of the same engine on the shared warm card engine, not a second canvas.

## Consequences

- Scenes look barer at release, until people dress up.
- A new item is one catalogue entry, one geometry and its motion rules; no scene changes unless it needs hands.
- Every scene has an "Outfit items" paragraph in its `SCENE.md`, checked by unit tests against the code.
- An item key from a newer app shows as "Rien" and is kept, never lost.
- A held long item tilted under the bars leans inwards, or goes on the back, rather than cross a stage side (T167).
