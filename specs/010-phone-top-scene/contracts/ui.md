# UI contract delta: Phone top scene runs smooth (feature 010)

Base: `specs/001-festival-calendar-ui/contracts/ui.md` (section "Scenes", lines 36-51) as amended by
features 006, 007 and 009. Only the differences are listed. This delta is merged into the 001 contract
in the docs task.

## No visible change

- No label, role, `data-testid`, layout or colour changes. No new French text.
- Scenes look the same; the boosted scene only moves at the smooth rate, as a scene under the mouse
  does on a laptop.
- Taps on characters (reaction, `data-reaction`, `scene-name-bubble`) are unchanged (FR-007).
- All three attributes below are test hooks on elements that are already `aria-hidden`. Assistive
  technologies see nothing new.

## Changed line

- Line 38, `data-scene-state` `running`: "ambient 12 pictures a second, 30 under the mouse" becomes
  "ambient 12 pictures a second, 30 under the mouse or, on a touch screen, on the topmost fully visible
  stage (feature 010)".

## New attributes

- `scene-overlay` root: `data-boost-mode` = `touch` | `mouse`. Always present once the overlay has
  mounted. `touch` when the device has a coarse pointer (`(any-pointer: coarse)`) or once a finger or a
  pen has pressed the calendar; `mouse` otherwise. It never goes back from `touch` to `mouse` in a
  session.
- `scene-stage` marker: `data-boosted="true"` on the one stage the touch rule chose: the topmost stage
  whose whole box lies under the weekday header, above the bottom of the calendar scroller and outside
  any open `[role=dialog]`, the leftmost on a tie. Absent on every other marker, absent on all markers
  in `mouse` mode, and absent everywhere when no stage is fully visible. It changes only 300 ms after
  the last scroll, resize, card open or close, or input mode change; never during a continuous scroll.
- `scene-stage` marker: `data-smooth="true"` while the engine runs that stage towards the smooth rate:
  it is the mouse-hovered stage or the boosted stage, it animates, and the scene state is `running`.
  Absent for an empty or decor-only stage, under reduced motion, in governor still mode, and while the
  page is hidden. Also set on a mouse-hovered stage on desktop.

## Reading the two marks together

| `data-boost-mode` | `data-boosted` | `data-smooth` | Meaning |
|---|---|---|---|
| `touch` | on stage S | on S | S is the topmost fully visible stage and runs smooth |
| `touch` | on stage S | absent | S is chosen but cannot animate (empty, decor-only, reduced motion, still) |
| `touch` | absent | absent everywhere | no stage fully visible: all stay ambient |
| `mouse` | absent | on stage H | mouse-only device: H is under the mouse |
| `mouse` | absent | absent | mouse-only device, pointer away: all ambient, as before 010 |
| `touch` | on S | on H ≠ S | device with touch and a mouse: the mouse over H wins; S gets it back when the mouse leaves |

## Test helpers

- `tests/e2e/helpers.ts`: `SceneStageMarker` gains `boosted: boolean` and `smooth: boolean`.
