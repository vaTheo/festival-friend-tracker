# Mettre en place la synchronisation (guide du propriétaire)

Ce guide s'adresse au propriétaire du site, sans connaissance préalable de Supabase. Il prend
environ 20 minutes. À la fin, le site publié sur GitHub Pages demande le code du groupe, puis
partage le même calendrier entre tous les appareils du groupe.

Ce qu'il faut avant de commencer : un compte GitHub avec les droits d'administration sur le dépôt
`festival-friend-tracker`, et un compte Supabase (gratuit, https://supabase.com, connexion possible
avec GitHub).

Les noms de menus ci-dessous ont été vérifiés le 29/11/2026 dans la documentation officielle
(sources en fin de page). Si l'interface a un peu changé, cherchez le même mot dans le menu.

## 1. Créer un nouveau projet Supabase

1. Ouvrez https://supabase.com/dashboard et choisissez votre organisation.
2. Cliquez sur **New project**.
3. Remplissez :
   - **Name** : `festival-friend-tracker` (le nom est libre) ;
   - **Database Password** : cliquez sur **Generate a password** et gardez-le dans votre
     gestionnaire de mots de passe (ce guide n'en a plus besoin ensuite) ;
   - **Region** : **West EU (Paris)** (`eu-west-3`), la plus proche de la France ; à défaut
     **Central EU (Frankfurt)** ;
   - plan : **Free**.
4. Cliquez sur **Create new project** et attendez une à deux minutes.

**Important** : créez un projet **nouveau et dédié**. N'utilisez jamais un projet existant (en
particulier le projet Spotify déjà présent sur le compte) : la migration crée ses propres tables et
fonctions, et l'offre gratuite autorise deux projets actifs par compte.

**C'est réussi quand** la page d'accueil du projet s'affiche, sans bandeau « Setting up project ».

## 2. Installer la base : coller la migration

1. Dans le menu de gauche du projet, ouvrez **SQL Editor**.
2. Créez une nouvelle requête vide (bouton **+** ou **New query**).
3. Dans le dépôt GitHub, ouvrez le fichier
   [`supabase/migrations/20261129000000_fft_sync.sql`](https://github.com/vaTheo/festival-friend-tracker/blob/main/supabase/migrations/20261129000000_fft_sync.sql),
   cliquez sur le bouton **Raw**, sélectionnez **tout** le texte (`Ctrl+A`) et copiez-le.
4. Collez-le dans l'éditeur SQL, puis cliquez sur **Run** (ou `Ctrl+Entrée`).
5. Si Supabase affiche un avertissement sur une opération « destructive », confirmez : le fichier
   ne supprime aucune donnée existante, il crée des tables et des fonctions (les mots `delete` et
   `revoke` qu'il contient servent dans les fonctions et à retirer des droits d'accès directs).

**C'est réussi quand** le résultat indique `Success. No rows returned`. Dans **Table Editor**,
schéma `public`, les tables `groups`, `festivals`, `people`, `attendance`, `device_tokens`,
`check_failures` et `check_brake` apparaissent, toutes vides. Supabase peut les marquer
« RLS enabled » sans politique : c'est voulu, personne ne lit les tables directement, tout passe
par les fonctions de la migration.

Relancer le fichier une seconde fois ne casse rien (il ne recrée que ce qui manque et remplace les
fonctions).

## 3. Choisir le code du groupe

Toujours dans **SQL Editor**, nouvelle requête, collez la ligne suivante en remplaçant le texte
entre apostrophes par votre code, puis **Run** :

```sql
select fft_set_code('remplacez-moi-par-votre-code');
```

- Le code doit faire **au moins 8 caractères** (en dessous, la fonction refuse avec une erreur) ;
  **12 caractères ou plus** sont conseillés, par exemple trois mots séparés par des tirets.
- Les espaces au début et à la fin sont ignorés. Majuscules et minuscules comptent.
- Si le code contient une apostrophe, doublez-la : `'l''été-à-paris'`.
- Le code n'est stocké que sous forme de hash : personne, pas même vous, ne peut le relire dans
  Supabase. Notez-le dans votre gestionnaire de mots de passe et transmettez-le au groupe de vive
  voix ou par message privé.
- Ne l'écrivez **jamais** dans le dépôt, dans un fichier `.env` ou dans une issue.

**C'est réussi quand** le résultat montre une ligne avec une colonne `fft_set_code` vide. Pour
vérifier : `select count(*) from groups;` renvoie `1`.

## 4. Récupérer l'URL du projet et la clé publishable

1. En haut de la page du projet, cliquez sur **Connect**. La fenêtre montre l'**URL du projet**
   (de la forme `https://abcdefghijkl.supabase.co`) et la **clé publishable**.
2. La liste complète des clés est dans **Project Settings → API Keys**.
3. Prenez la clé qui commence par **`sb_publishable_`**.

**Jamais** la clé qui commence par `sb_secret_`, ni l'ancienne clé `service_role` (un long texte
qui commence par `eyJ`) : elles donnent tous les droits sur la base et ne doivent jamais quitter
Supabase. La clé publishable, elle, est publique par nature : elle finit dans le site publié et
ne permet que d'appeler les trois fonctions protégées par le code du groupe. Si une clé secrète
était mise par erreur, la construction du site échoue avec le message
`check-bundle: FAIL - … contains a Supabase secret key` : rien n'est publié.

