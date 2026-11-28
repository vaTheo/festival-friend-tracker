# ADR-0003 — shadcn/ui for the Interface

Status: Accepted

## Context

The app needs a coherent, accessible UI now (side panel, dialogs, forms, switches),
with a plain look, while the final visual design is a separate later feature. Two stacks
were proposed: option A (MUI X Scheduler) and option B (shadcn/ui + FullCalendar).

## Decision

- Use option B, chosen by the user: Tailwind CSS 4 and shadcn/ui (CLI 4.23, style `radix-nova`, base colour neutral, CSS variables).
- Components in `src/components/ui/`: Button, Sheet, Dialog, Input, Textarea, Switch, Label, Popover, and Form.
- The CLI ships an empty `form` item, so `form.tsx` (react-hook-form bindings) was written by hand from the classic shadcn form.
- Forms use react-hook-form with zod schemas shared with stored-data validation.
- The festival panel and People screen use Sheet: from the right at 640 px and wider, from the bottom below.

## Consequences

- Components are source files in the repo, so the design feature can restyle them freely.
- Radix primitives give focus trapping, Escape to close and labelled controls, which the accessibility tests rely on.
- ~~Keep styling neutral until the design feature (constitution principle V).~~ Superseded by [ADR-0005](ADR-0005-golden-hour-design-tokens.md): the Golden Hour tokens restyle the components.

## Alternatives considered

- MUI X Scheduler (option A): heavier, its own look, less control over the rolling view.

Details: [plan.md](../../../../../specs/001-festival-calendar-ui/plan.md), [research.md R5 and R7](../../../../../specs/001-festival-calendar-ui/research.md).
