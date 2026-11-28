# Guide Agents - tests

Ce guide complète `AGENTS.md` racine pour tout ce qui vit sous `tests/`.
Lire ce contrat avant toute création ou modification de test.
Le [guide d'exécution](../book/src/specs/dev-guide/003-testing.md) porte les commandes
et la boucle de captures ; le skill `.agents/skills/e2e-test-execution/SKILL.md` fournit
les commandes opératoires Playwright.

## Objectif
- Prouver chaque story et chaque exigence de `specs/001-festival-calendar-ui/spec.md` par un test qui échoue sans le code.
- Garder une suite rapide et déterministe : logique pure en Vitest, parcours utilisateur en Playwright.

## Organisation des dossiers
- `tests/unit/` : Vitest + jsdom (`*.test.ts`, `*.test.tsx`). Domaine (`dates`, `schema`, `id`, `seed`, `contrast`, `bar-colors` : `BAR_PAIRS` contre la table de data-model, texte égal à `pickText`, paire `fnv1a(id) % 10`), gardes du style Golden Hour (`tokens` : `index.css` contre `CSS_TOKENS`, lu via `?raw` grâce à `test.css.include` dans `vite.config.ts` ; `no-color-literals` : aucune couleur en dur dans `src/features/` ni `src/App.tsx`), store (`store`, `people`, `attendance`, `festival-edit`), calendrier (`calendar-range`, `dots`, `festival-bar` : attributs `data-bar-*`, dégradé inline, couleur du nom, anneau sable des points, « +N » inchangé), scènes de la feature 003 (`stage-layout` : `coveredDays`, `weekIndex`, `stageSpans` — propriété au centre de la cellule, plus petit `top`, une scène par festival et par rangée, `segment` stable, seuils 72×56 inclus ; `scene-spec` : `isPsyStyle`, `sceneKind`, `sceneSpec` — règles de genre, déterminisme, nombres de personnages, couleurs de personnes, ciel dérivé du `SKY_*`, gags ; `measure` : passe de lecture DOM `measureGrid`, rangées visibles seulement, boîtes relatives au scroller, bas de barre le plus bas par rangée, aucune écriture DOM ; `build-scene` : graphe three d'un `SceneSpec` sans renderer — un groupe `character` par personnage, un `dj` sur dancefloor, couleur de personne seulement sur le personnage qui la porte, toute couleur de matériau est une constante de `golden-hour.ts` ou une couleur de personne, apparence déterministe, un objet nommé par prop ; sur dancefloor chaque groupe de prop contient des meshes et les cinq props sont présents, un seul `booth` contenant le `dj`, pas de `booth` sur circus/river, booth, foule et props dans la largeur de la scène de 72 px à une semaine large, props déterministes ; sur circus chaque groupe de prop contient des meshes et `bigTop`, `ring`, `festoon` apparaissent, chaque artiste tient un agrès nommé d'après son activité (les sept activités apparaissent), le `drummer` d'appoint existe pour chaque `drums` et ne porte aucune couleur de personne, artistes et props dans la largeur de 72 px à une semaine large à deux instants, props déterministes sur dancefloor et circus ; `governor` : niveaux 0/1/2, descente après 30 images d'affilée avec moyenne mobile > 12 ms, moyenne et compteur remis à zéro après chaque descente, jamais de remontée, correspondance `detailOf` — 3 personnages et 20 fps au niveau 1, mode immobile au niveau 2), rendu (`app`). `setup.ts` charge jest-dom ; `fake-storage.ts` remplace `localStorage`.
- `tests/e2e/` : Playwright, une spec par story (`us1-scroll` à `us6-edit-delete`) plus `shell`, `cross-tab`, `a11y`, `polish`, `screenshots` (`@screenshots`) et `perf` (`@perf`). Feature 003 : specs `f3-*` (`f3-webgl-smoke` vérifie qu'un contexte WebGL2 existe en headless, desktop seulement ; `f3-offline` vérifie que Shrikhand et Bricolage Grotesque sont déclarés et chargés depuis le bundle et que toute requête, de `goto` jusqu'à `scenesReady` (chunk du moteur compris sur desktop, garde à l'appui), reste sur l'origine ; `f3-robust` (Story 4) : desktop sous mouvement réduit — scènes `still` et mandala immobile, sans WebGL `unsupported` et prêt sans canvas ni toast ni alerte (carte et ajout fonctionnent, pas de nouvel essai), perte puis restauration du contexte sans rechargement (mêmes marqueurs), semaine vide `paused`, overlay `aria-hidden` sans élément focalisable et `ariaSnapshot()` du calendrier inchangé sans l'overlay, moteur demandé après la première barre visible, impression masquant overlay et mandala, thème sombre gardant `--background` = `SAND` ; bloc `reducedMotion: 'no-preference'` — onglet caché `paused` puis `running` avec les mêmes scènes, semaine vide `paused` puis `running`, et gouverneur (images lentes → `data-scene-detail` 1 avec au plus 3 personnages, puis 2 et `still`) ; phone — mandala immobile, `off` sans WebGL, carte et ajout fonctionnent, pas de défilement horizontal ; `f3-identity` vérifie l'identité Golden Hour : en-tête crépuscule opaque, titre Shrikhand, `header-mandala` décoratif masqué sous 700 px, pastille du jour `data-today` soleil, couleurs `data-bar-*` et texte des barres, anneau sable des points, teinte des week-ends libres et libellés samedi/dimanche terracotta foncé, en-tête des jours et popover « +N » opaques, focus clavier magenta, libellés du contrat inchangés et pas de défilement horizontal à 375 px ; desktop, phone et un bloc 1920×1080 desktop seulement ; `f3-scenes` vérifie l'overlay et les marqueurs `scene-stage` contre une couverture recalculée depuis la grille rendue (barre du haut au centre de chaque cellule, zones ≥ 72×56), genres, Hellfest sur deux rangées (segments 0 et 1), cellules transparentes sous les scènes et rechargement identique, en blocs 1280×800, 1920×1080, `deviceScaleFactor: 2` et 800×450 (zoom ≈ 160 %) ; le bloc 640×400 est sous `SCENES_QUERY` donc vérifie seulement scènes `off` et prêtes ; phone : `off`, pas de canvas ni de requête du moteur ; `f3-scenes-input` vérifie que clic, sélection de plage, déplacement, étirement, « +N » et suppression marchent avec les scènes (desktop, après `scenesReady`) et avec `data-scene-state="off"` sur phone, le pointeur touchant toujours le calendrier et jamais l'overlay ; bloc « scenes follow edits » de `f3-scenes` (desktop) : un festival déplacé garde son `data-scene-kind` et sa scène suit les nouveaux jours, aucune scène pendant le geste, étirement idem, camping « oui » → `river` ; `cross-tab` : une modification du camping dans l'onglet A passe la scène de ce festival à `river` dans l'onglet B).
- `tests/e2e/fixtures.ts` : jeu de données unique (`people`, `festivals`, `SEED_NOW` = 1 juin 2027) et `seed()` qui écrit `localStorage` et fige l'horloge. `seed(page, { clock: 'install' })` installe une fausse horloge en pause (rAF et `performance.now` compris) pour piloter les scènes avec `page.clock.runFor` / `fastForward` ; défaut `'fixed'` (`setFixedTime`). Festival `hadra` seul dans sa semaine (12-18 juillet).
- `tests/e2e/helpers.ts` : sélecteurs et actions partagés (`scroller`, `dayCell`, `bars`, `storedData`, `storedFestival`, `scrollToWeek`, et pour les gestes souris `center`, `onBar`, `barEdge`, `sameSpotIn`, `drag`) et, pour les scènes (feature 003), `scenesReady`, `sceneState`, `sceneStages`, `disableWebGL`, `loseContext` / `restoreContext`, `isSceneEngineRequest`, `trackSceneEngineRequests`. Les réutiliser plutôt que dupliquer. L'état des scènes se lit sur `scene-overlay`, jamais sur le canvas.

## Règles
- Rouge avant vert : écrire le test, le voir échouer pour la bonne raison, puis implémenter.
- `1 bug = 2 nouveaux tests minimum` : un test de non-régression qui reproduit le bug, un test de robustesse (cas limite, volume, phone 375 px, deux onglets).
- Chaque nouveau `test(...)` est précédé d'un bloc d'intention de 3 lignes :
  ```ts
  // Given un festival sans participant
  // When Théo clique sur « Je viens »
  // Then un point bleu apparaît sous le nom
  ```
- Sélectionner par rôle et libellé français (`getByRole('button', { name: 'Je viens' })`), sinon par `data-testid` du contrat `contracts/ui.md`. Jamais par classe CSS de FullCalendar quand un rôle ou un test id existe.
- Pas d'id en dur quand une clé de fixture existe : utiliser `people.theo.id`, `festivals.<clé>.id` depuis `tests/e2e/fixtures.ts`.
- Pas d'assertion de cardinalité globale fragile (« 6 barres ») sauf si le test construit lui-même ce jeu de données.
- Navigateur en `prefers-reduced-motion: reduce` par défaut (`playwright.config.ts`, feature 003 R12) : une spec qui vérifie une animation ou un mouvement le réactive avec `test.use({ reducedMotion: 'no-preference' })`, jamais en changeant la config globale. Dans ce mode les transitions CSS sont à `0s` (une durée non nulle ne finit jamais sous l'horloge figée) ; ne pas compenser un style intermédiaire par une attente.
- Chromium tourne avec `--enable-unsafe-swiftshader` (WebGL2 sans GPU en headless) ; ne pas retirer ce flag, les scènes 3D en dépendent.
- `page.clock` (installé par `seed()`, même en `'fixed'`) remplace `performance` par un faux sans Resource Timing : pour ordonner des requêtes, horodater côté Node (`Date.now()` du test, comme `trackSceneEngineRequests().startedAt`, et `page.exposeFunction` pour un évènement de la page).
- Tester le gouverneur en comptant des images, pas du temps : installer l'horloge en cours de test (`page.clock.install` puis `pauseAt`), envelopper `performance.now` pour qu'il saute à chaque appel, puis `page.clock.runFor` ; voir le test « slow frames » de `f3-robust`.
- Pas de `waitForTimeout`, pas de timeout gonflé, pas de relance jusqu'au vert : attendre une condition observable (`expect(...).toBeVisible()`, `toHaveCount`, `expect.poll`).
- Dates : toujours via `seed()` et `SEED_NOW` ; aucun test ne dépend de la date réelle.
- Le stockage s'injecte (`createAppStore(new FakeStorage())`) ; ne pas mocker `window.localStorage` à la main dans un test unitaire.

## Exception admise
- `tests/e2e/screenshots.spec.ts` attend 400 ms avant chaque capture pour laisser finir les animations de Sheet et Dialog. Conditions : uniquement dans `shoot()`, uniquement pour une image (aucune assertion n'en dépend), hors de `npm run e2e`.

## Captures (`screenshots.spec.ts`)
- `shoot()` attend aussi `document.fonts.ready` et `scenesReady(page)` (ignoré tant qu'aucun `scene-overlay` n'existe), puis, sur le projet `desktop`, passe en 1920×1080, attend de nouveau, enregistre `<état>-desktop-1920.png` et revient à la taille d'avant.
- Une capture prise bouton de souris enfoncé (sélection de plage 06, déplacement 19, étirement 20) passe `{ large: false }` : redimensionner pendant un geste éloigne les barres du pointeur et fausse la suite. Ces tests tournent une seconde fois en 1920×1080 (`… at 1920×1080`) pour produire leurs images `-desktop-1920`.
- Scènes 003 : `24-scenes-june`, `25-scenes-crossing-week`, `26-scene-dancefloor`, `26b-scene-circus` (Rock en Seine, semaine du 23 août 2027, fixture tirée circus en T038), `26c-scene-river` (Hellfest, semaine du 14 juin 2027) ; sur phone ces états n'ont pas de scène.
- Un test ne prend pas plus de trois captures avec leurs copies 1920 : au-delà, le découper (voir `14` et `14b`) plutôt que d'allonger son délai.

## Commandes utiles
```bash
npm run test                                  # tous les tests unitaires
npx vitest run tests/unit/store.test.ts       # un fichier
npm run e2e                                   # Playwright desktop + phone
npx playwright test tests/e2e/us4-attendance.spec.ts --project=desktop
npm run screenshots                           # captures -> test-results/screenshots/
```

## Ressources
- `book/src/specs/dev-guide/003-testing.md` : exécution, boucle de captures, rapport HTML.
- `playwright.config.ts` : projets `desktop` (1280×800) et `phone` (375×812), locale `fr-FR`, fuseau `Europe/Paris`.
- `vite.config.ts` (bloc `test`) : environnement jsdom, `tests/unit/setup.ts`.
- `specs/001-festival-calendar-ui/quickstart.md` : scénarios manuels par story.
