---
name: spec-cycle
description: Run the spec cycle of festival-friend-tracker for a new feature or a large change (numbering, artefacts, gates, branches and pull requests). Use when starting a new feature, deciding whether a change needs a spec, or asking which spec-kit artefact comes next.
---

# Le cycle de spécification dans ce projet

Les étapes elles-mêmes sont les skills `speckit-*` ; ce skill dit comment elles s'appliquent ici. Principes : `.specify/memory/constitution.md` (section « Delivery Workflow & Quality Gates »), vocabulaire : `.specify/memory/glossary.md`.

## Quand ouvrir une feature

- Un comportement visible, un changement du format stocké, de la synchro, de la PWA ou d'une scène : une feature. Un correctif de bug : pas de feature, la règle « Delivery Workflow (Bugfix) » de `AGENTS.md` suffit (un `design.md` + `plan.md` court est accepté pour un petit ajout, comme 012 et 019).
- Les souhaits en attente vivent chez la personne qui tient le projet, pas dans le dépôt : demander lequel traiter, puis en discuter avant de planifier.

## Numérotation

- Séquentielle, trois chiffres, `specs/<NNN>-<nom-court>/` (001 à 020 aujourd'hui). 005 et 008 n'existent pas : ils sont sautés, ne pas les réutiliser. La suivante est la plus grande existante + 1 (`ls specs/`).
- `.specify/scripts/bash/create-new-feature.sh` crée le dossier et la branche ; `.specify/init-options.json` fixe la numérotation séquentielle.

## Artefacts attendus

Dans l'ordre, chacun avec son skill : `spec.md` (`speckit-specify`, puis `speckit-clarify`), `plan.md` et `research.md`, `data-model.md`, `contracts/`, `quickstart.md` (`speckit-plan`), `tasks.md` (`speckit-tasks`), puis `speckit-analyze` avant le code, `speckit-implement` pour exécuter, `speckit-converge` pour ajouter le reste à faire, `speckit-checklist` si une liste de contrôle aide. Une feature qui touche le stockage ajoute `contracts/storage.md` (skill `stored-format-change`) ; une feature visible, `contracts/ui.md` (libellés français, rôles, `data-testid`). Une décision durable devient un ADR dans `book/src/specs/architecture/700-adr/`.

## Portes

1. `spec.md` -> `plan.md` (avec « Constitution Check ») -> `tasks.md` -> code, une tâche par commit `T0NN: ...`, cochée dans `tasks.md` dans le même commit.
2. Avant chaque commit sur `src/` ou `tests/` : `npm run quick`. Sur `supabase/` ou `tests/sql/` : `npm run test:sql`.
3. Avant la PR : `npm run typecheck`, `npm run test`, `npm run e2e` complet, `npm run build` ; changement visible : captures desktop et téléphone (`npm run screenshots`). La CI doit être verte.

## Branches et pull requests

- Une branche par feature ; pour un grand chantier découpé en vagues, une branche et une PR par vague, fusionnées dans l'ordre (exemple : `specs/020-codebase-tidy-up/parallel-plan.md`).
- Gabarit de PR : `.github/pull_request_template.md` ; la PR décrit le problème, les notes d'implémentation, les preuves de test et les captures.
- Documentation officielle de la feature : pages du mdBook `book/src/specs/`, déclarées dans `book/src/SUMMARY.md` dans le même lot.
