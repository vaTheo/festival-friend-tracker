# Data Model: Festival Calendar UI

All data lives in one versioned document in localStorage ([contracts/storage.md](./contracts/storage.md)), version 2 since feature 004
([004 data-model.md](../004-multi-device-sync/data-model.md)), which added `updatedAt` to people and attendance rows.

## Festival

| Field | Type | Rules |
|-------|------|-------|
| id | string (UUID) | generated on create |
| name | string | required, trimmed, 1–100 characters |
| startDate | `YYYY-MM-DD` | required |
| endDate | `YYYY-MM-DD` | required, on or after `startDate` |
| startTime | `HH:mm` or null | optional; card only |
| endTime | `HH:mm` or null | optional; card only; after `startTime` when both are set and the festival is one day |
| camping | boolean | default false |
| musicStyle | string | optional free text, up to 60 characters |
| volunteering | boolean | default false ("cherche des bénévoles") |
| eventUrl | string or null | optional, valid `http(s)` URL |
| ticketUrl | string or null | optional, valid `http(s)` URL |
| notes | string | optional free text, up to 5,000 characters |
| createdAt | ISO timestamp | set on create |
| updatedAt | ISO timestamp | set to the action's `now` on every change (add, edit, move); the festival's "latest save" time for sync |

## Person

| Field | Type | Rules |
|-------|------|-------|
| id | string (UUID) | generated on create |
| name | string | required, trimmed, 1–40 characters, unique (case-insensitive) |
| color | string `#RRGGBB` | required; picked from the preset palette `PERSON_COLORS` (12 colours here, 20 since feature 009, 21 with Chartreuse) |
| updatedAt | ISO timestamp | set to `now` by `addPerson` and `updatePerson`; `1970-01-01T00:00:00.000Z` when migrated from version 1 |

## Attendance

| Field | Type | Rules |
|-------|------|-------|
| festivalId | string | refers to an existing festival |
| personId | string | refers to an existing person |
| updatedAt | ISO timestamp | set to `now` for every pair created by `toggleAttendance`, `markComing`, `setAttendees` (a pair kept by `setAttendees` keeps its old value); `1970-01-01T00:00:00.000Z` when migrated from version 1 |

The pair (festivalId, personId) is unique.

## Migration 1 → 2

On read, a valid version 1 document gets `updatedAt = '1970-01-01T00:00:00.000Z'` on every person and attendance row and `version = 2`, in memory only; the next successful save writes version 2. Validation, the orphan-row cleaning and the unreadable-backup rule are unchanged. `version > 2` stays read-only.

## Identity ("who am I")

A person id stored on its own (`fft:me`), per browser. It is not part of the shared document, because each friend's browser has its own identity.

## Relationships and state changes

- Festival 1 — * Attendance * — 1 Person.
- **Create festival**: when an identity is chosen, an attendance for that person is added at the same time (D6).
  Replaced in feature 002: the add form shows a visible "Qui vient" picker with the identity pre-ticked, and saving sets exactly the ticked people ([002 data-model](../002-fullpage-edit-participants/data-model.md)).
- **Je viens**: adds an attendance for (festival, identity). **Je ne viens plus**: removes it.
- **Delete festival**: removes the festival and all its attendances.
- **Delete person**: removes the person and all their attendances; if they were the identity, the identity is cleared.
- **Rename or recolour person**: dots update everywhere, as they read from the person.
