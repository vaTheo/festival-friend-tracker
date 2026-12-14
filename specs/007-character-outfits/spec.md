# Feature Specification: Character outfits

**Feature Branch**: `007-character-outfits`
**Created**: 2026-12-11
**Status**: Draft
**Input**: User description: "Each person customises their own scene character: shirt in a colour of their choice or topless, plus outfit items from a list of 15 psytrance festival items, chosen in a character picker with a live preview and arrows to switch each feature. Built after feature 006 is finished."

## Clarifications

### Session 2026-12-11 (owner decisions)

- D78: after feature 006 is done, each person can customise their character: the shirt (a colour of their choice, or topless) and outfit items, in a character picker with arrows to switch each feature. "I would like a colorful con elf hat".
- The owner kept all 15 proposed items: colourful pointy elf hat, totem on a pole, bouncing alien antennae, kaleidoscope glasses, mushroom hat, fairy or butterfly wings, glowing poi, patterned bucket hat, flower crown, LED cat ears, inflatable flamingo ring, chai cup, glow-stick bracelets, unicorn backpack, didgeridoo. Feather headdresses are left out on purpose (culturally sensitive).
- The owner asked for no questions during the build; the calls below are made by the session and listed in the final report so the owner can change them.

### Session 2026-12-11 (session calls, owner may revisit)

