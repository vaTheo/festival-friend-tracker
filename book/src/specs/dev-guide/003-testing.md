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
helpers importés compris, sauf une courte liste admise avec sa raison (`shell`, dont tout changement
lance déjà le passage complet ; `f3-webgl-smoke`, qui vérifie le navigateur sur une page vide). Il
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
  barre ouvre sa fiche. La bulle de nom attend T121 (`test.fixme`) ; phone : toucher un jour lance
  la plage comme avant, scènes coupées jusqu'à T129.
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
