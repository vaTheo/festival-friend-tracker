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
- Locale `fr-FR`, fuseau `Europe/Paris`, et `LANG=fr_FR.UTF-8` pour les champs date et heure.
- Playwright démarre le serveur de dev sur 5173, ou réutilise celui qui tourne déjà.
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
npm run perf         # vite build, puis @perf sur le build servi en 4173, un worker
```

Vérifie SC-004 : avec 50 festivals et 10 personnes, défilement et ouverture d'une fiche
en moins d'une seconde. En desktop, mesure aussi le déplacement et l'étirement d'une
barre (pas le plus lent, et temps entre le relâchement et le toast affiché, mesuré dans
la page). Les mesures sont jointes au rapport Playwright et affichées dans la console.

Scénarios manuels : [001 quickstart.md](../../../../specs/001-festival-calendar-ui/quickstart.md), [002 quickstart.md](../../../../specs/002-fullpage-edit-participants/quickstart.md).
