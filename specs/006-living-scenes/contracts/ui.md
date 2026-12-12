# UI contract delta: Living scenes (feature 006)

Base contract: `specs/001-festival-calendar-ui/contracts/ui.md` (section "Festival scenes", feature 003).
This delta is merged into the base contract in the batch that ships it. Labels are French.

## Calendar

Merged into the base contract by T108 for the overlay states, `data-scene-detail` and the stage
markers; the rows, phone, name bubble and `pick`/`heads` lines are merged by the tasks that ship them
(T128, T129, T120, T121); all merged (phones and the 220 px card stage by T129).

- Week rows per page: 4 on desktop, 3 on phone (`max-width: 767px`); base contract line 21 changes.
- Scenes on every width: the "Below 768 px: off" rule and the `SCENES_QUERY` gate are removed; the
  page loader may also show on phones.
- `<div data-testid="scene-overlay" aria-hidden="true">` and `<canvas data-testid="scene-canvas">`:
  unchanged roles and attributes; `data-scene-state` unchanged; `data-scene-detail` = `0` | `2`
  (level `1` removed). `running`: at least one visible stage animates (ambient 12 or hovered 30);
  the 2.5 s intro is gone.
- `<div data-testid="scene-stage">` per drawn stage:
  - kept: `data-festival-id`, `data-segment`, `data-characters` (characters drawn on this stage,
    leavers included), `data-attendee-characters`, `data-stage-active`;
  - `data-scene` = `dance-circle` | `spin-jam` | `camp` | `games` | `living-festival` | `swim` |
    `parade` (replaces `data-scene-kind`);
  - `data-cast` = `"true"` on the festival's cast segment, absent elsewhere;
  - `data-ambiance` = `before` | `during` | `after`;
  - `data-reaction` = person id while that character's click reaction plays, absent otherwise;
  - `data-walking` = `in` | `out` while a join or leave plays, absent otherwise;
  - `data-fading` = `"true"` while a scene or ambiance cross-fade plays (FR-026a), absent otherwise (T125);
  - removed: `data-scene-kind`, `data-gag-at`, `data-gag`, `data-jump`.
- Name bubble: `<div data-testid="scene-name-bubble" aria-hidden="true">` with the person's name,
  shown on hover (fine pointer) or after a click/tap on a character; `pointer-events: none`; hidden in print. Merged into the base contract by T121 (one bubble at a time, 3 s after a click, hover replaces it).
- Click/tap on a character: consumed (no festival opened, no day selected, no drag started);
  anywhere else the calendar behaves exactly as in the base contract.
- The calendar canvas's `__fftSceneInfo` hook (webdriver only) gains `pick(x, y)` returning
  `{festivalId, personId}` or `null`, and `heads()` returning the projected head points of drawn
  characters (client px), so e2e can click a character without reading pixels (merged by T120).

## Festival card

- Card stage `<div data-testid="card-stage" aria-hidden="true" data-scene="…">`: height 220 px, the
  whole cast, `data-scene` = the effective scene (same values and same scene as the calendar stage),
  `data-ambiance`, `data-characters` (the whole cast) and `data-scenes-ready`; shown on phones too.
  `data-reaction` while a click reaction plays (T136). Inside the engine it is one more stage with
  segment `-1`; the other calendar markers (`data-cast`, `data-walking`, `data-fading`) are not
  mirrored on it (as merged in the base contract). Its characters answer a click or tap and show
  their name bubble inside the card stage, like the calendar's (T136, R10 card pick radius).
- Ambiance switch right under the card stage:
  `<div role="radiogroup" aria-label="Ambiance" data-testid="ambiance-switch">` with three
  `role="radio"` buttons "Avant", "Pendant", "Après" (`aria-checked` on the current one).
  Pressing one switches that festival's scenes (card and calendar) until reload.
- Read mode shows the effective scene name (e.g. "Scène : Le camp").

## Festival form

- New field "Scène": native `<select name="scene">`, options "Automatique (Le camp)" (current pick in
  brackets, updated as the fields change) then the seven French names in FR-009 order.
