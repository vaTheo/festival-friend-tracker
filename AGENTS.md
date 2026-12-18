# Repository Guidelines

`CLAUDE.md` est un lien symbolique vers ce fichier. Conserver ce lien : Claude et
Codex doivent lire les mêmes obligations, pas deux copies susceptibles de diverger.

## Project Structure & Module Organization

- `src/` contient l'application React (Vite) ; point d'entrée `src/main.tsx`, porte du code `src/App.tsx`, écran du calendrier `src/features/shell/CalendarApp.tsx` (chargé à la demande après le code).
- `src/domain/` : types, schémas zod, dates, palette, ids. Aucun import React ni accès au stockage.
- `src/storage/` : seul dossier qui lit et écrit le stockage, sans React ; `keys.ts` (noms des clés, messages, types du store), `read.ts` (lecture, migration, sauvegarde sur un stockage injecté), `store.ts` (le store vivant, seul module qui nomme `localStorage`, synchro entre onglets). Le hook React `useAppData` vit dans `src/features/shell/use-app-data.ts`.
- `src/features/<feature>/` : UI groupée par fonctionnalité, six dossiers : `calendar` (grille et barres), `festival` (carte, formulaire), `people` (copaines, tenues, peau), `scenes` (scènes vivantes), `shell` (écrans, chargement à la demande, mise à jour de l'app) et `sync` (écran du code, indicateur).
- `src/features/scenes/` : `engine/` (moteur WebGL : personnages, tenues, rendu, boucle de dessin), `overlay/` (calque de la carte et du calendrier) et `scenarios/<scène>/` (une scène par dossier) ; obligations dans `src/features/scenes/AGENTS.md`.
- `src/sync/` : couche de synchronisation pure (diff, file d'attente, fusion, transport) ; aucun import React ni accès au stockage. Ses tests n'appellent jamais un vrai projet Supabase : `fakeTransport` et `FakeSupabase` en unitaire, `mockSupabase` en e2e (voir « Security & Configuration Tips » et `tests/AGENTS.md`).
- `src/lib/` : petits utilitaires sans domaine (`utils.ts`, `use-media-query.ts`, `when-idle.ts`, `page-ready.ts`, `grid-dom.ts`).
- `src/components/` : `Mandala.tsx` et `ui/` (composants shadcn/ui, voir plus bas).
- `scripts/` : outils Node lancés par les scripts npm (`quick-test.mjs` avec ses aides `quick-select.mjs` et `quick-select.d.mts`, `check-bundle.mjs`, `poses.mjs`, `make-icons.mjs`) ou à la main (`bundle-sizes.mjs`, `compare-captures.mjs`).
- `supabase/migrations/` : migrations SQL du projet Supabase (seule définition du backend) ; obligations dans `supabase/AGENTS.md`.
- `pwa.config.ts` : description de l'app installable et réglages du service worker (feature 016) ; `public/icons/` et `public/favicon.svg` : icônes « Copaines au coucher du soleil » (SVG sources, PNG rendus par `node scripts/make-icons.mjs`).
- `src/components/ui/` : composants shadcn/ui générés par la CLI ; ne les modifier qu'en connaissance de cause.
- `tests/unit/` (Vitest + Testing Library), `tests/e2e/` (Playwright), `tests/sql/` (tests SQL sur conteneur jetable) et `tests/support/` (faux serveur et outils partagés) ; obligations dans `tests/AGENTS.md`.
- `specs/<NNN-feature>/` : artefacts spec-kit par fonctionnalité (spec, plan, research, data-model, contracts, quickstart, tasks).
- `src/features/scenes/scenarios/<scène>/` : un dossier par scène, avec son code et son `SCENE.md` (décor, parties mobiles, actes par taille de groupe, clic, objets de tenue (« Outfit items », feature 007), idées, « As built », journal). **Toute modification d'une scène met à jour son `SCENE.md` dans le même commit** ; les règles communes à toutes les scènes vivent dans `specs/006-living-scenes/scenes.md`. Les guides de périmètre et les `SCENE.md` sont les seules exceptions à la règle mdBook ci-dessous : `tests/AGENTS.md`, `supabase/AGENTS.md` et `src/features/scenes/AGENTS.md`.
- La documentation officielle vit **exclusivement** dans le mdBook `book/` (sources sous `book/src/`, config `book/book.toml`, sommaire `book/src/SUMMARY.md`).
- **INTERDIT : répertoire `docs/`.** Ne jamais créer de `docs/` ni de notes ad hoc à la racine. Toute page va dans `book/src/specs/` au bon emplacement (`architecture/`, `dev-guide/`, `implementation/`) et doit être déclarée dans `book/src/SUMMARY.md` dans le même lot.

## Sources of Truth

- Source de vérité produit : `specs/001-festival-calendar-ui/spec.md` (stories, FR, SC) ; en cas de doute sur un comportement, la spec tranche.
- Source de vérité données et stockage : `specs/001-festival-calendar-ui/data-model.md` + `specs/001-festival-calendar-ui/contracts/storage.md`.
- Source de vérité UI (libellés français, rôles, `data-testid`) : `specs/001-festival-calendar-ui/contracts/ui.md`.
- Source de vérité principes : `.specify/memory/constitution.md` ; vocabulaire métier : `.specify/memory/glossary.md`.
- Source de vérité tests : obligations dans `tests/AGENTS.md`, exécution dans `book/src/specs/dev-guide/003-testing.md`, commandes opératoires dans `.agents/skills/e2e-test-execution/SKILL.md`, procédure d'écriture dans `.agents/skills/test-creation/SKILL.md`.
- Source de vérité scènes vivantes et tenues : `specs/006-living-scenes/` (spec, `scenes.md`, `contracts/ui.md`, `performance.md`) et `specs/007-character-outfits/`, `book/src/specs/architecture/050-scene-overlay.md`, l'ADR-0009 et l'ADR-0010 : jamais de résolution abaissée pour gagner de la puissance (on dessine moins souvent, pas moins bien) ; toute optimisation se mesure avant/après sur une vraie carte graphique et se vérifie à l'œil en 2x.
- Source de vérité architecture : `book/src/specs/architecture/` (pages + ADR) et le code effectif sous `src/`.
- Guides de périmètre à lire avant de travailler dans leur dossier : [`tests/AGENTS.md`](tests/AGENTS.md) (tests), [`supabase/AGENTS.md`](supabase/AGENTS.md) (migrations, tests SQL), [`src/features/scenes/AGENTS.md`](src/features/scenes/AGENTS.md) (scènes, tenues, performance).
- `README.md` reste un point d'entrée vers ces sources, pas une copie.
- En cas de conflit documentation vs scripts réels, `package.json` (scripts npm) et le code priment.

## Reusable Workflows (Skills)

- Les politiques obligatoires restent dans les `AGENTS.md` de périmètre.
- Les procédures réutilisables sont externalisées dans `.agents/skills/**` (`.claude/skills` est un lien symbolique vers ce dossier ; le conserver) :
  - `global-rules` : comportement de l'agent, arbitrage AGENTS vs SKILL, maintenance des skills et de la doc.
  - `e2e-test-execution` : lancer Playwright ici (projets desktop/phone, tags `@screenshots` / `@perf`, locale fr, override de plateforme).
  - `test-creation` : écrire les tests d'une fonctionnalité ou d'un correctif (procédure, squelettes e2e et unitaire conformes à `tests/AGENTS.md`).
  - `stored-format-change` : changer le format stocké (version, schéma, migration, sauvegarde de l'illisible, contrat, tests par version, effet sur `fft:sync`).
  - `spec-cycle` : le cycle de spécification ici (numérotation, artefacts, portes, branches et PR).
  - `add-living-scene` et `add-outfit-item` : ajouter une scène vivante, ajouter un objet de tenue ou une ligne du sélecteur (fichiers à toucher dans l'ordre).
  - `speckit-*` : cycle spec-kit (`specify`, `clarify`, `plan`, `tasks`, `analyze`, `checklist`, `implement`, `converge`, `constitution`).

## Architecture First

- Toute fonctionnalité commence par une réflexion avant le code : comportement attendu (spec), invariants des données, impact sur le document `fft:data` (version, migration), stratégie de test.
- Les sujets structurants passent par spec-kit (`specs/<NNN-feature>/`, skill `spec-cycle`) ; les décisions durables deviennent un ADR dans `book/src/specs/architecture/700-adr/`.
- Frontière paresseuse : le graphe statique de l'entrée (`src/main.tsx`, `src/App.tsx`, l'écran du code) n'atteint jamais `src/features/calendar/`, `src/features/scenes/` ni `three` ; seul `import()` y mène. Gardes : `scripts/check-bundle.mjs` (à chaque build) et la règle 5 de `tests/unit/layout-rules.test.ts` (contrat `specs/020-codebase-tidy-up/contracts/layout.md`).
- Garder la logique métier hors de React : transformations pures `(data: AppData) => AppData` dans `src/domain/` (`edits.ts` pour les modifications du document), testées en unitaire.
- Tout changement du format stocké incrémente `version` et prévoit la lecture des anciennes données ; ne jamais écraser des données illisibles (sauvegarde `fft:data:backup-*`). Procédure : skill `stored-format-change`.

## Build, Test, and Development Commands

```bash
npm install          # install dependencies
npm run dev          # Vite dev server on http://localhost:5173 (one port rule: see Testing Guidelines)
npm run typecheck    # tsc -b, no errors expected
npm run test         # Vitest unit tests (tests/unit)
npm run test:sql     # SQL tests, postgres:17 container on port 54329
npm run quick        # tsc -b + unit tests (related, or all on a full run) + e2e specs linked to the files changed since origin/main (-- --list: choice only)
npm run e2e          # Playwright desktop, phone only for @phone tests; without @screenshots @perf @bench @scenes @gallery @pwa
npm run screenshots  # Playwright screenshot loop -> test-results/screenshots/
npm run perf         # production build + @perf check (SC-004), one worker
npm run poses        # scene poses and material order against specs/020-codebase-tidy-up/baseline/ (-- --write rewrites it)
npm run bench        # vite build + @bench Playwright checks (desktop, one worker)
npm run scenes       # @scenes Playwright checks (desktop, one worker)
npm run pwa          # production build + check-bundle + @pwa (offline launch, install, update once idle)
npm run build        # tsc -b && vite build -> dist/
npm run preview      # serve dist/ on http://localhost:4173
```

## Language Policy

- Code, noms, commentaires et messages de commit : **anglais**.
- Tout texte visible de l'application (libellés, messages d'erreur, `aria-label`) : **français inclusif** (règle plus bas) ; le contrat est `specs/001-festival-calendar-ui/contracts/ui.md`.
- La documentation (`AGENTS.md`, mdBook, skills, `SCENE.md`, artefacts spec-kit récents) est en français ; une page ancienne en anglais le reste. Une page garde sa langue, sans mélange.

## Coding Style & Naming Conventions

- TypeScript strict ; 2 espaces, apostrophes simples, pas de point-virgule (style du code existant).
- Imports applicatifs via l'alias `@/` (`@/domain/...`, `@/storage/store`) ; `import type` pour les références purement typées.
- Composants React en PascalCase (`FestivalCard.tsx`), modules utilitaires en camelCase ou kebab-case (`range.ts`, `use-media-query.ts`).
- Interdiction d'introduire `any` (code et tests) sauf absence d'alternative typée, justifiée au plus près du code.
- Éviter les fonctions définies dans d'autres fonctions quand une fonction de module nommée suffit.
- Avant d'ajouter du code, chercher si un helper existant couvre déjà le besoin (`src/domain/dates.ts`, `src/lib/utils.ts`, `tests/e2e/helpers.ts`).
- Textes visibles en français inclusif : un mot fusionné quand il existe (« copaines »), sinon le point médian avec un seul point (« recherché·es ») doublé d'un texte `sr-only` écrit en toutes lettres pour les lecteurs d'écran ; jamais de masculin générique. Les mots déjà neutres (« personne », « bénévoles ») restent tels quels.
- Textes visibles en français ; les libellés du contrat UI ne changent pas sans mettre à jour `contracts/ui.md` et les tests.
- Style Golden Hour : couleurs, polices, rayons, ombres et durées uniquement depuis les tokens de `src/index.css` et leur miroir `src/domain/golden-hour.ts` ; aucune couleur en dur dans `src/features/`, `src/App.tsx`, `src/lib/` ni `src/components/` hors `ui/` (constitution V, ADR-0005).

## Generated Code Objectives

- Chaque module commence par un commentaire court sur son objectif quand il n'est pas évident (voir `src/storage/store.ts`, `src/domain/dates.ts`).
- Commentaires : 1 à 2 lignes, le pourquoi (décision, invariant, garde de régression), jamais une paraphrase du code.
- Code le plus court correct ; code mort supprimé dans le périmètre touché.

## Testing Guidelines

- Lire `tests/AGENTS.md` avant de créer ou modifier un test.
- Avant d'écrire un test, suivre la liste en tête de `tests/AGENTS.md` (« Créer les tests d'une nouvelle fonctionnalité », skill `test-creation`).
- Une régression doit échouer avant la correction (rouge avant vert).
- Règle bugfix : `1 bug = 2 nouveaux tests minimum` (un test de non-régression qui reproduit le bug, un test de robustesse : cas limite, volume, autre largeur d'écran).
- Ne pas stabiliser un test en augmentant un timeout, en ajoutant un sleep ou en relançant jusqu'au vert ; attendre une condition observable.
- **Boucle de vérification Playwright (obligatoire pour tout changement frontend)** : lancer `npm run quick` à chaque commit (specs liées aux fichiers changés, ou passage complet), pour un changement visible prendre des captures de chaque écran et état touchés en desktop (1280×800 et 1920×1080) et téléphone (375×812) (`npm run screenshots`, compléter `tests/e2e/screenshots.spec.ts` si un état manque), ouvrir chaque capture, corriger ce qui ne va pas et recommencer jusqu'à ce que ce soit propre ; `npm run e2e` complet et la CI une fois, avant la PR. **Ports et serveurs occupés** : règle unique dans le skill `e2e-test-execution`, « Ports et serveurs occupés » ; ne jamais arrêter un serveur que l'on n'a pas lancé. Procédure : `.agents/skills/e2e-test-execution/SKILL.md`.
- Toujours faire attention à l'UI et à l'UX pendant le développement, pas seulement à la fin.
- Lancer `npm run quick` avant chaque commit qui touche `src/` ou `tests/` (vérification des types, tests unitaires liés, specs e2e liées aux fichiers changés ; règles dans `book/src/specs/dev-guide/003-testing.md`, « Passage rapide »). Avant un commit qui touche `supabase/` ou `tests/sql/` : `npm run test:sql`. Avant d'ouvrir ou de fusionner la PR : `npm run typecheck`, `npm run test`, `npm run e2e` complet, la CI verte sur la PR, et `npm run build` avant de clore une feature (constitution, « Delivery Workflow & Quality Gates »). `npm run pwa` pour un changement du service worker ou de l'installation, `npm run perf` / `bench` / `scenes` pour une scène (voir `src/features/scenes/AGENTS.md`).

## Commit & Pull Request Guidelines

- Sujets courts à l'impératif ou préfixés par l'identifiant de tâche spec-kit (`T049: ...`), comme l'historique.
- Une PR décrit le problème, les notes d'implémentation, les preuves de test (les portes de la section « Testing Guidelines » : `npm run typecheck`, `npm run test`, `npm run e2e`, `npm run build`, plus `npm run test:sql`, `npm run pwa`, `npm run perf` / `bench` / `scenes` quand le changement les concerne) et des captures pour tout changement d'UI. Gabarit : `.github/pull_request_template.md`.
- Toute PR de bugfix documente : symptôme, cause racine, stratégie de correction, raison des 2 nouveaux tests.
- Cocher la tâche correspondante dans `specs/<NNN-feature>/tasks.md` dans le même commit.

## Delivery Workflow (Bugfix)

1. Reproduire le bug et identifier la story ou l'exigence (FR/SC) touchée dans la spec.
2. Écrire un test qui reproduit le bug (il doit échouer).
3. Écrire un test de robustesse (cas limite, volume, phone 375 px, plusieurs onglets).
4. Implémenter la correction, avec un commentaire court sur l'invariant protégé.
5. Exécuter `npm run typecheck`, `npm run test`, `npm run e2e` (et `npm run screenshots` si l'UI change), puis joindre les preuves dans la PR.

## Security & Configuration Tips

- Le seul point d'accès réseau autorisé est le projet Supabase de l'application, via ses fonctions de base de données, et seulement quand `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY` sont définies au build (constitution I v3.0.0) ; sans elles, aucun appel réseau. Pas d'analytics, pas de télémétrie.
- Le service worker (feature 016, constitution I v3.3.0) ne garde et ne sert que les fichiers de l'app, de la même origine ; il n'intercepte jamais les appels Supabase (aucun `runtimeCaching`), et `scripts/check-bundle.mjs` le vérifie à chaque build. Page d'architecture : `book/src/specs/architecture/070-offline-install.md`.
- Seule la clé publiable entre dans le bundle ; aucune clé secrète dans le dépôt.
- `.env.local` n'est pas versionné et sert uniquement aux tests manuels (modèle : `.env.example`).
- Le code du groupe se règle avec `fft_set_code` dans l'éditeur SQL de Supabase et n'est jamais écrit dans le dépôt.
- Les tests n'appellent jamais un vrai projet : faux transport en unitaire, `page.route` en e2e, conteneur jetable pour le SQL.
