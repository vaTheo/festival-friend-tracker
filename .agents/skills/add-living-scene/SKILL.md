---
name: add-living-scene
description: Add a living scene (an eighth scene) to festival-friend-tracker, or rework an existing one. Use when creating a folder under src/features/scenes/scenarios/, changing the scene keys, the Automatique pick or a scene sky, or registering a scene in the engine.
---

# Ajouter une scène vivante

Lire d'abord `src/features/scenes/AGENTS.md` (règles d'import, ordre des matières, gardes) et
`specs/006-living-scenes/scenes.md` (règles communes à toutes les scènes). Les sept scènes
actuelles sont `camp`, `dance-circle`, `games`, `living-festival`, `parade`, `spin-jam`, `swim` ;
`swim/` est un exemple complet et court. Toutes n'ont pas les mêmes fichiers (`games`, `spin-jam` et `parade` n'ont pas de `pose.ts`, `parade` pas de `reactions.ts`) : copier la plus proche.

## Pas à pas

1. **Spécifier.** Sujet structurant : `specs/<NNN-feature>/` (skill `speckit-specify`), puis le
   dossier de la scène avec son `SCENE.md` (modèle : `scenarios/swim/SCENE.md`). La scène est
   une fonction pure du temps : lire `engine/scenario.ts` (contrat `Scenario`) avant de coder.
2. **Clé et nom.** `src/domain/scene-pick.ts` : ajouter la clé à `SCENE_KEYS` et son nom français
   à `SCENE_NAMES` (le type `SceneKey`, le schéma zod `src/domain/schema.ts` et la liste
   déroulante de `FestivalForm.tsx` en découlent seuls). Si la scène doit être choisie par
   « Automatique », ajouter sa règle à `pickScene` : la première règle qui correspond gagne,
   l'ordre est le contrat (FR-028) ; test `tests/unit/scene-pick.test.ts`.
3. **Ciel.** `src/domain/golden-hour.ts` : une entrée de `SCENE_SKIES` (typé `Record<SceneKey, SceneSky>`,
   donc `npm run typecheck` échoue tant qu'elle manque). Couleurs uniquement depuis les jetons ;
   tests `tests/unit/scene-skies.test.ts` et `scene-sun-gap.test.ts`.
4. **Dossier de la scène** `src/features/scenes/scenarios/<scène>/`, sur le modèle des autres :
   `index.ts` exporte un objet `Scenario` (`key`, `background`, `backdrop`, `accents`, `build`,
   `ambianceSpots`, et `zoom` si besoin), `decor.ts` (décor fixe et accents, au plus
   `MAX_ACCENTS`), `layout.ts`, `acts*.ts` (un acte par taille de groupe), `reactions.ts`
   (clics, arrivées et départs), `pose.ts` et `state.ts` selon la scène. Aucun import React. Réutiliser `engine/kit.ts`,
   `marks.ts`, `hand-props.ts`, `scenery.ts` avant d'écrire un helper.
5. **Brancher dans le moteur.** `src/features/scenes/engine/scene-engine.ts` : importer la scène
   et l'ajouter à la table `SCENARIOS` (typée `Record<StageScene, Scenario>` : le compilateur
   signale l'oubli). C'est le seul module d'`engine/` qui importe `scenarios/`.
6. **Tenues.** Chaque objet doit se poser sur la scène : mains occupées (`busyHands`), moments
   (`ItemMoment` : `music`, `solo`, `lead`, `quiet`), via `engine/dress.ts`. Une section
   « Outfit items » dans `SCENE.md` ; modèle `tests/unit/scenes/swim-outfits.test.ts`.
7. **Tests.** `tests/unit/scenes/<scène>.test.ts` (acte par taille de groupe, mêmes entrées =
   mêmes poses, scènes étroites 170 px, tout dans les bornes) et `<scène>-outfits.test.ts`,
   avec un harnais `<scène>-harness.ts` si les tests en partagent un. Ajouter la scène à la
   liste `SCENES` de `tests/unit/scenes/pose-record.ts` ; puis, scène voulue, `npm run poses -- --write`
   et dire pourquoi dans le commit. Compléter `tests/e2e/screenshots.spec.ts` et les listes de
   scènes des specs e2e `f6-*`, `f7-pixels` si elles énumèrent les scènes.
8. **Docs, même commit.** `SCENE.md` complet (décor, parties mobiles, actes par taille de groupe, clic,
   objets de tenue, idées, « As built », journal) ; la ligne de la scène dans `specs/006-living-scenes/scenes.md`
   (« The scenes ») ; `specs/001-festival-calendar-ui/contracts/ui.md` si un exemple de nom de scène y change ; `book/src/specs/architecture/050-scene-overlay.md` ; tâche cochée
   dans `specs/<NNN>/tasks.md`.

## Ordre des matières (piège)

three.js départage les égalités de profondeur par l'identifiant de matière : le premier module
qui crée une matière la numérote. Importer le décor avant les accessoires comme `camp/index.ts`
quand un module en dépend (commentaire en tête de `camp/decor.ts`). Après tout import ajouté,
`npm run poses` doit rester égal pour les scènes existantes ; `material-order.json` ne change
que si l'ordre voulu change.

## Vérification

`npm run quick` à chaque commit, puis `npm run poses`, `npm run scenes`, `npm run bench` (aucune
perte de cadence, aucune résolution abaissée : ADR-0009), `npm run screenshots` desktop et
téléphone, ouvrir chaque capture de la scène (aussi en 2x), enfin `npm run e2e` complet une fois
avant la PR.
