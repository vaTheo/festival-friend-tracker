# Feature Specification: Golden Hour Dancefloor design

**Feature Branch**: `003-golden-hour-design`

**Created**: 2026-11-28

**Status**: Draft

**Input**: User description: "Golden Hour Dancefloor design PR: warm colourful redesign with Three.js festival scenes on the calendar". Owner decisions (2026-11-28): this is the design PR that constitution principle V ("Plain Design Until the Design PR") was waiting for. Of the three art directions in `reference/art-directions.md`, the owner chose Direction C, "Golden Hour Dancefloor", after seeing `reference/mockup-1280.png` ("the third option is very good"). The look of `reference/mockup-golden-hour.html` is the visual target. The owner wants a very colourful, warm app with funny animations, and small playful 3D characters that party on the calendar in the days of each festival: a psytrance dancefloor, a hippie circus playground, or a river and camping scene. Each scene is seeded per festival so that every festival looks different but stays the same on every visit. Desktop comes first. On phone the 3D scenes are optional ("it's ok if it does not fit mobile"), but the app must stay fully usable there. Builds on features 001 and 002, which are delivered.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A warm, festive look for the whole app (Priority: P1)

A friend opens the site and it feels like a festival at sunset. The header is a deep plum dusk with the title in a fat 70s display font and a slowly turning string-art mandala. The calendar below is warm sand, and today's date sits on a small sun disc. Each festival is a glossy "wristband" bar with its own warm two-colour gradient. Buttons, the side panel, the forms, the People screen, dialogs and toasts all use the same warm palette, rounded shapes and fonts. Everything still works exactly as before: same buttons, same labels, same places.

**Why this priority**: The constitution kept the app plain until this PR, and the owner asked for a very colourful, warm app. The visual identity is the base every other story is drawn on, and it is useful even if no 3D scene ever loads.

**Independent Test**: Load the seeded data and capture every screen (calendar, festival card, add and edit form, People screen, identity picker, delete confirmation, toasts, storage error banner) at 1280×800, 1920×1080 and 375×812. Check that each one uses the new palette and fonts, that every text is readable on its background, and that all existing end-to-end checks still pass with no change to labels.

**Acceptance Scenarios**:

1. **Given** the app opens, **When** the first screen appears, **Then** the header shows the dusk background, the title in the display font, and a decorative mandala, and the calendar shows sand-coloured day cells with thin dividing lines.
2. **Given** today is visible, **When** the user looks at the calendar, **Then** today's date number sits on a sun-coloured disc and stands out from the other days.
3. **Given** several festivals, **When** they are shown, **Then** each bar has a warm two-colour gradient picked for that festival. The same festival keeps the same colours after a reload, and two neighbouring festivals usually have different colours.
4. **Given** any festival bar, **When** its name is shown, **Then** the text colour (dark or white) is the one that reads best on that bar's gradient, and it is readable everywhere along the bar.
5. **Given** people are coming to a festival, **When** their dots are shown on the bar, **Then** each dot keeps that person's exact colour and has a light ring around it, so it never blends into the bar.
6. **Given** the festival card, the forms, the People screen, the identity picker, the confirmation dialog and the toasts, **When** each one opens, **Then** it uses the same palette, rounded shapes and fonts as the calendar.
7. **Given** a 375-pixel-wide phone, **When** the user does any task from features 001 and 002, **Then** it works with the new look and with no horizontal scroll.
8. **Given** the device has no network connection, **When** the app loads, **Then** the fonts and every decoration still appear.

---

### User Story 2 - Festival scenes on the calendar (Priority: P1)

On desktop, each festival on the calendar becomes a small stage. Across its days, a warm sunset sky with a low sun fills the festival's day cells behind the bar, and small cartoon characters play on it. There are three kinds of scene:
- a **psytrance dancefloor**: a petal-shaped fabric canopy, a DJ behind decks, a mandala, and stomping, arms-up and spinning dancers;
- a **hippie circus playground**: jugglers, a hoop dancer, a stilt walker, a slackliner, poi spinners and a little striped big top;
- a **river and camping scene**: swimmers on floats, a jetty, tents, a hammock and a guitar by the fire.