- Superseded by D81 below (was: one item per body place).
- The shirt has three kinds of choice: "Ma couleur" (the person's colour, the default), one of the 12 app colours, or "Torse nu".
- The top hat and the bandana that characters wear today stay in the head list, so nobody loses a look they had.
- Superseded by D81 below (was: a surprise look for people who never chose).

### Session 2026-12-11 (owner answers, D81)

- One item per person in total, chosen from all 18 items: "No one item per person is fine, ppl can chose from all items".
- Shirt: "Ma couleur", one of the 12 app colours, or "Torse nu": "YES".
- People who never choose get no outfit: a plain character in their own colour, no item. "PPl that does not chose get no outfit, they must chose". The random accessories characters wear today (crown, bandana, top hat, fringe) go away; the app invites each person to dress their character, without blocking anything.
- Hand items are set aside during two-hand acts: "ok".
- Dots, bars and name bubbles keep each person's colour: "yes ok".
- The research notes in `research-notes/` were written before D81 and assume one item per place and a surprise look: D81 replaces both.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Dress up my character (Priority: P1)

A friend opens the character picker for their person. A large preview of their character stands in the middle, moving gently. Two rows, "Haut" (shirt) and "Accessoire" (the one item, or "Rien"), show the current choice by name, with a left arrow and a right arrow. Pressing an arrow switches to the previous or next choice, and the preview changes at once. "Enregistrer" saves the outfit; "Annuler" leaves it unchanged.

**Why this priority**: it is the whole feature: without the picker nobody can choose anything.

**Independent Test**: open the picker for Théo, switch the "Accessoire" row to the elf hat and the shirt row to "Torse nu", save, and check that the preview, then every scene with Théo, show the elf hat and the bare torso.

**Acceptance Scenarios**:

1. **Given** the picker is open, **When** the person presses the right arrow of the "Accessoire" row three times, **Then** the row shows the third item by its French name and the preview wears it.
2. **Given** the "Accessoire" row shows the last item, **When** the person presses the right arrow, **Then** the row wraps to "Rien" (nothing), and the left arrow from "Rien" wraps to the last item.
3. **Given** changes in the picker, **When** the person presses "Annuler" or closes the picker, **Then** nothing is saved and every scene keeps the previous outfit.
4. **Given** changes in the picker, **When** the person presses "Enregistrer", **Then** the outfit is saved, the picker closes, and every scene where that person appears shows the new outfit within one second, without reloading.
5. **Given** the picker is open, **When** the person presses "Au hasard", **Then** both rows take a random choice and the preview shows it; nothing is saved until "Enregistrer".

---

### User Story 2 - Outfits come alive in the scenes (Priority: P1)

The chosen items show on the character in every scene, at every stage size, in the calendar and in the festival card, and they move with the character: the elf hat's bell swings, the antennae bounce, the wings flap, the LED cat ears glow after sunset, the poi spin during solos, the flamingo ring is worn even in the water.

**Why this priority**: an outfit that does not show, or looks stiff, makes the picker pointless.

**Independent Test**: give each of the 18 items to someone in turn and look at every scene with that person, alone and in a group of 8, on desktop and phone.

**Acceptance Scenarios**:

1. **Given** Léa wears the elf hat, **When** her character dances, **Then** the hat stays on her head and its tip and bell swing with the movement.
2. **Given** Sam holds the totem, **When** an act needs both of Sam's hands (juggling, passing clubs, drumming, a lift), **Then** the totem is set aside or planted for that act and comes back after, and the act still reads.
3. **Given** a character with wings or a backpack, **When** it turns, lies in the sleep pile or swims, **Then** the item follows the body and is never left floating.
4. **Given** the "after" ambiance, **When** characters with LED cat ears or glow-stick bracelets sleep, **Then** those items glow softly.
5. **Given** any item, **When** the stage is narrow (phone, one-day festival), **Then** the item is still drawn at the character's scale and never covers the festival bar band.

---

### User Story 3 - Everyone recognises everyone (Priority: P2)

Because the shirt no longer has to be the person's colour, people still need to tell who is who.

**Why this priority**: the group identifies friends by colour today; that must not break.

**Independent Test**: give two friends the same shirt colour and the same items, then check that the name bubble, the attendance dots and the festival bars still tell them apart.

**Acceptance Scenarios**:

1. **Given** Théo chose a green shirt, **When** someone hovers or taps his character, **Then** the name bubble shows "Théo" with his own colour as before.
2. **Given** any outfit, **When** the calendar shows attendance dots and bars, **Then** they keep each person's own colour, unchanged by the outfit.
3. **Given** a person chose "Ma couleur", **When** they later change their person colour on the People screen, **Then** the shirt follows the new colour.

---

### User Story 4 - The outfit follows the person on every device (Priority: P2)

The outfit belongs to the person, like their name and colour: it is saved on the device and shared with the group through the existing sync.

**Why this priority**: the group uses several phones and laptops; an outfit seen only on one device would confuse everyone.

**Independent Test**: with two devices joined to the same group, change Léa's outfit on one, sync, and see it on the other.

**Acceptance Scenarios**:

1. **Given** a joined group, **When** an outfit is saved on one device, **Then** the other devices show it after their next sync.
2. **Given** data saved before this feature, **When** the app opens it, **Then** every person shows as a plain character in their own colour with no item, and nothing is lost or rewritten until someone saves an outfit.
3. **Given** two devices change the same person's outfit offline, **When** both sync, **Then** the latest save wins, as for names and colours today.

---

### User Story 5 - Easy to reach, easy to use everywhere (Priority: P3)

The picker opens from the People screen (a "Personnage" button on each person) and from the identity button ("Je suis : …") for one's own character. It works with a mouse, a keyboard, a screen reader and a phone.

**Why this priority**: it widens access but the feature works without it once the picker opens from one place.

**Independent Test**: open the picker from both places, then use it with the keyboard only and at 375 × 812.

**Acceptance Scenarios**:

1. **Given** the People screen, **When** the person presses "Personnage" on Léa's line, **Then** the picker opens for Léa.
2. **Given** the identity button shows "Je suis : Théo", **When** the person opens its menu and chooses "Mon personnage", **Then** the picker opens for Théo.
3. **Given** the keyboard only, **When** the person tabs through the picker, **Then** each arrow is a button with a label such as "Accessoire : suivant", the current choice is announced, and Escape cancels.
4. **Given** a phone at 375 × 812, **When** the picker is open, **Then** the preview and all rows fit without horizontal scroll and each arrow is at least 44 × 44 px.

### Edge Cases

- A person is deleted while their picker is open: the picker closes without saving.
- Reduced motion: the preview stands still in a neutral pose; items do not swing or bounce; choices still change at once.
- No WebGL: the picker shows the choice names and a short plain-text description instead of the preview; saving still works.
- 13 or more people all wearing wings or totems on one stage: the stage stays readable and within the frame budget.
- An outfit saved by a newer version of the app with an unknown item: the unknown item is shown as "Rien" and kept unchanged in the data.
- A person with no outfit yet: plain character in their own colour; the invitation to dress it shows (FR-021) but nothing is blocked.
- Same item chosen by everyone: allowed; the name bubble tells people apart.
- Topless characters: a plain cartoon torso in the character's skin tone, nothing more.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each person MUST have an outfit made of a shirt choice and at most one item, chosen from all 18 items of FR-003, or "Rien".
- **FR-002**: The shirt choice MUST be one of: "Ma couleur" (the person's colour, default), one of the 12 app colours, or "Torse nu".
- **FR-003**: The items MUST be (French name, the body place it attaches to): "Bonnet de lutin" (head), "Chapeau champignon" (head), "Bob à motifs" (head), "Couronne de fleurs" (head), "Oreilles de chat lumineuses" (head), "Antennes d'alien" (head), "Haut-de-forme" (head), "Bandana" (head), "Lunettes kaléidoscope" (face), "Totem" (hand), "Poi lumineux" (hands), "Tasse de chaï" (hand), "Didgeridoo" (hands), "Ailes de fée" (back), "Sac licorne" (back), "Bouée flamant rose" (waist), "Bracelets fluo" (wrists), "Bonnet étoile" (head, added by feature 015). The "Accessoire" row cycles through them in this order, then "Rien".
- **FR-004**: The picker MUST show a live preview of the character and two rows, "Haut" and "Accessoire", each with the current choice's French name, a previous arrow and a next arrow; arrows MUST wrap around.
- **FR-005**: Every change in the picker MUST show on the preview within 100 ms; nothing MUST be saved before "Enregistrer".
- **FR-006**: The picker MUST offer "Au hasard" (random shirt and item, not saved), "Enregistrer" and "Annuler"; closing the picker any other way MUST behave like "Annuler".
- **FR-007**: The picker MUST open from a "Personnage" button on each person of the People screen and from "Mon personnage" in the identity menu.
- **FR-008**: A saved outfit MUST show on that person's character in every scene, ambiance and stage size, in the calendar and in the festival card, within one second and without reload.
- **FR-009**: Items MUST follow the body in every pose (dance, walk, swim, sleep pile, lifts, falls) and MUST never float detached or cover the festival bar band.
- **FR-010**: Items MUST have their own small motion where described: elf hat tip and bell swing, antennae bounce, wings flap, poi spin during solos, chai cup sipped in quiet moments, didgeridoo played in Le camp's drum circle; LED ears and glow-stick bracelets glow in the "after" ambiance; reduced motion MUST stop these motions.
- **FR-011**: When an act needs both hands, a hand item MUST be set aside (planted, hung or tucked) for that act and come back after; the act MUST read as before.
- **FR-012**: A person who never saved an outfit MUST show as a plain character: shirt in their own colour, no item. The seeded random accessories of features 003 and 006 MUST be removed.
- **FR-013**: The attendance dots, festival bars and name bubbles MUST keep each person's own colour whatever the outfit; "Ma couleur" MUST follow a later change of the person's colour.
- **FR-014**: The outfit MUST be stored with the person and shared through the existing group sync with the same "latest save wins" rule as the person's name and colour.
- **FR-015**: Data saved before this feature MUST open unchanged; an unknown item MUST show as "Rien" and be kept as it was in the data.
- **FR-016**: The picker MUST work with mouse, touch, keyboard (Escape cancels) and screen reader; each arrow MUST have a French label naming the feature and the direction; touch targets MUST be at least 44 × 44 px.
- **FR-017**: The picker MUST fit 375 × 812 and 1280 × 800 without horizontal scroll.
- **FR-018**: Without WebGL the picker MUST still list and save choices, without the preview.
- **FR-019**: Visible texts MUST be French; colours MUST come from the app's design tokens.
- **FR-020**: Each scene's `SCENE.md` MUST say how hand items are handled in its acts.
- **FR-021**: While the person the app identifies as "me" has no saved outfit, the identity button and that person's line on the People screen MUST show a small invitation ("Habille ton personnage") that opens the picker; it MUST never block any other action and MUST disappear once an outfit is saved.

### Key Entities

- **Outfit**: belongs to one person. Shirt choice ("Ma couleur", one of the 12 app colours, or "Torse nu") and one item or "Rien". Absent until the person first saves; then shared with the group like the rest of the person.
- **Item**: one of the 18 wearable things of FR-003, with the body place it attaches to, its French name and its small motion.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A friend can open the picker, put on the elf hat and save in under 30 seconds on a phone.
- **SC-002**: All 18 items and the three shirt kinds show correctly in all seven scenes, in the three ambiances, at narrow, medium and wide stage sizes (checked by captures).
- **SC-003**: A saved outfit appears on every device of the group after one sync, and in every scene of the saving device within 1 second.
- **SC-004**: With 16 festivals on screen and every character wearing an item (the costliest items: wings, totem, poi), the page costs at most 10 % more than the same page in feature 006's measurement.
- **SC-005**: No item ever covers the festival bar band or leaves its stage, in any scene, at any size (checked automatically).
- **SC-006**: Two friends with the same outfit are told apart by the name bubble and the dots in 100 % of cases.
- **SC-007**: Opening old data shows every person as a plain character in their own colour and loses nothing.

## Assumptions

- Feature 006 (living scenes) is finished and merged first; this feature builds on its characters, scenes, click bubbles and sync.
- Anyone in the group can edit any person's outfit, as anyone can edit names and colours today; there are no accounts.
- People are stored with free-form data in the group's backend, so no backend change is expected; the plan confirms it.
- The 12 app colours are the person colours already offered on the People screen.
- Items are drawn in the same simple cartoon style as the characters, with few shapes each, so the page stays light.
- The real-phone check is done by the owner after release, as for feature 006.
