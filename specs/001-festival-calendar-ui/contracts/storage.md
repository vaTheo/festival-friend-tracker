# Contract: Browser storage

## Key `fft:data` — version 2

Version 2 comes from feature 004 (multi-device sync, [004 contracts/storage.md](../../004-multi-device-sync/contracts/storage.md)):
every person and attendance row carries `updatedAt`, the "latest save" time used to merge devices.

```json
{
  "version": 2,
  "festivals": [
    {
      "id": "3f2c…",
      "name": "Hellfest",
      "startDate": "2027-06-18",
      "endDate": "2027-06-21",
      "startTime": "14:00",
      "endTime": null,
      "camping": true,
      "musicStyle": "Metal",
      "volunteering": false,
      "eventUrl": "https://hellfest.fr",
      "ticketUrl": null,
      "notes": "",
      "createdAt": "2026-11-27T10:00:00.000Z",
      "updatedAt": "2026-11-27T10:00:00.000Z"
    }
  ],
  "people": [{ "id": "a1b2…", "name": "Théo", "color": "#2563EB", "updatedAt": "2026-11-27T10:00:00.000Z" }],
  "attendance": [{ "festivalId": "3f2c…", "personId": "a1b2…", "updatedAt": "2026-11-27T10:05:00.000Z" }]
}
```

Rules:
- Validated against the zod schema on load. Unknown fields are dropped.
- Missing key → empty document `{ "version": 2, "festivals": [], "people": [], "attendance": [] }`.
- **Version 1** document (before feature 004) → read, every person and attendance row gets `"updatedAt": "1970-01-01T00:00:00.000Z"` (older than any real save, so any stamped change wins in a merge), used as version 2 in memory; nothing is written on load, the next save writes version 2. No backup (nothing is lost).
- Unreadable JSON or failed validation → the app opens empty, shows "Données illisibles, le calendrier repart de zéro", and keeps the raw value under `fft:data:backup-<timestamp>` so nothing is lost.
- Attendance rows that point to a missing festival or person are dropped on load.
- A higher `version` than the app knows (`version > 2`) → read-only mode with a message, no overwrite.
- Every store action stamps `updatedAt` with its `now` on each festival, person or attendance row it creates or changes: `addFestival` / `updateFestival` / `moveFestivalDates` on the festival, `addPerson` / `updatePerson` on the person, `toggleAttendance` / `markComing` / `setAttendees` on each new pair (a pair kept by `setAttendees` keeps its `updatedAt`).
- A failed write (quota or storage blocked) → message "Impossible d'enregistrer : le stockage du navigateur est indisponible", and the change is rolled back in the UI.

## Key `fft:me`

A person id string, or absent. If it points to a missing person, it is cleared on load.
