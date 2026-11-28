# Architecture

This section describes how festival-friend-tracker is built and the decisions behind it.

## Reading order

1. `001-overview.md`
2. `010-source-layout.md`
3. `020-data-and-storage.md`
4. `030-ui-contract.md`
5. `040-golden-hour-tokens.md`
6. `700-adr/` ([index](700-adr/README.md), ADR-0001 to ADR-0004)
7. `800-limits-roadmap.md`

## Use this section for

- understanding the app end to end before changing it
- finding where a piece of logic lives
- the stored data format and its guarantees
- the Golden Hour colour, font and motion tokens and their guard tests
- why FullCalendar, localStorage and shadcn/ui were chosen, and why bar editing is desktop only

## Related sections

- [Dev Guide](../dev-guide/README.md) for setup, coding rules and tests
- [Implementation](../implementation/README.md) for feature specs, plans and tasks
