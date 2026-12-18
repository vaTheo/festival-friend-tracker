---
name: e2e-test-execution
description: Run the Playwright end-to-end tests of festival-friend-tracker (projects desktop and phone, @screenshots and @perf tags, French locale). Use when running, debugging or adding an e2e test, refreshing the screenshot loop, or installing Playwright browsers on this machine.
---

# E2E test execution (Playwright)

## When to use

- Lancer ou déboguer un test de `tests/e2e/`.
- Régénérer les captures après un changement d'UI.
- Mesurer la performance (SC-004) sur le build de production.
- Installer ou réparer les navigateurs Playwright.

## Boucle de vérification frontend (obligatoire)

Pour tout changement frontend (règle de `AGENTS.md`, « Testing Guidelines ») :
1. `npm run quick` à chaque commit : specs liées aux fichiers changés (ou passage complet), tout doit passer.
2. Changement visible : `npm run screenshots`, captures de chaque écran et état touchés en desktop (1280×800 et 1920×1080) et téléphone (375×812). Si un état touché n'a pas de capture, l'ajouter dans `tests/e2e/screenshots.spec.ts`.
3. Ouvrir chaque capture concernée (outil Read) : mise en page, débordement à 375 px, libellés français, focus, lisibilité.
4. Corriger ce qui ne va pas et recommencer depuis l'étape 1 jusqu'à ce que ce soit propre.
5. Une fois, avant la PR : `npm run e2e` complet et la CI verte.

Faire attention à l'UI et à l'UX pendant tout le développement, pas seulement à la fin.

## Commandes disponibles

### `npm run quick` - passage rapide avant un commit (feature 018)
`tsc -b`, `vitest related --run` sur les fichiers de code changés (plus la garde `e2e-links` si une spec ou un fichier de feature change ; toute la suite unitaire en passage complet), puis Playwright (même filtre de tags que `npm run e2e`, desktop et phone) sur les seules specs liées aux fichiers changés depuis la base commune avec `origin/main` (commités ou non, plus les fichiers non suivis). Un fichier qui touche tout (store, coquille, `fixtures.ts`, `helpers.ts`, configs, lockfile) ou un fichier de `src/` sans spec liée lance `npm run e2e` complet ; un changement de docs seul ne lance aucun e2e. Règles : `book/src/specs/dev-guide/003-testing.md`, « Passage rapide ».
```bash
npm run quick -- --list               # affiche le choix et la raison de chaque spec, sans rien lancer
FFT_DEV_PORT=5185 npm run quick       # dans un second worktree, comme npm run e2e
npm run quick -- --base <ref>         # autre base que origin/main
```
Base absente (`origin/main` inconnue dans le worktree) : la commande s'arrête et demande `git fetch origin`.

### `npm run e2e` - suite fonctionnelle (avant la PR et la fusion)
Tous les tests sauf `@screenshots`, `@perf`, `@bench`, `@scenes`, `@gallery` et `@pwa`, projet `desktop` (1280×800) ; le projet `phone` (375×812) ne passe que les tests tagués `@phone` (son `grep` dans `playwright.config.ts` garde aussi les suites taguées). Taguer `@phone` un test de mise en page phone, de toucher, du boost tactile ou qui branche sur `testInfo.project.name` (règle dans `tests/AGENTS.md`).
```bash
npm run e2e

# Un fichier, un projet
npx playwright test tests/e2e/us2-add.spec.ts --project=desktop

# Filtrer par nom de test
npx playwright test -g "Je viens"
```

### `npm run screenshots` - boucle de captures
Données figées (`tests/e2e/fixtures.ts`, date 1 juin 2027), chaque état aux deux tailles.
```bash
npm run screenshots
ls test-results/screenshots/    # <état>-desktop.png, <état>-desktop-1920.png, <état>-phone.png
```
`shoot()` attend `document.fonts.ready`, deux images (une copie 1920 garde les mêmes scènes, donc `data-scenes-ready` reste vrai : sans ces images la passe de mesure n'a pas encore redessiné et une scène animée sort étirée) et `scenesReady` (dès que `scene-overlay` existe), puis copie chaque état desktop en 1920×1080. Pour une capture prise bouton enfoncé, passer `{ large: false }` et ajouter une passe « at 1920×1080 » au test (voir 06, 19, 20) ; au-delà de trois captures par test, découper le test (le délai de 30 s ne s'allonge pas).
Ouvrir chaque image concernée (outil Read) avant de déclarer un travail d'UI terminé.

