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

Features 005 and 008 have no spec-kit folder (their branches went straight to a pull request). Merged means merged into `main` (`git log --merges origin/main`).

- `001-festival-calendar-ui`: rolling calendar, festivals, "Je viens", people, local storage. Done.
  [spec](../../../../specs/001-festival-calendar-ui/spec.md), [plan](../../../../specs/001-festival-calendar-ui/plan.md), [tasks](../../../../specs/001-festival-calendar-ui/tasks.md), [quickstart](../../../../specs/001-festival-calendar-ui/quickstart.md)
- `002-fullpage-edit-participants`: calendar fills the page, several participants per festival ("Qui vient"), "Modifier" in the card header, desktop drag and stretch of bars with "Annuler". Merged (tasks T001–T025).
  [spec](../../../../specs/002-fullpage-edit-participants/spec.md), [plan](../../../../specs/002-fullpage-edit-participants/plan.md), [tasks](../../../../specs/002-fullpage-edit-participants/tasks.md), [quickstart](../../../../specs/002-fullpage-edit-participants/quickstart.md)
- `003-golden-hour-design`: Golden Hour identity (warm tokens, display fonts, wristband bars, dusk header) and the WebGL scene overlay ([Golden Hour Tokens](../architecture/040-golden-hour-tokens.md), [Scene Overlay](../architecture/050-scene-overlay.md)). Merged (PR #1, #3).
  [spec](../../../../specs/003-golden-hour-design/spec.md), [plan](../../../../specs/003-golden-hour-design/plan.md), [tasks](../../../../specs/003-golden-hour-design/tasks.md), [quickstart](../../../../specs/003-golden-hour-design/quickstart.md)
- `004-multi-device-sync`: Supabase sync with a shared group code ([Multi-device Sync](../architecture/060-multi-device-sync.md)). Merged (PR #5).
  [design](../../../../specs/004-multi-device-sync/design.md), [spec](../../../../specs/004-multi-device-sync/spec.md), [plan](../../../../specs/004-multi-device-sync/plan.md), [tasks](../../../../specs/004-multi-device-sync/tasks.md), [quickstart](../../../../specs/004-multi-device-sync/quickstart.md)
- `005`: no spec folder: lazy-loaded calendar, merged as PR #8 (`005-lazy-calendar`).
- `006-living-scenes`: seven living scenes with one chibi per friend. Merged (PR #6).
  [spec](../../../../specs/006-living-scenes/spec.md), [plan](../../../../specs/006-living-scenes/plan.md), [tasks](../../../../specs/006-living-scenes/tasks.md), [quickstart](../../../../specs/006-living-scenes/quickstart.md)
- `007-character-outfits`: outfit picker: shirt colour and one of 18 items per person ([ADR-0010](../architecture/700-adr/ADR-0010-outfit-items-in-scene-engine.md)). Merged (PR #7).
  [spec](../../../../specs/007-character-outfits/spec.md), [plan](../../../../specs/007-character-outfits/plan.md), [tasks](../../../../specs/007-character-outfits/tasks.md), [quickstart](../../../../specs/007-character-outfits/quickstart.md)
- `008`: no spec folder: inclusive wording of the visible texts, merged as PR #10 (`008-inclusive-wording`).
- `009-shirt-dot-colour`: the shirt colour is the dot colour ([ADR-0011](../architecture/700-adr/ADR-0011-shirt-colour-is-dot-colour.md)). Merged (PR #11).
  [spec](../../../../specs/009-shirt-dot-colour/spec.md), [plan](../../../../specs/009-shirt-dot-colour/plan.md), [tasks](../../../../specs/009-shirt-dot-colour/tasks.md), [quickstart](../../../../specs/009-shirt-dot-colour/quickstart.md)
- `010-phone-top-scene`: the topmost fully visible scene runs smooth on a phone. Merged (PR #14).
  [spec](../../../../specs/010-phone-top-scene/spec.md), [plan](../../../../specs/010-phone-top-scene/plan.md), [tasks](../../../../specs/010-phone-top-scene/tasks.md), [quickstart](../../../../specs/010-phone-top-scene/quickstart.md)
- `011-unicorn-backpack`: the "Sac licorne" reads as a unicorn from the front. Merged (PR #15).
  [spec](../../../../specs/011-unicorn-backpack/spec.md), [plan](../../../../specs/011-unicorn-backpack/plan.md)
- `012-skin-tone`: eight skin tones in the outfit picker. Merged (PR #18).
  [design](../../../../specs/012-skin-tone/design.md), [plan](../../../../specs/012-skin-tone/plan.md)
- `013-sleep-pile-visible`: a sleep pile where every sleeper stays visible. Merged (PR #19).
  [design](../../../../specs/013-sleep-pile-visible/design.md), [plan](../../../../specs/013-sleep-pile-visible/plan.md)
- `014-scene-skies`: a sky per scene. Merged (PR #16).
  [design](../../../../specs/014-scene-skies/design.md), [plan](../../../../specs/014-scene-skies/plan.md)
- `015-star-beanie`: the "Bonnet étoile", 18th outfit item. Merged (PR #20).
  [spec](../../../../specs/015-star-beanie/spec.md), [plan](../../../../specs/015-star-beanie/plan.md)
- `016-pwa-offline-install`: installable app that opens offline ([Offline Launch and Install](../architecture/070-offline-install.md), [ADR-0012](../architecture/700-adr/ADR-0012-service-worker-precache.md)). Merged (PR #22).
  [spec](../../../../specs/016-pwa-offline-install/spec.md), [plan](../../../../specs/016-pwa-offline-install/plan.md), [tasks](../../../../specs/016-pwa-offline-install/tasks.md), [quickstart](../../../../specs/016-pwa-offline-install/quickstart.md)
- `017-faster-tests`: faster e2e run and a sharded CI. Merged (PR #27).
  [design](../../../../specs/017-faster-tests/design.md), [plan](../../../../specs/017-faster-tests/plan.md)
- `018-quick-tests`: `npm run quick` before each commit, three timing fixes. Merged (PR #31).
  [design](../../../../specs/018-quick-tests/design.md), [plan](../../../../specs/018-quick-tests/plan.md)
- `019-hair-colour`: eleven hair colours in the outfit picker. Merged (PR #32).
  [design](../../../../specs/019-hair-colour/design.md), [plan](../../../../specs/019-hair-colour/plan.md)
- `020-codebase-tidy-up`: whole-codebase tidy-up with no visible change (layout, dead code, duplicates, documentation, agent guides). Done: waves 0–10 merged as PRs #33–#42 and this one; every page, contract and guide checked against the code, eleven cold-agent prompts answered from the docs alone.
  [folder](../../../../specs/020-codebase-tidy-up/)

## Related sections

- [Architecture](../architecture/README.md) for stable decisions taken during features
- [Dev Guide](../dev-guide/README.md) for running the checks listed in each `quickstart.md`