Each festival gets its own scene, so no two look exactly alike, but a festival always shows the same scene each time the page is opened.

**Why this priority**: This is the heart of the owner's request ("des petits personnages qui jouent joyeusement sur le calendrier") and what makes the app special. It is P1 together with Story 1 because the owner chose the direction from a mock-up built around these scenes.

**Independent Test**: With the seeded data (one camping festival, one psytrance festival, one festival with neither), open the calendar at 1280×800 and 1920×1080, wait until the scenes report they are ready, and capture. Check that each festival's day cells show a scene of the expected kind, that a festival crossing a week boundary shows a scene in each week row, that reloading gives the same picture, and that clicking, selecting days, dragging and stretching bars all still work over the scenes.

**Acceptance Scenarios**:

1. **Given** a festival is visible on a desktop screen, **When** the scenes are ready, **Then** a scene with a sunset sky and animated characters (per the count rule of data-model "Counts": a dancefloor has 4 to 5 dancers on one day and up to 28 on a week row; circus and river have 2 to 3 on one day and up to 11 or 13 on a week row) fills the day cells where that festival is the top bar, behind its bar, and does not cover the bar text, the dots or the day numbers.
2. **Given** a festival marked "Camping: oui", **When** its scene is chosen, **Then** it is the river and camping scene.
3. **Given** a festival that is not camping and whose music style mentions psytrance or trance (for example "Psytrance", "Goa", "Progressive trance"), **When** its scene is chosen, **Then** it is the dancefloor scene.
4. **Given** any other festival, **When** its scene is chosen, **Then** its kind, characters, colours, props and positions are picked from the festival itself, and stay the same across reloads, screen sizes and screenshots.
5. **Given** two different festivals of the same kind, **When** they are shown, **Then** their scenes visibly differ, for example in the number of characters, their colours, the props or where they stand.
6. **Given** a festival that crosses from one week row to the next, **When** it is shown, **Then** each week row shows its own scene part, each with its own variation, and both parts stay the same across reloads.
7. **Given** festivals that overlap on the same days, **When** they are shown, **Then** each day area shows at most one scene, the one of the top bar, and every bar, dot and "+N" count stays visible and clickable.
8. **Given** scenes are shown, **When** the user clicks a bar, selects a range of empty days, drags a bar or stretches its edge, **Then** each action works exactly as without scenes.
9. **Given** the user scrolls the calendar, **When** festivals move, **Then** each scene stays aligned with its festival's days and never draws over the sticky weekday header or outside the calendar.
10. **Given** people are coming to a festival, **When** its scene is shown, **Then** some characters wear those people's colours (one character per attendee, up to the number of characters), and no other part of the scene uses a person's colour as decoration.

---

### User Story 3 - Playful micro-animations (Priority: P2)

Small, joyful touches react to what the friend does. A new festival "rises like the sun": its bar grows from the start day across its days with a little bounce, and three rays flash. Marking someone as coming makes their dot pulse with a ripple ring. Toasts slide up on a short arc with a sunrise glow, and the undo icon spins once. On desktop, hovering a bar makes light sweep across its gradient, and buttons lift a little.

**Why this priority**: The owner asked for "funny animations". They add delight, but the app is complete and usable without them.

**Independent Test**: With animations allowed, add a festival, tick a person as coming, move a bar so the undo toast appears, and hover a bar and a button. Check that each animation plays once, ends within one second, and leaves the screen exactly as it would be without animation.

**Acceptance Scenarios**:

