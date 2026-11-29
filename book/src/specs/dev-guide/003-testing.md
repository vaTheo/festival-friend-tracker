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

## Tests SQL (`npm run test:sql`, feature 004)

```bash
npm run test:sql                                               # tests/sql/**/*.test.ts, Postgres 17 jetable
npx vitest run --config vitest.sql.config.ts tests/sql/access.test.ts   # un fichier
```

- Prérequis : Docker démarré et l'image `postgres:17` accessible (tirée au premier run). Le port
  54329 doit être libre ; sinon le run s'arrête et l'explique.
- La configuration globale (`tests/sql/global-setup.ts`) lance le conteneur `fft-sql-test` (`postgres:17`, `127.0.0.1:54329`), puis l'arrête en fin de run, même si la création des rôles échoue. Elle ne touche jamais le port 5432 ni un autre conteneur. Docker est requis.
- Chaque fichier crée sa propre base avec `freshDatabase()` (`tests/sql/db.ts`), qui exécute `bootstrap.sql` puis chaque fichier de `supabase/migrations/` dans l'ordre des noms. Une migration en échec ferme la connexion et supprime la base avant de relancer l'erreur.
- `bootstrap.sql` reproduit le schéma `extensions` de Supabase et ses droits par défaut à `anon` / `authenticated` sur les tables et fonctions de `public`. Un `revoke` oublié dans la migration fait donc échouer `access.test.ts`.
- Pour appeler une fonction comme PostgREST : `asAnon(client, ip | headers, fn)` (`set role anon` et `request.headers` en JSON, noms en minuscules), ou les raccourcis de `tests/sql/fft.ts` (`setCode`, `check`, `pull`, `push`, `join`, fabriques de `Change`).
- `db.connect()` ouvre une seconde connexion, utile pour la concurrence (une transaction `fft_push` ouverte pendant un `fft_pull`).
- L'expiration d'un verrou se teste en reculant `locked_until` ou `last_failure_at` en superutilisateur, jamais par une attente. Le run complet dure environ 20 s, dont environ 70 ms de bcrypt par code vérifié.

## Faux serveur et scénarios partagés (feature 004)

- `tests/support/fake-supabase.ts` : `FakeSupabase` en mémoire, avec les mêmes règles que la migration et les constantes `LIMITS` (miroir de `public.fft_limits()`). On injecte l'horloge par `new FakeSupabase({ now })`. `handle(fn, body, ip?)` renvoie la réponse jsonb et lève `FakeRaise` là où le SQL lève une erreur. Interrupteurs : `offline`, `paused`, `lockFor(s)`, `changeCode(code)`, `issueToken()`, `ageFailures(ip, heures)` / `failureClients()` (purge des échecs de plus de 24 h, scénario partagé) et le journal `calls`. Le curseur est un compteur croissant à 12 chiffres.
- `tests/support/sync-scenarios.ts` : la table `SCENARIOS` et `runScenario(server, scenario)`. Elle tourne contre le SQL (`tests/sql/scenarios.test.ts`) et contre le faux (`tests/unit/sync-fake-scenarios.test.ts`). Toute règle ajoutée d'un côté s'ajoute aussi à un scénario, pour que les deux suites la prouvent.
- `tests/support/fake-transport.ts` : `fakeTransport(fake)`, un `Transport` au-dessus de `FakeSupabase` pour les tests du moteur. Corps et réponses passent par un aller-retour JSON comme sur le réseau ; `fake.offline` et `FakeRaise` (HTTP 400) donnent `offline`. Journal `calls` par appareil (`callsOf(t, 'fft_push')`) avec la réponse reçue, et `gate` : tant qu'il vaut une promesse, chaque appel l'attend (cycle en cours, déclencheurs pendant un cycle).
- `tests/support/fake-browser.ts` : `FakeTarget` (événements `visibilitychange`, `focus`, `online` et visibilité), `fakeLocks(available)` (`navigator.locks` avec `ifAvailable`), `RecordingStorage` (clés écrites) et `device(fake, options)`, qui assemble stockage, store avec synchro, moteur et faux transport pour un appareil ; plusieurs appareils peuvent partager un faux serveur. Les tests du moteur utilisent les faux minuteurs de Vitest (`vi.useFakeTimers`, `advanceTimersByTimeAsync`).
- `tests/support/big-data.ts` : `bigData()` (50 festivals, 10 personnes), sans import Playwright, pour que les tests unitaires (chrono SC-009 de `sync-merge`) le partagent avec `perf`, `perf-scenes` et la capture 32 ; `tests/e2e/fixtures.ts` le réexporte.

