# Feature Specification: Phone top scene runs smooth

**Feature Branch**: `010-phone-top-scene`
**Created**: 2026-12-12
**Status**: Draft
**Input**: User description: "On a phone, every scene runs at 12 pictures per second because there is no mouse; the owner finds it choppy. The topmost scene that is fully visible should get the smooth treatment a hovered scene gets on a laptop."

## Clarifications

### Session 2026-12-12 (owner decision D94)

- The owner finds scenes choppy on a phone: "I don't like that in mobile there is low fps, we should increase the one on top to the fps like the one the mouse is over".
- Asked which scene counts as "the one on top", the owner chose "The topmost scene fully visible" (over "the one nearest the middle of the screen" and "the last one tapped").

### Session 2026-12-12 (owner answers to the plan's three calls, D95)

- The small engine fix that makes a boosted scene wake up properly MAY apply to everyone (laptops included) if the full existing desktop tests and the hover unit tests show nothing breaks; if anything breaks, it applies on touch screens only. ("Make sure it does not break something but if not you can put it.")
- The boosted scene is the topmost fully visible one every time, even if nobody comes on it (it then stays still), and at most one scene moves fast: no skipping to the next scene with friends. ("We need to have at most one scene moving fast, that must be the topmost everytime even if it's empty.")
- Which panels block the boost: the owner did not follow the question; the session default applies (any open panel on top of the calendar blocks the boost for the scenes it covers; the owner may revisit).

### Session 2026-12-12 (session calls, the owner may revisit)

- Touch screens only: on a laptop or desktop with a mouse, nothing changes (the scene under the pointer is still the smooth one).
- Only one scene is smooth at a time, so the power cost stays close to what a hovered scene costs on a laptop.
- The smooth scene follows scrolling without flicker: it changes only once the scroll has settled (about a third of a second), and it eases up and down as a hovered scene does, never jumping.
- When no scene is fully visible, no scene is smooth: all stay on the ambient rate.
- Reduced motion, the "scenes still" state, off-screen pausing and the speed governor under load keep their current priority over this feature.
- A tap on a character keeps working as it does now.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The scene I look at is smooth (Priority: P1)

On a phone, I scroll the calendar. The first scene that is fully on screen, counted from the top, moves smoothly, like a scene under a mouse on a laptop. The other scenes keep their calmer, cheaper movement.

**Why this priority**: it is the whole request.

**Independent Test**: on a phone-sized page with several festivals, check which scene runs at the smooth rate, scroll, and check it changes to the next fully visible one.

**Acceptance Scenarios**:

1. **Given** a phone-sized calendar with three festivals fully on screen, **When** the page has settled, **Then** only the topmost of them runs at the smooth rate and the others run at the ambient rate.
2. **Given** the top festival scrolls partly out of view, **When** the scroll settles, **Then** the smooth rate moves to the next scene that is fully visible, with an easing and not a jump.
3. **Given** no scene is fully visible (a very tall scene, or only partly shown ones), **When** the page settles, **Then** no scene runs at the smooth rate.
4. **Given** a scene is boosted, **When** the person taps a character in it or in another scene, **Then** the character reacts and shows its name as before.

---

### User Story 2 - Nothing changes where it was already fine (Priority: P1)

A laptop or desktop with a mouse behaves exactly as today, and everything that saves power or respects the person keeps winning over the boost.

**Why this priority**: the boost must not hurt the cases that were measured and accepted.

**Independent Test**: run the existing scene tests on desktop; run the phone-sized page with reduced motion and with the page hidden.

**Acceptance Scenarios**:

1. **Given** a desktop with a mouse, **When** the pointer rests on a scene, **Then** that scene is smooth and no other scene is boosted by scrolling.
2. **Given** reduced motion is on, **When** the phone page opens, **Then** no scene moves and none is boosted.
3. **Given** the page is hidden or a scene is off screen, **When** time passes, **Then** nothing is drawn for it, as today.
4. **Given** the speed governor steps scenes down under load, **When** it does, **Then** the boosted scene is stepped down like a hovered one, and never runs faster than the governor allows.
5. **Given** a festival with nobody coming, **When** it is the topmost fully visible scene, **Then** it stays still (an empty stage is never animated).