**C'est réussi quand** vous avez deux valeurs : une URL en `https://….supabase.co` et une clé en
`sb_publishable_…`.

## 5. Donner ces deux valeurs à GitHub

1. Sur GitHub, ouvrez le dépôt, puis **Settings**.
2. Dans la barre de gauche, section *Security* : **Secrets and variables → Actions**.
3. Ouvrez l'onglet **Variables** (pas l'onglet *Secrets* : ces deux valeurs sont publiques et le
   workflow les lit dans le contexte `vars`).
4. **New repository variable** : nom `VITE_SUPABASE_URL`, valeur l'URL du projet, **Add variable**.
5. **New repository variable** : nom `VITE_SUPABASE_KEY`, valeur la clé `sb_publishable_…`,
   **Add variable**.

Les noms doivent être exactement ceux-ci, en majuscules.

**C'est réussi quand** l'onglet **Variables** liste `VITE_SUPABASE_URL` et `VITE_SUPABASE_KEY`.

## 6. Publier le site

Le site est reconstruit à chaque push sur `main`. Sans nouveau commit, lancez-le à la main :
onglet **Actions** du dépôt → workflow **CI** → **Run workflow** → branche `main` → **Run
workflow**.

Le workflow comporte cinq jobs : `check` (types, tests unitaires et tests SQL), `build` (construit le site avec les deux
variables, puis vérifie qu'aucune clé secrète n'y figure, après `check`), `e2e` (Playwright en quatre tranches),
`e2e-report` (fusionne le rapport, après `e2e`) et `deploy` (publie sur GitHub Pages, après `build` et `e2e`).

**C'est réussi quand** `check`, `build`, `e2e` et `deploy` sont verts et que https://vatheo.github.io/festival-friend-tracker/
affiche l'écran « Entre le code du groupe pour voir le calendrier partagé. ». Avec le bon code, le
calendrier du groupe s'ouvre ; sur le premier appareil il est vide, à vous de le remplir.

Si le site n'affiche pas l'écran du code, c'est que le build n'a pas vu les variables : vérifiez
leur nom à l'étape 5 et relancez le workflow. Sans les variables, le site reste utilisable, mais
chaque appareil garde son propre calendrier, sans synchronisation.

## 7. Tester en local (facultatif)

Pour essayer la synchronisation sur votre machine avant de publier :

1. À la racine du dépôt cloné, copiez `.env.example` en `.env.local`.
2. Remplissez-le :

   ```dotenv
   VITE_SUPABASE_URL=https://abcdefghijkl.supabase.co
   VITE_SUPABASE_KEY=sb_publishable_xxxxxxxxxxxx
   ```

3. Lancez `npm run dev` et ouvrez http://localhost:5173 : l'écran du code s'affiche.

`.env.local` est ignoré par git (`.gitignore`) : ne le forcez jamais dans un commit, et n'y mettez
jamais le code du groupe. Les tests automatiques ne l'utilisent pas (Playwright vide ces variables
et parle à un faux serveur).

## Changer le code plus tard

Dans **SQL Editor**, relancez simplement :

```sql
select fft_set_code('le-nouveau-code');
```

Effets :

- tous les appareils sont déconnectés ; à leur prochaine synchronisation, chacun affiche « Le code
  du groupe a changé : entre le nouveau code. » ;
- **rien n'est perdu** : chaque appareil garde son calendrier et ses modifications en attente ;
  après le nouveau code, il sauvegarde sa copie locale puis envoie ses modifications ;
