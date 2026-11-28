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
1. `npm run e2e` : tout doit passer.
2. `npm run screenshots` : captures de chaque écran et état touchés en desktop (1280×800 et 1920×1080) et téléphone (375×812). Si un état touché n'a pas de capture, l'ajouter dans `tests/e2e/screenshots.spec.ts`.
3. Ouvrir chaque capture concernée (outil Read) : mise en page, débordement à 375 px, libellés français, focus, lisibilité.
4. Corriger ce qui ne va pas et recommencer depuis l'étape 1 jusqu'à ce que ce soit propre.

Faire attention à l'UI et à l'UX pendant tout le développement, pas seulement à la fin.

## Commandes disponibles

### `npm run e2e` - suite fonctionnelle (à préférer avant un commit)
Tous les tests sauf `@screenshots` et `@perf`, projets `desktop` (1280×800) et `phone` (375×812).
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
`shoot()` attend `document.fonts.ready` et `scenesReady` (dès que `scene-overlay` existe), puis copie chaque état desktop en 1920×1080. Pour une capture prise bouton enfoncé, passer `{ large: false }` et ajouter une passe « at 1920×1080 » au test (voir 06, 19, 20) ; au-delà de trois captures par test, découper le test (le délai de 30 s ne s'allonge pas).
Ouvrir chaque image concernée (outil Read) avant de déclarer un travail d'UI terminé.

### `npm run perf` - performance sur le build de production
`vite build`, puis `node scripts/check-bundle.mjs` (lit `dist/.vite/manifest.json` ; échoue si `three`, ou le moteur de scènes une fois créé, est atteignable depuis l'entrée sans `import()` dynamique ; argument optionnel : autre répertoire de build), puis `E2E_PREVIEW=1` sert `dist/` sur le port 4173 et lance `@perf` avec un seul worker.
```bash
npm run perf
```
- Un autre `vite preview` de ce projet (même sur un autre port) bloque celui de Playwright (« Found another Vite preview process ») : l'arrêter, ou lancer le sien avec `--bypass-lock`.
- Dans un test `@perf`, ne pas attendre avec `getByText` : chaque essai lit le texte des ~735 cellules du calendrier et ce temps est mesuré. Préférer un sélecteur CSS ciblé (`[data-sonner-toast]`) ou une mesure dans la page.

### Règle de choix

| Situation | Commande |
|-----------|----------|
| TDD / debug d'un test précis | `npx playwright test <fichier> --project=desktop` |
| Avant un commit | `npm run e2e` |
| Changement visible d'UI | `npm run screenshots` + relecture des images |
| Performance, 50 festivals / 10 personnes | `npm run perf` |

## Notes

- Serveur : `playwright.config.ts` lance `npm run dev -- --port 5173 --strictPort` et réutilise un serveur déjà ouvert sur 5173 (hors CI). Ne pas tuer le serveur de dev de l'utilisateur. Si 5173 est pris par une autre session, ne pas le réutiliser : config temporaire (hors dépôt) qui étend `playwright.config.ts` avec `baseURL` et `webServer` sur un autre port, `reuseExistingServer: false` et `npm run dev -- --port <p> --strictPort --bypass-lock` (Vite refuse sinon un second serveur du même projet).
- Locale : `locale: 'fr-FR'` ne suffit pas pour les champs date et heure ; la config passe `LANG=fr_FR.UTF-8` et `LANGUAGE=fr` au navigateur. Ne pas retirer ces variables.
- Mouvement : `reducedMotion: 'reduce'` par défaut (runs déterministes). Une spec qui mesure une animation se met en `test.use({ reducedMotion: 'no-preference' })`.
- WebGL : `launchOptions.args: ['--enable-unsafe-swiftshader']` donne un contexte WebGL2 en headless sans GPU. Ne pas retirer ce flag : le Chromium actuel a encore un repli SwiftShader implicite, mais `f3-webgl-smoke.spec.ts` (desktop) attrapera sa disparition.
- Scènes : `seed(page, { clock: 'install' })` pour piloter rAF et `performance.now` avec `page.clock` ; lire l'état sur `scene-overlay` (`sceneState`, `scenesReady`), jamais sur le canvas ; `isSceneEngineRequest` couvre les URL du serveur de dev et celles du build `E2E_PREVIEW=1`. Gouverneur : charger la page normalement, puis `page.clock.install` + `pauseAt` en cours de test, envelopper `performance.now` (saut à chaque appel) et avancer par `page.clock.runFor` : le test compte des images au lieu d'attendre du temps réel (test « slow frames » de `f3-robust`).
- `three` est pré-bundlé (`optimizeDeps.include` dans `vite.config.ts`) ; après une mise à jour de `three`, supprimer `node_modules/.vite` une fois, serveur de dev arrêté, avant de relancer les e2e.
- Tags : `@screenshots` et `@perf` sont dans le titre du test ; `npm run e2e` les exclut avec `--grep-invert`.
- Installation des navigateurs : `npx playwright install chromium`. Sur une distribution que Playwright ne reconnaît pas (ici LMDE 7, détectée comme ubuntu20.04), forcer la plateforme :
  ```bash
  PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64 npx playwright install chromium
  ```
- Échec : `npx playwright show-report` ouvre le rapport HTML (`playwright-report/`) ; les traces sont gardées en cas d'échec (`test-results/`).
- Date : jamais la date réelle ; `seed(page, { now })` fige l'horloge avec `page.clock.setFixedTime`.
