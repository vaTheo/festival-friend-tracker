# Feature Specification: Shirt colour is the dot colour

**Feature Branch**: `009-shirt-dot-colour`
**Created**: 2026-12-12
**Status**: Draft
**Input**: User description: "The shirt colour and the dot are linked: choosing a shirt colour also changes the person's dot; to choose your dot colour you choose your shirt colour. Torse nu gives a white dot."

## Clarifications

### Session 2026-12-12 (owner decisions D88, D89)

- The shirt colour and the person's dot (pastille) are one setting: "when you choose a shirt color it change also the dot. They are linked, to choose the color of your dot you must choose the color of the shirt".
- "Torse nu will be a white color": a topless character has a white dot.
- "Fine for the rest" of the calls proposed by the session, listed below.
- This replaces feature 007's rule that dots keep the person's colour whatever shirt is worn (007 FR-013) and the constitution principle V amendment made for it (version 3.1.0).
- Feature number 009 because the owner has a local branch `008-inclusive-wording` in progress.

### Session 2026-12-12 (more colours, D90)

- The owner asked to add colours in the meantime ("we could add colors") and accepted the session's proposal: 8 new colours, 20 in total, and tap swatches in the picker next to the arrows ("Yes perfect"). White stays reserved for the topless dot.
- The 8 new colours, in this order after the existing 12: Jaune `#EAB308`, Corail `#F43F5E`, Fuchsia `#C026D3`, Indigo `#4F46E5`, Bleu ciel `#38BDF8`, Menthe `#34D399`, Lime `#A3E635`, Noir `#171717`. A colour that fails the rules of FR-014 is nudged, not dropped.

### Session 2026-12-12 (calls the owner accepted)

- The "Haut" row of the picker offers the 20 app colours and "Torse nu"; the "Ma couleur" choice goes away, since the shirt is always the person's colour.
- The colour swatches of the People screen stay; they change the same colour as the shirt row.
- Two friends may choose the same colour; the name bubble tells them apart, as today.
- Stored outfits whose shirt colour differs from the person's colour simply set the person's colour.
- While topless, the person's colour is kept underneath, so choosing a colour again restores it.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Choose my colour by choosing my shirt (Priority: P1)

In the character picker, the "Haut" row shows the shirt colour. Pressing an arrow moves to the previous or next colour, the preview shirt changes at once, and so does a small dot next to the row, which is the dot the person will have everywhere. "Enregistrer" saves it: from then on the person's dot, in the calendar bars, the attendance dots, the name bubbles and the People screen, and the shirt of their character in every scene, are that colour.

**Why this priority**: it is the whole request: one place to choose one colour.

**Independent Test**: open the picker for Léa, move the "Haut" row to orange, save, and check that Léa's dots and her scene characters are orange, without reloading.

**Acceptance Scenarios**:

1. **Given** the picker is open on Léa (green), **When** she presses the next arrow on "Haut" until orange and presses "Enregistrer", **Then** her dot is orange on every festival bar, in every attendance list and on her name bubble, and her scene characters wear an orange shirt, within one second and without reload.
2. **Given** a changed shirt colour in the picker, **When** the person presses "Annuler" or closes the picker, **Then** the dot and the shirt keep their previous colour.
3. **Given** the "Haut" row, **When** the person looks at its choices, **Then** they are the 20 app colours then "Torse nu", by name, with no "Ma couleur".
4. **Given** the picker is open, **When** the person taps a swatch under the "Haut" row, **Then** the shirt and the dot colour jump to it at once, and the row shows its name.
5. **Given** the picker is open, **When** the person moves the "Haut" row, **Then** a small dot beside the row shows the colour the dot will have, and it follows the row at once (white for "Torse nu").

---

### User Story 2 - Topless means a white dot (Priority: P1)

Choosing "Torse nu" gives the character a bare torso and the person a white dot everywhere. The colour the person had is not lost: choosing a colour again brings it back.

**Why this priority**: it completes the rule for the one shirt choice that is not a colour.

**Independent Test**: choose "Torse nu", save, check the dots are white and the torso bare; choose orange, save, check the dots are orange; choose "Torse nu" again, then "Annuler" the colour change flows, check nothing was lost.

**Acceptance Scenarios**:

