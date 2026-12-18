---
name: stored-format-change
description: Change the stored format of festival-friend-tracker (the `fft:data` document, `fft:me`, `fft:sync`) safely. Use when adding, renaming or removing a stored field, bumping the document version, writing a migration, or changing what is pushed to the sync backend.
---

# Changer le format stocké

Politique (dans `AGENTS.md`) : tout changement du format stocké incrémente `version`, la lecture des anciennes données reste possible, et des données illisibles ne sont jamais écrasées (sauvegarde `fft:data:backup-*`). Ce skill donne l'ordre des fichiers. En cas de doute, le contrat `specs/001-festival-calendar-ui/contracts/storage.md` tranche.

## Où vit quoi

- `src/domain/types.ts` : `AppData` et `DATA_VERSION` (aujourd'hui 4).
- `src/domain/schema.ts` : schémas zod du document stocké (les champs inconnus sont ignorés ; une valeur inconnue d'un champ ouvert, comme `outfit`, est gardée).
- `src/storage/keys.ts` : noms des clés (`fft:data`, `fft:me`, `fft:sync`, préfixes de sauvegarde), messages, types du store.
- `src/storage/read.ts` : lecture, migration (`readData`, `migrateV1`), sauvegarde de l'illisible, version plus récente en lecture seule. Chargement ne réécrit jamais ; la sauvegarde suivante écrit la version courante.
- `src/storage/store.ts` : le store vivant, seul module qui nomme `window.localStorage`.
- `src/sync/` : ce qui part vers le serveur (`diff.ts`, `schema.ts`, `merge.ts`) ; l'état `fft:sync` a son propre schéma (`version: 1`) dans `src/sync/schema.ts`.

## Procédure

1. **Spec d'abord.** Écrire le delta dans `specs/<NNN-feature>/` : `data-model.md` (champ, valeur absente, valeurs possibles) et `contracts/storage.md` (version, lecture des versions précédentes, écriture). Cycle : skill `spec-cycle`. Préférer un champ optionnel (« absent = comportement d'avant ») ; incrémenter `version` quand un lecteur plus ancien ne pourrait pas relire le document sans perte.
2. **Version et type.** Ajouter le champ à `src/domain/types.ts` ; monter `DATA_VERSION` ; un champ optionnel n'est jamais `null` ni une clé `undefined` explicite.
3. **Schéma.** Mettre à jour `src/domain/schema.ts` (le schéma courant lit aussi les versions intermédiaires qui ont la même forme). Une forme réellement différente reçoit un schéma d'ancienne version, comme `appDataV1Schema`.
4. **Migration.** Dans `src/storage/read.ts`, `readData` : brancher la nouvelle version (une version qui ne change que la forme optionnelle se lit telle quelle avec `version: DATA_VERSION`). Une donnée qui ne passe pas le schéma va vers `backUpUnreadable` (copie sous `fft:data:backup-<ISO>` puis départ à vide) ; si la copie échoue, rien n'est effacé et l'application passe en lecture seule. Une `version` supérieure à `DATA_VERSION` reste en lecture seule avec `storageMessages.newerVersion`.
5. **Écritures.** Les transformations vivent dans `src/domain/edits.ts` (fonctions pures) et gardent le champ ; `src/storage/store.ts` reste le seul accès au stockage. Les nouveaux horodatages `updatedAt` suivent la règle de fusion de la synchro.
6. **Synchro.** Si le champ doit voyager : `src/sync/diff.ts` (charge utile ; pas de clé pour une valeur absente, pour que les appareils plus anciens reçoivent la charge utile habituelle), `src/sync/schema.ts` (validation tolérante : une valeur invalide ne rejette jamais la ligne), `src/sync/merge.ts` (nettoyage à l'arrivée). Changer le format de `fft:sync` lui-même : son `version` et sa lecture (`readSync`, sauvegarde `fft:sync:backup-*`). Un changement de contrat serveur passe par `supabase/AGENTS.md` et `specs/`. Les tests de synchro n'appellent jamais un vrai projet : `fakeTransport` / `FakeSupabase` en unitaire, `mockSupabase` en e2e.
7. **Tests, un par version lue.** Modèles : `tests/unit/store-v2.test.ts` (versions 1 à 3 lues, rien d'écrit au chargement), `tests/unit/store-v4.test.ts` (version 4, valeur inconnue gardée, version plus récente en lecture seule), `tests/unit/store.test.ts` (illisible, sauvegarde, stockage indisponible), `tests/unit/sync-*.test.ts` (charge utile, fusion). Écrire d'abord un test qui échoue ; fixtures dans `tests/support/records.ts`, stockage factice `tests/unit/fake-storage.ts`. Règles : `tests/AGENTS.md`.
8. **Documentation dans le même commit.** `contracts/storage.md` et `data-model.md` de la feature et de `001-festival-calendar-ui` (tableau des versions), `book/src/specs/architecture/020-data-and-storage.md`, et, si la synchro change, `060-sync-server.md` ou `065-sync-client.md`.
9. **Vérifier.** `npm run quick` à chaque commit ; avant la PR : `npm run typecheck`, `npm run test`, `npm run e2e` complet, et `npm run test:sql` si `supabase/` bouge.
