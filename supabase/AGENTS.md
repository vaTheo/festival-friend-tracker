# Obligations pour `supabase/`

Ce dossier est la **seule définition du backend** : tout ce que le projet Supabase contient (tables, fonctions, droits) vient de `supabase/migrations/`, jamais d'un réglage fait à la main dans la console. Le fonctionnement est décrit dans `book/src/specs/architecture/060-sync-server.md` ; la mise en place par la personne qui tient le projet dans `book/src/specs/dev-guide/004-supabase-setup.md`. Ne pas les recopier ici.

## Ajouter une migration

- Nouveau fichier `supabase/migrations/<AAAAMMJJHHMMSS>_<sujet>.sql` (comme `20261129000000_fft_sync.sql`) ; ne pas réécrire un fichier déjà appliqué sur un projet réel.
- Les fichiers sont joués dans l'ordre alphabétique, et `tests/sql/access.test.ts` rejoue tout une seconde fois : chaque migration doit pouvoir être relancée sans erreur ni perte (`create ... if not exists`, `create or replace`, `drop function if exists` pour un ancien profil de fonction).
- Fonctions seulement : les tables restent privées (RLS activée, aucune policy, aucun droit pour les rôles de l'API). Le client n'appelle que des fonctions `security definer ... set search_path = ''`.
- Droits : toute nouvelle fonction est exécutable par `public`, `anon` et `authenticated` par défaut. Ajouter-la à la liste du `revoke execute` en fin de fichier ; ne l'accorder à `anon` que si le client doit l'appeler (aujourd'hui seulement `fft_check`, `fft_pull`, `fft_push`).
- Mettre à jour `tests/sql/` (y compris la liste `PUBLIC_FUNCTIONS` de `access.test.ts` si les fonctions publiques changent) et la page `060-sync-server.md` dans le même commit. Un changement de contrat ou de format de synchro passe par `specs/`.

## Tests

- `npm run test:sql` : Vitest avec `vitest.sql.config.ts`. Demande Docker : un conteneur jetable `fft-sql-test` (`postgres:17`, `127.0.0.1:54329`) est créé puis arrêté (`tests/sql/global-setup.ts`). Un conteneur `fft-sql-test` resté en route est supprimé au démarrage ; si le port 54329 est pris par autre chose, le libérer.
- Lancer ce test quand `supabase/` ou `tests/sql/` change ; la CI le lance dans le job `check`.
- Aucun test n'appelle un vrai projet Supabase : faux transport en unitaire, `page.route` en e2e, conteneur jetable pour le SQL.

## Secrets

- Le code du groupe se règle avec `select public.fft_set_code('<code>')` dans l'éditeur SQL de Supabase, en tant que `postgres`. Il n'est **jamais** écrit dans le dépôt (ni migration, ni test, ni exemple réel, ni `.env.example`) ; les tests utilisent un code de test local à `tests/sql/fft.ts`.
- Seule la clé publiable (`VITE_SUPABASE_KEY`) peut entrer dans le bundle ; jamais la clé secrète.
