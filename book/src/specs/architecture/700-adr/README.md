# ADRs

Durable decisions, one page each. A new ADR takes the next number and is listed here
and in `SUMMARY.md` in the same change.

| ADR | Decision | Status |
|-----|----------|--------|
| [ADR-0001](ADR-0001-fullcalendar-rolling-day-grid.md) | FullCalendar day grid over a long range for the rolling calendar | Accepted |
| [ADR-0002](ADR-0002-localstorage-and-cross-tab-sync.md) | `localStorage` document and cross-tab sync | Accepted |
| [ADR-0003](ADR-0003-shadcn-ui.md) | shadcn/ui for the interface | Accepted (neutral-styling consequence superseded by ADR-0005) |
| [ADR-0004](ADR-0004-desktop-drag-editing.md) | Drag and stretch bars on desktop only, with an undo toast | Accepted |
| [ADR-0005](ADR-0005-golden-hour-design-tokens.md) | Golden Hour design tokens: `src/index.css` plus the drift-tested `src/domain/golden-hour.ts`, no colour literals in UI code | Accepted |
| [ADR-0006](ADR-0006-webgl-scene-overlay.md) | One WebGL overlay canvas for the decorative scenes | Accepted |
| [ADR-0007](ADR-0007-scene-draw-batching.md) | Scene draw batching: one shared lit scene, instanced characters, baked rigid props, pixel-diff gate | Accepted |
| [ADR-0008](ADR-0008-supabase-sync.md) | Supabase sync: database functions only, device token, lockout on the code check, server-time cursor, latest save wins per item with final tombstones, local copy plus queue | Accepted |
| [ADR-0009](ADR-0009-scene-quality-and-power.md) | Scene quality floor (full density, smooth edges, never lower resolution) and power from drawing less often | Accepted |
| [ADR-0010](ADR-0010-outfit-items-in-scene-engine.md) | Outfit items in the scene engine: one optional outfit per person, engine-owned items on body anchors, busy hands and sockets, seeded accessories removed | Accepted |
| [ADR-0011](ADR-0011-shirt-colour-is-dot-colour.md) | The shirt colour is the dot colour: one `Person.color` (20 colours, 21 with Chartreuse added after 009), "Torse nu" gives a white dot, legacy hex shirts read as the person colour | Accepted |
| [ADR-0012](ADR-0012-service-worker-precache.md) | Precache-only service worker (vite-plugin-pwa, no runtime route, quiet updates, files kept on the first visit) for install and offline launch | Accepted |
