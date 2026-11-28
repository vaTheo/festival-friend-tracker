# Limits and Roadmap

## Current limits

- Data lives in one browser: friends do not see each other's festivals or dots yet.
- No accounts: anyone with the browser can act as any person ("Qui es-tu ?").
- The layout assumes about one festival per day; rare overlaps stack in the day grid with a "+N" hint when they do not fit.
- Out of scope for now: list or year view, search, filters, images, festival import.
- Styling is plain on purpose.

## Next steps

- A backend feature to share data between friends; it migrates the `fft:data` document using its `version` field and amends constitution principle I.
- A design feature for colours and visual identity (constitution principle V).

Feature list: [Implementation](../implementation/README.md). Scope of feature 001: [spec.md](../../../../specs/001-festival-calendar-ui/spec.md).