---

### User Story 3 - Battery stays reasonable (Priority: P2)

The extra smoothness of one scene must not noticeably drain a phone.

**Why this priority**: the project's power budget (feature 006) is a stated goal.

**Independent Test**: measure the phone-sized page with and without the boost, as for feature 006.

**Acceptance Scenarios**:

1. **Given** the phone-sized page with 16 festivals with friends, **When** it is measured with the boost on and off, **Then** the boost costs about what one hovered scene costs on a laptop, and the result is written in plain words.
2. **Given** a page with a single scene on screen, **When** it is boosted, **Then** the cost is that of one smooth scene and no more.

### Edge Cases

- Fast flick scrolling: the boost stays on the old scene until the scroll has settled, so it never flickers from scene to scene.
- Two scenes of the same festival (a festival over two week rows): only the stage that is the topmost fully visible one counts, wherever the cast is.
- Rotating the phone or resizing: the choice is recomputed once the layout settles.
- A scene taller than the screen: it is never fully visible, so it is never boosted.
- A tablet or laptop with both a touch screen and a mouse: the mouse hover wins while the pointer is over a scene; otherwise the touch rule applies.
- The festival card open on top of the calendar: scenes under the card are not boosted.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: On a touch screen, the topmost scene that is fully inside the visible part of the calendar MUST run at the smooth (hovered) rate; every other scene MUST stay at the ambient rate.
- **FR-002**: With no scene fully visible, no scene MUST be boosted.
- **FR-003**: The boost MUST ease up and down like the hover of a mouse (wake and settle), never jump.
- **FR-004**: The choice of the boosted scene MUST change only after the scroll or the layout has settled (about 300 ms with no movement), so fast scrolling never makes scenes flicker.
- **FR-005**: On a device used with a mouse, the existing hover behaviour MUST be unchanged, and the scroll-based boost MUST NOT apply while the pointer is a mouse hovering over a scene.
- **FR-006**: Reduced motion, the "still" state, off-screen and hidden-page pausing, the empty-stage rule and the speed governor MUST keep priority over the boost; the boosted scene MUST never exceed what the governor allows for a hovered scene.
- **FR-007**: Taps on characters (reaction and name bubble) MUST work exactly as before while a scene is boosted.
- **FR-008**: Only one scene at a time MUST be boosted by scrolling.
- **FR-009**: A scene covered by the open festival card MUST NOT be boosted.
- **FR-010**: The cost of the boost on a phone-sized page MUST be measured as in feature 006 and recorded in `specs/006-living-scenes/performance.md` or a new page of this feature, in plain words.

### Key Entities

- **Boosted scene**: the one scene, on a touch screen, that runs at the smooth rate because it is the topmost fully visible one. Derived from scroll position and layout, never stored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On a phone-sized page, exactly one scene (the topmost fully visible) runs at the smooth rate and every other runs at the ambient rate, in 100 % of the tested scroll positions.
- **SC-002**: After a scroll stops, the smooth rate has moved to the right scene within one second, with no scene changing rate more than once during a continuous scroll.
- **SC-003**: Nothing changes on a desktop with a mouse: the existing scene tests pass unchanged.
- **SC-004**: With reduced motion, a hidden page or an empty festival, no boosted drawing happens (0 extra pictures).
- **SC-005**: The measured extra cost of the boost on the phone-sized page with 16 festivals is within 10 % of the cost of one hovered scene on a laptop (about 6 points of one processor core), and is reported.

## Assumptions

- Feature 006 is merged: scenes run on phones, ambient 12 pictures per second, hovered 30 (main at `ed344c8` or later).
- "Fully visible" means the scene's whole box lies inside the visible calendar area, under the weekday header and above the bottom edge (and above any open card).
- The measurement uses the existing laptop benchmark with a phone-sized page; real-phone battery use is the owner's check after release.
- No data, storage or sync change is involved.
