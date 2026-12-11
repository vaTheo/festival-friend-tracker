# Storage contract delta: Living scenes (feature 006)

Base contracts: `specs/001-festival-calendar-ui/contracts/storage.md`,
`specs/004-multi-device-sync/contracts/storage.md`. Only the differences are listed.

- `fft:data.version` becomes `3`. Readers accept `2` and `3`; `> 3` → read-only with the existing
  "newer version" banner. No migration rewrites data on load; the next save writes `3`.
- `Festival.scene?`: one of the seven `SceneKey` values; absent means Automatique. Writers MUST omit
  the key when Automatique (no `null`, no explicit `undefined`). Readers MUST treat an unknown value
  as absent, never invalidate the festival or back up the document because of it.
- Sync payload: unchanged shape; `scene` is inside the festival `data` object (opaque JSON on the
  server, `supabase/migrations/20261129000000_fft_sync.sql`). No server change.
- The ambiance override is NOT stored anywhere (no `localStorage`, no sync).
