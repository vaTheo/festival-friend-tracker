# Data Model: Installable app that opens offline (016)

No stored user data changes. `fft:data` (version unchanged), `fft:me`, `fft:sync` and the `fft:data:backup-*` rule are untouched; no migration.

## App description (`manifest.webmanifest`, built from `pwa.config.ts`)

| Field | Value | Rule |
|---|---|---|
| `name` | Festivals entre copaines | owner decision |
| `short_name` | Festivals | ≤ 12 characters (fits under an icon) |
| `description` | French sentence | French (constitution II) |
| `lang` | `fr` | |
| `start_url`, `scope` | `./` (resolved against the Vite `base`) | FR-007: works under `/festival-friend-tracker/` and at a root |
| `display` | `standalone` | no address bar |
| `theme_color` | `DUSK` #3D1A3A | from `src/domain/golden-hour.ts` |
| `background_color` | `SAND` #FFF1DC | from `src/domain/golden-hour.ts` |
| `icons` | 192 any, 512 any, 512 maskable, `favicon.svg` any | every declared file exists at its declared size |

## Kept app files (worker precache)

- One list per build: every file of `dist/` matching `js, css, html, woff, woff2, svg, png, webmanifest`, each with a revision.
- Only same-origin relative URLs (never `://`).
- Must include `index.html`, the entry chunk, the `CalendarApp` chunk and the `scene-engine` chunk.
- Lifecycle: *installing* (first visit or new version fetched) → *waiting* (an older worker still controls an open window) → *active* (no old window left; old list deleted). Never `skipWaiting`, never `clients.claim`.
- Holds no user data.

## App icon set

| File | Size | Drawing | Used by |
|---|---|---|---|
| `public/favicon.svg` | vector | simplified (no raised arms) | browser tab, `sizes: any` manifest icon |
| `public/icons/icon.svg` | vector | full concept C | source of the `any` PNGs |
| `public/icons/icon-maskable.svg` | vector | full, inside the 80 % safe circle | source of the maskable PNG |
| `icon-192.png`, `icon-512.png` | 192, 512 | full | manifest `any` |
| `icon-maskable-512.png` | 512 | maskable | manifest `maskable` |
| `apple-touch-icon.png` | 180, opaque | full | iPhone home screen |

Colours allowed: the Golden Hour palette only (DUSK, BERRY, CORAL, SUN, INK, LAGOON, MAGENTA, SAND).
