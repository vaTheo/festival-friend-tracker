# Scènes vivantes : règles de `src/features/scenes/`

Ce fichier complète `AGENTS.md` (racine) et `tests/AGENTS.md` pour tout ce qui touche
aux scènes WebGL du calendrier et de la fiche festival, aux objets de tenue dessinés sur
les personnages et à l'aperçu du sélecteur. Les procédures pas à pas sont dans
`.agents/skills/add-living-scene/SKILL.md` et `.agents/skills/add-outfit-item/SKILL.md`.

## Les trois dossiers

| Dossier | Rôle | Imports permis |
|---|---|---|
| `engine/` | Tout le WebGL : rendu, boucle d'images, personnages, tenues, lots de dessin, gouverneur. Avec `scenarios/`, le seul code qui importe `three`, derrière l'unique `import()` de `scene-engine.ts`. | `@/domain`, `scenarios/` seulement dans `scene-engine.ts` (la table des scènes) ; jamais React |
| `scenarios/<scène>/` | Une scène : décor, actes par taille de groupe, réactions au clic, `SCENE.md`. Sept scènes : `camp`, `dance-circle`, `games`, `living-festival`, `parade`, `spin-jam`, `swim`. | `engine/`, `@/domain`, `three` ; jamais React |
| `overlay/` | Côté React : `SceneOverlay.tsx` (calendrier), `use-stages.ts`, `NameBubbles.tsx`, `StageMarker.tsx`, `card-engine.ts` (moteur chaud de la fiche), `ambiance-store.ts`. | `engine/` et `scenarios/` en types ; en valeurs par `import()` dynamique seulement, sauf un module d'`engine/` qui n'atteint jamais `three` (règle 4) |

- `festival`, `people`, `calendar` et `shell` n'atteignent le moteur que par `overlay/`
  (règle 4 de `specs/020-codebase-tidy-up/contracts/layout.md`, gardée par
  `tests/unit/layout-rules.test.ts`). L'aperçu du sélecteur passe par `overlay/card-engine.ts`.
- Frontière paresseuse (règle 5, `scripts/check-bundle.mjs`) : `engine/scene-engine.ts` n'est
  atteint que par `import()` ; ni `three` ni un module de scène dans le graphe statique de
  l'entrée. Un module d'`engine/` qui n'atteint jamais `three` (comme `governor.ts`) peut
  être importé statiquement.
- Pas de React, pas de `localStorage` dans `engine/` ni `scenarios/`. Les couleurs viennent
  de `@/domain/golden-hour` (aucun littéral de couleur sous `src/features/`).

## Carte de `engine/`

- Cycle de vie : `scene-engine.ts` (entrée paresseuse, table `SCENARIOS`), `renderer.ts` (le
  seul contexte WebGL), `frame-loop.ts` (une seule cadence pour toutes les scènes),
  `governor.ts`, `context-claims.ts`, `still-picture.ts` et `beat-picture.ts` (images fixes).
- Une scène en marche : `living-stage.ts` (une scène vivante), `scenario.ts` (le contrat
  `Scenario`, `Character`, `Stage`), `kit.ts` (marche, adieux), `marks.ts`, `farewells.ts`,
  `ambiances.ts` + `ambiance-acts.ts` + `ambiance-layout.ts` (actes « avant » et « après »
  communs), `picking.ts` (clic sur un personnage).
- Dessin : `background.ts`, `bounds.ts`, `scenery.ts`, `props.ts`, `hand-props.ts`,
  `accent-*.ts`, `batching.ts`, `stage-batch.ts`, `static-merge.ts`, `shaders.ts`.