1. **Given** the user saves a new festival, **When** its bar appears, **Then** it grows from its start day to its full length with a slight overshoot, and a short ray flash plays once.
2. **Given** the user marks a person as coming (with "Je viens" or the "Qui vient" picker), **When** the dot appears, **Then** it pulses once with an expanding ring, and the matching character in the scene, if there is one, jumps with its arms up.
3. **Given** any toast appears, **When** it enters, **Then** it rises from the bottom with a soft glow, and the "Annuler" icon, when present, spins once.
4. **Given** a desktop pointer, **When** the user hovers a festival bar or a button, **Then** the bar's light sweeps across its gradient, or the button lifts slightly with a stronger glow. On touch screens these hover effects do not happen, and a press gives visual feedback instead.
5. **Given** any of these animations, **When** it ends, **Then** nothing has moved, and labels, positions and data are exactly as they would be without the animation.

---

### User Story 4 - Calm, robust and fast (Priority: P2)

Some friends turn off animations in their system settings, some browsers cannot draw 3D, and the calendar can hold 50 festivals. In every case the app stays calm, usable and fast. With reduced motion, each scene shows one still picture, the mandala stops turning, and the micro-animations are off. Without 3D support, the calendar simply shows the warm design without scenes. Scenes that are off-screen, or in a hidden tab, stop moving and stop using the processor.

**Why this priority**: Accessibility, battery and the existing speed promise (SC-004 from feature 001) must not be sacrificed for the fun. It comes after Stories 1 and 2 because it limits them rather than adding something visible.

**Independent Test**: Open the calendar (a) with reduced motion turned on, (b) with 3D turned off in the browser, (c) with 50 festivals and 10 people, and (d) switch to another tab and back. Check that (a) shows still scenes and no movement, (b) shows the full warm design and every feature working with no scenes and no error message, (c) keeps scrolling steps and card opening under one second with scenes on, and (d) resumes the same scenes (same festivals, kinds and places) when the tab is shown again.

**Acceptance Scenarios**:

1. **Given** the system asks for reduced motion, **When** the app opens, **Then** each scene shows one still picture (the same one on every visit), the header mandala does not turn, and no animation longer than a tenth of a second plays.
2. **Given** the browser cannot draw 3D, or the 3D drawing fails or is lost, **When** the app runs, **Then** the calendar keeps working with the warm design and no scenes, and no error message is shown to the user. If 3D drawing that was lost becomes possible again, the scenes come back without a reload. A browser that cannot draw 3D at all when the page loads stays without scenes until the next reload.
3. **Given** the 3D scenes are still loading, **When** the user looks at or uses the calendar, **Then** everything is already shown and usable. Scenes fade in when ready.
4. **Given** no festival scene is visible, the tab is hidden, or a panel covers the calendar on phone, **When** this lasts, **Then** the scenes stop animating, and they resume when visible again.
5. **Given** 50 festivals and 10 people with scenes on, **When** the user scrolls week by week or opens a festival card, **Then** each step responds in under one second.
6. **Given** a slow computer, **When** the scenes would make the page stutter, **Then** the app automatically lowers the scene detail (fewer characters or a lower animation rate) rather than slowing down scrolling or clicks.
7. **Given** any scene, **When** assistive technologies read the page, **Then** the scenes are ignored as decoration, and all information (bar names, dots, the "Viennent : …" label) is read as before.

---

### User Story 5 - Rare gags and a bigger stage in the festival card (Priority: P3)

Once in a while, something funny happens in a scene: a camper does a cannonball from the jetty with a big splash, the slackliner wobbles and falls off, a juggler drops a ball, or confetti bursts over the dancefloor. When a friend opens a festival card on desktop, the top of the card shows a larger version of that festival's scene, with more characters and more detail.

**Why this priority**: These are the "surprise" moments that make people smile. They are worth doing only once Stories 1 to 4 are solid, and they can be cut without loss of function.

**Independent Test**: Run a scene for long enough (using a controlled clock in tests) and check that a gag plays, that it is the same at the same moment of the same festival on every run, and that gags never play with reduced motion. Open a festival card on desktop and check that its stage scene matches the festival's scene kind and appears after the card's information, without slowing the card opening.

**Acceptance Scenarios**:

