# 012 — Choisir sa couleur de peau : design

Validé avec la propriétaire du projet le 2026-12-14 (backlog, point 6). Ce document est le résultat du brainstorming ; le plan et les tâches viennent ensuite dans ce même dossier.

## Intention

Chaque personne choisit la couleur de peau de son personnage, pour s'y reconnaître. Aujourd'hui la peau est tirée au sort (de façon stable par personne) parmi 6 teintes (`SCENE_SKIN`, `src/domain/golden-hour.ts:136` ; `chibi()`, `src/features/scenes/engine/characters.ts:265`).

## Constat d'inclusivité (vérifié le 2026-12-14)

Les 6 teintes comparées à l'échelle Monk (10 niveaux) en clarté L* et en angle de teinte :

| Teinte | L* | Monk |
|---|---|---|
| #F7D7B8 | 88 | 4 |
| #F2C7A5 | 83 | 4-5 |
| #EDBB91 | 79 | 5 |
| #D39A6A | 68 | 5-6 |
| #A86B45 | 51 | 6-7 |
| #7A4A2E | 36 | 7-8 |

Manques : aucune peau brun foncé ni très foncé (Monk 9-10, L* ≈ 21 et 15) ; trois teintes claires presque identiques ; aucun sous-ton olive ou doré (toutes entre 55° et 71°).

## Objectifs

- 8 teintes qui couvrent toute l'échelle Monk : garder #F7D7B8, #EDBB91, #D39A6A, #A86B45, #7A4A2E ; retirer #F2C7A5 ; ajouter une teinte olive (sous-ton doré, Monk 4-6) et deux bruns profonds (Monk 9 et 10).
- Les peaux foncées restent belles et lisibles : yeux et bouche visibles, peau ni grise ni terne dans la lumière dorée, de jour comme de nuit.
- Un seul visage pour tout le monde (décision de la propriétaire, 2026-12-14) : yeux et bouche à l'encre foncée sur toutes les peaux, avec un petit reflet blanc dans chaque œil ; le visage clair (sable) des peaux les plus foncées est abandonné (« pas beau en blanc »).
- La peau choisie se voit dans les sept scènes, l'aperçu de la fiche et chez tout le groupe (synchro).

## Non-objectifs

- Cheveux et pantalon restent tirés au sort.
- La pastille de couleur de la personne ne change pas (elle reste celle du haut, 009).
- Aucun nom de teinte affiché.

## Anti-objectifs

- Une personne qui n'a rien choisi ne change pas d'apparence à la mise à jour (sauf celles de la teinte retirée #F2C7A5, qui prennent la teinte claire la plus proche).
- Aucun nom d'origine, de pays ou de « race » nulle part, même caché.
- Aucune perte de la peau choisie quand un appareil pas encore à jour synchronise.

## Ce que voit la personne

Sélecteur de tenue, nouvelle ligne « Peau » en premier, avant « Haut » et « Accessoire » :

```
        [ aperçu du personnage ]
  Peau        ○ ○ ○ ● ○ ○ ○ ○      ← 8 pastilles, de la plus claire à la plus foncée
  Haut        ‹  ● Rouge  ›   + 21 pastilles (inchangé)
  Accessoire  ‹  Rien  ›          (inchangé)
```

- Seulement les 8 pastilles : pas de flèches, pas de texte. La pastille choisie est entourée ; l'aperçu change en direct.
- Libellé caché pour les lecteurs d'écran : « Teinte N sur 8 » ; groupe nommé par le libellé visible « Peau ».
- Peau tirée au sort à la création de la personne (la teinte par défaut ci-dessous), puis choisie à la main. Aucun bouton de tirage au sort pour la peau ; le bouton « Au hasard » existant (haut et accessoire, 007 R25) reste tel quel et ne touche pas la peau.
- Torse nu : le torse prend la peau choisie (comme aujourd'hui avec la peau tirée).

## Approches considérées

- **A. Peau rangée dans la tenue (choisie).** Nouvelle clé `skin` dans `Outfit`. Le schéma conserve déjà les clés inconnues des tenues (`keepOutfitExtras`, `src/domain/schema.ts:174`) : pas de nouvelle version du document, pas de migration, la synchro passe telle quelle, et un appareil plus ancien garde la clé sans l'effacer (il affiche la teinte tirée jusqu'à sa mise à jour).
- **B. Champ à part sur la personne.** Plus propre sur le papier, mais demande une version 5 avec migration, et un appareil plus ancien qui renvoie la personne effacerait la peau. Écartée.

## Règles décidées

- Valeur stockée : `outfit.skin` = le code hex d'une des 8 teintes. Une valeur absente ou inconnue lit la teinte tirée au sort.
- Teinte par défaut : le tirage actuel est conservé tel quel (même tirage sur la liste des 6 anciennes, dans le même ordre, pour que cheveux et pantalon ne bougent pas), puis #F2C7A5 est remplacée par la teinte claire la plus proche.
- La peau entre dans la clé d'apparence (`lookKey`) pour que les scènes redessinent le personnage quand elle change.

## Laissé au builder

- Les 3 nouveaux codes hex exacts (olive, Monk 9, Monk 10 ; vérifiés dans les sept scènes de jour et de nuit, en 2x), montrés à la propriétaire en captures avant validation.
- L'éclaircissement éventuel du trait du visage sur les peaux foncées : réglé par la décision « un seul visage » (T4b) : encre foncée et reflet blanc dans chaque œil pour toutes les peaux.
- La forme exacte de la clé d'apparence et la mise à jour des contrats (`specs/007-character-outfits/contracts/`, `contracts/ui.md`), des `SCENE.md` touchés et du livre.
