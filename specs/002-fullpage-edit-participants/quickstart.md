# Quickstart: Full-page calendar, editable events, several participants

## Run

```bash
npm install
npm run dev   # http://localhost:5173
```

## Validate

```bash
npm run typecheck
npm run test
npm run e2e
npm run screenshots   # then open every new image (constitution IV, user rule)
npm run perf
npm run build
```

## Manual scenarios

1. **Full page (Story 1)**: open at 1280×800, 1920×1080 and in phone mode 375×812; the grid reaches the bottom of the window; resize the window and the top week stays.
2. **Participants (Story 2)**: open Hellfest → "Choisir" → tick Léa and Sam → "Enregistrer"; two more dots on the bar; reload; still there. Add a new festival: your name is pre-ticked; tick a friend too.
3. **Edit (Story 3)**: "Modifier" is at the top of the card; change the end date and participants; save. On desktop, drag Hellfest one week later → toast with "Annuler" → click it → back to the old dates. Stretch the right edge by one day → end date +1. Drag a bar to the bottom edge and hold → the calendar scrolls.

## Screenshot loop additions

New states at 1280×800 and 375×812 (plus 1920×1080 for layout): full-page calendar, card with "Modifier" in header, attendee picker open, form with "Qui vient", toast after a move (desktop), "Dates impossibles" toast (desktop). Review each image for empty bands, clipped text, overflow and consistency with the existing panels. Contract details: [contracts/ui-delta.md](./contracts/ui-delta.md); data rules: [data-model.md](./data-model.md).
