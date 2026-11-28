# Festival Friend Tracker - Domain Glossary

Condensed from `specs/001-festival-calendar-ui/spec.md` and `data-model.md`.
Definitions: title in English, body in French. One behavior per rule.

## Product vision

Un calendrier partagé par un petit groupe d'amis (une dizaine) pour noter les
festivals de l'année et voir qui y va. Aucune connexion, aucun serveur : chaque
navigateur garde ses données (`localStorage`).

## Entities

- **Festival** : un événement sur un ou plusieurs jours entiers (`startDate` → `endDate`, inclusifs). Champs : nom, heures facultatives (fiche seulement), camping, style de musique, recherche de bénévoles, lien du festival, lien de billetterie, informations supplémentaires.
- **Personne (Person)** : un ami saisi à la main, avec un nom unique (insensible à la casse) et une couleur parmi 12. Pas de compte.
- **Présence (Attendance)** : le couple (festival, personne) qui dit « cette personne vient ». Affichée par un point de la couleur de la personne sous le nom du festival.
- **Identité (« Qui es-tu ? »)** : la personne choisie dans ce navigateur (`fft:me`). Non partagée : chaque navigateur a la sienne. Le bouton affiche « Je suis : Théo » ou « Qui es-tu ? ».

## Cross-cutting concepts

- **« Je viens » / « Je ne viens plus »** : bouton de la fiche festival qui ajoute ou retire la présence de l'identité courante.
- **Vue glissante (rolling view)** : le calendrier montre environ 5 semaines et défile semaine par semaine, sans changement de page ; l'étiquette du haut donne le mois et l'année de la première ligne visible.
- **Fiche festival (festival panel)** : panneau latéral (droite ≥ 640 px, bas en dessous) en lecture, puis en formulaire pour ajouter ou modifier.
- **Écran Personnes** : panneau pour ajouter, renommer, recolorer ou supprimer des personnes.
- **Lecture seule** : mode où l'app affiche les données sans rien enregistrer (stockage indisponible ou document d'une version plus récente).

## Business rules

```gherkin
GIVEN une identité choisie
WHEN un festival est créé
THEN cette personne est marquée comme venant

GIVEN un festival avec des présences
WHEN il est supprimé après confirmation
THEN ses présences disparaissent aussi

GIVEN une personne qui est l'identité courante
WHEN elle est supprimée
THEN l'identité est effacée et ses points disparaissent

GIVEN un nom déjà utilisé, quelle que soit la casse
WHEN on ajoute une personne avec ce nom
THEN l'enregistrement est refusé avec « Ce nom existe déjà »

GIVEN une date de fin avant la date de début
WHEN on enregistre le festival
THEN rien n'est enregistré et l'erreur s'affiche sous le champ
```

## Conventions

- Les libellés de l'interface viennent de `specs/001-festival-calendar-ui/contracts/ui.md`.
- Dates stockées `YYYY-MM-DD`, heures `HH:mm`, sans fuseau ; affichées `18/06/2027`.