1. **Given** a scene is animating, **When** it runs for several loops, **Then** now and then (about once every 20 loops) a rare gag that fits the scene kind plays and then the scene returns to normal.
2. **Given** the same festival and the same elapsed time, **When** the scene runs again, **Then** the same gags happen at the same moments.
3. **Given** reduced motion is on, **When** a scene is shown, **Then** no gag ever plays.
4. **Given** a desktop screen, **When** the user opens a festival card, **Then** the card's information appears first, and a larger stage scene of the same kind fades in at the top of the card.
5. **Given** a phone screen, or a browser without 3D, **When** the user opens a festival card, **Then** the card shows its warm header without a 3D scene, and nothing is missing from the card.

---

### Edge Cases

- **Very short festival (one day)**: the scene fits in one day cell with fewer characters (2 to 3), and it still never covers the bar text or the dots.
- **Very long festival (a whole week or more)**: the scene spreads over the full row with more characters, capped at 6 per week row.
- **Several stacked festivals and "+N"**: the day area shows only the top festival's scene; the "+N" link and its popover keep working, and festivals hidden behind "+N" have no scene.
- **Small rows** (short window, or phone minimum row height): when a day area is too small to show a readable scene, no scene is drawn there rather than a cramped one.
- **Phone (375 px)**: scenes are optional. If shown, they are simplified (sky, sun and at most 2 characters per week row at a lower animation rate); if not shown, the phone shows the warm design without scenes. In both cases there is no horizontal scroll.
- **Wide screen (1920×1080 and wider)**: scenes scale with the larger cells, stay sharp, and keep the 6-character cap per week row.
- **While dragging or stretching a bar**: scenes keep following the festivals' current positions after the drop. During the drag, the moving festival's scene may hide, but the drag preview stays fully visible.
- **The calendar range grows while scrolling**, or a festival is edited, moved or deleted: scenes follow the change at once; a deleted festival's scene disappears and a moved festival keeps the same scene.
- **A festival's camping or music style is edited**: its scene kind changes to match, the other variation stays as stable as possible.
- **Music style with mixed case or accents** ("PSYTRANCE", "psy-trance", "Goa / Trance"): it is recognised the same way; an empty music style falls back to the seeded choice.
- **Bar gradient and text**: on every gradient pair the chosen text colour stays readable at both ends of the bar.
- **Person colours close to a bar colour** (for example an orange person on an orange bar): the light ring around the dot keeps it distinct.
- **Two tabs open**: each tab shows the same scenes for the same festivals; a change in one tab updates the scenes in the other with the data, as with other data today.
- **Browser zoom (for example 200 %)**: scenes stay aligned with their days and the layout still has no horizontal scroll at 375 px.
- **Dark system theme**: the app keeps its single warm "golden hour" palette, which is designed to read well in any room; it does not switch to a dark theme.
- **Printing**: scenes and decorations are not printed; the calendar prints with its bars and names.

## Requirements *(mandatory)*

### Functional Requirements

**Visual identity (Story 1)**

- **FR-001**: The app MUST use a single warm "golden hour" palette across every screen: sand day cells, a plum dusk header, tangerine primary actions, a sun colour for today and highlights, plus coral, magenta, blush and, for water only, lagoon. The exact values are fixed in the plan and the design tokens record.
- **FR-002**: Titles (app name, month title, big empty-state words) MUST use a warm 70s-style display font, and all other text a warm, legible body font. Both MUST ship with the app and work with no network.
- **FR-003**: The header MUST show the dusk background and a decorative string-art mandala that turns very slowly (about one turn per two minutes) and does not turn under reduced motion.
- **FR-004**: Today's date number MUST be shown on a sun-coloured disc.
- **FR-005**: Each festival bar MUST be a rounded "wristband" with a two-colour warm gradient picked in a stable way from the festival itself, from a set of bar colours kept separate from the person colours. Bars keep their current height and are never tilted.
- **FR-006**: Each bar's text colour MUST be chosen automatically for readable contrast against the darker and the lighter end of its gradient.
- **FR-007**: Attendee dots MUST keep the exact person colour and have a light ring that keeps them distinct on any bar colour.
- **FR-008**: The festival card, forms, People screen, identity picker, confirmation dialogs, toasts and storage messages MUST use the same palette, shapes and fonts.
- **FR-009**: Every text and control MUST meet WCAG AA contrast against its actual background, and keyboard focus MUST be shown with a clearly visible ring.
- **FR-010**: All existing labels, roles, accessible names and test identifiers from the UI contract (features 001 and 002) MUST stay unchanged. Any new visible element MUST be in French and added to the UI contract.