## Synchro dans Playwright (feature 004)

Une spec e2e n'appelle jamais un vrai projet Supabase : `tests/e2e/supabase-mock.ts` branche le
navigateur sur un `FakeSupabase` du processus de test.

- `enableSync(page | context)` : script d'init qui pose `window.__FFT_SYNC_CONFIG__ = { url:
  'https://fft-e2e.supabase.test', key: 'sb_publishable_e2e' }` avant le chargement ; seul le
  serveur de dev le lit (R13). Une spec sans `enableSync` teste donc un build local seul.
- `mockSupabase(target, fake)` : répond à `https://fft-e2e.supabase.test/rest/v1/rpc/*` par
  `fake.handle` (HTTP 400 là où le SQL lève une erreur, requête coupée en
  `internetdisconnected` tant que `fake.offline`, HTTP 540 tant que `fake.paused` : projet en
  pause du plan gratuit ; le transport factice des tests unitaires répond `offline` dans les deux
  cas), et fait échouer le test (`expect.soft`) à toute
  requête vers un autre hôte que l'origine de l'app. Playwright répond lui-même aux pré-requêtes
  CORS.
- `fillFake(fake, data)` remplit le faux comme l'aurait fait un autre appareil, puis vide son
  journal `calls` ; `withUuids(data)` donne des UUID aux ids des fixtures (le serveur les exige).
  `rpcCalls(fake, 'fft_pull')` liste les appels reçus pour une fonction. `GROUP_CODE` est le code
  posé par `fake.changeCode`.
- `newDevice(browser, testInfo)` : un second appareil, contexte neuf avec viewport, locale, fuseau,
  mouvement réduit et tactile du projet.
- `seed(page, { sync })` écrit `fft:sync` (valeurs par défaut `defaultSync` de `fixtures.ts`
  complétées par `sync`) ; sans `sync`, la clé reste absente.
- Pour des temps de verrou stables, `new FakeSupabase({ now: () => SEED_NOW.getTime() })`. Pour
  plusieurs appareils qui avancent leur horloge, placer celle du faux après celle des pages
  (`SEED_NOW.getTime() + 3_600_000`) : sinon le plafond de 5 min ramène les horodatages et
  « la dernière sauvegarde gagne » ne se joue plus.
- `openJoined(page, fake, options)` : appareil déjà rejoint (`seed` avec `clock: 'install'`, jeton
  neuf du faux dans `fft:sync`, synchro activée et simulée, WebGL coupé dans tout le contexte par
  `disableWebGL(page.context())`), attend l'indicateur. Sans cette coupure, l'horloge en pause retient
  le démarrage des scènes (au premier moment libre) jusqu'au premier `runFor` / `fastForward` de la
  spec ; leur démarrage sous SwiftShader bloque alors l'onglet plusieurs secondes, pile pendant
  l'attente de l'indicateur (échecs intermittents de `f4-offline` sous charge). Horloge en pause :
  un cycle ne part que sur `page.clock.runFor` (anti-rebond de 2 s, minuterie de 30 s) ou un
  évènement de page. Deux sauvegardes du même élément dans la même milliseconde ont le même
  horodatage : avancer l'horloge entre les deux (`runFor(1_000)`). Sonner monte ses toasts sur une
  minuterie : `runFor(100)` après le geste qui en ouvre un. `page.clock` vaut pour tout le contexte,
  donc pour les deux onglets d'un même appareil.
- `syncByFocus(page, fake)` : un cycle par un évènement `focus`, attendu jusqu'à ce que le faux ait
  reçu son `fft_pull` (le push du cycle est déjà passé). `fakeRows(fake)` : tout ce que tient le
  faux, pierres tombales comprises, lu comme un nouvel appareil (non journalisé).