### `npm run perf` - performance sur le build de production
`vite build`, puis `node scripts/check-bundle.mjs` (échoue sur une clé secrète Supabase dans `dist/` ; lit `dist/.vite/manifest.json` ; échoue si `three`, ou le moteur de scènes une fois créé, est atteignable depuis l'entrée sans `import()` dynamique ; argument optionnel : autre répertoire de build), puis `E2E_PREVIEW=1` sert `dist/` sur le port de preview (`FFT_PREVIEW_PORT`, défaut 4173) et lance `@perf` avec un seul worker.
```bash
npm run perf
```
- Un autre `vite preview` de ce projet bloque celui de Playwright, même sur un autre port : voir « Ports et serveurs occupés » plus bas.
- Dans un test `@perf`, ne pas attendre avec `getByText` : chaque essai lit le texte des ~735 cellules du calendrier et ce temps est mesuré. Préférer un sélecteur CSS ciblé (`[data-sonner-toast]`) ou une mesure dans la page.
- `perf.spec.ts` (T061) : `reducedMotion: 'no-preference'` et `trace: 'off'` pour tout le fichier (la trace photographie le DOM à chaque action et ajoutait ~150 ms par chargement) ; « load to first bar » horodaté par la page (boucle rAF + `page.exposeFunction`), pas par les relances de `expect` (paliers de 100 / 250 / 500 ms) ; attente de `data-scene-state="running"` (desktop, après `hoverStage` sur une scène visible depuis T090) ou `off` (phone) avant défilement et glisser ; SC-011 compare la médiane des 5 à `BASELINE_MEDIAN × 1,10` par projet.
- Comparer à la référence SC-011 sous la même charge : un worktree jetable du commit de référence (`git worktree add --detach <scratchpad>/base 24b4d16`, `npm ci` dedans), on y recopie la fonction de mesure, puis on alterne `E2E_PREVIEW=1 npx playwright test --grep "load, scroll" --workers 1` entre ce worktree et le dépôt (après un `vite build` de chaque côté). Supprimer le worktree ensuite (`git worktree remove`).
- Arrêter un `preview` que l'on a lancé : par son PID (`ss -ltnp`), jamais par `pkill -f` (voir « Ports et serveurs occupés »).

### `npm run pwa` - installation et hors ligne (feature 016)
Build avec `VITE_SUPABASE_URL=https://fft-e2e.supabase.test` et `VITE_SUPABASE_KEY=sb_publishable_e2e` (l'appareil rejoint et l'écran du code tournent sur le preview), `node scripts/check-bundle.mjs`, puis `E2E_PREVIEW=1 playwright test --grep @pwa --workers 2` sur `dist/` servi en 4173. Le serveur de dev n'enregistre aucun worker, donc jamais de `@pwa` sur le dev.
```bash
npm run pwa
```
- Supabase est simulé sur tout le contexte par `mockSupabase(context, fake)` (le worker n'est pas vu par `page.route`).
- Le test de mise à jour réécrit `dist/sw.js` sur le disque (la vérification de mise à jour du navigateur contourne les routes Playwright) et le restaure dans `finally` ; desktop seulement, relance jusqu'à deux fois. Ne pas lancer deux runs sur le même `dist/` (`pwa` et `perf` s'écrasent).
- L'installabilité passe par CDP (`Page.getInstallabilityErrors`, `Page.getAppManifest`) et un fetch de chaque icône déclarée : Chromium ne les télécharge pas pour son rapport.
- `perf.spec.ts` et `perf-scenes.spec.ts` posent `serviceWorkers: 'block'`.

### Règle de choix

| Situation | Commande |
|-----------|----------|
| TDD / debug d'un test précis | `npx playwright test <fichier> --project=desktop` |
| Avant un commit | `npm run quick` |
| Avant d'ouvrir ou de fusionner la PR | `npm run e2e` (et la CI verte) |
| Changement visible d'UI | `npm run screenshots` + relecture des images |
| Performance, 50 festivals / 10 personnes | `npm run perf` |
| Worker, manifeste, icônes, hors ligne | `npm run pwa` |

## Ports et serveurs occupés

Règle unique ; les autres documents y renvoient. Source : `playwright.config.ts` (`webServer`) et le verrou de commande de Vite.

- `FFT_DEV_PORT` (défaut 5173) et `FFT_PREVIEW_PORT` (défaut 4173) fixent le port du `webServer` et le `baseURL`. Le `webServer` lance `npm run dev -- --port <port> --strictPort` (ou `preview` pour `npm run perf` / `bench` / `pwa`) : si le port est pris par un autre programme, Vite échoue au lieu d'en changer. Hors CI, un serveur déjà ouvert sur ce port est réutilisé tel quel.
- Avant un run : `ss -ltnp | grep -E ':5173|:4173'`. Un serveur d'un autre checkout ou d'une autre session sur le port visé serait réutilisé sans erreur et le run testerait l'autre code (autre `node_modules/.vite`). Dans un second worktree, toujours d'autres ports : `FFT_DEV_PORT=5183 FFT_PREVIEW_PORT=4183 npm run e2e` (aucune config temporaire n'est nécessaire).
- Verrou de Vite : un autre `vite dev` (ou `vite preview`) du même projet, même racine, même config, même mode, fait échouer le `webServer` (« Found another Vite dev process »), quel que soit son port ; changer de port ne le contourne pas. Si ce serveur est celui de ce checkout, pointer `FFT_DEV_PORT` (ou `FFT_PREVIEW_PORT`) sur son port : Playwright le réutilise. Sinon, attendre ou demander à la personne qui l'a lancé de l'arrêter. `--bypass-lock` existe dans Vite, mais le `webServer` ne le passe pas.
- Ne jamais arrêter un serveur qu'on n'a pas lancé soi-même (surtout celui que la personne regarde sur 5173). Arrêter un serveur qu'on a lancé : par son PID (`ss -ltnp`), jamais `pkill -f "vite …"`, dont le motif tue aussi le shell qui lance la commande.

## Notes

- Synchro (feature 004) : le `webServer` reçoit `VITE_SUPABASE_URL=''` et `VITE_SUPABASE_KEY=''` (l'environnement du processus l'emporte sur un `.env.local`), donc chaque run est un build local sans synchro. Une spec qui veut la synchro pose la surcharge de dev `window.__FFT_SYNC_CONFIG__` par `enableSync(page)` (URL `https://fft-e2e.supabase.test`) puis `mockSupabase(page, fake)` de `tests/e2e/supabase-mock.ts` : chaque appel RPC est servi par un `FakeSupabase` en mémoire, et toute requête hors origine fait échouer le test. Jamais un vrai projet Supabase. Deux appareils : `newDevice(browser, testInfo)` ; hors ligne : `fake.offline` puis l'évènement `online` ; intervalle de 30 s : horloge installée (`openJoined`).
- Locale : `locale: 'fr-FR'` ne suffit pas pour les champs date et heure ; la config passe `LANG=fr_FR.UTF-8` et `LANGUAGE=fr` au navigateur. Ne pas retirer ces variables.
- Loader de page (T082) : sur desktop avec `reducedMotion: 'no-preference'`, `page-loader` couvre la page jusqu'au premier `data-scenes-ready="true"` (ou 5 s de temps de page, ou le premier appui) ; il est `pointer-events: none`, les clics passent. Une capture attend qu'il ait disparu (`settled`, `shootDriven`).
- Mouvement : `reducedMotion: 'reduce'` par défaut (runs déterministes). Une spec qui mesure une animation se met en `test.use({ reducedMotion: 'no-preference' })` en tête de fichier ou de `describe` (`f3-motion`, `perf`, `f6-scenes`, `f3-robust`, `screenshots`), jamais en changeant la config ; pour basculer en cours de test, `page.emulateMedia({ reducedMotion })`.
- WebGL : `launchOptions.args: ['--enable-unsafe-swiftshader']` donne un contexte WebGL2 en headless sans GPU. Ne pas retirer ce flag : le Chromium actuel a encore un repli SwiftShader implicite, mais `f3-webgl-smoke.spec.ts` (desktop) attrapera sa disparition.
- WebGL coupé par défaut dans `seed()` (006 R19) : une spec de scènes passe `seed(page, { webgl: true })`.
- Sans WebGL : `disableWebGL(page)` avant `page.goto` (script d'init, `getContext('webgl'|'webgl2')` renvoie `null`). Perte de contexte : `loseContext(page)` puis `restoreContext(page)` (extension `WEBGL_lose_context` du `scene-canvas`, gardée sur `window` car un contexte perdu ne la rend plus).
- Captures : toujours par `shoot()` (1280×800 + copie 1920×1080 en desktop, 375×812 en phone) ou `shootDriven()` sur horloge installée ; une capture écrite à la main attend d'abord `scenesReady(page)` (ou `driveUntil` sur `data-scenes-ready` si l'horloge est en pause).
- Scènes : lire l'état sur `scene-overlay` (`sceneState`, `scenesReady`), jamais sur le canvas (seule exception : `cellsShowingPixels` de `f3-robust`, captures de cellules vides contre une scène restée affichée) ; `isSceneEngineRequest` couvre les URL du serveur de dev et celles du build `E2E_PREVIEW=1`. Un test qui veut des scènes `running` stables (mouvement autorisé) part de `seed(page, { clock: 'install' })` et avance l'horloge par pas de 100 ms tant qu'une condition n'est pas vraie (`driveUntil` de `helpers.ts`, budget compté en temps de page, 50 pas par défaut, pas en temps réel : sous six workers un seul `runFor(100)` qui compile les shaders peut durer plusieurs secondes et épuisait un `expect.poll`) : depuis T061 le gouverneur compte aussi les images en retard, et avec six workers SwiftShader il passerait en `still` en quelques secondes. Gouverneur : envelopper `performance.now` (saut de 20 ms par appel : au-dessus des 12 ms de budget, sous les 48 ms qui sautent le niveau 1) puis `page.clock.runFor` (test « slow frames »).
- Micro-animations (`f3-motion`) : durée par `getAnimations({ subtree: true })` et `effect.getComputedTiming().endTime`, lue dans un `page.waitForFunction` dès la première image où l'animation existe (une pulsation de 500 ms peut être finie au tour suivant sous six workers), fin par `Promise.all(anims.map(a => a.finished))` dans `page.evaluate` (les animations CSS ignorent `page.clock`) ; le `scale` Tailwind 4 ne touche pas `transform`, mesurer la boîte ; sur phone, `page.mouse.down` suffit à poser `:active`.
- Mouvement (006 R8) : une scène avec au moins un ami anime sans survol (12 images par seconde), la scène survolée monte à 30 (`hoverStage`) ; une scène vide reste figée. Plus d'intro ni de saut : `running` vient dès qu'une scène avec amis est visible. Marqueurs : `data-scene`, `data-cast`, `data-ambiance`, `data-walking`, `data-reaction`, `data-stage-active`. Spec : `f6-scenes.spec.ts` ; capture `34-stage-easing`.
- Durée d'un test de scènes desktop (T093) : < ~15 s sous six workers. Couper le travail : `hellfestOnlyData` de `fixtures.ts` (Hellfest seul, visible au chargement, pas de `scrollToWeek`), `fastForward` puis `runFor(100)`, carte ouverte au clavier si aucune scène ne doit être survolée, `drag(page, from, to, 3)`. Mesurer avant/après : `npx playwright test <specs> --project desktop --workers 6 --repeat-each 2 -g '<titres>'`, serveur chaud. Un banc trop long se découpe (`test.describe.configure({ mode: 'serial' })`, page partagée ouverte dans `beforeAll`), jamais `test.setTimeout`.
- Artefacts Playwright (traces, `.playwright-artifacts-*`) : `test-results/pw-<port>/`, un dossier par `FFT_DEV_PORT` (ou `FFT_PREVIEW_PORT`). Deux agents dans le même worktree prennent chacun leur port, sinon leurs runs s'effacent mutuellement les traces ; une capture seule (`--grep '<état>'`) ne vide plus `test-results/screenshots/`.
- Capture d'un `card-stage` animé (31) : `shootDriven` sur horloge installée. Ordre de la carte : `MutationObserver` installé avant le clic sur `[data-testid=card-stage]`.
- `three` est pré-bundlé (`optimizeDeps: { include: ['three'] }` dans `vite.config.ts`) : sinon le premier `import()` du moteur fait réoptimiser Vite et recharger la page en plein test. Après tout changement de dépendances (`npm install` qui touche `package-lock.json`, mise à jour de `three`), arrêter le serveur de dev, `rm -rf node_modules/.vite`, puis relancer les e2e.
- Tags : `@screenshots`, `@perf`, `@bench` et `@scenes` sont dans le titre du test ; `npm run e2e` les exclut avec `--grep-invert`. `npm run bench` lance le banc des scènes (`tests/e2e/perf-scenes.spec.ts`, build servi, desktop, un worker) qui rapporte dans `test-results/perf-scenes.json` sans jamais échouer sur un chiffre. `npm run scenes` lance la suite de pixels `@scenes` (`tests/e2e/f6-pixels.spec.ts`, dev server, desktop, un worker, `deviceScaleFactor` 2, une dizaine de chargements WebGL logiciel, ~1,5 min) : rien du cast dans la bande des barres, un changement de couleur par personne qui déplace des pixels ; gros plans dans `/tmp/ratatouille/bootstrap-fft-t/006/`.
- Installation des navigateurs : `npx playwright install chromium`. Sur une distribution que Playwright ne reconnaît pas (ici LMDE 7, détectée comme ubuntu20.04), forcer la plateforme :
  ```bash
  PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64 npx playwright install chromium
  ```
- Échec : `npx playwright show-report` ouvre le rapport HTML (`playwright-report/`) ; les traces sont gardées en cas d'échec (`test-results/pw-<port>/`).
- Date : jamais la date réelle ; `seed(page, { now })` fige l'horloge avec `page.clock.setFixedTime`.
