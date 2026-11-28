# Implementation

Feature work follows spec-kit: each feature has its own folder under `specs/` at the
repository root, created and filled by the `speckit-*` skills (`.agents/skills/`).

## Reading order

1. `spec.md`: user stories, requirements (FR), success criteria (SC)
2. `plan.md`: technical context, structure, constitution check
3. `research.md`, `data-model.md`, `contracts/`: decisions and contracts
4. `tasks.md`: ordered tasks, ticked as they are committed
5. `quickstart.md`: how to run and validate

## Use this section for

- finding the spec folder of a feature
- checking what a feature promised and what is done

## Features

- `001-festival-calendar-ui`: rolling calendar, festivals, "Je viens", people, local storage. Done.
  [spec](../../../../specs/001-festival-calendar-ui/spec.md),
  [plan](../../../../specs/001-festival-calendar-ui/plan.md),
  [tasks](../../../../specs/001-festival-calendar-ui/tasks.md),
  [quickstart](../../../../specs/001-festival-calendar-ui/quickstart.md)
- `002-fullpage-edit-participants`: calendar fills the page, several participants per festival ("Qui vient"), "Modifier" in the card header, desktop drag and stretch of bars with "Annuler". Done (tasks T001–T025).
  [spec](../../../../specs/002-fullpage-edit-participants/spec.md),
  [plan](../../../../specs/002-fullpage-edit-participants/plan.md),
  [tasks](../../../../specs/002-fullpage-edit-participants/tasks.md),
  [quickstart](../../../../specs/002-fullpage-edit-participants/quickstart.md)
- `003-golden-hour-design`: Golden Hour identity (warm tokens, display fonts, wristband bars, dusk header with mandala) and, in later stories, 3D festival scenes. In progress: Story 1 (app fully warm, no 3D) done through T031; Story 2 scene overlay wired through T043 (stub engine, see [Scene Overlay](../architecture/050-scene-overlay.md)); tokens and calendar surface in [Golden Hour Tokens](../architecture/040-golden-hour-tokens.md).
  [spec](../../../../specs/003-golden-hour-design/spec.md),
  [plan](../../../../specs/003-golden-hour-design/plan.md),
  [tasks](../../../../specs/003-golden-hour-design/tasks.md),
  [quickstart](../../../../specs/003-golden-hour-design/quickstart.md)

## Related sections

- [Architecture](../architecture/README.md) for stable decisions taken during features
- [Dev Guide](../dev-guide/README.md) for running the checks listed in each `quickstart.md`
