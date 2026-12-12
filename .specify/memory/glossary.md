# Festival Friend Tracker - Domain Glossary

Condensed from `specs/001-festival-calendar-ui/spec.md` and `data-model.md`.
Definitions: title in English, body in French. One behavior per rule.

## Product vision

Un calendrier partagé par un petit groupe de copaines (une dizaine) pour noter les
festivals de l'année et voir qui y va : un calendrier partagé entre les appareils
du groupe via un code commun, utilisable hors ligne. Aucun compte : chaque
appareil garde sa copie locale (`localStorage`) et la synchronise avec le projet
Supabase du groupe quand le réseau le permet (feature 004).

## Entities

- **Festival** : un événement sur un ou plusieurs jours entiers (`startDate` → `endDate`, inclusifs). Champs : nom, heures facultatives (fiche seulement), camping, style de musique, recherche de bénévoles, lien du festival, lien de billetterie, informations supplémentaires.
- **Personne (Person)** : un·e copaine saisi·e à la main, avec un nom unique (insensible à la casse) et une couleur parmi 12. Pas de compte.
- **Présence (Attendance)** : le couple (festival, personne) qui dit « cette personne vient ». Affichée par un point de la couleur de la personne sous le nom du festival.
- **Identité (« Qui es-tu ? »)** : la personne choisie dans ce navigateur (`fft:me`). Non partagée : chaque navigateur a la sienne. Le bouton affiche « Je suis : Théo » ou « Qui es-tu ? ».
- **Code du groupe** : le secret commun du groupe de copaines (au moins 8 caractères), saisi une fois par appareil sur l'écran du code. Le serveur n'en garde que l'empreinte ; il n'est jamais écrit dans le dépôt ni dans l'app.
- **Jeton d'appareil** : secret aléatoire que le serveur donne à un appareil après un bon code ; gardé sur l'appareil (`fft:sync`), stocké seulement haché côté serveur, révoqué quand le code change.
- **Modification en attente** : un changement fait sur l'appareil et pas encore accepté par le serveur ; seule la dernière par élément est gardée. Le compteur de l'indicateur compte les éléments modifiés.
- **Synchronisation** : l'échange entre la copie locale et le serveur (envoi des modifications en attente, puis récupération des changements depuis le curseur), au focus, au retour du réseau et toutes les 30 secondes.
- **Indicateur de synchronisation** : petite icône dans l'en-tête : « Synchronisé », « Synchronisation… », ou « Hors ligne » suivi de « · N modifications en attente ». Absent quand l'app est construite sans configuration Supabase.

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

GIVEN un festival supprimé par un appareil
WHEN un autre appareil l'a modifié hors ligne plus tard puis se reconnecte
THEN la suppression l'emporte et le festival disparaît aussi de cet appareil

GIVEN deux appareils qui modifient le même élément
WHEN les deux modifications arrivent au serveur
THEN la dernière enregistrée (selon l'heure de l'appareil) l'emporte pour cet élément

GIVEN deux appareils hors ligne qui modifient des éléments différents
WHEN ils se reconnectent
THEN les deux modifications sont gardées sur tous les appareils

GIVEN un appareil rejoint dont le code du groupe a changé
WHEN il se synchronise
THEN l'écran du code s'affiche et ses données locales et modifications en attente sont gardées
```

## Conventions

- Les libellés de l'interface viennent de `specs/001-festival-calendar-ui/contracts/ui.md`.
- Dates stockées `YYYY-MM-DD`, heures `HH:mm`, sans fuseau ; affichées `18/06/2027`.
