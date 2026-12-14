# Feature Specification: Living scenes

**Feature Branch**: `006-living-scenes`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "Feature 006 'living scenes': replace the calendar's festival scenes with seven living scenes ported from the prototype (approach A: move the prototype engine, the 7 scenarios and the measured savings into the app, remove the old scene engine, clean code). Carry every owner decision D36-D71 and every finding from the dossier, scenes.md, performance.md and ADR-0009."

Sources this spec is bound to: the shared scene rules in [scenes.md](./scenes.md), one plain-words file per scene under `src/features/scenes/scenarios/<scene>/SCENE.md`, the optimisation study in [performance.md](./performance.md) with its raw reports in [measurements/](./measurements/), and ADR-0009 (scene quality floor and power). Owner decisions are quoted as D36 to D71 (task dossier). Builds on features 001 to 005, which are delivered; it replaces the scenes of feature 003 (ADR-0006 single overlay, ADR-0007 batching) while keeping their promises: decoration only, never blocking input, usable without WebGL.

## Clarifications

### Session 2026-12-11 (owner decisions taken before this spec)

- Q: What is wrong with today's scenes? → A: The look is liked, but the characters all face one way, never move together and are not funny; scenes are too small; the cast does not match who comes (D36, D37).
- Q: How many characters? → A: Nobody comes → no character and a fully still scene; exactly one character per person who comes, in that person's colour; no extra characters (D36, D40).
- Q: What do the characters do? → A: Dance together, turn around each other, play games and circus acts, alone or together; a click does something funny (D37).
- Q: Background? → A: A dense still picture plus two or three moving parts in front (water, waterfall, flag) (D38, D43); colourful flowers in every scene (D54); small animals welcome (D42).
- Q: Someone cancels? → A: The character waves goodbye and walks off; for that moment there is one character more than people (D41).
- Q: Scene size? → A: Four week rows per page on a laptop (D44); phones show fewer rows, 2 or 3 scenes at most at once (D66); the session chose three week rows on phone (D71).
- Q: Which scenes? → A: All seven: Le cercle, Le spin jam, Le camp, La récré, Le festival vivant, La baignade, La parade (D45, D67).
- Q: Which festival gets which scene? → A: The app picks from the festival's details; the person who creates or edits the festival can change it (D46).
- Q: Motion and power? → A: Every visible scene moves at 12 pictures a second; the scene under the mouse gets the full show; empty and off-screen scenes draw nothing (D47, D68).
- Q: Who is who? → A: A name bubble on hover or click (D48).
- Q: Phones? → A: Everything on phones too, tap = click (D49, D66).
- Q: Dates? → A: The scene follows the calendar: before the festival the characters arrive and pitch tents, during it they play, after it they sleep in a pile (D50). Every viewer can switch a festival's ambiance to see all three; on load it follows the dates (D65).
- Q: Quality? → A: Never a lower drawing resolution; smooth edges; about 100 MB of extra graphics memory for smooth character edges is accepted (D63, D69).
- Q: More than 12 attendees on one festival? → A: Show all of them; untested above 12 is acceptable (D72).
- Q: How to build? → A: Move the prototype's engine, scenes and measured savings into the app, remove the old scene engine, clean code (D71).

### Session 2026-12-11 (plan research; session calls under D73, owner may revisit)

- Q: Do phones get scenes now or after a real-phone check? → A: Now (D66, D72 "ok if not tested"); the real-phone check is a release note. On repeated graphics loss, scenes first drop edge smoothing, then turn off.
- Q: What does "draw nothing" mean for empty or still scenes on one shared surface? → A: No scene is re-rendered; its cached still picture is copied back each frame, so nothing goes blank.
- Q: Reduced motion vs walk-ins and click reactions? → A: Reduced motion wins: joins and leaves swap the still picture at once, and a click shows only the name bubble.
- Q: How do an ambiance switch or a scene change look? → A: A short cross-fade (about 0.3 s). FR-008 covers cast changes only.
- Q: Decor colours vs person colours (constitution V)? → A: No decor colour (flowers and animals included) may be within the existing distance rule of a person colour; the flower and animal palettes are adjusted.
- Q: Narrow stages? → A: A stage narrower than about 40 px is not drawn; one narrower than about 90 px shows the decor only; the cast goes to the widest segment that can hold it, otherwise only to the card.
- Q: What does "remove the old engine" keep? → A: The building blocks the prototypes reuse (character bodies, props, skies, water, materials, single-surface renderer, stage measuring) move into the new engine; the 003 crowd, scene kinds, gags, jumps, intro and character cap are deleted.
- Q: Baseline for the power criterion? → A: The prototype "before" measurement of performance.md (16 scenes, one hovered); "idle" means tab hidden, no visible stage with attendees, or reduced motion.
- Q: Before/after acts? → A: Shared by the seven scenes: "before" = characters walk in with backpacks, drop them and pitch small tents, then wave; click = the backpack topples the character. "After" = asleep in a pile with floating "z"; click = that sleeper sits up, yawns and flops back. Described in scenes.md. (Amended by 013: a cuddly pile where every face stays visible, lying like spoons, some friends dozing sitting behind.)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - One character per friend who comes (Priority: P1)