- Un second onglet d'un appareil : `page.context().newPage()` puis `enableSync` et `mockSupabase`
  sur cet onglet (ils sont par page) ; ne pas rappeler `seed`, qui viderait le `localStorage` partagé.
  Pour prouver qu'aucune écriture n'a eu lieu, une clé témoin écrite après coup sert de barrière :
  les évènements `storage` arrivent dans l'ordre.
- Specs : `f4-code-screen` (écran du code, messages, rejoindre, rechargement sans code, ordre
  clavier, ni carte qui bouge ni focus perdu après un refus, œil centré dans le champ au survol et au focus (44×44), 375 px, rejoindre 50 festivals en moins de 5 s mesurés côté Node après Entrée dans le
  champ), `f4-local-only` (document version 1, aucun écran du code ni `fft:sync` ni requête
  hors origine sans configuration, même avec un `fft:sync` périmé), `f4-sync` (US2 : deux
  appareils, ajout / modification / déplacement / suppression, personnes, « Je viens » et « Qui
  vient », dernière sauvegarde gagnante, festivals différents gardés, identité supprimée ailleurs,
  carte ouverte d'un festival supprimé, « Impossible d'annuler », deux onglets) et `f4-offline`
  (US3 : trois modifications hors ligne comptées puis envoyées, chaque story 001–003 hors ligne,
  deux appareils hors ligne, suppression gagnante, cycle inchangé sans évènement `storage`, projet en
  pause, lecture seule, mouvement réduit) et `f4-code-changed` (US4 : code changé pendant une
  absence hors ligne, avis sur l'écran du code sans calendrier, document et file gardés, ancien
  code refusé, nouveau code : sauvegarde `fft:data:backup-*` puis envoi des deux modifications ;
  avis et file gardés après un rechargement).

## Tests de bout en bout (Playwright)

```bash
npm run e2e          # desktop 1280×800 et phone 375×812, sans @screenshots, @perf ni @bench
```