1. **Given** Sam (orange) saves "Torse nu", **When** the calendar and the scenes redraw, **Then** Sam's dots are white and visible against the light page and the bars, and his characters have a bare torso.
2. **Given** Sam is topless, **When** he later picks the shirt colour orange and saves, **Then** his dots and shirt are orange again.
3. **Given** Sam is topless, **When** he changes his colour on the People screen, **Then** he stays topless with a white dot, and the new colour shows as soon as he picks a shirt colour.
4. **Given** a white dot, **When** a screen reader reads it, **Then** it announces the person's name, as for any dot.

---

### User Story 3 - One setting, two places (Priority: P2)

The colour swatches of the People screen and the "Haut" row of the picker change the same colour. Whichever place is used, the other follows.

**Why this priority**: today there are two ways to set the colour; they must never disagree.

**Independent Test**: change Léa's colour with a People-screen swatch, open her picker and check the shirt row shows it; change it in the picker and check the swatch.

**Acceptance Scenarios**:

1. **Given** Léa picks the blue swatch on the People screen and saves, **When** she opens her picker, **Then** the shirt row shows blue and the preview wears a blue shirt.
2. **Given** Léa saved an orange shirt in the picker, **When** she opens her line on the People screen, **Then** the orange swatch is the chosen one.
3. **Given** two devices, **When** one changes the colour in the picker and the other changes it with a swatch at the same time, **Then** the latest save wins on both after a sync, with the dot and the shirt still equal.

---

### User Story 4 - Old data keeps working (Priority: P2)

Outfits saved with feature 007 open without loss: a stored shirt colour becomes the person's colour; "Ma couleur" simply means the person's colour as before.

**Why this priority**: data saved on the owner's devices must never be lost or broken.

**Independent Test**: open a document saved with feature 007 containing every kind of shirt choice and check each person's dot and shirt.

**Acceptance Scenarios**:

1. **Given** a person with the shirt "Ma couleur", **When** the app opens, **Then** their dot and shirt are their person colour, as before.
2. **Given** a person whose stored shirt colour differs from their person colour, **When** the app opens, **Then** the shirt colour becomes the person's colour for dots and scenes, and nothing else changes.
3. **Given** a person stored as topless, **When** the app opens, **Then** they are topless with a white dot and their person colour is kept.
4. **Given** data saved by a newer version of the app with an unknown shirt value, **When** the app opens, **Then** the person shows their own colour and the unknown value is kept untouched in the data.

---

### User Story 5 - Friends are still told apart (Priority: P3)

Because friends may choose the same colour, the name bubble and the festival card still tell them apart.

**Why this priority**: colour alone no longer identifies a person once colours can be shared, as was already the case in feature 007.

**Independent Test**: give two friends the same colour and check that hover or tap shows each name.

**Acceptance Scenarios**:

1. **Given** Léa and Sam both pick orange, **When** someone hovers or taps either character, **Then** the bubble shows the right name.
2. **Given** the same two friends, **When** the festival card lists who comes, **Then** each is listed by name next to their dot.

### Edge Cases