A friend opens the calendar. Under each festival bar, the festival's scene shows exactly one little character per person marked "Je viens", each wearing that person's colour. A festival nobody comes to shows its decor only, perfectly still. When someone marks "Je viens", a character walks in from the nearest side and the others wave; when someone cancels, that character waves goodbye and walks off.

**Why this priority**: It is the owner's first complaint (D36): today's crowd does not match who comes, and a festival with no attendee still shows a crowd. Everything else builds on a correct cast.

**Independent Test**: Seed festivals with 0, 1, 2, 5 and 12 attendees; check the number and colours of characters on each stage; toggle "Je viens" and watch a character walk in or out.

**Acceptance Scenarios**:

1. **Given** a festival with no attendee, **When** the calendar shows it, **Then** its scene has no character and nothing in it moves.
2. **Given** a festival with three attendees, **When** the calendar shows it, **Then** its scene has exactly three characters, each with its shirt in one attendee's exact colour.
3. **Given** a festival with two attendees, **When** a third person marks "Je viens", **Then** a third character walks in from the nearest side, the other two turn and wave, and no character appears or disappears instantly.
4. **Given** a festival with three attendees, **When** one cancels, **Then** that character waves and walks off the stage within about 2 seconds, and the scene then shows two characters.
5. **Given** the last attendee cancels, **When** the walk-off ends, **Then** the scene is empty and fully still.

---

### User Story 2 - Characters play together, in seven scenes (Priority: P1)

Each festival shows one of seven scenes, each with its own decor and acts. Alone, a character does something funny by itself; two characters do a pair act facing each other; a group plays together, the moves of one timed on the others (one throws, the other catches). The acts of each scene are those written in its `SCENE.md`.

**Why this priority**: The owner's main wish (D37): characters that do things together, in bigger scenes.

**Independent Test**: For each of the seven scenes, show it with 1, 2, 3 to 5 and 6 or more people at one, three and seven days wide, and compare what the characters do with the scene's `SCENE.md`.

**Acceptance Scenarios**:

1. **Given** any of the seven scenes with one attendee, **When** it plays, **Then** the character performs that scene's solo act.
2. **Given** a scene with two attendees, **When** it plays, **Then** the two characters face each other and perform the scene's pair act.
3. **Given** a scene with five attendees, **When** it plays, **Then** the group performs the scene's group act, with at least one move where a character reacts to another's move.
4. **Given** any scene and any group size from 1 to 12, **When** it plays at one, three or seven days wide, **Then** no character's head, lift, throw or important moving part enters the band covered by the festival bars, and no character leaves the stage.
5. **Given** the same festival, people, time and clicks, **When** the scene is drawn twice, **Then** both pictures are identical.

---

### User Story 3 - Click or tap a character (Priority: P2)

Clicking (or tapping on a phone) a character makes it do something visible and funny, at every group size, alone included; its name appears in a small bubble. Hovering a character with a mouse also shows the bubble.

**Why this priority**: Makes the scenes playful (D37, D48) and tells who is who, but the scenes already have value without it.

**Independent Test**: For each scene and group sizes 1, 2 and 5, click each character and check that a reaction plays and the right name shows; click twice quickly and check the scene recovers.

**Acceptance Scenarios**:

1. **Given** a scene with characters, **When** the mouse hovers a character, **Then** a bubble shows that person's name above it.
2. **Given** a scene with one character, **When** the user clicks it, **Then** it performs the scene's click reaction and its name shows.
3. **Given** a reaction is playing, **When** the user clicks another character, **Then** the latest click wins and the scene never freezes or breaks.
4. **Given** a phone, **When** the user taps a character, **Then** it reacts and its name shows; **When** the user taps the scene where there is no character, **Then** the calendar behaves exactly as today (day selection, bar opening).
5. **Given** any click on a scene, **When** it is handled, **Then** calendar actions behind it (opening a festival, selecting days, dragging bars) still work where no character was hit.

---

### User Story 4 - The scene follows the festival's dates, and anyone can switch it (Priority: P2)

Before a festival, its characters arrive with backpacks and pitch tents; during it, they play; after it, they sleep in a cuddly pile where everyone is seen (013). On load, each festival shows the ambiance that matches today's date. In the festival card, three buttons "Avant", "Pendant" and "Après" let the viewer switch that festival's ambiance to see all three; the choice applies to that festival's scenes on this screen until the page is reloaded.

**Why this priority**: Gives a reason to come back and look (D50) and lets everyone see the whole show (D65).

**Independent Test**: Freeze the date before, inside and after a festival; check the ambiance shown; switch it from the card and check the calendar and card scenes follow; reload and check it follows the date again.

**Acceptance Scenarios**:

