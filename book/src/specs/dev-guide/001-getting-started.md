# Démarrage

## Prérequis

- Node 24 et npm.
- Navigateur Chromium de Playwright, une fois : `npx playwright install chromium`
  (sur une distribution non reconnue par Playwright, voir `.agents/skills/e2e-test-execution/SKILL.md`).

## Installer et lancer

```bash
npm install
npm run dev          # http://localhost:5173
```

Vite 8 refuse de lancer un second serveur de dev pour le même projet (« Found another Vite dev process »). Réutiliser celui qui tourne sur http://localhost:5173, ou forcer un autre port : `npm run dev -- --port 5174 --bypass-lock`.

## Build de production

```bash
npm run build        # tsc -b && vite build -> dist/
npm run preview      # sert dist/ sur http://localhost:4173
```

L'app est un ensemble de fichiers statiques : `dist/` peut être servi par n'importe quel serveur web.

## Vérifier l'installation

```bash
npm run typecheck
npm run test
npm run e2e
npm run pwa          # app hors ligne et installable, sur le build de production
```

Scénarios manuels par story : [quickstart.md](../../../../specs/001-festival-calendar-ui/quickstart.md).

## Deployment

`.github/workflows/ci.yml` runs `npm run typecheck`, `npm run test` and `npm run test:sql` (Docker on the runner) (job `check`) on every pull request and push. On `main` (push, or the "Run workflow" button in the Actions tab), job `build` builds with `--base=/festival-friend-tracker/`, passing the repository variables `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY` (unset: a local-only site without sync), runs `node scripts/check-bundle.mjs` (fails on a Supabase secret key in `dist/`, or on a service worker that caches another site or takes over open pages) and uploads `dist/` once, then job `deploy` publishes it to GitHub Pages (https://vatheo.github.io/festival-friend-tracker/). If only `deploy` fails (a GitHub hiccup), "Re-run failed jobs" reuses the same upload; for a fresh build, use "Run workflow". Deployments never overlap (concurrency group). The site is static and installable; after the first visit it opens offline ([Offline Launch and Install](../architecture/070-offline-install.md)). Each device keeps its copy in `localStorage`; a configured build also syncs it with the group's Supabase project ([owner guide](004-supabase-setup.md)).
