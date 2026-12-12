# Contract delta: User interface (vs 001 contracts/ui.md, 002 and 003 deltas)

Apply to [../../001-festival-calendar-ui/contracts/ui.md](../../001-festival-calendar-ui/contracts/ui.md)
in the same change set (constitution II). All new texts are French; tests select by role and
label, else by the `data-testid` below. Golden Hour tokens only (constitution V).

## Unchanged

- Every label, role, accessible name and `data-testid` of features 001–003.
- **Build without `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY`**: none of the elements below exists;
  the app is exactly as before (FR-007).

## Code screen (configured build, no device token)

Shown instead of the whole app (header, calendar, panels are not rendered, so no shared data is in
the DOM, FR-001).

| Element | Contract |
|---|---|
| `<main data-testid="code-screen">` | full page; dusk background of the 003 header, sand card centred, no horizontal scroll at 375 px |
| heading (level 1) | "Festivals entre copaines" (Shrikhand) |
| intro text | "Entre le code du groupe pour voir le calendrier partagé." |
| notice (`role="status"`, `data-testid="code-notice"`) | only after a refused token: "Le code du groupe a changé : entre le nouveau code." |
| text field | label "Code du groupe"; `type="password"` by default, `type="text"` when shown; `autocomplete="off"`, `autocapitalize="none"`, `spellcheck="false"`; focused when the screen opens |
| eye toggle (`button`) | accessible name "Afficher le code" with `aria-pressed="false"` (lucide `Eye`); after a press "Masquer le code" with `aria-pressed="true"` (lucide `EyeOff`); does not submit; keeps the caret in the field |
| submit (`button type="submit"`) | "Entrer"; disabled with `aria-busy="true"` while the check runs; Enter in the field submits |
| error (`role="alert"`, `data-testid="code-error"`) | one of: "Le code est obligatoire" (empty after trimming); "Code incorrect"; "Pas de connexion : impossible de vérifier le code. Réessaie quand le réseau revient." (outcome `offline`); "Trop d'essais, réessaie dans N min" (N = `ceil(retryAfterS / 60)`, at least 1); the 001 text "Impossible d'enregistrer : le stockage du navigateur est indisponible" when the device token cannot be kept (read-only store or failed write, engine result `storage`; the app's banner is not on this screen). The field keeps its text after an error. |

After `ok` the code screen stays, "Entrer" still busy, until the first sync cycle has ended (pulled,
offline or refused), then the app replaces it and mounts once with the group's data (SC-005, Batch 6);
the field's value is dropped from memory.

## Sync indicator (configured build, device joined)

In the header, right after the identity picker ("Je suis : …"), before the action buttons, on every
width. On a phone (below 640 px) the icon sits on the title row and the offline sentence takes its own
line under the buttons. (Deviation from the first wording "before Personnes", batch 7: inside the
phone's button row the icon squeezed "Personnes" and the offline sentence overlapped it.)

| Element | Contract |
|---|---|
| `<div data-testid="sync-status" role="status">` | attributes `data-sync-state` = `synced` \| `syncing` \| `offline` and `data-pending` = queue length |
| `synced` | lucide `CloudCheck` (`aria-hidden`) + visually hidden text "Synchronisé" |
| `syncing` (queue not empty, last outcome not offline) | lucide `RefreshCw` (`aria-hidden`, turns only with motion allowed) + visually hidden text "Synchronisation…" |
| `offline` (last outcome offline, or storage read-only) | lucide `CloudOff` (`aria-hidden`) + visible text "Hors ligne"; when `data-pending` > 0 the text continues " · 1 modification en attente" or " · N modifications en attente" |

Rules:
- A background pull with an empty queue never changes the indicator (no flicker, no announcement).
- Colours: sand text and icon on the dusk header, via tokens; AA contrast; offline text may wrap on
  phone, never overflow horizontally.
- Between phone and desktop widths (e.g. 768 px) the header may wrap onto two rows; it grows and the
  calendar starts below it (batch 9, screenshot `47b-sync-offline-pending-768`).

## Behaviour hooks for tests

- Dev builds only: `window.__FFT_SYNC_CONFIG__ = { url, key }` set before the app loads makes it
  configured (research R13). The e2e URL is `https://fft-e2e.supabase.test`; every request to it is
  answered by `page.route` (`tests/e2e/supabase-mock.ts`).
- Storage keys and states readable by tests: `fft:sync` ([storage.md](./storage.md)).

## New screenshot states (`tests/e2e/screenshots.spec.ts`, desktop 1280×800 + 1920×1080 copy, phone 375×812)

| Name | State |
|---|---|
| `40-code-screen` | code screen, empty field, focus in field |
| `41-code-visible` | code typed, eye pressed (code readable) |
| `42-code-wrong` | "Code incorrect" |
| `43-code-offline` | offline message |
| `44-code-locked` | "Trop d'essais, réessaie dans 15 min" |
| `45-code-changed` | notice "Le code du groupe a changé : entre le nouveau code." |
| `46-sync-synced` | seeded calendar, indicator `synced` in the header |
| `47-sync-offline-pending` | seeded calendar, "Hors ligne · 3 modifications en attente" |
| `47b-sync-offline-pending-768` | same as 47 at 768×1024 (desktop project only, batch 9): the header wraps, the calendar starts below it |
