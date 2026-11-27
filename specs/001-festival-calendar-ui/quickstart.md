# Quickstart: Festival Calendar UI

## Prerequisites

- Node 24 and npm (installed on this machine).
- Playwright browsers: `npx playwright install chromium` (once).

## Run

```bash
npm install
npm run dev          # opens http://localhost:5173
```

## Validate

```bash
npm run typecheck    # tsc --noEmit, expect no errors
npm run test         # Vitest unit tests, expect all green
npm run e2e          # Playwright: one test per user story, expect all green
npm run screenshots  # Playwright screenshot loop → test-results/screenshots/
```

## Manual scenarios (map to spec stories)

1. **Scroll (Story 1)**: open the app; today is highlighted; scroll 3 months down and up; "Aujourd'hui" returns to this week.
2. **Add (Story 2)**: "Ajouter un festival" → Hellfest, 18/06/2027 → 21/06/2027 → Enregistrer; one bar spans 18–21 June. Drag 10–12 July → the form opens with those dates.
3. **Card (Story 3)**: click the bar; all fields show; links open in a new tab; closing keeps the scroll position.
4. **Je viens (Story 4)**: pick "Je suis : Théo", press "Je viens"; a blue dot appears under the name; reload; the dot and identity remain.
5. **People (Story 5)**: "Personnes" → add Léa in green; a duplicate name is refused; delete Léa → her dots disappear.
6. **Edit/delete (Story 6)**: change the end date → the bar changes length; delete → confirm → gone after reload.

## Screenshot loop

`npm run screenshots` seeds fixed data (3 people, 6 festivals including an overlap and a festival crossing a month), freezes the date at 2027-06-01, and captures each state at 1280×800 and 375×812: empty calendar, filled calendar, scrolled +3 months, add form, form errors, range selection, festival card, after "Je viens", identity picker, People screen, delete confirmation, storage error banner. Each image is opened and reviewed before the work is reported as done. Data model and labels: [data-model.md](./data-model.md), [contracts/ui.md](./contracts/ui.md).