**Festival scenes (Story 2)**

- **FR-011**: On desktop widths, each visible festival that is the top bar on at least one day area of a week row, where that area is large enough for a readable scene (at least 72 × 56 pixels), MUST show an animated scene there, behind its bar, without covering the bar text, the dots or the day numbers. Festivals hidden behind "+N", or never the top bar on a large enough area, show no scene (FR-016, edge cases).
- **FR-012**: There MUST be three scene kinds: psytrance dancefloor, hippie circus playground, and river and camping, each with its own set of characters, activities and props as described in Story 2.
- **FR-013**: The scene kind MUST be chosen as follows: camping festivals get the river and camping scene; other festivals whose music style mentions psytrance or trance get the dancefloor scene; all others get a kind picked in a stable way from the festival itself.
- **FR-014**: All variation in a scene (kind when not fixed by FR-013, number of characters, colours, props, positions, timing) MUST come from the festival and, for a festival crossing week rows, from the week-row part. The same festival MUST look the same on every visit, at every screen size and in every screenshot, and different festivals MUST look different.
- **FR-015**: A festival that crosses week rows MUST show one scene part per week row.
- **FR-016**: Where festivals overlap, each day area MUST show at most one scene, that of the top bar.
- **FR-017**: Scenes MUST never block clicks, day selection, bar dragging or edge stretching, and MUST never draw over the weekday header or outside the calendar area.
- **FR-018**: Scenes MUST stay aligned with their festival's days during scrolling, resizing, calendar range growth and after any festival change.
- **FR-019**: In a scene, a person's colour MAY appear only on a character standing for a person who is coming, never as decoration.
- **FR-020**: Scenes MUST show friendly, respectful activities only: no drug or mushroom imagery, no religious symbols as props, no caricatures of any culture. The dancefloor and header "mandala" is only an abstract geometric pattern (radial string-art line webs or petals), never devotional imagery (see Assumptions).

**Micro-animations (Story 3)**

- **FR-021**: Adding a festival MUST play a short "sunrise" entrance on its bar. Marking a person as coming MUST play a short pulse on their dot. Toasts MUST enter with a short rise and glow. Each animation MUST end within one second and leave the final state unchanged.
- **FR-022**: Hover effects (gradient sweep on bars, lift on buttons) MUST apply only to devices with a fine pointer; touch devices get press feedback instead.

**Calm and robust (Story 4)**

- **FR-023**: Under the system reduced-motion setting, scenes MUST show one still, stable picture each, and every animation longer than 100 ms MUST be off, including the mandala.
- **FR-024**: The calendar MUST be fully shown and usable before the scenes are ready, and MUST stay fully usable, with no error shown, when 3D drawing is not available, fails, or is lost. Scenes MUST come back on their own when 3D drawing that was lost is restored; when 3D drawing is unavailable at page load, the page stays without scenes until the next reload.
- **FR-025**: Scenes MUST stop animating when none is visible, when the tab is hidden, or when a panel covers the calendar on phone, and resume afterwards.
- **FR-026**: The app MUST lower scene detail automatically when the device cannot keep up, so that scrolling and clicks stay responsive.
- **FR-027**: Scenes MUST be decorative only: hidden from assistive technologies, with all information kept in the existing text, dots and labels.
- **FR-028**: The app MUST make no network request at run time, including for fonts, scenes and decorations.
- **FR-029**: The app MUST expose an observable "scenes ready" signal once every visible scene has drawn its first picture, so that tests and screenshots can wait for it without fixed delays.

