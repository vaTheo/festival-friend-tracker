---
name: add-outfit-item
description: Add an outfit item (an "Accessoire" such as the Bonnet étoile) or a new row of the outfit picker (such as "Peau" or "Cheveux") in festival-friend-tracker. Use when touching src/domain/outfit.ts, engine/outfits.ts, engine/dress.ts or src/features/people/OutfitPicker.tsx.
---

# Ajouter un objet de tenue ou une rangée du sélecteur

Lire d'abord `src/features/scenes/AGENTS.md` et `specs/007-character-outfits/` (spec, `data-model.md`,
`contracts/ui.md`, `contracts/storage.md`). Modèles dans l'historique : feature 015 (objet :
`git log --stat` sur les commits `015:`), 012 (rangée « Peau ») et 019 (rangée « Cheveux »).
Dix-huit objets existent ; `ITEMS` dans `src/domain/outfit.ts` fait foi, pas ce chiffre.

## A. Un objet de tenue

1. **Domaine** `src/domain/outfit.ts` : une ligne `item('<clé>', '<lieu>', '<nom français>', <mains>)`
   à la fin de `ITEMS` (l'ordre est celui de la rangée « Accessoire », FR-003) et une phrase dans
   `ITEM_DESCRIPTIONS` (typé `Record<ItemKey, string>` : le compilateur signale l'oubli). Lieux : `head`,
   `face`, `hand`, `hands`, `back`, `waist`, `wrists`. Aucun changement de format stocké :
   la clé s'écrit dans `outfit.item` (`src/domain/types.ts`) ; une clé inconnue d'une version plus ancienne reste
   telle quelle (le test `stepChoice(… 'future-item' …)` de `tests/unit/outfit.test.ts` le garde).
2. **Couleurs** `src/domain/golden-hour.ts` (`OUTFIT_ITEM_COLOURS`) : aucune couleur en dur ailleurs ;
   `tests/unit/scene-colors.test.ts` interdit une couleur d'objet à moins de 60 RGB d'une couleur de personne.
3. **Géométrie** `src/features/scenes/engine/outfits.ts` : une géométrie fusionnée partagée
   (`merged([...])`, `piece`), puis une entrée de la table `ART` (typée `Record<ItemKey, readonly CopySpec[]>`) :
   `worn(<ancrage>, part(...))` pour un objet porté, `held('L'|'R', …)` plus un `socket` pour un
   objet tenu. 1 à 3 maillages par copie, 6 au plus par objet. Ne jamais allouer par image.
4. **Mouvement** `src/features/scenes/engine/dress.ts` : seulement si l'objet bouge (balancement,
   ouverture) ou rejoint un moment (`MOMENT_ITEMS`). Un objet long s'ajoute à `LONG`.
   `engine/portrait.ts` : `zoomFor` si l'objet dépasse du cadre de l'aperçu.
5. **Tests.** `tests/unit/outfit.test.ts` (liste des clés, nom, mains, pas du sélecteur : « suivant »
   depuis le dernier objet donne « Rien »), `tests/unit/outfit-picker.test.tsx`,
   `tests/unit/scenes/outfits.test.ts` (ancrage, budget de maillages, suit la pose : paramétrés sur
   `ITEMS`, ils couvrent le nouvel objet seuls), `tests/unit/scenes/dress.test.ts` si mouvement,
   `tests/unit/scenes/portrait.test.ts`, `tests/support/outfit-casts.ts` (deux distributions qui
   portent tous les objets), `tests/e2e/f7-picker.spec.ts`, `tests/e2e/f7-pixels.spec.ts`,
   `tests/e2e/screenshots.spec.ts` ; un spec `tests/e2e/f<NN>-<objet>.spec.ts` pour un objet
   qui a son propre comportement (modèle : `f15-star-beanie.spec.ts`).
6. **Docs, même lot.** Le « Outfit items » du `SCENE.md` de chaque scène où l'objet joue un rôle
   (les sept en pratique) ; `specs/007-character-outfits/contracts/ui.md` (liste de la rangée
   « Accessoire »), `data-model.md`, `spec.md` (nombre d'objets) ; `ADR-0010` et
   `book/src/specs/architecture/050-scene-overlay.md` si un nombre y figure : `grep -rn "18 " specs/007* book/src`
   avant de conclure.

## B. Une rangée du sélecteur

1. **Domaine** : valeur stockée dans `Outfit` (`src/domain/types.ts` : clé supplémentaire facultative via
   la signature d'index, comme `skin` et `hair`), lecture tolérante `…Of(value)` (renvoie `null` si inconnue) et défaut tiré de l'id
   de la personne (`defaultSkin`, `defaultHair` : `looksRng`), palette dans `src/domain/golden-hour.ts`
   (`SCENE_SKIN`, `SCENE_HAIR_CHOICES`), dans `ResolvedOutfit`, `resolveOutfit`, `lookKey` et `outfitOfLook`
   de `outfit.ts` (la clé de look distingue les copies instanciées). Pas de migration : une clé facultative
   s'ajoute sans changer `fft:data.version` ; un appareil plus ancien le garde à la sauvegarde
   (`src/domain/schema.ts`, `src/sync/schema.ts` : vérifier qu'il traverse la synchro).
2. **Personnage** `src/features/scenes/engine/characters.ts` : le corps lit la valeur ; une pièce nommée,
   un seul exemplaire de matière.
3. **Sélecteur** `src/features/people/OutfitPicker.tsx` (`Draft`, `shown`, une `ChoiceRow` avec son
   étiquette et son annonce `aria-live`, ou un groupe de pastilles comme `SkinSwatches.tsx`), et
   `OutfitPreview.tsx` (`outfit` passé à l'aperçu). Textes visibles en français inclusif.
4. **Tests.** `tests/unit/outfit-picker.test.tsx`, `tests/unit/store-v4.test.ts` (lecture et écriture),
   `tests/unit/sync-outfit.test.ts` (traverse la synchro), `tests/unit/scene-characters.test.ts`,
   `tests/e2e/f7-picker.spec.ts`, `tests/e2e/screenshots.spec.ts` et un spec `f<NN>-<rangée>.spec.ts`
   (modèles : `f12-skin.spec.ts`, `f19-hair.spec.ts`) ; assistants de `tests/e2e/helpers.ts`.
5. **Docs.** `specs/007-character-outfits/contracts/storage.md`, `contracts/ui.md`, `data-model.md` ;
   `book/src/specs/architecture/020-data-and-storage.md`, `030-ui-contract.md`, `050-scene-overlay.md`.

## Vérification (A et B)

`npm run quick` à chaque commit ; `npm run poses` (une scène qui dessine l'objet change
la référence : `-- --write` seulement si le changement est voulu, raison dans le commit) ;
`npm run scenes` ; `npm run bench` (nombre d'appels de dessin avant et après) ;
`npm run screenshots` : ouvrir l'aperçu et une scène, desktop et téléphone, en 2x ; aucune résolution abaissée.
