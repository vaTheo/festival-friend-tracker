# Quickstart: check the installable offline app (016)

## 1. Automated

```bash
npm run typecheck
npm run test            # pwa-manifest, app-icons
npm run pwa             # build + check-bundle (worker guards) + @pwa e2e, desktop + phone
npm run e2e             # unchanged suites (no worker on the dev server)
npm run perf            # budgets unchanged, worker blocked
npm run screenshots     # includes the icon captures
```

Expected: all green; `check-bundle` prints its worker checks; `test-results/screenshots/` holds the icon captures.

## 2. Icons (owner review, SC-006)

Open the `pwa-icons-*` captures: full icon at 512/180/48 px, simplified icon at 32/16 px, on sand and on ink, and in a round crop. The three friends and the sun stay whole in the round crop.

## 3. Offline by hand (production preview)

```bash
npm run build && npm run preview
```

Open http://localhost:4173, wait a few seconds, then in DevTools > Application > Service workers check "activated"; tick "Offline" in the Network panel and reload: the calendar appears, a scene plays, a new festival survives a second reload. DevTools > Application > Manifest shows no warning (SC-004).

## 4. Real devices after deploy (owner)

- **Android, Chrome**: open the site, menu > "Ajouter à l'écran d'accueil" / "Installer l'application"; open from the home screen: full screen, friends icon. Airplane mode, relaunch: the calendar opens.
- **Laptop, Chrome or Edge**: install icon in the address bar; the app opens in its own window.
- **iPhone, Safari**: share > "Sur l'écran d'accueil". The installed app starts with its own storage (spec Assumptions): type the group code to bring the data back.
- **Update**: after the next deploy, close the app fully, open it twice: the new version runs, data intact.
