# Tests et captures

Les obligations vivent dans `AGENTS.md` et `tests/AGENTS.md`. Le skill
`.agents/skills/e2e-test-execution/SKILL.md` est le raccourci opératoire Playwright,
pas une politique concurrente.
Pour écrire les tests d'une nouvelle fonctionnalité : la liste en tête de `tests/AGENTS.md`
(« Créer les tests d'une nouvelle fonctionnalité ») et le skill `.agents/skills/test-creation/SKILL.md`
(procédure et squelettes e2e et unitaire).

## Tests unitaires (Vitest)

```bash
npm run test                              # tests/unit/**/*.test.{ts,tsx}, jsdom
npx vitest run tests/unit/store.test.ts   # un fichier
```

- Domaine, schémas, store et calendrier sans navigateur ; le stockage est un `FakeStorage` injecté.
- Configuration : bloc `test` de `vite.config.ts`, setup `tests/unit/setup.ts`.

## Relevé des poses (`npm run poses`, feature 020)

```bash
npm run poses              # compare avec specs/020-codebase-tidy-up/baseline/poses.json : « poses: equal » ou les 20 premières valeurs qui diffèrent (sortie 1)
npm run poses -- --write   # réécrit le relevé (sur le code de référence seulement)
```

- `tests/unit/scenes/pose-record.ts` (config `vitest.poses.config.ts`, lancé par `scripts/poses.mjs`), hors de `npm run test` : garde de refactorisation, pas un test de comportement ; il change à chaque modification voulue d'une scène.
- Les sept scènes sur une scène vivante sans renderer (graine `fest-1`) à 170, 510 et 1190 px, distributions 1, 2, 5, 8, les trois ambiances. À 510 px, huit instants (installation, boucle, clic sur `p0` à 12 s, arrivée d'une personne à 20 s, son départ à 40 s) ; à 170 et 1190 px, quatre (boucle, clic, arrivée, départ) ; la distribution de 5 rejouée avec le lot multi-draw (`/multi`). Un test par scène et largeur (`pose record: <clé>/<largeur>`) ; `--write` n'écrit le fichier que si les 21 ont tourné.
- Par personnage (partants compris) : position monde, rotation et échelle de la racine, visibilité, position, rotation et échelle de chaque membre, arrondies à 1e-4. Par instant : maillages, maillages instanciés, triangles dessinés ; une empreinte par enfant de premier niveau du graphe vivant (`live`) et de la partie fixe (`still` : géométrie, couleurs de sommet et de matériau, opacité, transparence, face, texture, uniformes des shaders du ciel et de l'eau, placement) ; une empreinte des tampons de chaque maillage instancié ou lot (`instances` : matrices, couleurs, visibilité), par chemin `index:nom`. Une fois par scène et ambiance à 510 px, une empreinte par maillage de la partie fixe (`<clé>/510/<ambiance>/still`).
- Ordre des matériaux : `tests/unit/scenes/material-order.ts`, lancé avec le relevé, charge `engine/scene-engine.ts` comme l'app et compare les matériaux créés au chargement (id, type, couleur, transparence, opacité, couleurs de sommet) avec `specs/020-codebase-tidy-up/baseline/material-order.json` (écrit depuis `main`, `--write` le réécrit aussi). three trie les dessins opaques par id de matériau et départage les profondeurs égales des transparents avec lui : un découpage de module ou un ordre d'imports qui change ces ids change l'image.
- Écrire et vérifier le relevé avec la même version majeure de Node : `Math.sin`, `cos` et `atan2` exacts dépendent de V8.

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
- `tests/support/fake-browser.ts` : `FakeTarget` (événements `visibilitychange`, `focus`, `online` et visibilité), `fakeLocks(available)` (`navigator.locks` avec `ifAvailable`) et `device(fake, options)`, qui assemble stockage (un `RecordingStorage` interne qui note les clés écrites), store avec synchro, moteur et faux transport pour un appareil ; plusieurs appareils peuvent partager un faux serveur. Les tests du moteur utilisent les faux minuteurs de Vitest (`vi.useFakeTimers`, `advanceTimersByTimeAsync`).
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

## Passage rapide (`npm run quick`, feature 018)

Avant chaque commit qui touche `src/` ou `tests/` ; `npm run e2e` complet et la CI restent la porte de
la fusion. `scripts/quick-test.mjs` prend les fichiers changés depuis la base commune avec `origin/main`
(`git diff --name-only --no-renames <base>`, commités ou non : un renommage compte l'ancien chemin comme
supprimé) plus les fichiers non suivis, puis lance `tsc -b`, les tests unitaires et Playwright avec le
filtre de tags de `npm run e2e` sur les specs choisies, ou `npm run e2e` complet. Tests unitaires : toute
la suite (`vitest run`) quand l'e2e est complet ; sinon `vitest related --run` sur les fichiers de code
changés qui existent encore, plus la garde `tests/unit/e2e-links.test.ts` dès qu'une spec ou un fichier
de `src/features/` change (elle lit les specs par `fs`, `related` ne la trouverait pas) ; sautés s'il
n'y a rien (choix dans `unitArgs` de `scripts/quick-select.mjs`). Il s'arrête au premier échec.

```bash
npm run quick -- --list               # le choix et une raison par spec, sans rien lancer
npm run quick -- --base <ref>         # autre base que origin/main
```

Le choix est fait par `scripts/quick-select.mjs` (pur, testé dans `tests/unit/quick-select.test.ts`),
règles dans l'ordre (`specs/018-quick-tests/design.md`) :

1. une spec changée sous `tests/e2e/` se lance elle-même (supprimée, elle ne lance rien) ;
2. passage complet pour `src/storage/**`, `src/App.tsx`, `src/main.tsx`, `src/index.css`,
   `src/features/shell/**`, `src/components/**`, `src/lib/**`, `tests/e2e/fixtures.ts`,
   `tests/e2e/helpers.ts`, `tests/e2e/supabase-mock.ts`, `tests/support/**`, les configs
   (`playwright`, `vite`, `pwa`, `tsconfig*.json`), `index.html`, `package.json` et `package-lock.json` ;
3. un fichier de `src/features/<feature>/` lance les specs qui utilisent un `data-testid` écrit dans ce
   dossier (`scenes` compte en entier : moteur et scénarios partagent les test ids de la scène) ; côté
   source, `data-testid="…"`, `data-testid={'…'}`, le préfixe fixe d'un gabarit et les props `…TestId="…"`,
   jamais un sélecteur `[data-testid="…"]` (lecture de l'élément d'une autre feature) ; côté spec,
   `getByTestId('…')` et `[data-testid="…"]`, plus les ids des helpers que la spec importe par leur nom
   (`bars`, `onBar` qui appelle `bars`, `scenesReady`… : ids de chaque déclaration de `helpers.ts`, avec
   les helpers qu'elle appelle) ; l'attribut `data-calendar-scroller` (lu par `scroller` et `dayCell`)
   compte comme un id du calendrier. Un fichier importé par une autre feature (`PersonDot` dessiné par
   `FestivalBar` et `FestivalCard`), directement ou par des fichiers de son dossier, lance aussi les specs
   de cette feature ; `shell` est exclue (elle importe tout et passe déjà en passage complet) ;
4. un fichier de `src/domain/` ou `src/sync/` suit ses importeurs (de proche en proche dans `domain`,
   `sync` et les modules de test) : la règle 3 pour chaque feature atteinte, plus les specs qui
   l'importent ; un importeur de `src/` en passage complet (règle 2, par exemple le store) donne un
   passage complet, et une feature atteinte sans spec liée aussi. Un module de test qui l'importe ne
   mène qu'aux specs qui l'utilisent ;
5. tout autre fichier de `src/` sans spec trouvée, et tout chemin non classé hors docs (par exemple
   `public/`), donne un passage complet, avec sa raison : jamais un passage vide pour un changement de l'app ;
6. docs seules (`book/`, `specs/`, `*.md`, `.agents/`, `.github/`), ainsi que `tests/unit/`,
   `tests/sql/`, `supabase/` et `scripts/` : aucun e2e ; types et unitaires tournent quand un fichier
   de code ou de config (`.ts`, `.tsx`, `.mjs`, `.json`…) a changé.

Si les specs choisies n'ont aucun test hors tags (`playwright test --list` donne 0), le passage devient
complet plutôt que d'échouer sur « No tests found ».

En pratique, presque tout `src/domain/` est importé par le store et donne un passage complet ; une
feature ne lance que ses specs et celles des features qui la dessinent. La règle 3 ne voit que les test
ids : une spec qui n'atteint un écran que par rôle ou libellé (`getByRole('dialog')`, `getByLabel`,
comme `us2-add` pour `FestivalForm`) n'est pas liée ; `npm run e2e` avant la PR la rattrape.
`tests/unit/e2e-links.test.ts` garde le minimum : chaque spec de `tests/e2e/` doit être choisie pour au
moins une zone de l'app (un dossier de feature, un fichier de `src/` hors passage complet), ids des
helpers importés compris, sauf une courte liste admise avec sa raison (`f3-webgl-smoke`, qui vérifie
le navigateur sur une page vide). Il
échoue pour une spec qui ne lit la page que par rôle sans aucun helper à test id, mais une spec qui
appelle `calendarReady` est déjà liée au calendrier : il ne prouve donc pas que la spec suit sa propre
feature. Pour cela, une nouvelle spec lit au moins un élément de sa feature par `getByTestId` (id écrit
dans `src/features/<feature>/`) ; preuve : spec commitée, toucher un fichier de la feature seul, puis
`npm run quick -- --list --base HEAD` (base `HEAD` : la spec et les autres fichiers de la branche sortent
du diff) doit la lister avec la raison `… (test id …)`, pas « spec changed ».
Ports : comme `npm run e2e` (`FFT_DEV_PORT` dans un second worktree). Base absente ou sans base commune : arrêt avec un message qui demande `git fetch origin`, jamais un passage vide.

## Tests de bout en bout (Playwright)

```bash
npm run e2e          # desktop 1280×800, phone 375×812 pour les tests @phone ; sans @screenshots, @perf, @bench, @scenes, @gallery ni @pwa
npm run pwa          # build avec variables de synchro e2e, check-bundle, puis @pwa sur le build servi en 4173, 2 workers
npm run scenes       # suite de pixels @scenes (f6-pixels), desktop, dev server, un worker ; gros plans sous /tmp/ratatouille/bootstrap-fft-t/006/
```

- Une spec par story (`us1-scroll` à `us6-edit-delete`) plus `shell`, `cross-tab`, `a11y`, `polish`.
- Projet `phone` (feature 017) : son `grep` ne garde que les tests tagués `@phone` et les suites
  taguées (`@screenshots`, `@gallery`, `@scenes`, `@perf`, `@bench`, `@pwa`), qui gardent donc leurs
  passages phone. Un test porte `@phone` (`{ tag: '@phone' }` sur le `test` ou le `describe`) quand
  il vérifie ce qui change sur phone : mise en page à 375 px (sheet ou dialog, en-tête, tailles),
  toucher et tap, boost de scène tactile (010), ou une branche sur `testInfo.project.name`. Un test
  qui saute desktop sans ce tag ne tourne plus du tout. Le reste ne tourne que sur desktop.
- Page partagée (feature 017) : des tests qui ouvrent la même page la partagent, dans un `describe`
  en série (`test.describe.configure({ mode: 'serial' })`) dont la page s'ouvre dans `beforeAll`
  (`browser.newPage()`, ou `newDevice(browser, testInfo)` qui impose le `reducedMotion: 'reduce'` du
  projet : rétablir le mouvement par `page.emulateMedia`) et se ferme dans `afterAll`. Un `beforeAll`
  en échec saute tout le bloc ; les tests qui changent l'état (horloge, `performance.now`, survol)
  passent en dernier. Modèles : `perf-scenes`, `f3-robust`, `f6-ambiance` ; règle dans `tests/AGENTS.md`.
- Un test qui affirme `running`, `active`, `smooth`, 30 images par seconde ou `data-scene-detail="0"`
  avec le mouvement autorisé tourne sur l'horloge installée en pause (`seed(page, { clock: 'install' })`
  et `driveUntil`), jamais sur l'horloge réelle : sur une machine chargée, les images en retard font
  passer le gouverneur en `still`, et il ne remonte jamais (`governor.ts`) pendant toute la vie de la
  page ; sur une page partagée, chaque test suivant en hérite (feature 017, `f6-scenes`, rouge en CI).
- Données et date figées par `seed()` (`tests/e2e/fixtures.ts`, aujourd'hui = 1 juin 2027).
  `seed(page, { clock: 'install' })` installe à la place une fausse horloge en pause, qui pilote
  aussi rAF et `performance.now` (`page.clock.runFor` / `fastForward`) pour les scènes animées.
  Elle est installée une heure avant `now` puis mise en pause à `now` : `pauseAt` n'avance que vers
  l'avant, et sous charge l'horloge installée à `now` le dépassait (`seed-clock.spec.ts`, 017).
  WebGL est refusé par défaut (`webgl: false` : scènes `unsupported`, rien de dessiné, 006 R19) ;
  une spec de scènes passe `seed(page, { webgl: true })`.
- Scènes (features 003 et 006) : helpers dans `tests/e2e/helpers.ts` (`scenesReady`, `sceneState`,
  `sceneStages`, `driveUntil`, `disableWebGL`, `loseContext` / `restoreContext`, `hoverStage`) ;
  `SceneStageMarker` lit `scene`, `cast`, `ambiance`, `walking`, `reaction`, `active`. L'état se lit sur
  `scene-overlay`, jamais sur le canvas. Deux exceptions dans `f3-robust` : `cellsShowingPixels`
  compare des captures de l'intérieur des cellules d'une semaine sans festival (une scène restée sur
  le canvas ne se voit pas dans les marqueurs, régression T078), et `pictureAroundNudge` compare la
  capture du défileur prise à `scenesReady` à celle prise après 1 px de défilement aller-retour (une
  image immobile annoncée prête doit être finale : scène dessinée directement, sans son image peinte,
  invisible aux marqueurs, item 3 de 2026-12). `disableWebGL(page)` (ou `disableWebGL(context)` pour tous ses onglets) s'appelle avant `page.goto` (script
  d'init qui fait renvoyer `null` à `getContext('webgl'|'webgl2')`) ; `loseContext(page)` perd le
  contexte du `scene-canvas` par `WEBGL_lose_context` et garde l'extension pour `restoreContext`.
  Toute capture attend des scènes prêtes : `shoot()` appelle `scenesReady(page)`, `shootDriven()`
  (horloge installée en pause, où une attente seule ne verrait jamais d'image) avance par
  `driveUntil` jusqu'à `data-scenes-ready="true"` ; une capture écrite à la main fait de même. `isSceneEngineRequest` reconnaît le moteur sous les deux
  formes d'URL : serveur de dev (`/node_modules/.vite/deps/three*`, `/src/features/scenes/engine/`)
  et build servi par `E2E_PREVIEW=1` (`/assets/scene-engine-*.js`).
- Mouvement (006 R8, desktop, mouvement autorisé) : une scène avec au moins un ami anime sans
  survol au battement de 12 images par seconde, la scène survolée monte à 30 ; une scène sans
  personne ou un segment de décor seul reste figé, même survolé. Plus d'intro, de lever de soleil
  joué ni de saut. Chaque marqueur porte `data-stage-active="true"` quand sa scène bouge.
  `f6-scenes` (remplace `f3-scenes` et `f3-hover`) couvre l'overlay, les marqueurs (`data-scene`,
  `data-cast`, `data-ambiance`, personnages par participant), l'ambiance et le segment de
  distribution selon la date du jour, les scènes vides figées, le mouvement réduit, et les clics et
  glisser sous survol. `f6-cast` (US1) couvre la distribution exacte (0, 1, 3, 12 et 15
  participants, une seule rangée `data-cast` sur trois), l'arrivée (`data-walking="in"`), le départ
  (`out`, un personnage de plus pendant environ 2 s), deux départs chaînés, arrivée et départ en un
  enregistrement, et le dernier départ qui laisse une scène vide et figée.
  `f6-click` (US3, T120) clique la tête d'un personnage lue par `__fftSceneInfo.heads()` (canvas du
  calendrier, automatisation seulement) : `data-reaction` = son id et rien ne s'ouvre, un glisser
  parti d'un personnage ne sélectionne rien, le dernier clic l'emporte ; un clic ou un glisser
  ailleurs dans la scène (point où `pick` rend `null`) sélectionne les jours comme avant, et la
  barre ouvre sa fiche. La bulle de nom a son test (clic sur un personnage) ; le fichier ne tourne que sur desktop
  (`skipUnlessDesktop`).
  Les artefacts Playwright vont dans `test-results/pw-<port>/` (un dossier par
  `FFT_DEV_PORT`) : deux lancements sur des ports différents ne s'effacent plus leurs traces, et
  une capture seule (`--grep`) garde le reste de `test-results/screenshots/`.
- `f3-robust` (Story 4) couvre mode immobile, absence de WebGL, perte de contexte, pause (onglet
  caché, semaine vide), accessibilité de l'overlay, ordre de chargement du moteur, impression et
  gouverneur. Même en `clock: 'fixed'`, le faux `performance` de `page.clock` n'a pas de Resource
  Timing : l'ordre des requêtes s'horodate côté Node. Le gouverneur se teste en comptant des images :
  horloge installée en cours de test, `performance.now` qui saute à chaque appel, `page.clock.runFor`.
- `f3-motion` (Story 3) vérifie les micro-animations en `reducedMotion: 'no-preference'` : les
  animations CSS ne suivent pas `page.clock`, on lit `getAnimations({ subtree: true })` et la fin de
  chacune par `effect.getComputedTiming().endTime` (≤ 1000 ms), lue dans un `waitForFunction` dès la
  première image où l'animation existe, puis on attend leurs `finished` ; l'appui `:active` (`scale` 0,97) se mesure à la largeur de la boîte ; l'état final
  des barres est comparé à un onglet en mouvement réduit. L'arrivée du personnage (desktop,
  `data-walking="in"`, un personnage de plus) part de `hellfestOnlyData`, ouvre la carte au clavier
  (`focus` + `Enter`) et vérifie la fin par `fastForward(2100)` + `runFor(100)`.
- `f3-card` (Story 5, les gags 003 retirés par T108) vérifie la scène de la carte : un
  `MutationObserver` posé avant le clic note la première valeur de `data-scenes-ready` du
  `card-stage` et si le titre et « Qui vient » étaient déjà là quand elle passe à `true` ; phone et
  sans WebGL : dégradé seul, prêt tout de suite, sans canvas.
- Gestes souris partagés (`center`, `onBar`, `barEdge`, `sameSpotIn`, `drag`) dans `helpers.ts`,
  utilisés par `f2-edit-drag` et `f3-scenes-input`. `drag` fait 10 mouvements par défaut ; le test de
  glisser sous survol de `f6-scenes` en passe 3 (chaque mouvement est un aller-retour d'entrée, ~1 s
  de plus pour 10 sous six workers).
- Durée d'un test de scènes desktop (T093) : viser moins de ~15 s sous six workers en coupant le
  travail (données réduites `hellfestOnlyData`, pas de défilement inutile, saut
  d'horloge puis `runFor(100)`, carte ouverte au clavier, moins de mouvements de souris), jamais en
  relevant un délai. Mesure avant/après : les tests visés lancés deux fois chacun sur six workers
  (`--workers 6 --repeat-each 2 -g '<titres>'`), serveur déjà chaud, même charge machine.
- Pendant la feature 003, une spec `f3-*` ou un test unitaire écrit avant son implémentation peut
  rester rouge jusqu'à la tâche qui l'implémente (« Green rule » de
  `specs/003-golden-hour-design/tasks.md`) ; tout le reste doit être vert.
- Locale `fr-FR`, fuseau `Europe/Paris`, et `LANG=fr_FR.UTF-8` pour les champs date et heure.
- Playwright démarre le serveur de dev sur 5173, ou réutilise celui qui tourne déjà. Ports,
  second worktree, verrou « Found another Vite dev process » : règle unique dans le skill
  `.agents/skills/e2e-test-execution/SKILL.md`, « Ports et serveurs occupés ». Ne jamais arrêter
  un serveur que l'on n'a pas lancé.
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

## Installation et hors ligne (`npm run pwa`, feature 016)

```bash
npm run pwa          # VITE_SUPABASE_URL/KEY de test + vite build, scripts/check-bundle.mjs, puis @pwa avec E2E_PREVIEW=1, --workers 2
```

`tests/e2e/pwa-offline.spec.ts` (`@pwa`, desktop et phone, hors de `npm run e2e`) : rechargement hors ligne
(calendrier, scène, modification gardée), aucune requête hors origine hors serveur de synchro, écran du code
sans aucun pull ni push, installabilité, mise à jour silencieuse. Le serveur de dev n'enregistre aucun
worker : tout passe par le build de production. Pièges :

- Le build porte `VITE_SUPABASE_URL=https://fft-e2e.supabase.test` et `VITE_SUPABASE_KEY=sb_publishable_e2e`
  pour que l'appareil rejoint et l'écran du code tournent sur le preview. Supabase est simulé sur tout le
  contexte par `mockSupabase(context, fake)` (un `page.route` ne voit pas les requêtes du worker).
- Un autre `vite preview` du projet bloque celui de Playwright ; `npm run pwa` écrase `dist/`, ne pas le
  lancer pendant `npm run perf` ou un autre run sur `dist/`.
- Le test de mise à jour change `dist/sw.js` sur le disque (la vérification de mise à jour du navigateur
  contourne les routes Playwright) et le restaure dans `finally`. Il ne tourne que sur desktop (un seul
  `sw.js` pour les deux projets). Page libre : elle doit se recharger d'elle-même sur la nouvelle version ;
  formulaire ouvert : elle ne doit pas se recharger pendant deux vérifications (attente voulue, on
  vérifie une absence), puis se recharger une fois le formulaire fermé (FR-009 révisé le 2026-12-15).
- Le test d'installabilité lit `Page.getInstallabilityErrors` et `Page.getAppManifest` par CDP, puis
  récupère chaque icône déclarée : le rapport de Chromium ne les télécharge pas (un ancien build sans
  icônes passait).
- `perf.spec.ts` et `perf-scenes.spec.ts` posent `serviceWorkers: 'block'` pour que les budgets ne mesurent
  pas les téléchargements de première visite du worker.
- Captures : `70-pwa-icons` (`@screenshots`, desktop) affiche les icônes pour la revue ; les PNG se
  régénèrent par `node scripts/make-icons.mjs`. Détail : [Offline Launch and Install](../architecture/070-offline-install.md).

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
reste en plus. Feature 003 : scènes de juin (24), semaine à cheval (25), puis 26 et, feature 006,
une capture `26-scene-<clé>` par scène (Hellfest enregistré avec cette scène, cinq personnes, semaine du 14 juin 2027, desktop seulement), calendrier sans WebGL (27, toutes tailles, sans message) et le jeu de 50 festivals
avec scènes animées (32, desktop, `bigData()` de `tests/support/big-data.ts` via `fixtures.ts`, horloge installée, une scène survolée) et une scène qui redescend de 30 à 12 images par seconde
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

## CI (GitHub Actions, feature 017)

`.github/workflows/ci.yml` tourne sur chaque pull request, chaque push sur `main` et à la demande :

- `check` : `typecheck`, tests unitaires, tests SQL ; puis `build` (build et
  `scripts/check-bundle.mjs` à chaque fois, envoi vers Pages seulement sur `main`).
- `e2e` : `npm run e2e -- --shard=N/4` (le script garde seul les exclusions de tags, projets desktop
  et phone `@phone`) sur 4 machines (`fail-fast: false`), navigateur Chromium en cache, locale
  `fr_FR.UTF-8` générée. La source apt Microsoft du runner, inutile ici, est retirée avant
  `playwright install --with-deps` (elle a répondu 403), et l'installation a trois essais : une
  reprise d'infrastructure, jamais d'un test. En CI, `retries: 1` et un rapport `blob` par shard.
- `e2e-report` (même si un shard échoue) : fusionne les rapports en un seul HTML, artefact
  `playwright-report` gardé 14 jours, aussi quand tout est vert : un test passé au second essai n'y
  figure que comme flaky. Le noter, ne pas l'ignorer.
- `deploy` attend `build` et `e2e` : une suite de navigateur rouge ne publie pas le site.
- Un nouveau push sur une pull request annule son ancien passage ; sur `main`, le passage en cours va au bout et seul le plus récent en attente le suit (GitHub n'en garde qu'un par groupe).

`.github/workflows/keepalive.yml` n'est pas un test : une fois par jour, il appelle le projet
Supabase du site pour qu'il ne se mette pas en pause
([guide Supabase](004-supabase-setup.md#quand-le-projet-gratuit-se-met-en-pause)).

## Performance

```bash
npm run perf         # vite build, puis scripts/check-bundle.mjs, puis @perf sur le build servi en 4173, un worker
```

`scripts/check-bundle.mjs` échoue d'abord si un fichier de `dist/` contient une clé secrète
Supabase (`sb_secret_`, le texte `service_role`, ou un JWT de rôle `service_role`) ; la CI le lance
après chaque build, pull requests comprises. Il lit ensuite `dist/.vite/manifest.json` (`build.manifest: true`) et échoue si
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
  (`hoverStage`, T090) et attend `data-scene-state="running"` (sur phone, sans survol, les scènes avec amis tournent au rythme ambiant ; T129), et `data-scenes-ready`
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
`test-results/perf-scenes.json` ; un second trajet qui grandit encore signale une fuite). Depuis T093 la mémoire est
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

## Organisation des dossiers

Inventaire déplacé de `tests/AGENTS.md` (les règles y restent).

- `tests/unit/` : Vitest + jsdom (`*.test.ts`, `*.test.tsx`). Domaine (`dates`, `schema`, `id`, `seed`, `contrast`, `bar-colors` : `BAR_PAIRS` contre la table de data-model, texte égal à `pickText`, paire `fnv1a(id) % 10`), gardes du style Golden Hour (`tokens` : `index.css` contre `CSS_TOKENS`, lu via `?raw` grâce à `test.css.include` dans `vite.config.ts` ; `no-color-literals` : aucune couleur en dur dans `src/features/`, `src/App.tsx`, `src/lib/` ni `src/components/` hors `ui/`), store (`store`, `people`, `attendance`, `festival-edit`, `store-v2` (feature 004 : document vide en version 2, document version 1 lu en version 2 avec `updatedAt` = `1970-01-01T00:00:00.000Z` sur chaque personne et présence sans réécriture au chargement puis écrit en version 2 à la sauvegarde suivante, version 3 en lecture seule, horodatage `now` par `addPerson` / `updatePerson` / `toggleAttendance` / `markComing` / `setAttendees`, une paire gardée par `setAttendees` garde son `updatedAt`), `store-v4` (feature 007 : document vide en version 4, versions 2 et 3 lues en version 4 sans réécriture ni sauvegarde puis écrites en version 4, version 5 en lecture seule, `setOutfit` horodate et ne change rien pour une tenue égale ou une personne inconnue, l'allure simple enregistrée compte, `updatePerson` garde la tenue, objet inconnu et clés en plus conservés à travers les sauvegardes, personne habillée partagée au rechargement ; `schema` porte le tableau « Validation summary » de la tenue, `store-sharing` le `sameRecord` à un niveau imbriqué), `store-sharing` : `shareUnchanged` — un document égal rend le précédent, seuls les festivals et lignes changés reçoivent de nouveaux objets, un réordonnancement ou une suppression garde les objets survivants, un « Je viens » ne renouvelle que le tableau des présences, une sauvegarde par-dessus le changement d'un autre onglet partage ce qu'aucun des deux n'a changé ; `store-v2` aussi : un document version 1 invalide sauvegardé sous `fft:data:backup-*` et jamais écrasé), `store-sync` (feature 004 : sans `{ sync: true }` `fft:sync` jamais lu ni écrit ; avec, valeurs par défaut, chaque action met en file exactement `diffChanges(stocké, suivant, now)`, le changement d'un autre onglet jamais remis en file, ordre d'écriture `fft:sync` puis `fft:data` et restauration de `fft:sync` si `fft:data` échoue, diff vide sans écriture, `reload` et évènements `storage` sans file, `fft:sync` illisible sauvegardé sous `fft:sync:backup-*`, `applySync` — `fft:sync` toujours, `fft:data` seulement s'il change, sauvegarde `fft:data:backup-*` d'un document non vide avec `backup`, `fft:me` effacé, rien en lecture seule —, évènement `storage` sur `fft:sync`, code de groupe jamais stocké), cœur de synchro pur (feature 004 : `sync-diff` règles de diff de data-model, `sync-queue` `enqueue` / `settle` / `batches`, `sync-merge` règles de fusion et chrono `diffChanges` + `mergePulled` sur `bigData()` < 16 ms en médiane de 20, `sync-config` `readSyncConfig` et surcharge dev seulement, `sync-transport` `createRpcTransport` avec un faux `fetch` : chemins, corps, en-têtes `apikey` / `Bearer`, statuts, `offline` pour réseau, délai de 10 s en fausses minuteries, HTTP non 2xx et charge invalide), calendrier (`calendar-range`, `dots`, `attendee-board` : `attendeeLists` dans l'ordre des personnes, festivals intacts gardant leurs tableaux, personne modifiée renouvelant ses listes, `useFestivalAttendees` ne re-rend que la barre du festival basculé, une seule liste vide stable ; `festival-bar` : attributs `data-bar-*`, dégradé inline, couleur du nom, anneau sable des points, « +N » inchangé ; marqueurs de mouvement : `data-fresh` + `animate-sunrise` + trois rayons `span[aria-hidden]` seulement sur le segment de début (`isStart`) du festival frais, `data-pulse` + `animate-dot-pulse` seulement sur un point ajouté après le premier montage), scènes de la feature 003 (`stage-layout` : `coveredDays`, `weekIndex`, `stageSpans` — propriété au centre de la cellule, plus petit `top`, une scène par festival et par rangée, `segment` stable, seuils 40×56 inclus ; `measure` : passe de lecture DOM `measureGrid`, rangées visibles seulement, boîtes relatives au scroller, bas de barre le plus bas par rangée, aucune écriture DOM ; `background` (feature 006 T102 : `fitCamera` garde UNITS_H sur la hauteur libre avec un plancher de 30 %, horizon et soleil dans le ciel, `stageFrame` découpe le sol de l'horizon au bas arrondi de la fenêtre, `createBackground` ajoute ciel puis sol et ne libère que le matériau du ciel et la forme du sol, `riverWater` du talus au bas de la fenêtre, `dust` déterministe sous 2,4 unités ; `scene-skies` (feature 014) : un ciel par scène, Le cercle et le portrait inchangés, couleurs de la table approuvée, sol et collines à ≥ 40 RGB de chaque couleur de personne, soleil ou lune entier dans la fenêtre et sous les barres à 375 et 1920 px — au-dessus des dunes sauf le soleil rétro du couchant ; `scene-sun-gap` (014 T3) : pour les six scènes à soleil mobile, à 90, 710 et 1075 px et trois graines, aucun décor de fond marqué `userData.sunClear` dans `sunGap`, éclaircie d'au plus 40 % de la largeur, centrée sur le disque du shader), scènes vivantes de la feature 006 T103 (`bounds` : `makeBounds` depuis la caméra ajustée et `StageFrame.near` — largeur, marges, rangées, bande des barres, horizon égal à celui du ciel, `ceiling(z)` qui finit au bas des barres, classe de largeur, déterminisme ; `scene-characters` : `createCharacter` porte l'id, l'index et la couleur exacte, apparence semée par l'id de la personne — même personne même apparence, douze personnes de même couleur différentes —, accessoire forcé, partant marqué, `rest` défait toute pose, `hop`, `hold`, `faceTowards` ; `scene-kit` : `walkTo`, `goodbye` — salut sur place puis sortie par le côté le plus proche, caché avant `FAREWELL_S` même de loin ou avec un tempo de scène plus long —, accessoires à main en géométrie partagée, marques dessinées par-dessus tout, `swarm` ; `scene-decor` : décor dense — couleurs seulement de `golden-hour.ts`, semé et déterministe, voisins d'un massif de fleurs de couleurs différentes, `mergeStatic` en deux dessins —, accents purs dans le temps et d'un dessin chacun, texels de l'eau aux octets sRGB écrits ; `motion` aussi `timeline` ; `scene-people` aussi `changeProgress`; `still-picture` (feature 006 T104 : peinture dans une cible multiéchantillonnée jetable puis copie couleur + profondeur sans mélange, échantillons libérés aussitôt, cible gardée tant que la taille ne change pas, blit à l'origine du viewport, rien avant la première peinture) ; `living-stage` (feature 006 T104, graphe sans renderer : partie fixe fond + décor fusionné + accents figés, partie vivante distribution + instances + accents mobiles, un changement de personnes ne reconstruit que la distribution, partant construit depuis la distribution précédente et caché après `FAREWELL_S`, adieu du dernier partant puis accents refigés, changement en cours chaîné, mouvement réduit sans adieu, clics gardés par id 9 s et perdus au départ, tampons du décor libérés après la peinture, compilation plafonnée à 3 s, dessin de la distribution : instanciation 003 par défaut, un `BatchedMesh` + instances transparentes avec `multiDraw`, lot reconstruit au changement de personnes et partant retiré du lot après l'adieu ; `status` pour les marqueurs (T108) : partants comptés et marche `out` pendant l'adieu, `in` pour une arrivée seule, arrivée et départ ensemble = `out`, rien en mouvement réduit, dernier clic comme réaction jusqu'à 9 s) ; `scene-batching` (feature 006 T106 : `hasMultiDraw` lit `WEBGL_multi_draw`, `createCastDraw` lot unique + instances transparentes avec l'extension, instanciation 003 sans, chaque maillage dessiné exactement une fois sur les deux chemins ; `createStageBatch` — matrice et couleur de la source, encre en alpha négatif, essaim instancié composé et teinté, instance vidée non dessinée, partie cachée retirée puis rendue, matériau échangé recoloré ou rendu à son propre dessin, `dispose` libère le lot et remet les sources au calque 0 ; `createFxInstances` — une instance par partie transparente visible, du plus loin au plus près ; garde des chunks de three : texte des normales instanciée et par lot, includes du programme toon, correctifs appliqués, chunk renommé = exception)), `scenes/outfits` (feature 007 T143 : chacun des 18 objets de tenue pend à la partie du corps de sa place, garde son décalage dans six poses et bouge avec elle, 1 à 3 maillages par copie et 6 au plus par objet, objets de tête sous 0,36 au-dessus du centre de la tête, couleurs de sommet uniquement dans `OUTFIT_ITEM_COLOURS` (à ≥ 60 RGB de chaque couleur de personne, `scene-colors`), géométries et matériaux partagés entre porteurs, copies tenues et rangées des objets à main, pièces lumineuses non éclairées en « après », torse nu couleur de peau, tenue imposée sans accessoire semé), `scenes/dress` (feature 007 T144, passe `dress` après la mise en pose : mains occupées remises à zéro par `rest()`, objet à une main à gauche puis à droite puis rangé, objet à deux mains rangé dès qu'une main est prise, accessoire de scène visible dans une prise = main occupée, `clap` et `reach` marquent leurs mains, objet long rangé corps couché ou penché, dos au sol : sac licorne et totem rangé cachés, ailes repliées, sac de scène sur le dos qui l'emporte, bouée de niveau autour de la taille et flottante sur l'eau sauf à plus de 0,5 sous la surface, totem incliné puis rangé et objets de tête écrasés sous le plafond des barres, mouvements différents d'un instant à l'autre et figés en mode immobile, même instant même pose, phase par personne, moments `music` / `solo` / `lead` / `quiet` et refus sans objet ou mains prises, totem planté debout au sol ; `living-stage` y ajoute : passe après la mise à jour de la scène, partants habillés, matrices à jour avant la synchro du lot, eau, mode immobile, lueur demandée seulement en « après »), `scenes/outfit-checks.ts` (hors motif `*.test.ts`, `overBars` : la bande des barres se vérifie sur le sommet de tout ce qui est dessiné pour un personnage — boîte de chaque maillage, sommets exacts dès qu'elle dépasse — et non plus sur `HEAD_TOP` = 0,33, avec une marge de 2 px comme le bord laissé à l'anticrénelage par `f6-pixels` ; utilisé par les balayages des sept scènes et des ambiances ; Le camp et La baignade dessinent leurs personnages sans accessoire semé jusqu'à T145, le haut-de-forme semé entrant dans la bande), `scenes/pose-record.ts` (feature 020 R3, hors motif `*.test.ts`, `npm run poses` par `vitest.poses.config.ts` : relevé exact des poses des sept scènes comparé à `specs/020-codebase-tidy-up/baseline/poses.json`, garde de refactorisation hors de `npm run test` ; `scenes/material-order.ts` lancé avec lui : ordre de création des matériaux au chargement du moteur comparé à `baseline/material-order.json`, car three trie les dessins par id de matériau), scènes 006 un fichier par scène sous `tests/unit/scenes/` (le banc de `parade` (T117) vit à part dans `parade-harness.ts`, hors motif `*.test.ts` ; `dance-circle` (T107) : scénario construit comme par une scène vivante mais sans décor pour échantillonner vite — un personnage par personne dans l'ordre, id et couleur exacte de chemise, 15 personnes aux couleurs répétées ; acte par classe de largeur (rangées sur une scène étroite dès 7 ou sans place pour la ronde, fiche de téléphone traitée en étroite, chenille plus longue en large) ; pieds sur la scène et tête sous les barres à 90, 170, 510, 1190 px et fiche 343×220 sur une boucle ; mêmes entrées mêmes poses et même décor ; paire face à face, high five au-dessus des têtes, accroupi puis saut tous ensemble ; clic qui change la pose puis rend l'acte, dernier clic gagnant ; arrivée hors scène puis à sa place, au revoir caché avant `FAREWELL_S`, dernier partant, clic qui survit à une arrivée ; échantillonneur 60 Hz : aucun pas de plus de 0,2 entre deux images, arrivées, départs et clics compris), `createFrameLoop` : un écart > 1 s donne `gapMs` indéfini, 1000 ms tout juste reste un écart ; `governor` : niveaux 0 et 2 seulement, budget de 40 % de la période en vigueur (12 ou 30 images par seconde), mode immobile après ~2 s d'images au-dessus du budget, retard compté comme coût, un blocage isolé ne fait pas descendre, série ininterrompue exigée, jamais de remontée, instances indépendantes, correspondance `detailOf`, plafond de pertes de contexte `createLossHistory` (restauration, sans antialiasing, `unsupported`, fenêtre de 60 s)), passe d'optimisation Three.js (`scene-instancing` (repli sans multi-draw, distribution de personnages `createCharacter`) : nombre d'instances égal aux meshes collectés, groupe hors de la racine, jambe cachée à l'échelle 0, 15 amis en moins de 40 dessins, matériau échangé recoloré, `dispose` libère chaque `InstancedMesh` ; `scene-engine-loop` (renderer factice, scènes vivantes Le cercle et boucle réelles, T108) : un seul dessin par image de défilement, mise en page inchangée laissée à la boucle jusqu'au battement suivant, mode immobile redessiné seulement si une boîte bouge, scène vivante semée par l'id du festival et posée à sa vraie taille, changement de distribution ou d'ambiance porté par la même scène (marche `in` rapportée), changement de segment de distribution reconstruit, erreur de scénario sans arrêt du moteur, scènes témoins compilées, scènes avec amis à 12 images par seconde sans survol, scènes vides ou décor seul figées même survolées, scène survolée de 12 à 30 et les autres restées sur 12, retour au battement ambiant, adieu du dernier partant puis image figée, mouvement réduit (changement instantané), onglet caché et aucune scène visible, plafond de pertes de contexte et reconstruction à la restauration ; `scene-prewarm` : les scènes témoins `sampleStages` dessinent chaque variante de programme de 24 scènes variées (0 à 15 amis, décor seul, 60 à 1200 px, chaque ambiance), avec et sans multi-draw ; `stage-renderer` (WebGLRenderer factice qui enregistre chaque rendu) : antialiasing et ratio de pixels plafonné à 2, image immobile peinte avec au plus les échantillons du GPU, canvas créé détaché mesuré au premier dessin une fois ajouté, taille relue une fois après un détachement, aucune lecture de taille par image, scène animée = image immobile peinte une fois puis copie + partie vivante posée à chaque image, scène figée = une seule copie après sa peinture (partie vivante posée à son temps immobile), repeinte au passage animée ↔ figée et quand `stillDirty`, partie immobile vide jamais peinte (scène 003), scène hors du canvas ni posée ni dessinée, au plus 2 peintures par image, seules les images avec une scène vivante nourrissent le gouverneur et le niveau 2 fige tout, compilation de toutes les variantes (cible et canvas, promesse avec compilation parallèle), une `LivingStage` est une `StageView` ; `frame-loop` : `beatTime`, exactement 12 images par seconde sur un écran à 60 Hz, deux boucles sur le même battement, changement de cadence 12 → 30 → 12 dessiné tout de suite, `touch` en temps rAF, écart > 1 s non rapporté ; `use-stages-layout` : `sameLayout` (distribution, scène, segment de distribution et ambiance compris), aucune publication d'une passe identique, puits `onLayout` appelé avant le rendu React, nouvelle présence appliquée après la peinture, distribution par id dans l'ordre des présences, Le cercle et ambiance, un seul segment porteur de la distribution, tableau de distribution gardé après une modification sans rapport ; `card-engine` (module moteur factice) : réutilisation d'une fiche à l'autre, garé à la libération, libéré après 30 s d'inactivité, onglet caché ou contexte perdu, pas de réutilisation après une descente du gouverneur, reprise par un nouveau propriétaire, échec ; `measure` aussi : `viewTop`, une requête de cellules, une de barres et une lecture de boîte du scroller par passe, première rangée égale à `topWeek`), `pwa-manifest` (feature 016 : nom, `short_name` ≤ 12, `lang`, départ et portée `./`, couleurs de la palette, icônes, `registerType: 'prompt'`, aucun `runtimeCaching`, worker coupé en dev, balises de `index.html`) et `app-icons` (chaque icône déclarée existe à sa taille, icône iPhone opaque, couleurs des SVG dans la palette, favicon différent du boulon de Vite), rendu (`app`, dont la porte de synchro : écran du code sans jeton, calendrier avec, build local qui ignore `fft:sync`), synchro feature 004 (`sync-engine` : cycle, déclencheurs, un cycle par onglet, verrou entre onglets avec au plus `LOCK_RETRIES` nouveaux essais d'affilée, issues, statut, deux appareils sur un faux ; `sync-join` : premier accès, retour, refus et `submitCode` sur le faux ; `sync-fake-scenarios` : scénarios partagés contre le faux ; `code-screen`, `sync-status`, `use-sync` ; `use-sync-storage` : vrai moteur derrière `useSync` sur le faux, un bon code impossible à stocker affiche le texte de stockage 001 sur l'écran du code). `outfit-picker` (feature 007 : lignes « Haut » / « Accessoire », flèches qui bouclent, « Au hasard » sur `Math.random` bouchonné, « Enregistrer » et refus, sorties sans enregistrement, focus rendu à l'ouvreur, valeurs inconnues gardées, aperçu texte sans WebGL, personne supprimée ; feature 019 : ligne « Cheveux » entre « Peau » et « Haut », couleur semée sans clé enregistrée, boucle Vert → Noir annoncée, « Au hasard » garde les cheveux, valeur inconnue rendue telle quelle). `hair` (feature 019 : onze couleurs de cheveux distinctes qui gardent les sept semées, nommées dans l'ordre, les quatre nouvelles à ≥ 60 RGB des autres, `defaultHair` = cheveux semés du chibi, `hairOf` / `hairName` ; `outfit`, `scene-characters`, `store-v4` et `sync-outfit` portent le quatrième segment de la clé d'allure, le maillage des cheveux et le passage de la clé `hair`). `quick-select` (feature 018 : choix des specs de `npm run quick` et, par `unitArgs`, de ses tests unitaires) et `e2e-links` (chaque spec e2e liée à au moins une zone de l'app par ce choix, sauf `f3-webgl-smoke`, raison dans le test). `setup.ts` charge jest-dom ; `fake-storage.ts` remplace `localStorage`.
- `tests/unit/scenes/scene-harness.ts` (feature 020, hors motif `*.test.ts`) : ce que partagent les bancs `games`, `parade`, `spin-jam` et `swim` (tailles de scène, distributions, changements de personnes échantillonnés, forme d'une scène construite sans fond).
- `tests/e2e/` : Playwright, une spec par story (`us1-scroll` à `us6-edit-delete` ; `us4-attendance` lit aussi les points et un « Je ne viens plus » sur phone après un rechargement dont le calendrier est retenu plus de 5 s par `holdCalendar`, 018) plus `shell`, `cross-tab`, `f4-local-only` (feature 004 : un document version 1 brut affiche ses barres et devient version 2 après « Je viens » ; sans configuration de synchro, ni écran du code, ni indicateur, ni `fft:sync` écrit, ni requête hors origine, même avec un `fft:sync` périmé), `f4-code-screen` (écran du code avant le calendrier partagé : aucun `fft_pull` / `fft_push` avant le bon code, messages vide / incorrect / hors ligne / verrou, premier accès avec sauvegarde des données locales, rechargement sans code, ordre clavier, 375 px, 50 festivals en moins de 5 s), `f4-sync` (US2 : deux appareils sur un même faux, chaque changement visible sur l'autre après un cycle, dernière sauvegarde gagnante, deux onglets dont un seul envoie), `f4-offline` (US3 : modifications hors ligne gardées, comptées par l'indicateur puis envoyées au retour du réseau, cycle inchangé sans évènement `storage`, projet en pause, lecture seule, mouvement réduit), `f4-code-changed` (US4 : code changé, avis, rien de perdu, ancien code refusé, nouveau code qui sauvegarde puis envoie la file), `pwa-offline` (feature 016, `@pwa`, `npm run pwa`, hors de `npm run e2e` : rechargement hors ligne avec calendrier, scène et modification gardée, requêtes toutes sur l'origine hors serveur de synchro, écran du code sans pull ni push, installabilité par CDP et icônes récupérées, mise à jour qui attend sans recharger la page ; la mise à jour réécrit `dist/sw.js` et le restaure, desktop seulement), `a11y`, `polish`, `screenshots` (`@screenshots`) `perf` (`@perf`) et `perf-scenes` (`@bench`, banc des scènes qui rapporte sans jamais échouer sur un chiffre, `npm run bench`, desktop seulement ; le test mémoire est un `describe` en série de deux tests sur une seule page ouverte dans `beforeAll` : « first round trip » puis « second round trip, leak check », un aller-retour de 6 mois chacun dans le délai par défaut (T093), croissance de chacun rapportée, `secondTrip` dans `test-results/perf-scenes.json`, pour repérer une fuite d'objets GL) ; `screenshots` 28 à 30 figent les micro-animations à mi-course par l'API Web Animations (`freezeAnimations`), 28 et 29 sous horloge installée (`shootDriven`). Feature 003 : specs `f3-*` (`f3-webgl-smoke` vérifie qu'un contexte WebGL2 existe en headless, desktop seulement ; `f3-offline` vérifie que Shrikhand et Bricolage Grotesque sont déclarés et chargés depuis le bundle et que toute requête, de `goto` jusqu'à `scenesReady` (chunk du moteur compris, desktop, garde à l'appui), reste sur l'origine ; `f3-robust` (Story 4) : desktop sous mouvement réduit — moteur, loader, `still`, onglet caché, perte de contexte et accessibilité (en dernier : retire l'overlay) partagent un chargement depuis 017 (`describe` en série sur une page `newDevice`, qui impose le `reducedMotion` du projet : le bloc en mouvement le rouvre par `emulateMedia`) ; scènes `still` et mandala immobile, sans WebGL `unsupported` et prêt sans canvas ni toast ni alerte (carte et ajout fonctionnent, pas de nouvel essai), perte puis restauration du contexte sans rechargement (mêmes marqueurs), semaine vide `paused` et sans scène résiduelle (cellules identiques en 1280×800 et après un aller-retour en 1920×1080, T078), onglet caché `still` → `paused` → `still` avec les mêmes scènes, overlay `aria-hidden` sans élément focalisable et `ariaSnapshot()` du calendrier inchangé sans l'overlay, moteur demandé après la première barre visible, impression masquant overlay et mandala, thème sombre gardant `--background` = `SAND`, ouverture (aussi `@phone`) et rechargement qui attendent un calendrier retenu plus de 5 s (`holdCalendar`, 018), image immobile prête et finale (item 3 de 2026-12 : la semaine du 7 juin de la capture 24 garde les mêmes octets après 1 px de défilement aller-retour, desktop et `@phone` ; même vérification avec le moteur retenu par `holdSceneEngine` jusqu'à ce que la semaine soit affichée, toutes les scènes construites et dessinées en un seul tracé, plus de 2) ; bloc `reducedMotion: 'no-preference'` (horloge installée en pause, avancée par `driveUntil` ; un chargement en série depuis 017, mouvement autorisé par `emulateMedia`, gouverneur en dernier) — onglet caché `paused` puis `running` avec les mêmes scènes, semaine vide `paused` puis `running`, bascule en direct de `prefers-reduced-motion` `running` → `still` → `running` sur le même canvas avec les mêmes scènes, aucun appel à `requestAnimationFrame` en `paused` ni en `still` (témoin > 0 en `running`), et gouverneur (images lentes → `data-scene-detail` 0 puis 2 et `still`, tous les personnages gardés) ; blocs « festive page loader » (T082, desktop, mouvement autorisé, horloge installée en pause) : requêtes du moteur retenues par `holdSceneEngine` (`openWithEngineHeld`, relâchées à la demande, sinon les scènes dessinent et le loader part avant les assertions) — le loader couvre le premier chargement puis part sur `scenesReady`, un clic le traverse jusqu'au calendrier, borne de 5 s comptée en temps de page (`runFor` jusqu'à 4,5 s puis `driveUntil`, jamais de délai relevé), sans WebGL retiré tout de suite, jamais sous mouvement réduit (`watchLoader`, desktop) ; les trois derniers protègent contre une régression et passeraient sans loader ; phone — mandala immobile, `unsupported` sans WebGL ni canvas, carte et ajout fonctionnent, pas de défilement horizontal ; `f3-identity` vérifie l'identité Golden Hour : en-tête crépuscule opaque, titre Shrikhand, `header-mandala` décoratif masqué sous 700 px, pastille du jour `data-today` soleil, couleurs `data-bar-*` et texte des barres, anneau sable des points, teinte des week-ends libres et libellés samedi/dimanche terracotta foncé, en-tête des jours et popover « +N » opaques, focus clavier magenta, libellés du contrat inchangés et pas de défilement horizontal à 375 px ; desktop, phone et un bloc 1920×1080 desktop seulement ; `f6-scenes` (feature 006 T108, remplace `f3-scenes` et `f3-hover`) vérifie l'overlay et les marqueurs `scene-stage` contre une couverture recalculée depuis la grille rendue (barre du haut au centre de chaque cellule, zones ≥ 40×56), `data-scene` Le cercle et `data-ambiance` sur chaque scène, aucun attribut 003 (`data-scene-kind`, `data-gag*`, `data-jump`), Hellfest sur deux rangées dont une seule `data-cast` (la plus large avant le festival, celle du jour pendant) avec un personnage par participant et 0 ailleurs, ambiance avant / pendant / après selon la date du jour, Jazz à Vienne sans personne : segment de distribution à 0 personnage jamais actif même survolé, scènes avec amis actives sans survol, mouvement réduit immobile avec tous les personnages, clics et glisser intacts sous survol, cellules transparentes, pastilles sable et rechargement identique, déplacement et étirement d'un festival (scène cachée pendant le geste, même scène et même distribution après), en blocs 1280×800 et 1920×1080 (017 : chacun un `describe` en série sur une page ouverte dans `beforeAll`, rechargement en dernier ; le bloc à la taille du projet passe aussi en 800×500 (zoom ≈ 160 %) et 640×400 par `setViewportSize`, où les scènes restent allumées (seuil de 768 px retiré par T129), puis revient à sa taille) et `deviceScaleFactor: 2` ; le choix de scène enregistré se lit en un chargement, un festival par clé ; depuis T129 les blocs à la taille du projet tournent aussi sur phone (geste souris, redimensionnement et 2× restent desktop) et un test phone vérifie canvas, requête du moteur et segment d'un jour (≈ 53 px) en décor seul, la distribution allant au segment large (R12) ; `f6-cast` (006 T110, US1) construit ses propres festivals de 0, 1, 3, 12 et 15 participants dans les semaines visibles au chargement (aucun défilement) : une seule scène `data-cast` par festival avec `data-characters` = participants, festival sur trois rangées avec une seule `data-cast` (la plus large) ; en mouvement autorisé sur horloge installée (`driveUntil`, puis `fastForward` + `runFor(100)`) : scène vide `still` même survolée, « Je viens » → `data-walking="in"` sans personnage en plus, annulation → `out` avec un personnage de plus encore là à 1,6 s et parti à 2,3 s, deuxième départ pendant le premier (changement chaîné : deux personnages en plus, aucun ne disparaît), arrivée et départ en un seul enregistrement « Qui vient » (`out`), dernier départ → scène vide et `still` ; sur phone, seuls les tests au repos (`@phone`) ; `f6-click` (006 T120, US3, mouvement autorisé sur horloge installée) clique une tête donnée par `__fftSceneInfo.heads()` du canvas du calendrier (jamais par pixels) : `data-reaction`, aucune fenêtre ouverte, dernier clic gagnant ; un point où `__fftSceneInfo.pick` rend `null` garde clic et glisser du calendrier ; le bloc souris reste desktop ; un bloc phone (T129) touche les personnages (`touchscreen.tap`) : réaction, bulle, aucun panneau, dernier tap gagnant, tap ailleurs qui démarre la plage en deux taps (indice lu sur l'horloge pilotée), tap sur la barre qui ouvre la carte, mouvement réduit sans réaction (aussi activé en direct sur desktop, passage par `setMode`), et un bloc carte (T136, desktop et phone) : clic ou tap sur un personnage du `card-stage` (têtes lues par `__fftSceneInfo.heads()` du canvas de la carte) → `data-reaction` et bulle du nom dans la carte, dernier appui gagnant, appui dans le ciel sans réaction qui efface la bulle ; `f3-scenes-input` vérifie que clic, sélection de plage, étirement, « +N » et suppression marchent avec les scènes (desktop, après `scenesReady`, un seul chargement ; le déplacement avec sa scène est dans `f6-scenes`) et sur phone par taps avec les scènes dessinées (T129), le pointeur touchant toujours le calendrier et jamais l'overlay ; `f3-motion` (Story 3, `reducedMotion: 'no-preference'`) : lever de soleil (`data-fresh`, `animate-sunrise`, toute `getAnimations({ subtree: true })` finit avant 1000 ms puis on attend leurs `finished` — les animations CSS ne suivent pas `page.clock`), `data-pulse` après « Je viens » et le sélecteur « Qui vient » (rien au chargement), arrivée du personnage `data-walking="in"` avec un personnage de plus après « Je viens » (desktop et phone depuis T129, horloge installée, `hellfestOnlyData`, carte ouverte au clavier, `driveUntil`, disparue après `fastForward(2100)` + `runFor(100)`), toast de déplacement `animate-toast-rise` avec icône `animate-spin-once` et nom accessible « Annuler », survol desktop (balayage `background-position`, bouton levé), phone sans style de survol après un tap et appui `:active` mesuré par la largeur de la boîte (`scale` 0,97 est la propriété `scale`, pas `transform`), barres finales identiques à un onglet `emulateMedia({ reducedMotion: 'reduce' })` ; `f3-card` (Story 5, les gags 003 retirés par T108) : carte Hellfest dont le titre et « Qui vient » précèdent `data-scenes-ready="true"` du `card-stage` (un canvas dedans, au plus 2 sur la page, `aria-hidden`, 220 px, `data-characters` = participants, puis, sur le même chargement, scène de la carte = scène du calendrier pour La baignade et Automatique (deux festivals, semaines distinctes) ; sur phone, seul le casting de 15 (`@phone`)), sans WebGL en dégradé seul prêt sans canvas ; `f6-pixels` (006 T131, `@scenes`, `npm run scenes`, hors de `npm run e2e`, desktop, `deviceScaleFactor` 2, mouvement réduit : seule suite qui lit les pixels dessinés ; Le camp à 8 personnes, barres masquées après mesure : le cast ne change aucun pixel dans la bande des barres (moins 2 px de msaa) par différence avec la même scène sans personne, et un test par personne — recolorer cette personne déplace au moins 12 pixels, car les pas toon et la lumière changent la teinte d'une chemise et l'eau ou le décor partagent la palette, donc jamais de comparaison de couleur ; gros plan écrit dans `/tmp/ratatouille/bootstrap-fft-t/006/camp-8-closeup.png` ; ciels 014 T2 : Le camp sans personne, barres et contenu des cases masqués, a une bande de ciel nuit (médiane à 40 près du mélange haut/milieu, luminance < 80) et au moins 3 pixels d'étoile isolés loin de la lune, deux captures de la même donnée sont identiques octet pour octet, la bande de ciel du cercle égale à 1 près par canal la capture prise sur origin/main avant 014 (`tests/e2e/__fixtures__/014-cercle-sky.png`) ; le shader du ciel dessiné seul dans la page par `tests/support/sky-probe.ts` (importé depuis le serveur Vite, aucun décor devant la lune) : croissant en couleur de lune mordu en haut à droite pour camp et spin jam, disque plein pour la récré et la baignade, sans rayons (symétrie gauche/droite à 1,1 rayon), et densité d'étoiles semblable à 375 et 1920 px de large, aucune pour la baignade) ; `cross-tab` : un « Je viens » dans l'onglet A ajoute un personnage à la scène de distribution de ce festival dans l'onglet B ; `f7-picker` (feature 007, WebGL coupé sauf un test : sélecteur de tenue ouvert par « Personnage », flèches qui bouclent, annonce, « Enregistrer » écrit la tenue et rend le focus, « Annuler » / Escape / « Fermer » / clic dehors et « Au hasard » n'écrivent rien, ordre de tabulation, cibles de 44 px et pas de défilement horizontal, personne supprimée dans un autre onglet, objet inconnu gardé ; avec WebGL, aperçu dessiné et `data-outfit` qui suit) ; `f19-hair` (feature 019 : couleur de cheveux avancée jusqu'à Rose dans « Mon personnage », arrivée sur la scène du Hellfest (`data-outfits` finit par `|<hex>`) et gardée au rechargement ; `@phone` : « Enregistrer » visible et aperçu d'au moins 192 px avec la ligne « Cheveux »).
- `tests/sql/` (feature 004, `npm run test:sql`) : tests de la migration Supabase sur le conteneur jetable `fft-sql-test` (`postgres:17`, `127.0.0.1:54329`). `access` (aucun droit direct d'`anon` sur les tables, seules `fft_check` / `fft_pull` / `fft_push` sont exécutables, `fft_set_code` : 8 caractères, hash bcrypt et révocation des jetons, RLS sans politique, migration relancée une seconde fois sans rien casser), `check-lockout` (jeton sha256, verrou par client 5 → 900 s puis 1800 s, plafond 24 h, remise à zéro après 24 h ou après la fenêtre de 15 min, frein global à 100, aucun échec compté pendant un verrou, essais d'un même client évalués un à la fois (verrou consultatif : un bon code envoyé pendant le 5e échec non validé reste refusé, 10 essais simultanés comptent 5 échecs), lignes de plus de 24 h sans verrou purgées à l'échec suivant, jetons valides pendant les verrous, identité du client par `cf-connecting-ip` / `x-forwarded-for` / `x-real-ip`), `pull-push` (curseur, LWW strict, tombstones et cascade, plafond d'horloge, 201 changements, changements mal formés, jeton révoqué, format ISO en ms, pull bloqué pendant un push ouvert) et `scenarios`. Outils : `db.ts` (`freshDatabase`, `asAnon`, `connect`), `fft.ts` (appels et fabriques de `Change`).
- `tests/support/` : `big-data.ts` (`bigData()`, 50 festivals et 10 personnes, sans import Playwright, réexporté par `tests/e2e/fixtures.ts`), `fake-supabase.ts` (`FakeSupabase`, faux serveur en mémoire pour les tests unitaires et e2e) `fake-transport.ts` (`fakeTransport(fake)`, `Transport` du moteur sur le faux serveur), `fake-browser.ts` (`FakeTarget`, `fakeLocks`, `device(fake, options)` pour les tests du moteur de synchro) et `sync-scenarios.ts` (scénarios partagés exécutés contre le SQL et contre le faux, `tests/unit/sync-fake-scenarios.test.ts`).
- `tests/e2e/fixtures.ts` : jeu de données unique en version 2 (`people`, `festivals`, `SEED_NOW` = 1 juin 2027, `stamp` = `updatedAt` de chaque festival, personne et présence seedés ; une présence créée pendant un test porte `SEED_NOW.toISOString()`) et `seed()` qui écrit `localStorage` et fige l'horloge. `seed(page, { clock: 'install' })` installe une fausse horloge en pause (rAF et `performance.now` compris) pour piloter les scènes avec `page.clock.runFor` / `fastForward` ; défaut `'fixed'` (`setFixedTime`). Cette horloge est installée une heure avant `now` (`installClock`) puis mise en pause à `now` (`pauseClock`) : `pauseAt` ne recule jamais et l'horloge installée court en temps réel, une machine chargée la faisait dépasser `now` (« Cannot fast-forward to the past ») ; `seed-clock.spec.ts` le vérifie (pause exacte après du temps réel, `now` passé exact après chargement et rechargement, desktop et phone). Festival `hadra` seul dans sa semaine (12-18 juillet). `hellfestOnlyData` : Hellfest seul (Théo et Sam), visible au chargement sans défilement ; pour un test desktop de scènes sur horloge installée où aucune autre scène ne compte (T093 : moins de scènes construites et dessinées par pas).
- `tests/e2e/helpers.ts` : sélecteurs et actions partagés (`scroller`, `scrollTop`, `dayCell`, `bars`, `dialog`, `confirmDialog`, `cardStage`, `overlay`, `openCard` (attend « Modifier »), `openCardTitled` (attend le titre), `renameFestival`, pour l'écran Personnes et le sélecteur de tenue `peopleSheet`, `personRow`, `openPeople`, `picker`, `boxOf`, `theo`, `theoLook`, `arrow` (flèches du sélecteur), pour la synchro `syncStatus` et `codeField`, `calendarReady`, `holdCalendar`, `readAfterLateReload`, `storedData`, `storedFestival`, `scrollToWeek`, `scrollAndAwait`, et pour les gestes souris `center`, `onBar`, `barEdge`, `sameSpotIn`, `drag` — 10 mouvements par défaut, `drag(page, from, to, 3)` pour un test de scènes chargé) et, pour les scènes (feature 003), `scenesReady`, `sceneState`, `sceneStages`, `driveUntil`, `disableWebGL`, `loseContext` / `restoreContext`, `isSceneEngineRequest`, `trackSceneEngineRequests`, `holdSceneEngine` (requêtes du moteur retenues jusqu'à `release`, à appeler avant `page.goto`), et `hoverStage` (`SceneStageMarker` lit aussi `scene`, `cast`, `ambiance`, `walking`, `reaction` et `active` = `data-stage-active`), `sceneData` (tous viennent à tous les festivals), `looks` (`data-outfits` des scènes de distribution), `rgbOf` (`#RRGGBB` en `rgb(r, g, b)` calculé), pour les suites `@scenes` `captureStage` / `reopenWith` (scène de distribution capturée barres masquées, `StageCapture`) et `cardShot` (scène de la carte), et `sceneHeads` (lu tout de suite, `[]` tant que `scene-canvas` n'existe pas : dans `driveUntil` sur l'horloge en pause, un `locator.evaluate` qui attend le canvas bloquait les pas qui chargent le moteur et le créent, vérifié à chaque `openStage` de `f6-click`).

## Captures par fonctionnalité

Les règles de `shoot()` et des captures restent dans `tests/AGENTS.md`, « Captures ». Détail par fonctionnalité, déplacé de ce guide.

- Mandalas (020 T006) : `settled` et `shootDriven` figent à 0 ms les animations CSS `spin` (mandalas de l'en-tête et de l'écran du code, et aussi les spinners de synchro et de toast, dessinés à l'angle 0 ; pas celle du loader) par `freezeMandalas` : elles tournent sur l'horloge réelle, que `page.clock` ne tient pas, et changeaient l'en-tête d'une capture à l'autre.
- Horloge épinglée (020 T006, ré-enregistrement) : `shootDriven` appelle `pinClock` après ses attentes et avant `freeze` ; l'horloge en pause saute au prochain multiple de 10 s de temps de page (`fastForward` puis `runFor(100)`). La pose d'une scène dépend du temps de page absolu, et le nombre de pas de `driveUntil` avant `data-scenes-ready` suit la charge de la machine : sans épinglage, une même capture sortait dans des poses différentes d'un passage à l'autre. Le premier épinglage d'une page échoue s'il est dépassé (jamais de délai relevé). Une attente pilotée (`driveUntil` sur la scène de la carte, `hellfestCastBox`) se fait avant `shootDriven`, jamais dans `freeze` ; un test dont l'action est minutée (34 sortie du pointeur, 35 / 35b clic, 36 survol, 28 ajout, 29 « Je viens ») appelle `pinClock` juste avant cette action et passe `{ pin: false }`, comme 38 et 39 qui suivent l'épinglage de 37 ; 41 et la galerie appellent `pinClock` avant leur `runFor(600)`. `54c` saute 13,1 s après l'épinglage (les actes du cercle bouclent toutes les 20,2 s : 3 s dans la ronde suivante, 2,8 s pour la copie 1920). Sur phone, la position de défilement revient autrement après la feuille de la carte ou `scrollToWeek` (cause `scroll`, toute l'image comme boîte) : 13 captures n'ont aucune garde au pixel — `35-scene-click-reaction-phone`, les six `40-ambiance-*-calendar-phone` et leurs six découpes `-calendar-stage-phone` — et ne sont gardées que par `npm run poses` et les captures phone de la galerie (liste dans `contracts/verification.md`).
- Survol (006 R8) : `32-fifty-festivals` est sur horloge installée, une scène survolée sur desktop (le phone n'a pas de survol) ; `34-stage-easing` (desktop) capture une scène qui redescend de 30 à 12 images par seconde après la sortie du pointeur.
- Scènes 003 : `24-scenes-june`, `25-scenes-crossing-week`, `26-scene-dancefloor` ; Scènes 006 : `26-scene-<clé>` pour les sept clés (Hellfest enregistré avec cette scène, cinq personnes, semaine du 14 juin 2027), desktop et phone depuis T129. `35-scene-click-reaction` (T120 ; tap sur phone depuis T129) : Sam cliqué sur la scène du Hellfest (tête lue par `sceneHeads`), sa réaction 0,4 s plus tard sur horloge installée.
- Feature 004 : `40-code-screen` à `45-code-changed` (écran du code sur un faux, focus dans le champ), `46-sync-synced` et `47-sync-offline-pending` (calendrier d'un appareil rejoint), `47b-sync-offline-pending-768` (desktop seulement, 768×1024, `{ large: false }` : l'en-tête passe sur deux rangées au-dessus du calendrier, vérifié par les boîtes de `header` et `main`).
- Feature 007 (T156) : `53d-people-personnage` (bouton « Personnage » sur chaque ligne), `53-picker` (aperçu WebGL sur l'allure simple), `53b-picker-elf-hat-topless` (après les flèches), `53c-picker-no-webgl` (aperçu texte, nom le plus long) ; `settled` attend aussi `data-scenes-ready` de `outfit-preview`.
- Feature 007 (T163) : `50-outfit-<scène>-a|b` (deux distributions de `tests/support/outfit-casts.ts` qui portent ensemble les 18 accessoires, festival en cours), `51-item-<clé>` (aperçu du sélecteur à 2x), `52-outfit-<ambiance>` (carte, 2x), `54c-totem-set-aside` (horloge pilotée), `55-crowd-costly` (15 amis, ailes, totems, poi) ; `f7-pixels.spec.ts` (`@scenes`, `npm run scenes`) lit les pixels : aucun accessoire dans la bande des barres, pixels de torse par choix de haut.
- Feature 009 (T186) : `56-white-dots-*` (tout le monde torse nu : barres, fiches Nuits sonores et Hellfest), `57-topless-me-header|people`, `58-picker-topless|lime|chartreuse` (ligne « Haut », pastille blanche ou claire, 22 pastilles), `59-people-form-21-swatches`, `59b-cast-of-21` (21 amis, un par couleur, une scène), `60-light-dots-bars|card` (Jaune, Bleu ciel, Menthe, Lime, Moutarde, Chartreuse) ; `26c-topless-dot-*` vient de T177. Reprises : `53`, `53b` (pastille blanche), `53c`, `53d`, `54b`, `50-outfit-*`.
- Feature 012 (T4) : `61-picker-skin` (ligne « Peau » en tête, teinte 7 choisie, l'aperçu la porte) et `61b-picker-skin-680` (desktop seulement, 680 px : les 8 pastilles passent sur deux lignes), `62-skin-tones-during|after` et leur `-stage` (huit amis, une teinte chacun, carte à 2x ; `after` est le tas de dormeurs). Spec `f12-skin.spec.ts` : la teinte choisie arrive sur la scène (`data-outfits` finit par `|<hex>`) et tient au rechargement ; sur phone « Enregistrer » reste visible et l'aperçu fait au moins 192 px.
- Feature 019 (T4) : `63-picker-hair` (ligne « Cheveux » avancée jusqu'à Rose, l'aperçu la porte), `64-hair-colours-during|after` et leur `-stage` (onze amis, une couleur de cheveux chacun dans l'ordre de la ligne, haut-de-forme et oreilles de chat sur trois anciennes couleurs, carte à 2x). Spec `f19-hair.spec.ts` : la couleur choisie arrive sur la scène (`data-outfits` finit par `|<hex>`) et tient au rechargement ; sur phone (`@phone`, `test.skip` hors du projet `phone`) « Enregistrer » reste visible et l'aperçu fait au moins 192 px.

## Specs des fonctionnalités 009 à 019

Chaque dossier `specs/<NNN-…>/` ; les fonctionnalités 011 à 015 et 017 à 019 n'ont qu'un `plan.md` (ou `design.md`) et parfois un `spec.md`.

- [009 shirt-dot-colour](../../../../specs/009-shirt-dot-colour/spec.md) : la couleur du haut devient celle du point (spec, plan, quickstart, contrats).
- [010 phone-top-scene](../../../../specs/010-phone-top-scene/spec.md) : la scène du haut fluide sur phone (spec, plan, quickstart, `performance.md`).
- [011 unicorn-backpack](../../../../specs/011-unicorn-backpack/spec.md) : le sac licorne vu de face (spec, plan).
- [012 skin-tone](../../../../specs/012-skin-tone/design.md) : ligne « Peau » du sélecteur (design, plan).
- [013 sleep-pile-visible](../../../../specs/013-sleep-pile-visible/design.md) : le tas de dormeurs visible (design, plan).
- [014 scene-skies](../../../../specs/014-scene-skies/design.md) : un ciel par scène (design, plan, `mockup-skies.html`).
- [015 star-beanie](../../../../specs/015-star-beanie/spec.md) : le « Bonnet étoile » (spec, plan).
- [016 pwa-offline-install](../../../../specs/016-pwa-offline-install/spec.md) : app installable et hors ligne (spec, plan, quickstart, contrats).
- [017 faster-tests](../../../../specs/017-faster-tests/design.md) : suite e2e plus rapide (design, plan, `baseline-e2e.json`).
- [018 quick-tests](../../../../specs/018-quick-tests/design.md) : `npm run quick` (design, plan).
- [019 hair-colour](../../../../specs/019-hair-colour/design.md) : ligne « Cheveux » du sélecteur (design, plan).
