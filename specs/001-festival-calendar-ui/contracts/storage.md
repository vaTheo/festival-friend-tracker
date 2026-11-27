# Contract: Browser storage

## Key `fft:data`

```json
{
  "version": 1,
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
  "people": [{ "id": "a1b2…", "name": "Théo", "color": "#2563EB" }],
  "attendance": [{ "festivalId": "3f2c…", "personId": "a1b2…" }]
}
```

Rules:
- Validated against the zod schema on load. Unknown fields are dropped.
- Missing key → empty document `{ "version": 1, "festivals": [], "people": [], "attendance": [] }`.
- Unreadable JSON or failed validation → the app opens empty, shows "Données illisibles, le calendrier repart de zéro", and keeps the raw value under `fft:data:backup-<timestamp>` so nothing is lost.
- Attendance rows that point to a missing festival or person are dropped on load.
- A higher `version` than the app knows → read-only mode with a message, no overwrite.
- A failed write (quota or storage blocked) → message "Impossible d'enregistrer : le stockage du navigateur est indisponible", and the change is rolled back in the UI.

## Key `fft:me`

A person id string, or absent. If it points to a missing person, it is cleared on load.