**Phone (cross-story)**

- **FR-030**: At 375 px wide, every feature from features 001 and 002 MUST work with the new look and without horizontal scroll. Scenes on phone are optional; if shown, they are simplified (at most 2 characters per week row, lower animation rate).

**Gags and card stage (Story 5)**

- **FR-031**: Scenes MAY play rare gags (about once every 20 loops) fitting their kind: a cannonball splash, a slackliner falling, a juggler dropping a ball, a confetti burst. Gag timing MUST be stable for a given festival and elapsed time, and gags MUST never play under reduced motion.
- **FR-032**: On desktop, the festival card MAY show a larger stage scene of the same festival at its top. It MUST appear after the card information and MUST NOT slow down the card opening.

**Non-regression**

- **FR-033**: The stored data format MUST NOT change: no new stored field and no version change. Scene choice derives only from existing festival fields.
- **FR-034**: All behaviour from features 001 and 002 (scrolling, adding, card, participants, editing, drag and stretch with undo, People screen, delete, storage messages, cross-tab sync) MUST keep working, and all their end-to-end checks MUST pass unchanged.

### Key Entities

- **Festival**, **Person**, **Attendance**: unchanged from feature 001 (`specs/001-festival-calendar-ui/data-model.md`). No new stored data.
- **Scene description** (derived, never stored): what one week-row part of a festival shows. It is computed from the festival's id, camping flag, music style and attendees, and from the week-row part index: scene kind, characters (activity, colours, whether they stand for an attendee), props, positions, timing and gag schedule. The same inputs always give the same description.
- **Bar colours** (derived, never stored): the two-colour gradient and text colour of a festival bar, computed from the festival id.
- **Design tokens**: the named colours, fonts, radii, shadows and motion durations shared by every screen.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100 % of screens and states in the screenshot loop (calendar, card, forms, People screen, identity picker, dialogs, toasts, storage messages) use the new palette and fonts at 1280×800, 1920×1080 and 375×812, with no leftover grey default styling.
- **SC-002**: 100 % of texts and controls meet WCAG AA contrast against their actual background, including every festival bar along its whole gradient.
- **SC-003**: On desktop, once scenes are ready, 100 % of visible festivals that are the top bar on at least one day area of at least 72 × 56 pixels show a scene there, of the kind set by the rules (camping, psytrance) when they apply.
- **SC-004**: With 50 festivals and 10 people, scrolling and opening a card respond in under 1 second, with scenes on (same budget as feature 001 SC-004).
- **SC-005**: Every user story from features 001, 002 and this feature can be completed on a 375-pixel-wide phone screen without horizontal scrolling (same as feature 001 SC-005).
- **SC-006**: The same festival shows the same scene and bar colours in 100 % of reloads and screenshot runs; in a set of 10 festivals of the same kind, no two scenes are identical.
- **SC-007**: 100 % of end-to-end checks from features 001 and 002 pass unchanged, including clicking, selecting, dragging and stretching bars with scenes shown.
- **SC-008**: With reduced motion on, nothing on the page moves after it has loaded.
- **SC-009**: With 3D drawing unavailable, every user story from features 001 and 002 can still be completed, with no error shown.
- **SC-010**: With no festival scene visible or the tab hidden, the page stops scene animation within 1 second.
- **SC-011**: The first screen (header, calendar and bars) appears at most 10 % later than before this feature on the same machine, because scenes load only after it.
  - *Owner decision 2026-11-28 (T082)*: on desktop with motion allowed, a festive full-page loader (a sun rising over the mandala, "Le festival se prépare…", the app root `aria-busy`) may cover the first load until the scenes are ready, at most about 5 s, then the page shows anyway. The calendar and bars still render underneath at the same time (this measure is unchanged), the loader never takes the pointer and steps aside at the first click or key, and it never shows on phone, under reduced motion or without WebGL. A missed `@perf` budget is reported with its numbers and does not block.
