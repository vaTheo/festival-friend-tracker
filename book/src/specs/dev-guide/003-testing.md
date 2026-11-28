# Tests et captures

Les obligations vivent dans `AGENTS.md` et `tests/AGENTS.md`. Le skill
`.agents/skills/e2e-test-execution/SKILL.md` est le raccourci opératoire Playwright,
pas une politique concurrente.

## Tests unitaires (Vitest)

```bash
npm run test                              # tests/unit/**/*.test.{ts,tsx}, jsdom
npx vitest run tests/unit/store.test.ts   # un fichier
```

- Domaine, schémas, store et calendrier sans navigateur ; le stockage est un `FakeStorage` injecté.
- Configuration : bloc `test` de `vite.config.ts`, setup `tests/unit/setup.ts`.

## Tests de bout en bout (Playwright)

```bash
npm run e2e          # desktop 1280×800 et phone 375×812, sans @screenshots ni @perf
```

- Une spec par story (`us1-scroll` à `us6-edit-delete`) plus `shell`, `cross-tab`, `a11y`, `polish`.
- Données et date figées par `seed()` (`tests/e2e/fixtures.ts`, aujourd'hui = 1 juin 2027).
  `seed(page, { clock: 'install' })` installe à la place une fausse horloge en pause, qui pilote
  aussi rAF et `performance.now` (`page.clock.runFor` / `fastForward`) pour les scènes animées.
- Scènes (feature 003) : helpers dans `tests/e2e/helpers.ts` (`scenesReady`, `sceneState`,
  `sceneStages`, `disableWebGL`, `loseContext` / `restoreContext`). L'état se lit sur
  `scene-overlay`, jamais sur le canvas. `isSceneEngineRequest` reconnaît le moteur sous les deux
  formes d'URL : serveur de dev (`/node_modules/.vite/deps/three*`, `/src/features/scenes/engine/`)
  et build servi par `E2E_PREVIEW=1` (`/assets/scene-engine-*.js`).
- Locale `fr-FR`, fuseau `Europe/Paris`, et `LANG=fr_FR.UTF-8` pour les champs date et heure.
- Playwright démarre le serveur de dev sur 5173, ou réutilise celui qui tourne déjà.
- `prefers-reduced-motion: reduce` par défaut (`use.reducedMotion` dans `playwright.config.ts`) :
  les runs sont déterministes et moins coûteux ; une spec qui mesure le mouvement le réactive
  avec `test.use({ reducedMotion: 'no-preference' })`.
- Chromium est lancé avec `--enable-unsafe-swiftshader` : sans GPU en headless, SwiftShader
  fournit le contexte WebGL2 des scènes (feature 003). Le Chromium actuel de Playwright le fait
  encore sans le flag ; il est gardé pour le jour où ce repli implicite disparaîtra, et
  `f3-webgl-smoke.spec.ts` le détectera alors.
- `three` est pré-bundlé par le serveur de dev (`optimizeDeps.include` dans `vite.config.ts`) :
  importé seulement à la demande, il ferait sinon recharger la page en plein test. Après une
  mise à jour de `three`, supprimer `node_modules/.vite` une fois avant de relancer les e2e.
- Rapport HTML : `npx playwright show-report`.

## Boucle de captures

```bash
npm run screenshots  # -> test-results/screenshots/<état>-desktop.png et -phone.png
```

Chaque état est capturé aux deux tailles : calendrier vide, rempli, défilé de 3 mois,
formulaire, erreurs, sélection de plage, fiche, après « Je viens », choix d'identité,
écran Personnes, confirmation de suppression, bannière d'erreur de stockage ; puis
(feature 002) formulaire de modification, choix de « Qui vient » (fiche et formulaire,
liste vide, liste longue), en-tête avec un nom long et, en desktop seulement, barre en
cours de déplacement ou d'étirement et les toasts « déplacé », « Dates impossibles » et
« Impossible d'annuler ». Le calendrier et la fiche sont aussi capturés en 1920×1080.
Pour tout changement d'UI, ouvrir chaque image concernée avant de déclarer le travail
terminé (constitution, principe IV).

## Performance

```bash
npm run perf         # vite build, puis scripts/check-bundle.mjs, puis @perf sur le build servi en 4173, un worker
```

`scripts/check-bundle.mjs` lit `dist/.vite/manifest.json` (`build.manifest: true`) et échoue si
`three` est atteint depuis l'entrée par des imports statiques, ou, dès qu'il existe, si le moteur
de scènes n'est pas chargé par un `import()` dynamique. Un argument optionnel désigne un autre
répertoire de build (`node scripts/check-bundle.mjs /tmp/dist`).

Vérifie SC-004 : avec 50 festivals et 10 personnes, défilement et ouverture d'une fiche
en moins d'une seconde. En desktop, mesure aussi le déplacement et l'étirement d'une
barre (pas le plus lent, et temps entre le relâchement et le toast affiché, mesuré dans
la page). Les mesures sont jointes au rapport Playwright et affichées dans la console.
« load to first bar » est mesuré 5 fois, chaque fois sur une page neuve, et la valeur retenue
est la médiane (un seul échantillon est trop bruité) ; chaque pas de défilement est aussi
journalisé. La référence de la feature 003 est notée dans
`specs/003-golden-hour-design/perf-baseline.md`.

Scénarios manuels : [001 quickstart.md](../../../../specs/001-festival-calendar-ui/quickstart.md), [002 quickstart.md](../../../../specs/002-fullpage-edit-participants/quickstart.md).