- l'ancien code est refusé (« Code incorrect »).

## Quand le projet gratuit se met en pause

Supabase met en pause un projet gratuit après environ une semaine de faible activité (un e-mail
d'avertissement arrive avant).

Pour l'éviter, le workflow `.github/workflows/keepalive.yml` appelle la base une fois par jour
(vers 5 h 17 UTC, et à la demande : onglet **Actions** → **Supabase keepalive** → **Run
workflow**). Il lit les deux variables de l'étape 5, appelle `fft_pull` avec un jeton inconnu et
attend la réponse `rejected` : la base travaille, rien n'est écrit, et aucun essai de code n'est
compté. Sans les variables, il ne fait rien. Deux limites :

- si l'appel échoue (projet déjà en pause, fonction absente), le passage est rouge et GitHub vous
  envoie un e-mail ;
- GitHub désactive les workflows planifiés d'un dépôt public resté 60 jours sans activité (un
  e-mail prévient) : réactivez-le alors dans l'onglet **Actions**.

Si le projet se met quand même en pause :

- le site continue de fonctionner : chaque appareil affiche son calendrier et l'indicateur passe à
  « Hors ligne » ; les modifications attendent sur l'appareil ;
- rien n'est perdu côté appareil.

Pour relancer : https://supabase.com/dashboard → votre organisation → le projet en pause →
**Resume project** → confirmez. Après quelques minutes, les appareils se resynchronisent seuls à
leur prochaine ouverture ou au retour du réseau, et envoient ce qui attendait. Un projet en pause
peut être relancé jusqu'à un an après la pause.

## Trop d'essais : le blocage

Pour empêcher de deviner le code, le serveur limite les essais faux :

| Règle | Valeur |
|---|---|
| Essais faux avant blocage, par appareil (adresse IP) | 5 en 15 minutes |
| Premier blocage | 15 minutes |
| Blocages suivants | doublés à chaque fois (30 min, 1 h…), au plus 24 h |
| Oubli d'un appareil | après 24 h sans essai faux, ou après un bon code |
| Frein général | 100 essais faux en une heure, tous appareils confondus : tout le monde est bloqué 15 minutes |

Le frein général protège le code contre quelqu'un qui essaierait depuis beaucoup d'appareils à la
fois : au-delà d'environ 100 codes faux en une heure, d'où qu'ils viennent, **toute nouvelle
connexion est mise en pause pendant 15 minutes**, même pour un ami qui tape le bon code. Les
appareils qui ont déjà rejoint le groupe continuent à synchroniser normalement pendant ce temps.

Pendant un blocage, l'écran affiche « Trop d'essais, réessaie dans N min » même avec le bon code.
Les appareils déjà connectés ne sont **pas** concernés : ils continuent à synchroniser.

Pour lever tous les blocages tout de suite (par exemple après une faute de frappe répétée), dans
**SQL Editor** :

```sql
delete from check_failures;
update check_brake set locked_until = null;
```

## Ce que Claude peut et ne peut pas faire

- Claude n'a **aucun accès** à vos comptes Supabase ou GitHub : il ne crée pas le projet, ne lit
  pas vos clés, ne connaît pas le code du groupe.
- Il prépare le code, la migration, ce guide et les modifications du workflow dans le dépôt.
- Toute écriture hors du dépôt local (push, variables GitHub, réglages) vous est d'abord montrée
  et ne se fait qu'avec votre accord.
- Ne collez jamais le code du groupe, une clé `sb_secret_` ou le mot de passe de la base dans une
  conversation avec Claude.

## Sources

- Supabase, clés d'API (Connect, **Settings → API Keys**, publishable / secret, clés héritées) :
  https://supabase.com/docs/guides/api/api-keys
- Supabase, régions (West EU (Paris) `eu-west-3`) : https://supabase.com/docs/guides/platform/regions
- Supabase, pause des projets gratuits (**Resume project**, restauration pendant un an) :
  https://supabase.com/docs/guides/platform/free-plan-pausing
- Supabase, démarrage React (SQL Editor, **Run**, panneau **Connect**) :
  https://supabase.com/docs/guides/getting-started/quickstarts/reactjs
- GitHub, variables de dépôt (**Settings → Secrets and variables → Actions → Variables**,
  contexte `vars`) : https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables
- GitHub, workflows planifiés (désactivés après 60 jours sans activité sur un dépôt public) :
  https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows
