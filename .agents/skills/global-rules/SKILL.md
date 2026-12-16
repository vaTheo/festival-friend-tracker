---
name: global-rules
description: Apply the collaboration rules for festival-friend-tracker. Use when planning or implementing changes where several approaches exist, when command execution strategy matters, or when documentation, skills or AGENTS.md need an update.
---

# Global Rules - festival-friend-tracker

## When to use

- Avant de choisir entre plusieurs approches (UI, stockage, tests).
- Avant de modifier `AGENTS.md`, un skill, la constitution ou le mdBook `book/`.
- En fin de tâche substantielle, pour la maintenance des skills et de la doc.

## LLM Behavior

- Réponses courtes, précises, directes. Commencer par la réponse ou l'action, pas de préambule.
- Donner juste assez de contexte pour comprendre une décision ; ne pas expliquer ce que le diff montre déjà.
- Quand plusieurs approches valables existent, demander, mais en un seul bloc QCM avec une recommandation :

  ```
  A) Option A - courte description -> recommandée
  B) Option B - courte description
  C) Option C - courte description
  ```

- Ne jamais demander pour un détail à faible enjeu : faire un choix raisonnable et continuer.
- L'interface et les libellés sont en français ; le code, les noms et les messages de commit restent en anglais.

## Collaboration

- Ne pas demander la permission pour un petit changement local de code, test ou doc.
- Lancer les commandes directement ; demander seulement pour une action destructive ou une exigence ambiguë.
- Quand l'utilisateur veut valider un travail avant le code, créer ou mettre à jour d'abord `spec.md`, `plan.md` et `tasks.md` (skills `speckit-*`).
- Ne jamais arrêter un serveur de dev que l'utilisateur regarde (port 5173) : le réutiliser (Playwright le fait seul). Vite 8 refuse un second serveur de dev du même projet ; si un autre port est vraiment nécessaire : `npm run dev -- --port 5174 --bypass-lock`.

## Commands

- Exécuter les commandes indépendantes en parallèle ou en un seul appel quand c'est possible.
- Pour tout changement frontend, faire la boucle de vérification Playwright : `npm run quick` à chaque commit, pour un changement visible captures de chaque écran et état touchés en desktop (1280×800) et téléphone (375×812) avec `npm run screenshots`, ouvrir chaque capture, corriger et recommencer jusqu'à ce que ce soit propre ; `npm run e2e` complet et la CI une fois, avant la PR (procédure : skill `e2e-test-execution`).
- Toujours faire attention à l'UI et à l'UX pendant le développement, pas seulement à la fin.

## Code & Tests

- Commentaires : 1 à 2 lignes, le pourquoi, jamais une paraphrase du code.
- Code le plus court correct : réutiliser les helpers existants, supprimer le code mort touché.
- Tout nouvel `any` est un signal de conception : épuiser les alternatives typées d'abord.
- Avant chaque nouveau test, un bloc `Given / When / Then` de 3 lignes (voir `tests/AGENTS.md`).
- Règles de test détaillées : `tests/AGENTS.md` (source canonique, ne pas les recopier ici).

## Skills & AGENTS

- Mettre à jour `.agents/skills` à chaque tâche substantielle : ajouter une ligne utile, mettre à jour ou retirer une ligne périmée.
- Politiques obligatoires dans `AGENTS.md` (racine ou de périmètre) ; procédures réutilisables dans un `SKILL.md`.
- Une seule source canonique par politique ; remplacer les doublons par un pointeur court.
- `CLAUDE.md -> AGENTS.md` et `.claude/skills -> ../.agents/skills` sont des liens symboliques : ne jamais les remplacer par des copies.

## Documentation

- Documentation officielle uniquement dans `book/src/specs/` ; jamais de `docs/`.
- Toute nouvelle page est déclarée dans `book/src/SUMMARY.md` dans le même lot.
- Une décision durable (bibliothèque, format de stockage, structure) devient un ADR `book/src/specs/architecture/700-adr/ADR-00NN-<titre>.md`.
- Les pages du book renvoient vers `specs/<NNN-feature>/` plutôt que de recopier de longues tables.
- En modifiant `.specify/memory/constitution.md`, vérifier les gates de `.specify/templates/plan-template.md`, `spec-template.md` et `tasks-template.md` dans le même lot.
