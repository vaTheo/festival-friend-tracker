# 018 — Choisir la couleur de ses cheveux : design

Validé avec la propriétaire du projet le 2026-12-16 (backlog, point 12), noms et liste des 11 couleurs compris. Le plan et les tâches viennent ensuite dans ce même dossier.

## Intention

Chaque personne choisit la couleur des cheveux de son personnage, pour qu'on la reconnaisse d'un coup d'œil, comme avec la peau (012). Aujourd'hui la couleur est tirée au sort (de façon stable par personne) parmi 7 couleurs (`SCENE_HAIR`, `src/domain/golden-hour.ts:250` ; `chibi()`, `src/features/scenes/engine/characters.ts:304`).

## Objectifs

- Une ligne « Cheveux » dans le sélecteur de tenue, à flèches, comme « Accessoire ».
- Couleurs naturelles et couleurs de festival (teintures), environ 11.
- La couleur choisie se voit dans les sept scènes, l'aperçu de la fiche et chez tout le groupe (synchro).

## Non-objectifs

- **Pas de type de coiffure** : décision de la propriétaire (2026-12-16) : « les chapeaux suffisent à distinguer les gens ». Tout le monde garde la calotte de cheveux actuelle.
- Pas de pastilles pour les cheveux : on ne choisit qu'avec les flèches (décision de la propriétaire).
- « Peau » reste comme en 012 (pastilles seules, sans flèches).
- Le bouton « Au hasard » ne touche pas les cheveux (comme la peau).
- Chapeaux, tas de dodo et pantalon inchangés.

## Anti-objectifs

- Une personne qui n'a rien choisi ne change pas d'apparence à la mise à jour.
- Aucune perte de la couleur choisie quand un appareil pas encore à jour synchronise.

## Ce que voit la personne

```
        [ aperçu du personnage ]
  Peau        ○ ○ ○ ● ○ ○ ○ ○        (inchangé)
  Cheveux     ‹  Châtain  ›          ← nouvelle ligne, flèches et nom
  Haut        ‹  ● Rouge  ›  + pastilles (inchangé)
  Accessoire  ‹  Rien  ›             (inchangé)
```

- Les flèches font défiler les couleurs en boucle ; l'aperçu change en direct ; le nom est lu par les lecteurs d'écran comme sur les autres lignes.
- Avant tout choix, la ligne affiche la couleur tirée au sort de la personne.

## Approches considérées

- **Mise en page de la ligne** : A (flèches + nom + pastilles, comme « Haut »), B (flèches + nom seuls, comme « Accessoire »), C (flèches autour de pastilles sans nom). **B retenue par la propriétaire** : pas besoin de choisir par les pastilles, et la ligne reste compacte sur téléphone.
- **Liste de couleurs** : naturelles seules, naturelles + teintures, ou les 7 actuelles. **Naturelles + teintures retenue par la propriétaire.**
- **Stockage** : comme 012, une clé `hair` dans `Outfit` (le schéma garde déjà les clés inconnues des tenues, `keepOutfitExtras`) : pas de nouvelle version du document, pas de migration, la synchro passe telle quelle, un appareil plus ancien garde la clé. Un champ à part sur la personne demanderait une version 5 et serait effacé par un appareil plus ancien : écarté.

## Règles décidées

- Valeur stockée : `outfit.hair` = le code hex d'une couleur de la liste. Absente ou inconnue : la couleur tirée au sort.
- Couleur par défaut : le tirage actuel ne bouge pas (même liste de tirage, même ordre), pour que cheveux, pantalon et tout ce qui suit dans le flux restent identiques.
- La couleur entre dans la clé d'apparence (`lookKey`) pour que les scènes redessinent le personnage quand elle change.
- Proposition de Claude (à corriger si besoin) : les 7 couleurs actuelles restent toutes choisissables, pour qu'une couleur tirée ait toujours un nom dans la ligne. On y ajoute gris, rose, bleu et vert, soit 11. Noms proposés : Noir, Brun foncé, Châtain, Roux, Roux clair, Blond, Gris, Rose, Prune, Bleu, Vert. Ordre : naturelles du plus foncé au plus clair, puis teintures.
- Une teinture proche d'une couleur de personne est acceptée (ce n'est que sur la tête ; la pastille reste celle du haut, 009).

## Laissé au builder

- Les codes hex exacts des 4 nouvelles couleurs, vérifiés dans les sept scènes de jour et de nuit, en 2x, et montrés à la propriétaire en captures.
- La place exacte de la ligne et le focus à l'ouverture (aujourd'hui « Haut : précédent », `contracts/ui.md`), avec une vérification de la hauteur sur téléphone 375×812.
- La mise à jour des contrats (`specs/007-character-outfits/contracts/`, `specs/001-festival-calendar-ui/contracts/ui.md`), des `SCENE.md` touchés et du livre.