- Une spec par story (`us1-scroll` à `us6-edit-delete`) plus `shell`, `cross-tab`, `a11y`, `polish`.
- Données et date figées par `seed()` (`tests/e2e/fixtures.ts`, aujourd'hui = 1 juin 2027).
  `seed(page, { clock: 'install' })` installe à la place une fausse horloge en pause, qui pilote
  aussi rAF et `performance.now` (`page.clock.runFor` / `fastForward`) pour les scènes animées.
- Scènes (feature 003) : helpers dans `tests/e2e/helpers.ts` (`scenesReady`, `sceneState`,
  `sceneStages`, `driveUntil`, `disableWebGL`, `loseContext` / `restoreContext`, et depuis T090
  `hoverStage`, `hoverUntilActive`, `calmScenes`, `stageActive`). L'état se lit sur
  `scene-overlay`, jamais sur le canvas. Seule exception : `cellsShowingPixels` de `f3-robust`
  compare des captures de l'intérieur des cellules d'une semaine sans festival (une scène restée sur
  le canvas ne se voit pas dans les marqueurs, régression T078). `disableWebGL(page)` (ou `disableWebGL(context)` pour tous ses onglets) s'appelle avant `page.goto` (script
  d'init qui fait renvoyer `null` à `getContext('webgl'|'webgl2')`) ; `loseContext(page)` perd le
  contexte du `scene-canvas` par `WEBGL_lose_context` et garde l'extension pour `restoreContext`.
  Toute capture attend des scènes prêtes : `shoot()` appelle `scenesReady(page)`, `shootDriven()`
  (horloge installée en pause, où une attente seule ne verrait jamais d'image) avance par
  `driveUntil` jusqu'à `data-scenes-ready="true"` ; une capture écrite à la main fait de même. `isSceneEngineRequest` reconnaît le moteur sous les deux
  formes d'URL : serveur de dev (`/node_modules/.vite/deps/three*`, `/src/features/scenes/engine/`)
  et build servi par `E2E_PREVIEW=1` (`/assets/scene-engine-*.js`).
- Survol pour animer (T090, desktop, mouvement autorisé) : une scène du calendrier n'anime que
  sous la souris ou le stylet, après une intro de ~2,5 s où toutes jouent ; un festival ajouté
  (~3 s), le saut d'un participant (~2 s) et la scène de la carte animent sans survol. Un test qui
  attend `data-scene-state="running"` survole donc d'abord une scène sur horloge installée
  (`hoverStage`, ou `hoverUntilActive`, qui re-vise à chaque pas parce qu'une restauration tardive
  du défilement peut décaler les rangées sous un pointeur immobile) ; `calmScenes` (appui sur
  l'en-tête des jours) termine l'intro tout de suite et garde les images du démarrage bon marché.
  Chaque marqueur porte `data-stage-active="true"` quand sa scène bouge (`stageActive`).
  `f3-hover` couvre l'intro puis le calme, la seule scène survolée qui anime puis revient à son
  image immobile, le festival ajouté joué sans survol, et les clics et glisser sous survol.
  Lancer une seule capture par `npx playwright test … --grep` vide `test-results/` : passer
  `--output` vers un autre dossier pour garder la série complète.
- `f3-robust` (Story 4) couvre mode immobile, absence de WebGL, perte de contexte, pause (onglet
  caché, semaine vide), accessibilité de l'overlay, ordre de chargement du moteur, impression et
  gouverneur. Même en `clock: 'fixed'`, le faux `performance` de `page.clock` n'a pas de Resource
  Timing : l'ordre des requêtes s'horodate côté Node. Le gouverneur se teste en comptant des images :
  horloge installée en cours de test, `performance.now` qui saute à chaque appel, `page.clock.runFor`.
- `f3-motion` (Story 3) vérifie les micro-animations en `reducedMotion: 'no-preference'` : les
  animations CSS ne suivent pas `page.clock`, on lit `getAnimations({ subtree: true })` et la fin de
  chacune par `effect.getComputedTiming().endTime` (≤ 1000 ms), lue dans un `waitForFunction` dès la
  première image où l'animation existe, puis on attend leurs `finished` ; l'appui `:active` (`scale` 0,97) se mesure à la largeur de la boîte ; l'état final
  des barres est comparé à un onglet en mouvement réduit. Le saut du personnage (desktop) part de
  `hellfestOnlyData`, ouvre la carte au clavier (`focus` + `Enter` : un clic survolerait la scène,
  qui s'animerait sans le saut) et vérifie la fin par `fastForward(1100)` + `runFor(100)`.
- `f3-gags-card` (Story 5) vérifie les gags et la scène de la carte. Gag : horloge installée,
  mouvement autorisé, on lit `data-gag-at` puis on saute à `gagAt × 1000 − performance.now()` de la
  page (les gags suivent le temps rAF absolu modulo 600 s) avant `runFor(500)`, sur `hellfestOnlyData`
  (Hellfest seul, visible au chargement : ni défilement ni autre scène à construire, T093) ; jamais
  `runFor(600_000)` pendant que les scènes tournent. Un second test (séparé depuis T090 : deux
  passages survolés avec deux gags et un rechargement dépassaient 30 s sous six workers) ouvre la
  page sur une horloge avancée de 60 s avant `page.goto` (les premiers gags tombent entre 20 et
  60 s) : la page a donc déjà dépassé `gagAt`, et le test saute au même gag une boucle de 600 s plus
  loin (`at + ceil((now − at) / 600 000) × 600 000 − now`). L'identité de `data-gag-at` après
  `page.reload()` est vérifiée par `f3-scenes` « reload gives identical stages ». La fin du gag se vérifie par
  `fastForward(2900)` puis `runFor(100)` : faire tourner chaque image des 3 s coûtait ~6 s de
  SwiftShader par passage et dépassait le délai de 30 s sous six workers. Sous mouvement réduit, aucun `data-gag` après `runFor(600_000)` (mode immobile, pas de
  boucle). Carte : un `MutationObserver` posé avant le clic note la première valeur de
  `data-scenes-ready` du `card-stage` et si le titre et « Qui vient » étaient déjà là quand elle
  passe à `true` ; phone et sans WebGL : dégradé seul, prêt tout de suite, sans canvas.
- Gestes souris partagés (`center`, `onBar`, `barEdge`, `sameSpotIn`, `drag`) dans `helpers.ts`,
  utilisés par `f2-edit-drag` et `f3-scenes-input`. `drag` fait 10 mouvements par défaut ; le test de
  glisser sous survol de `f3-hover` en passe 3 (chaque mouvement est un aller-retour d'entrée, ~1 s
  de plus pour 10 sous six workers).
- Durée d'un test de scènes desktop (T093) : viser moins de ~15 s sous six workers en coupant le
  travail (données réduites `hellfestOnlyData`, pas de défilement inutile, `calmScenes` tôt, saut
  d'horloge puis `runFor(100)`, carte ouverte au clavier, moins de mouvements de souris), jamais en
  relevant un délai. Mesure avant/après : les tests visés lancés deux fois chacun sur six workers
  (`--workers 6 --repeat-each 2 -g '<titres>'`), serveur déjà chaud, même charge machine.
- Pendant la feature 003, une spec `f3-*` ou un test unitaire écrit avant son implémentation peut
  rester rouge jusqu'à la tâche qui l'implémente (« Green rule » de
  `specs/003-golden-hour-design/tasks.md`) ; tout le reste doit être vert.
- Locale `fr-FR`, fuseau `Europe/Paris`, et `LANG=fr_FR.UTF-8` pour les champs date et heure.
- Playwright démarre le serveur de dev sur 5173, ou réutilise celui qui tourne déjà. Avant un
  run, vérifier que 5173 et 4173 sont libres (`ss -ltnp | grep -E ':5173|:4173'`) : un serveur
  d'une autre session servirait le run à sa place. Dans un second worktree, lancer toujours avec
  `FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183` (e2e, captures, perf) : le serveur 5173 d'un autre
  checkout servirait sinon son propre code, sans erreur visible. Un autre serveur Vite de ce projet bloque aussi
  le démarrage d'un second (« Found another Vite dev process ») ; dans ce cas, lancer Playwright avec
  une config temporaire sur un autre port et `--bypass-lock` plutôt que d'arrêter le serveur d'autrui.
- `prefers-reduced-motion: reduce` par défaut (`use.reducedMotion` dans `playwright.config.ts`) :
  les runs sont déterministes et moins coûteux ; une spec qui mesure le mouvement le réactive
  avec `test.use({ reducedMotion: 'no-preference' })`.
  Sous reduced motion, `src/index.css` coupe les animations à `0.01ms` et les transitions à `0s` :
  avec l'horloge figée de `seed()`, une transition non nulle sur `*` ne se termine jamais et laisse
  des styles intermédiaires (lignes du calendrier à une hauteur périmée). Ne pas remettre de durée
  de transition non nulle dans ce bloc.
- Chromium est lancé avec `--enable-unsafe-swiftshader` : sans GPU en headless, SwiftShader
  fournit le contexte WebGL2 des scènes (feature 003). Le Chromium actuel de Playwright le fait
  encore sans le flag ; il est gardé pour le jour où ce repli implicite disparaîtra, et
  `f3-webgl-smoke.spec.ts` le détectera alors.
- `three` est pré-bundlé par le serveur de dev (`optimizeDeps: { include: ['three'] }` dans
  `vite.config.ts`) : importé seulement à la demande, il ferait sinon recharger la page en plein
  test (« new dependencies optimized »). Après tout changement de dépendances (`npm install` qui
  modifie `package-lock.json`, mise à jour de `three`), arrêter le serveur de dev, supprimer
  `node_modules/.vite` une fois, puis relancer les e2e.
- Rapport HTML : `npx playwright show-report`.

## Boucle de captures

```bash
npm run screenshots  # -> test-results/screenshots/<état>-desktop.png, -desktop-1920.png et -phone.png
```

Chaque état est capturé en 1280×800 et 375×812, et chaque état desktop aussi en 1920×1080
(feature 003) : `shoot()` attend les polices (`document.fonts.ready`) et les scènes
(`scenesReady`, dès que `scene-overlay` existe), capture, passe en 1920×1080, capture
`<état>-desktop-1920.png`, puis revient à la taille d'avant. Les états pris bouton de souris
enfoncé (06, 19, 20) ne sont pas redimensionnés en plein geste : ces tests ont une seconde passe
« at 1920×1080 ». États : calendrier vide, rempli, défilé de 3 mois,
formulaire, erreurs, sélection de plage, fiche, après « Je viens », choix d'identité,
écran Personnes, confirmation de suppression, bannière d'erreur de stockage ; puis
(feature 002) formulaire de modification, choix de « Qui vient » (fiche et formulaire,
liste vide, liste longue), en-tête avec un nom long et, en desktop seulement, barre en
cours de déplacement ou d'étirement et les toasts « déplacé », « Dates impossibles » et
« Impossible d'annuler ». Le bloc 22 (calendrier et fiche ouverts directement en 1920×1080)
reste en plus. Feature 003 : scènes de juin (24), semaine à cheval (25), dancefloor (26) et
cirque (26b, Rock en Seine, semaine du 23 août 2027) et rivière (26c, Hellfest, semaine du
14 juin 2027), calendrier sans WebGL (27, toutes tailles, sans message) et le jeu de 50 festivals
avec scènes animées (32, desktop, `bigData()` de `tests/support/big-data.ts` via `fixtures.ts`, horloge installée, intro terminée
par `calmScenes` puis une scène survolée, T090) et une scène à mi-retour vers son image immobile
après la sortie du pointeur (34-stage-easing, desktop) ; aucune scène sur phone.
Story 3 (feature 003) : micro-animations figées à mi-course — lever de soleil (28) et pulsation
d'un point (29) en 1280, 1920 et phone, toast « déplacé » avec l'icône « Annuler » (30, desktop :
le toast vient d'un glisser). Les animations CSS ignorent `page.clock` : `freezeAnimations` les
met en pause à un instant fixe par l'API Web Animations, avant chaque capture. 28 et 29 tournent
horloge installée en pause (`seed({ clock: 'install' })`) et sont capturés par `shootDriven`,
qui fait avancer les images par `driveUntil` au lieu d'attendre un `requestAnimationFrame`.
Feature 004 : écran du code vide avec le focus (40), code affiché par l'œil (41), « Code incorrect »
(42), hors ligne (43), verrou de 15 min (44) et avis « Le code du groupe a changé » (45), par
`enableSync` + `mockSupabase` ; calendrier d'un appareil rejoint avec l'indicateur synchronisé (46)
et « Hors ligne · 3 modifications en attente » (47) ; le même état à 768×1024 (47b, desktop
seulement, `{ large: false }`) où l'en-tête passe sur deux rangées sans recouvrir le calendrier.
À ouvrir à chaque passe : 40 à 47 dans les trois tailles et 47b.
Story 5 (feature 003) : scène de la carte (31, toutes tailles ; desktop : le plafond carte du genre, 16 danseurs, 8 artistes ou 9 campeurs, sous la
pastille des dates, phone : dégradé seul), aussi par `shootDriven` sur horloge installée : le
gouverneur lit alors le temps de la page, et six workers chargés ne peuvent plus réduire la scène à
3 personnages avant la capture. `shoot()` attend aussi `data-scenes-ready="true"` sur un
`card-stage` ouvert (07, 13, 14, 21, 22b).
Loader de page (T082) : sur desktop avec mouvement autorisé, `page-loader` couvre la page jusqu'aux
scènes prêtes ; `settled` (donc `shoot()`) et `shootDriven()` attendent qu'il ait disparu. Seule
exception, `33-page-loader` (desktop, horloge installée en pause, animations figées à 1,1 s)
n'attend pas `scenesReady`, sinon le loader serait déjà parti.
`shoot()` attend deux images avant la copie 1920 : la même série de scènes garde
`data-scenes-ready` vrai, et une scène animée serait sinon capturée étirée.
Pour tout changement d'UI, ouvrir chaque image concernée avant de déclarer le travail
terminé (constitution, principe IV).

En local, `playwright.config.ts` limite les e2e à 6 workers : chaque worker lance Chromium avec
WebGL SwiftShader, et au-delà le CPU sature et les tests de glisser 001/002 dépassent leur délai.
On baisse le parallélisme plutôt que d'augmenter les délais.

## Performance

```bash
npm run perf         # vite build, puis scripts/check-bundle.mjs, puis @perf sur le build servi en 4173, un worker
```

`scripts/check-bundle.mjs` échoue d'abord si un fichier de `dist/` contient une clé secrète
Supabase (`sb_secret_`, le texte `service_role`, ou un JWT de rôle `service_role`) ; la CI le lance
après chaque build publié. Il lit ensuite `dist/.vite/manifest.json` (`build.manifest: true`) et échoue si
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

Depuis T061 (feature 003, SC-011) :

- tout `perf.spec.ts` tourne avec `reducedMotion: 'no-preference'` (scènes animées, le pire cas)
  et `trace: 'off'` : la trace photographie le DOM à chaque action, ce qui ajoutait ~150 ms par
  chargement et grandissait avec le nombre de nœuds ;
- « load to first bar » est horodaté par la page elle-même (boucle rAF qui teste la visibilité de
  la barre, puis `page.exposeFunction` pour lire l'heure côté Node, `page.clock` faussant celle de
  la page) : les relances de `expect` (100 / 250 / 500 ms) arrondissaient un écart de 50 ms à un
  palier entier ;
- SC-011 : la médiane des 5 doit rester ≤ `BASELINE_MEDIAN × 1,10`, une constante par projet
  (desktop 631 ms, phone 658 ms) recopiée de `perf-baseline.md`, mesurée sur le code T003 avec la
  même méthode et la même charge machine ;
- avant la boucle de défilement et avant le glisser, le test survole une scène visible
  (`hoverStage`, T090) et attend `data-scene-state="running"` en desktop (`off` sur phone, où les scènes ne tournent pas sous 768 px), et `data-scenes-ready`
  avant le glisser : on mesure le geste sur des scènes qui tournent, pas le démarrage paresseux du
  moteur ;
- si un budget casse, corriger la cause (passe de mesure, mémoïsation, gouverneur), jamais le
  budget ; comparer avec la référence sous la même charge (relancer la référence en alternance si
  besoin, voir `perf-baseline.md`).

## Banc des scènes (`@bench`)

```bash
npm run bench        # vite build, puis tests/e2e/perf-scenes.spec.ts sur le build servi en 4173, desktop, un worker
```

`tests/e2e/perf-scenes.spec.ts` (passe d'optimisation Three.js) **rapporte** et n'échoue jamais sur
un chiffre : résultats dans la console, les annotations du test et `test-results/perf-scenes.json`
(une clé par test). Il porte le tag `@bench`, hors de `npm run e2e` et de `npm run perf` (plusieurs
minutes). Tout est mesuré de l'extérieur : appels WebGL2 enveloppés (draws, triangles, `useProgram`,
uniforms, objets GL vivants par contexte calendrier ou fiche), rappels rAF chronométrés, tâches
longues, CPU par processus (CDP `SystemInfo.getProcessInfo`, processus GPU compris : SwiftShader y
rastérise), tas JS et nœuds DOM (CDP `Performance.getMetrics`), et `renderer.info` via
`canvas.__fftSceneInfo()`, défini seulement sous automatisation (`navigator.webdriver`).

Tests : chargement (3 échantillons, gouverneur réel), images animées (50 festivals, juin, semaine
Hadra ; gouverneur figé au niveau 0), bascule « Je viens » fiche ouverte, mémoire après deux allers-retours de
6 mois de défilement (T091 : croissance des objets GL rapportée pour chacun, `secondTrip` dans
`perf-scenes.json` ; un second trajet qui grandit encore signale une fuite). Depuis T093 la mémoire est
un `describe` en série de deux tests, un aller-retour chacun dans le délai par défaut, sur une seule
page ouverte dans `beforeAll` (`browser.newPage`, qui reprend les options `use` de la config) : le
second trajet doit tourner sur la page que le premier a réchauffée, sinon une fuite ne se distingue
pas des caches qui se remplissent. Plus de `test.setTimeout(180_000)`. Deux pièges : `page.clock` remplace `performance` par une horloge arrondie
à la milliseconde et remplace `requestAnimationFrame`, d'où deux scripts d'init (avant et après
`seed()`) ; sous SwiftShader le gouverneur passe en `still` ~2 s après `ready`, d'où des fenêtres
d'images où l'horodatage rAF avance de 34 ms par image (ralenti, même travail GL par image).
Comparer avant/après sur 3 exécutions (médianes) et sous la même charge machine ; les chiffres de la
passe sont dans `specs/003-golden-hour-design/perf-baseline.md` « Three.js optimisation pass ».

Scénarios manuels : [001 quickstart.md](../../../../specs/001-festival-calendar-ui/quickstart.md), [002 quickstart.md](../../../../specs/002-fullpage-edit-participants/quickstart.md).
