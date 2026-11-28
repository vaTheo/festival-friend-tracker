# ADR-0002 — localStorage and Cross-Tab Sync

Status: Accepted

## Context

The first version has no backend and no accounts: data must survive reloads and
browser restarts with no server (FR-012). The data is tiny (about 10 people, tens of
festivals a year). The same browser may have the app open in several tabs, and a stale
tab must not overwrite what another tab saved (SC-003).

## Decision

- Store one versioned JSON document under `fft:data` and the identity under `fft:me` in `localStorage`.
- Validate the document with the same zod schemas as the forms on every load; drop unknown fields and orphan attendance.
- Write the whole document on every change. Before writing, `update()` re-reads the stored document and applies the change to it, so a change never discards what another tab saved.
- Listen to the window `storage` event and reload both keys when `fft:data` or `fft:me` changes in another tab.
- Never overwrite unreadable data: keep it under `fft:data:backup-<timestamp>`. A newer `version` opens read-only.
- Inject storage (`StorageLike`) so unit tests use a fake.

## Consequences

- No sharing between friends' devices yet: each browser has its own data. A backend will be its own feature and will amend principle I of the constitution.
- The `version` field allows a migration when that backend arrives.
- Tabs converge without a server; `tests/e2e/cross-tab.spec.ts` covers it.

## Alternatives considered

- IndexedDB: more complex, not needed at this size.
- `BroadcastChannel`: unnecessary, since the `storage` event already fires in other tabs on every write.

Details: [research.md R6](../../../../../specs/001-festival-calendar-ui/research.md), [contracts/storage.md](../../../../../specs/001-festival-calendar-ui/contracts/storage.md).
