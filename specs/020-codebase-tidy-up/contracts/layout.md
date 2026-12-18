# Contract: source layout after the tidy-up

The target the restructure must reach, and the rules `tests/unit/layout-rules.test.ts` checks. File names inside a split are the builder's call unless named here.

## Tree

```text
src/
├── main.tsx, App.tsx
├── domain/                 # types, schemas, dates, palette, motion maths, pure edits
│   └── edits.ts            # NEW: the (AppData, …) => AppData edits from store.ts
├── storage/                # the only folder that knows the stored document
│   ├── keys.ts             # NEW: key names, messages, StorageLike and store types
│   ├── read.ts             # NEW: read, migrate, back up, restore (injected storage)
│   └── store.ts            # the live store, browserStorage(), cross-tab listener
├── sync/                   # pure sync layer; declares the store port it needs
├── lib/                    # small shared modules with no feature knowledge
│   ├── grid-dom.ts         # MOVED from features/calendar
│   └── page-ready.ts       # MOVED from features/shell
├── components/
│   ├── ui/                 # generated, untouched
│   └── Mandala.tsx         # MOVED from features/shell
└── features/
    ├── shell/              # top of the tree: gate, loader, CalendarApp, use-app-data.ts (NEW home of the hook)
    ├── calendar/
    ├── festival/
    ├── people/
    ├── sync/
    └── scenes/
        ├── engine/         # drawing; governor.ts MOVED in; owns the SceneStage type
        ├── scenarios/      # one folder per scene, each with its SCENE.md
        └── overlay/        # NEW: SceneOverlay, stages hook, NameBubbles, measure,
                            # ambiance-store, after-open, after-paint, card-engine (MOVED from festival)
```

## Rules

1. **Stored data**: `window.localStorage` is named in `src/storage/store.ts` only. Modules outside `src/storage/` never read or write a storage key.
2. **React-free**: `src/domain/`, `src/sync/`, `src/storage/`, `src/features/scenes/engine/`, `src/features/scenes/scenarios/` import neither `react` nor `react-dom`.
3. **Layer direction**: `domain` imports nothing from the app; `sync` imports `domain`; `storage` imports `domain` and `sync`; `lib` and `components` import `domain` and `lib` only; features import all of the above. Nothing below `features/` imports a feature.
4. **Feature direction** (an arrow means "may import"):

   ```text
   shell ──► calendar, festival, people, sync, scenes/overlay
   calendar ──► people, scenes/overlay
   festival ──► people, scenes/overlay
   people ──► scenes/overlay
   sync ──► (no feature)
   scenes/overlay ──► scenes/engine, scenes/scenarios (types statically; values only by dynamic import,
                      except engine modules that never reach three, such as governor.ts)
   scenes/scenarios ──► scenes/engine
   scenes/engine ──► scenes/scenarios only in scene-engine.ts (the scene table)
   ```

   No other edge between features. No loop.
5. **Lazy boundary** (unchanged, checked by `scripts/check-bundle.mjs`): the entry's static graph holds no calendar, no scene module and no `three`; `CalendarApp.tsx` and `engine/scene-engine.ts` keep their paths and are reached only by dynamic import. A module imported by `App.tsx` or the code screen must not import from `features/calendar`, `features/scenes` or `three`.
6. **Size**: no file under `src/` (outside `components/ui/`) is over 400 lines unless listed in `specs/020-codebase-tidy-up/exceptions.md` with a reason; at most 5 entries.
7. **One copy of shared state**: a module-level cache or singleton (`toonCache`, `flatCache`, `instanceMaterials`, `stageMaterial`, `prepared`, the warm engine slot, the page-ready state, the ambiance store, `defaultStore`) exists in exactly one module after any split or move.
8. **Names**: components `PascalCase.tsx`; every other module kebab-case (`use-sync.ts`, `use-stages.ts`, `use-drag-auto-scroll.ts`).
9. **Colour**: no colour literal under `src/features/`, `src/App.tsx`, `src/lib/`, `src/components/` (outside `ui/`).
10. **Comments**: no task, requirement, research or decision number in a comment under `src/`.

## What a move must update

For every moved or renamed file, the search phase lists and the step updates: importers in `src/` and `tests/`; `vi.mock` paths; `scripts/check-bundle.mjs` literals; `scripts/quick-select.mjs` (`FULL_RUN`, `NO_E2E`, `featureFolder`) and `tests/unit/e2e-links.test.ts`; guard globs; `book/src/specs/architecture/010-source-layout.md` and any page naming the path; `AGENTS.md`, `tests/AGENTS.md`, skills; the `SCENE.md` files; `specs/*/` documents of merged features are history and are not rewritten.
