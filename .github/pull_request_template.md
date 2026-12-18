## Description

<!-- Task or story: e.g. T049, specs/001-festival-calendar-ui User Story 4 -->

### What is changing?

<!-- What is added, changed or removed -->

### Why this change?

<!-- The user need, story or requirement (FR-/SC-) behind it -->

### How does it work?

<!-- Short technical approach; link an ADR in book/src/specs/architecture/700-adr/ if a decision was made -->

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Documentation
- [ ] Refactoring (no behavior change)
- [ ] Tests

## Bugfix (fill only for a bug fix)

- **Symptom**:
- **Root cause**:
- **Fix**:
- **Why the 2 new tests**: <!-- 1 reproduces the bug, 1 robustness case -->

## Checklist

- [ ] Tests written first and seen failing (`tests/AGENTS.md`)
- [ ] UI labels follow `specs/<NNN-feature>/contracts/ui.md` (French)
- [ ] Task ticked in `specs/<NNN-feature>/tasks.md`
- [ ] Docs updated in `book/` and `book/src/SUMMARY.md` if structure or decisions changed

## Tests run

```bash
npm run quick        # at each commit that touches src/ or tests/
npm run typecheck
npm run test
npm run e2e
npm run build
npm run test:sql     # when supabase/ or tests/sql/ changed
```

<!-- Paste the summary lines (passed / failed counts) -->

## Screenshots (UI changes)

<!-- `npm run screenshots`, then attach the affected desktop and phone images from test-results/screenshots/ -->