1. **Given** today is before a festival's first day, **When** the calendar loads, **Then** its scene shows the "before" ambiance (arriving, pitching tents).
2. **Given** today is inside the festival, **When** the calendar loads, **Then** its scene shows the "during" ambiance (the scene's acts).
3. **Given** today is after the festival's last day, **When** the calendar loads, **Then** its characters sleep in a cuddly pile, every face visible (013).
4. **Given** the festival card is open, **When** the viewer presses "Après", **Then** that festival's scenes in the card and on the calendar switch to "after", and the pressed button shows as selected.
5. **Given** the viewer switched an ambiance, **When** the page is reloaded, **Then** the festival follows its dates again, and other devices never saw the switch.

---

### User Story 5 - Each festival gets a fitting scene, which can be changed (Priority: P2)

When a festival is created or edited, the app picks a scene from its details (name, music style, camping, length, notes). The festival form shows the scene that will be used, with "Automatique" selected, and lets the person choose one of the seven instead. The choice is saved with the festival and seen by every device of the group.

**Why this priority**: D46. Without it every festival could still show an automatic scene, so it comes after the core.

**Independent Test**: Create festivals whose details match each rule and check the scene picked; choose another scene in the form; check it is kept after reload and arrives on a second synced device.

**Acceptance Scenarios**:

1. **Given** a new festival whose notes mention "parade" or "carnaval", **When** it is saved with "Automatique", **Then** it shows La parade.
2. **Given** a festival with "Automatique", **When** its details change so another rule matches, **Then** its scene changes accordingly.
3. **Given** the form, **When** the person chooses "La baignade", **Then** the festival shows La baignade whatever its details, after reload and on other synced devices.
4. **Given** a festival saved before this feature, **When** the app opens it, **Then** it reads as "Automatique" and nothing is lost.

---

### User Story 6 - Bigger scenes, and scenes on phones (Priority: P3)

On a laptop the calendar shows four week rows per page, so each scene is about 150 px tall. On a phone it shows three week rows, and phones show the scenes too, with the same behaviour, a tap acting as a click.

**Why this priority**: D44, D49, D66. The row change is small; phones need a check on a real phone before release.

**Independent Test**: At 1280×800 count the visible week rows; at 375×812 count them and check scenes draw and react to taps.

**Acceptance Scenarios**:

1. **Given** a 1280×800 screen, **When** the calendar opens, **Then** four week rows fill the calendar area.
2. **Given** a 375×812 phone, **When** the calendar opens, **Then** three week rows fill it, scenes are drawn, and the page has no horizontal scroll.
3. **Given** a phone, **When** the user scrolls the calendar, **Then** scrolling stays smooth and the page stays fully usable.

---

### User Story 7 - Smooth, sharp and frugal (Priority: P3)

Scenes are sharp on high-density screens, with smooth edges, and cost no more power than today's scenes: every visible scene moves slowly, the one under the mouse gets the full show, empty and off-screen scenes draw nothing, and reduced motion shows one still picture.

**Why this priority**: D53, D63, D68, D69. Measured on the prototypes; must hold in the app.

**Independent Test**: Measure a calendar page of 16 scenes on the owner's laptop before and after; compare edge close-ups at 2x; check an empty page and reduced motion draw nothing.

**Acceptance Scenarios**:

1. **Given** a 2x screen, **When** any scene is drawn, hovered or not, **Then** it is drawn at the screen's full density with smoothed edges.
2. **Given** a page of 16 scenes with one hovered, **When** measured on the owner's laptop, **Then** processor use is no higher than today's scenes on the same page.
3. **Given** the visitor prefers reduced motion, **When** the calendar shows, **Then** every scene is one still picture and nothing moves.
4. **Given** WebGL is missing or lost, **When** the calendar shows, **Then** it is fully usable without scenes, as today.

### Edge Cases

- A festival spanning two or more week rows: the cast appears once, on the row segment that holds today's date during the festival, otherwise on the longest segment (the first one on a tie); other segments show the decor only.
- More attendees than a stage can hold: see FR-004.
- A one-day festival is narrow (about 170 px on a laptop, about 50 px on a phone): the formation is simplified; a stage under about 90 px wide shows its decor only, under about 40 px nothing, and the cast appears on the widest segment that can hold it, otherwise only in the card.
- A person who joins and another who leaves at the same moment: both the walk-in and the walk-off play; nothing teleports.
- A join or leave during a click reaction: the reaction finishes or blends; it is never cut into a jump.
- Several people with very close colours: each character still shows its own exact colour; the name bubble tells them apart.
- A person deleted from the People screen while attending: treated as a cancel.
- Changing the scene of a festival while its card is open: the card and the calendar switch at once.
- Ambiance switched on a festival that is not visible on the calendar: it applies when it scrolls into view.
- The festival bars, "+N" overflow and drag handles always stay above the scene and keep receiving input.
- Scrolling fast through many months: no blank or white scene ever appears, whatever the number of festivals.
- Window resize, rotating a phone, zooming: scenes redraw at the new size without stretching or blurring.
- Printing: scenes are hidden, as today.

## Requirements *(mandatory)*

### Functional Requirements

**Cast**
- **FR-001**: Each festival scene MUST show exactly one character per attendee and no other character, except during a walk-off (FR-007).
- **FR-002**: A character's shirt MUST be the exact colour of its person; no other scene element (decor, flowers and animals included) may use a colour within the project's person-colour distance rule (constitution V).
- **FR-003**: A festival with no attendee MUST show its decor only, with every moving part frozen; its scene is never re-rendered, only its cached still picture is shown.
- **FR-004**: A stage MUST show every attendee, with no upper limit; above 12 the group act packs the characters closer but every character stays on the stage and readable as far as the width allows (owner: untested above 12 is acceptable).
- **FR-005**: When a festival spans several week rows, the cast MUST appear on exactly one segment (rule in Edge Cases).

**Arriving and leaving**
- **FR-006**: A new attendee's character MUST walk in from the nearest side; the others MUST turn and wave.
- **FR-007**: A cancelled attendee's character MUST wave goodbye and walk off within about 2 seconds, then disappear.
- **FR-008**: No character may ever appear, disappear or jump position instantly; every change MUST be walked or blended.

**Scenes and acts**
- **FR-009**: The app MUST offer exactly seven scenes: Le cercle (`dance-circle`), Le spin jam (`spin-jam`), Le camp (`camp`), La récré (`games`), Le festival vivant (`living-festival`), La baignade (`swim`), La parade (`parade`).
- **FR-010**: Each scene MUST behave as its `SCENE.md` describes for nobody, one, two, three to five and six or more people, including its click reactions; the `SCENE.md` files are part of this spec and any later change to a scene MUST update its file in the same commit.
- **FR-011**: Group acts MUST time at least one character's move on another's (one throws, the other catches; one lifts, the other is lifted).
- **FR-012**: Characters MUST turn and move across the stage, passing in front of and behind each other.
- **FR-013**: Heads, lifts, throws and important moving parts MUST stay out of the band covered by the festival bars, and no character may leave the stage except to walk off.
- **FR-014**: The same festival, people, time, ambiance and clicks MUST always produce the same picture.
- **FR-015**: Humour MUST stay kind: small failures and reactions; nothing about drugs, nothing mocking.

**Decor**
- **FR-016**: Each scene MUST have a dense still background drawn once (many simple objects at the back and the edges, the middle kept clear) and at most three moving parts in front.
- **FR-017**: Each scene MUST show colourful flowers, in patches at the edges and in front, and MAY show small animals.
- **FR-018**: Anything a character moves or bends MUST NOT be part of the still picture.

**Click, tap and names**
- **FR-019**: Clicking or tapping a character MUST play a visible reaction at every group size; the latest click wins.
- **FR-020**: Hovering a character with a mouse, or clicking or tapping it, MUST show that person's name in a bubble.
- **FR-021**: A click or tap that does not hit a character MUST reach the calendar exactly as today.
- **FR-022**: Scenes MUST stay decoration for assistive technologies (hidden from the accessibility tree) and MUST NOT take keyboard focus.

**Ambiance (before, during, after)**
- **FR-023**: On load, each festival MUST show "before" when today is earlier than its first day, "during" from its first to its last day, and "after" once its last day has passed.
- **FR-024**: "Before" MUST show the characters arriving with backpacks and pitching tents; "after" MUST show them asleep in a cuddly pile where every sleeper's face stays visible and nobody floats, lying like spoons and some dozing sitting behind (amended by 013: from two days wide up to 12 people, the lagoon 6 to 7 on its smallest stages; a one-day stage shows as many as fit). These two ambiances are shared by every scene, drawn in each scene's own decor.
- **FR-025**: The festival card MUST offer three buttons "Avant", "Pendant", "Après" showing the current ambiance as selected; pressing one MUST switch that festival's scenes in the card and on the calendar.
- **FR-026**: The ambiance switch MUST be kept only in memory for this page: never stored, never synced, gone on reload.
- **FR-026a**: Switching ambiance or scene MUST cross-fade in about 0.3 s, never cut.

**Scene choice per festival**
- **FR-027**: The festival form MUST offer a scene field with "Automatique" (default) and the seven scenes by their French names, showing which scene "Automatique" currently gives.
- **FR-028**: With "Automatique", the app MUST pick the scene from the festival's details, first matching rule wins:
  1. name or notes mention a parade, carnaval, fanfare or arts de rue → La parade;
  2. name or notes mention a lac, rivière, plage or baignade → La baignade;
  3. name, style or notes mention cirque, jonglage, flow, acro or ateliers → Le spin jam;
  4. the festival lasts four days or more → Le festival vivant;
  5. camping is on → Le camp;
  6. the music style is psytrance, trance, techno or electro → Le cercle;
  7. no music style and no camping → La récré;
  8. otherwise → Le cercle.
  Matching ignores case and accents.
- **FR-029**: A chosen scene MUST be saved with the festival, synced to the group's other devices like every other festival field, and kept after reload.
- **FR-030**: Festivals stored before this feature MUST read as "Automatique"; the stored format version MUST be bumped and older documents MUST stay readable (constitution I).

**Layout and devices**
- **FR-031**: On a laptop-size screen the calendar MUST show four week rows per page; on a phone, three.
- **FR-032**: Scenes MUST be shown on phones with the same behaviour as on laptops, a tap acting as a click, without horizontal scroll.
- **FR-033**: The festival card MUST show the festival's scene at a larger size, with the whole cast and the ambiance switch.

**Quality and power**
- **FR-034**: Scenes MUST be drawn at the screen's full pixel density up to 2x, hovered or not, with smoothed edges on the still background and on the characters and moving parts; no optimisation may lower the drawing resolution (ADR-0009).
- **FR-035**: Every visible scene MUST animate at 12 pictures a second, all on one shared beat; the scene under the mouse MUST animate at 30, easing back down when the mouse leaves.
- **FR-036**: Off-screen scenes, empty festivals and pages hidden from view MUST draw nothing.
- **FR-037**: Under reduced motion, every scene MUST be one still picture of a calm moment; joins and leaves swap the picture at once and a click shows only the name bubble.
- **FR-038**: All scenes MUST share one drawing surface, so any number of festivals can be shown without a blank scene (ADR-0006).
- **FR-039**: Where the browser cannot draw batched shapes, scenes MUST fall back to drawing them one by one with the same picture.
- **FR-040**: Without WebGL, or when it is lost, the calendar MUST stay fully usable, as today.

**Code and documentation**
- **FR-041**: The old scene behaviour of feature 003 (three scene kinds, crowd counted from days, gags, attendee jump, intro, character cap) MUST be removed, with its tests and documentation updated; building blocks the new scenes reuse are kept; no dead code may remain.
- **FR-042**: Ported code MUST meet the project rules: TypeScript strict without `any`, scene colours as named constants of the design tokens (no colour literals in features), pure logic outside React, short "why" comments.
- **FR-043**: The book (architecture page of the scene overlay, ADR-0006, ADR-0007, ADR-0009), the UI contract and each `SCENE.md` "As built" part MUST be updated in the same batch as the code they describe.

### Key Entities

- **Festival**: gains an optional scene choice (one of the seven scenes, or absent meaning "Automatique"). Everything else unchanged.
- **Scene**: one of seven named scenes, each with a still decor, up to three moving parts, solo, pair and group acts, click reactions and a plain-words `SCENE.md`.
- **Ambiance**: before, during or after; derived from today's date and the festival's dates, overridable per viewer for the current page only.
- **Character**: one per attendee of a festival, wearing that person's colour, named by that person's name in the bubble.
- **Stage**: the area of one festival's scene on one week row, or in the festival card.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For every seeded festival with 0 to 12 attendees, the number of characters drawn equals the number of attendees (100 % of checked cases), and every character's shirt shows its person's exact colour.
- **SC-002**: For each of the seven scenes and group sizes 1, 2, 5 and 8, a viewer comparing the scene with its `SCENE.md` recognises the described act (checked on screenshots and short videos by the reviewer and the owner).
- **SC-003**: A click on any character at any group size produces a visible change within 0.2 s in 100 % of checked cases, and the scene is back to its act within 5 s.
- **SC-004**: With 50 festivals and 10 people, scrolling and opening a card still respond in under 1 s with scenes on (existing SC-004 of feature 001).
- **SC-005**: On the owner's laptop, a calendar page with 16 scenes, one hovered, uses no more processor time than the prototype baseline of the optimisation study (performance.md, "before"), and an idle page (tab hidden, no visible stage with attendees, or reduced motion) uses none.
- **SC-006**: With 40 or more festivals on screen in turn, no scene is ever blank or white.
- **SC-007**: On a 2x screen, a close-up of any scene shows no stair-stepped edges on tents, hats or ropes (checked against the reference close-ups of the study).
- **SC-008**: On a 375×812 phone, the calendar shows three week rows, scenes draw and react to taps, and the page has no horizontal scroll.
- **SC-009**: After reload, a festival's ambiance follows its dates in 100 % of checked cases, and a manual switch never reaches another device.
- **SC-010**: The owner, shown the delivered scenes, finds them funnier than feature 003's scenes and asks for no rollback.

## Assumptions

- The group is usually 5 to 12 people; the prototypes were tested up to 12, larger groups are shown but untested.
- "Before" and "after" acts are the same for every scene, drawn in each scene's decor (session call; detailed in scenes.md).
- Two people may share a shirt colour (the palette has 12 colours); characters are identified by person, and their looks (hair, accessory) are seeded by person so they still differ.
- A stale tab of the previous app version that edits a festival can erase its scene choice for the group (it does not know the field); accepted, there is no fix on old code.
- The scene picking rule (FR-028) is a session proposal built from the scene files; the owner can change it later without a new feature.
- The festival card's larger scene shows the same scene as the calendar, with the whole cast.
- Phones: the owner checks scenes on a real phone before release; until then phone scenes are judged on emulated 375×812 captures.
- Festivals are stored on the sync server as a free-form record per festival, so the new scene field syncs without a server change; the plan confirms this, and a server change, if needed, is delivered as an SQL script the owner runs.
- Power is judged on the owner's laptop (Intel Iris Xe, 2x screen); battery, real phones, Safari and 120 Hz screens are not measured in this feature.
- The prototype code (branch `spike/scene-scenarios`, measured savings on `opt/combined`) is the starting point; it is cleaned to the project rules, not copied as is.
- The group's private joke or ritual (asked 2026-12-10) is not part of this feature.
