# Architecture

This section describes how festival-friend-tracker is built and the decisions behind it.

## Reading order

1. `001-overview.md`
2. `010-source-layout.md`
3. `020-data-and-storage.md`
4. `030-ui-contract.md`
5. `040-design-system.md`, then its detail pages `040-golden-hour-tokens.md` and `050-scene-overlay.md`
6. `060-multi-device-sync.md` (feature 004 overview), then `060-sync-server.md` (Supabase tables, functions, lockout and device token) and `065-sync-client.md` (diff, queue, merge, engine, code screen, indicator)
7. `070-offline-install.md` (feature 016: install and offline launch, precache-only worker)
8. `700-adr/` ([index](700-adr/README.md), ADR-0001 to ADR-0012)
9. `800-limits-roadmap.md`

## Use this section for

- understanding the app end to end before changing it
- finding where a piece of logic lives
- the stored data format and its guarantees
- the Golden Hour design: colour, font and motion tokens and their guard tests, wristband bars, the desktop scenes
- why FullCalendar, localStorage and shadcn/ui were chosen, why bar editing is desktop only, and why the design uses CSS tokens and one WebGL overlay

## Related sections

- [Dev Guide](../dev-guide/README.md) for setup, coding rules and tests
- [Implementation](../implementation/README.md) for feature specs, plans and tasks