- Personnages et tenues : `characters.ts` (le corps), `character-instancing.ts`, `dress.ts`
  (passe de tenue après la pose), `outfits.ts` (la géométrie de chaque objet), `portrait.ts`
  (scène d'aperçu du sélecteur, jamais une scène de festival).
- Matières : `materials.ts` (toon partagées), `prop-materials.ts` (accessoires, en cache par couleur).

## Règles qui se cassent sans bruit

1. **Pose pure.** Toute pose est une fonction de `(temps, graine, distribution, changement,
   clics, ambiance, bornes)`. Le décor est repris à zéro par `rest()` avant chaque image :
   rien ne se garde d'une image à l'autre (`scenario.ts`). Pas de `Math.random()` ni d'horloge
   dans une pose : utiliser `Rng` de `@/domain/seed`.
2. **Ordre de création des matières.** three.js départage les égalités de profondeur par
   l'identifiant de matière. Déplacer un import ou découper un module peut changer l'image.
   Les imports « en premier » de `scenarios/camp/index.ts` et `camp/decor.ts` (décor et
   `scenery` chargent `characters.ts` avant les matières des accessoires) existent pour cela :
   ne pas les réordonner. Les ordres sont enregistrés dans
   `specs/020-codebase-tidy-up/baseline/material-order.json`.
3. **Jamais de résolution abaissée** (ADR-0009, ADR-0010, `specs/006-living-scenes/performance.md`).
   On dessine moins souvent, pas moins bien. Toute optimisation se mesure avant et après sur
   une vraie carte graphique (`npm run bench`) et se vérifie à l'œil en 2x.
4. **Peu de dessins.** Au plus `MAX_ACCENTS` (3) accents mobiles par scène ; une pièce de
   tenue = une géométrie partagée ; pas d'allocation par image (`new THREE.Vector3` dans une
   pose : sortir la valeur du module).
5. **Un seul exemplaire des états partagés** : `toonCache`, `flatCache`, `instanceMaterials`,
   `stageMaterial`, le moteur chaud, le magasin d'ambiance (règle 7 du contrat de disposition).
6. **Un fichier de plus de 400 lignes** doit figurer dans `specs/020-codebase-tidy-up/exceptions.md`.

## Gardes à passer

| Changement | Commande | Ce qu'elle prouve |
|---|---|---|
| tout fichier de `src/features/scenes/` | `npm run quick` | types, tests liés, specs e2e liées |
| scène, `engine/`, tenue | `npm run poses` | poses exactes (`tests/unit/scenes/pose-record.ts`) et ordre des matières (`material-order.ts`) égaux aux références de `specs/020-codebase-tidy-up/baseline/` |
| scène, rendu | `npm run scenes` | e2e `@scenes` : pixels des scènes, tenues, clics |
| dessin, boucle, lots | `npm run bench` | construction de production + `@bench` ; compter les appels de dessin avant et après |
| tout rendu visible | `npm run screenshots` | captures et tailles : boucle de vérification de `AGENTS.md` (racine) ; ouvrir chacune |
| écran touché | `node scripts/compare-captures.mjs check test-results/screenshots` | captures stables identiques (`specs/020-codebase-tidy-up/contracts/verification.md`) |

- `npm run poses -- --write` réécrit les références : seulement pour un changement visuel
  voulu, et la raison va dans le message du commit.
- Ne jamais stabiliser un test de scène avec un délai : attendre une condition observable ;
  les captures épinglent l'horloge de la page (`pinClock`, `tests/e2e/screenshots.spec.ts`).

## Documentation à tenir à jour

- **Toute modification d'une scène met à jour son `SCENE.md` dans le même commit**
  (décor, parties mobiles, actes, clic, objets de tenue, « As built », journal). Les règles
  communes vivent dans `specs/006-living-scenes/scenes.md`.
- Un objet de tenue ou une rangée du sélecteur touche aussi `specs/007-character-outfits/`
  (`contracts/ui.md`, `contracts/storage.md`, `data-model.md`) et
  `book/src/specs/architecture/050-scene-overlay.md`.
- Une scène ou un objet de tenue ajouté coche sa tâche dans `specs/<NNN>/tasks.md`.

## Tests

- Un fichier par scène sous `tests/unit/scenes/` (`<scène>.test.ts`, et `<scène>-outfits.test.ts` quand la scène a des tenues propres à tester ;
  harnais `<scène>-harness.ts` quand il en faut un) ; communs : `scene-harness.ts`,
  `outfit-checks.ts`, `tests/support/outfit-casts.ts`.
- Les tests de scène jouent la scène sur une `LivingStage` sans rendu : tailles de scène
  étroites comprises (170, 510, 1190 px), distributions de 1, 2, 5 et 8 personnes.
- Une régression échoue avant la correction (`tests/AGENTS.md` : 1 bug = 2 tests au moins).