- A white dot on a light background or a light bar: it MUST stay visible (an outline), in the calendar, the card, the People screen and the picker.
- A person deleted while their picker is open: the picker closes without saving, as before.
- A person with no saved outfit: a plain character in their colour, unchanged; the "Habille ton personnage" invitation still shows.
- Two devices editing the same person offline: the latest save of the whole person wins, as for name and colour.
- Reduced motion, no WebGL: unchanged; the preview text names the shirt colour or "Torse nu".
- Print: the white dot keeps its outline so it prints.
- A person whose colour is changed on the People screen while their picker is open elsewhere: the next save wins; nothing is half-applied.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The picker's "Haut" row MUST offer the 20 app colours, in the order of the People-screen swatches, then "Torse nu"; the arrows MUST wrap around; "Ma couleur" MUST be removed.
- **FR-002**: Saving a shirt colour MUST set the person's colour to it: every dot (festival bars, attendance lists, name bubbles, the identity button, the People screen, the picker) and every scene character's shirt MUST then show that colour, within one second and without reload.
- **FR-003**: Saving "Torse nu" MUST give the character a bare torso and the person a white dot everywhere, while the person's colour is kept so that choosing a colour again restores it.
- **FR-004**: The picker MUST show, beside the "Haut" row, the dot the person will have, following the row at once; cancelling or closing MUST change nothing.
- **FR-005**: The People-screen colour swatches MUST change the same colour as the shirt row: a swatch change sets the shirt colour, and a shirt change moves the swatch; a topless person stays topless with a white dot.
- **FR-006**: Two people MAY have the same colour; names MUST still identify them in name bubbles, the card and the People screen.
- **FR-007**: The white dot MUST be visible on every background it appears on and MUST keep announcing the person's name to a screen reader.
- **FR-008**: The colour change MUST be saved and shared like any change to the person (name, colour), with the same "latest save wins" rule; the dot and the shirt MUST never disagree after a sync.
- **FR-009**: Data saved with feature 007 MUST open without loss: "Ma couleur" reads as the person's colour; a stored shirt colour becomes the person's colour; a topless outfit keeps its person colour; an unknown shirt value from a newer version MUST be kept untouched and shown as the person's colour.
- **FR-010**: A person with no saved outfit MUST show as a plain character in their colour, as today.
- **FR-011**: Constitution principle V MUST be reworded: a person's colour appears only on things that stand for that person, which includes that person's own scene character's shirt; the white dot of a topless person is the one stated exception; the 3.1.0 text allowing a shirt colour unrelated to the person's colour MUST be removed (new version recorded).
- **FR-012**: The UI contract (`specs/001-festival-calendar-ui/contracts/ui.md`), the 007 contracts and the picker's French labels MUST be updated, and every test of feature 007 that assumed the dot keeps the person's colour while the shirt differs MUST be rewritten for the new rule.
- **FR-013**: Visible texts MUST stay in French; colours MUST come from the app's design tokens, the white dot included.
- **FR-014**: The 20 person colours are the existing 12 followed by Jaune, Corail, Fuchsia, Indigo, Bleu ciel, Menthe, Lime and Noir (hex values in the clarifications); each MUST be readable as a small dot on white (a thin darker outline is allowed for the light ones), MUST be at least 60 RGB away from every scene decor colour (so nothing in a scene reads as a person), and MUST have a French name used as the accessible label of its swatch; the People-screen swatches, the picker, the data checks and every test that assumed 12 colours MUST follow.
- **FR-015**: The picker MUST also show the 20 colours and "Torse nu" as small round swatches under the "Haut" row, tappable directly (at least 44 × 44 px touch area), kept in step with the row's arrows, usable by keyboard and screen reader as one group, and fitting 375 × 812 without horizontal scroll.

### Key Entities

- **Person colour**: one of the 20 app colours, the single source for the dot and the shirt; changed by the picker's "Haut" row or by a People-screen swatch; kept while the person is topless.
- **Shirt choice**: "Torse nu" or "wear my colour"; when worn, the shirt is the person colour. Part of the person's outfit, shared with the group like the rest of the person.
- **Displayed dot colour**: the person colour, or white while the person is topless; derived, never stored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A friend changes their colour (dot and shirt) in under 15 seconds on a phone, by moving the "Haut" row and saving.
- **SC-002**: After a save, 100 % of the dots shown (bars, lists, bubbles, identity button, People screen) and of the scene shirts show the new colour within 1 second on the saving device and after one sync on the others.
- **SC-003**: In all seven scenes, at every stage size and in every ambiance, no character's shirt colour disagrees with that person's dot (checked by pixels and by data).
- **SC-004**: A topless person's white dot is visible (contrast of its outline at least 3:1 against every background it sits on) in 100 % of places it appears.
- **SC-005**: Opening data saved with feature 007 loses nothing: every person's dot and shirt are as specified in FR-009, and nothing is rewritten until someone saves.
- **SC-006**: All 20 colours pass the readability and decor-distance checks, and each appears correctly on a dot and on a character shirt in all seven scenes.

## Assumptions

- The 20 app colours of the People screen stay the only person colours; white is a derived display colour, never a stored person colour.
- Feature 007 is merged (main at `3267e8b` or later); this feature changes its rule and tests.
- The "Torse nu" torso and bare sleeves are unchanged from feature 007.
- Real-phone checks are done by the owner after release, as for features 006 and 007.
- No backend change is expected: the person's data already travels with the group sync.