- **SC-012**: The app makes 0 network requests at run time after the files are served.
- **SC-013**: In an owner review of the screenshots at 1280×800 and 1920×1080, the owner recognises the chosen "Golden Hour Dancefloor" direction and accepts the result without asking for a different direction.

## Assumptions

- **Direction and target.** Direction C of `reference/art-directions.md` is final, and `reference/mockup-golden-hour.html` with `reference/mockup-1280.png` is the visual target. Palette and fonts come from Direction C (sand `#FFF1DC`, plum ink `#2B0F2E`, dusk `#3D1A3A`, tangerine `#FF6B35` with dark text only, sun `#FFC93C`, coral, magenta, blush, lagoon for water only; Shrikhand for display, Bricolage Grotesque for body). The plan and an ADR record the exact tokens.
- **Constitution.** This feature is the "design PR" named by principle V. The plan amends principle V, from "plain design" to "golden hour design system", and extends the screenshot widths in principle IV to include 1920×1080.
- **Scene area.** Following the mock-up, a festival's scene uses the whole height of its day cells in each week row, behind its bar. Bars keep their current height so that stacked bars and "+N" keep working. Day numbers stay readable on top of the scene, for example as small chips as in the mock-up.
- **Scene kind rules.** "Psytrance or trance" is recognised case- and accent-insensitively on words such as psy, psytrance, trance, goa and progressive trance. Camping wins over music style. The seeded fallback picks among all three kinds, so a non-camping, non-psy festival can still get the river scene.
- **Overlaps.** "Top bar" means the bar drawn first (highest) in the stack for those days. Days covered only by festivals hidden behind "+N" have no scene.
- **Phone.** At 375 px, scenes are off by default in this feature (the owner allows it). The phone gets the full warm design, the sun disc, gradient bars and the micro-animations. A simplified phone scene may be added later without changing this spec.
- **Card stage scene (P3).** Desktop only. It may be cut if it threatens SC-004 or the schedule. The phone card keeps a warm dusk header instead.
- **Characters for attendees.** A scene shows up to one character per person coming, wearing that person's colour, within the scene's character cap. Other characters wear colours from the warm scene palette only.
- **Person palette.** The 12 person colours in `src/domain/palette.ts` stay as they are. Changing stored colours would be a data change, and this feature does not change stored data. Dots keep their meaning thanks to the ring.
- **Light theme only.** The app uses one warm palette regardless of the system theme.
- **Identity picker label.** The mock-up shows "c'est moi", but the contract label "Je suis : <nom>" / "Qui es-tu ?" stays unchanged (FR-010). The mock-up's "La bande" people legend is not part of this feature, because it is a new element that the owner did not ask for. It can be added later.
- **Mandala.** "Mandala" (header decoration and dancefloor prop) means an abstract geometric string-art or petal pattern: radial line webs as in `reference/psytrance-motifs.md`. No deities, Om, Buddha or Shiva figures, no script and no temple shapes. This is the only allowed form (FR-020).
- **Losing 3D versus never having it.** Scenes recover on their own after a lost 3D context is restored. If 3D drawing is unavailable when the page loads, the page stays without scenes until the next reload (FR-024).
- **Character jump.** The jump of an attendee's character after "Je viens" (Story 3, scenario 2) is observable for tests through a marker attribute; it is skipped in the reduced-motion still picture.
- **3D is an enhancement.** Scenes need a 3D-capable browser. The 3D code loads after the first screen and is bundled with the app, so there is no network call.
- **Tests and screenshots.** Screenshot runs use the reduced-motion still picture and wait for the "scenes ready" signal (FR-029). Animated states, if captured, use a controlled clock. This follows `tests/AGENTS.md` (no sleeps, no inflated timeouts).
- **Performance machine.** SC-004 and SC-011 are measured with the existing `npm run perf` setup on the development laptop, with a production build.
- **Out of scope.** No new data fields, no dark/night theme, no user setting to choose a scene, no sound, no change to the person palette, and no backend.
