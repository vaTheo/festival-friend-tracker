# Data Model: Full-page calendar, editable events, several participants

**No schema change.** Festival, Person, Attendance and the stored document stay exactly as in [../001-festival-calendar-ui/data-model.md](../001-festival-calendar-ui/data-model.md) and [contracts/storage.md](../001-festival-calendar-ui/contracts/storage.md); `version` stays 1.

## New state transitions

| Action | Effect | Rules |
|---|---|---|
| `setAttendees(festivalId, personIds)` | Attendance rows for the festival become exactly `personIds` | ids deduplicated; unknown person or festival ignored; empty list allowed; other festivals untouched |
| `moveFestivalDates(festivalId, startDate, endDate)` | Festival dates change | `endDate ≥ startDate` (`Festival.endDate` rule); `startTime`/`endTime`, attendance, `id`, `createdAt` kept; `updatedAt` set; one-day rule for times re-checked (if the result is one day and both times are set, end time must be after start time, else refused) |
| Add festival (form) | Festival created + attendance = ticked people | replaces the implicit creator auto-attendance: the identity is pre-ticked instead |
| Edit festival (form) | Fields updated + attendance = ticked people | same validation as add |
| Undo move | `moveFestivalDates` with the previous dates | only the last move/resize |

All actions are pure `(data, …) => AppData` transforms in `src/storage/store.ts` with store wrappers going through `update()` (re-read, read-only guard, rollback, cross-tab sync).
