# Research notes: picker UI (feature 007)

Read-only study of the character picker, 2026-12-11. Paths are relative to the repository
(worktree `festival-friend-tracker-007`, branch `007-character-outfits`). Line numbers are from that
branch at the time of reading.

## Q1. Where the picker lives (dialog or full screen on phone)

- **Decision**: One `OutfitPicker` component built on the shadcn `Dialog` (`src/components/ui/dialog.tsx`).
  At 640 px and wider it is a centred dialog, about 40 rem wide, in two columns: preview on the left,
  rows on the right. Below 640 px (`WIDE_QUERY`) the same dialog fills the screen (`inset-0`, `h-dvh`,
  no radius, no translate): title bar, preview fixed at the top, rows in a scrolling list, footer
  pinned at the bottom.
- **Rationale**:
  - A dialog works the same from both entry points. The People screen is a Sheet, and the identity
    menu is a Popover in the header (`App.tsx:252-257`, `App.tsx:356-364`). A dialog can open over
    both.
  - There is already a dialog opened over a sheet: the delete confirmation inside the festival card
    (`src/features/festival/FestivalCard.tsx:215-216`) and the people delete dialog
    (`src/features/people/PeopleScreen.tsx:182-207`). Radix stacks these layers, and Escape closes
    only the top one.
  - The default `DialogContent` is `max-w-[calc(100%-2rem)] sm:max-w-sm`
    (`dialog.tsx:62`). That gives 343 px on a phone and 384 px on desktop. This is too narrow for a
    side-by-side layout on desktop, and too tight on a phone once seven 44 px rows sit under a
    preview. So the classes are widened per breakpoint with `className`, not by editing the generated
    component.
  - Phone height budget at 375 × 812: title bar 52 + preview 200 + 7 rows × 52 with 4 px gaps (388)
    + footer 68 + padding 32 = 740 px. This fits with no scroll. On a real phone with browser bars
    (about 700 px) the row list scrolls while the preview and footer stay visible.
  - Desktop at 1280 × 800: the two-column dialog is about 460 px tall. It fits with room to spare.
- **Alternatives considered**:
  - A new Sheet (`FestivalPanel`). It slides from the bottom on a phone with `max-h-[85svh]`
    (`FestivalPanel.tsx:37-38`). This is a second sheet over the People sheet, which looks odd, and
    85svh leaves less height than full screen.
  - Inline in the People screen, like the edit form (`PeopleScreen.tsx:168-180`). This cannot open
    from the identity menu, and the preview would scroll away from the rows.
  - A route or page. The app has no router.
- **Risks**:
  - The dialog can stack over the People sheet. Then two modal layers are open. Focus return must
    go to the "Personnage" button that opened it.
  - The full-screen phone dialog changes the `DialogContent` positioning with `max-sm:` classes. If
    shadcn is updated later, check that the positioning classes still win.

## Q2. Who owns the picker state and where it is mounted

- **Decision**: Each entry point mounts its own `OutfitPicker`, as PeopleScreen already does for its
  delete dialog. `PeopleScreen` holds `outfitId` state next to `editingId` and `deletingId`
  (`PeopleScreen.tsx:136-139`). `IdentityPicker` holds `outfitOpen` next to `open` (`IdentityPicker.tsx:48`).
  Both get one new prop from App, `onSaveOutfit(personId, outfit): boolean`, with the same pattern as
  `onUpdate` (`PeopleScreen.tsx:26`).
- **Rationale**: This keeps `App.tsx` light. Feature 006 already kept wiring out of App to stay clear
  of branch 005 (`specs/006-living-scenes/research.md:168-170`). The picker keeps a draft outfit in its
  own state. Nothing reaches the store before "Enregistrer" (FR-005).
- **Alternatives considered**:
  - One picker in App with a `outfitFor: personId | null` state. That means one mount, but App grows
    and both children need a callback that goes up to it.
  - A module store like `ambiance-store.ts`. This is too much for a dialog's open flag.
- **Risks**: Two mounts of the same component. Only one can be open at a time, because the header is
  under the People sheet's modal overlay while that sheet is open.

## Q3. How the live preview renders, and WebGL context limits

- **Decision**: Reuse the warm card engine (`src/features/festival/card-engine.ts`) through
  `acquireCardEngine`. The preview is one more lease owner, like `CardStage`. It draws one stage:
  `box = { left: 0, top: 0, right: w, bottom: h, festivalId: 'outfit-preview', segment: -1, days: 7, firstDate }`,
  `freeHeight = h`, a cast of one (the person, with the draft outfit), ambiance `during`. The scene is a
  new preview-only scenario `portrait`: one character in the middle, facing the camera at a slight
  three-quarter angle, swaying gently. The scenario draws the character larger than in the scenes
  (see risks). The `CardStage` mount sequence is copied: wait for the open animation, then one frame,
  then lazy `import()` of the engine, then acquire.
- **Rationale**:
  - The page keeps two WebGL contexts at most: the calendar overlay and the card
    (`card-engine.ts:1-4`, `CardStage.tsx:75`). A third context would cost about 100 MB more
    (`specs/006-living-scenes/research.md:86-92`) and phones may refuse it.
  - The card and the picker are never visible together. The festival sheet is modal, so the header's
    identity menu cannot be pressed while a card is open. "Gérer les personnes" closes the card
    before it opens People (`App.tsx:150-153`).
  - If the picker acquires the engine while a closing card still holds it, the newer owner takes
    over (`card-engine.ts:103-111`). The old card's `release` and `setStages` then do nothing
    (`card-engine.ts:93-95`, `:117`). This path is already safe.
  - The engine is kept warm for 30 s after release (`card-engine.ts:31`, `:100`). So opening the
    picker right after a card compiles nothing new, except the portrait scenario.
  - An outfit change with the same person id goes through `setCast` without a walk-in, because
    `peopleChange` sees nobody join or leave (`living-stage.ts:236-257`). `sameCast` compares only
    person id and colour (`living-stage.ts:150-152`). It must also compare the outfit, or the preview
    never changes. The scene stage then rebuilds only the cast batch (006 R7, "keepdecor").
  - FR-005 asks for a change within 100 ms. `setStages` draws at once when the loop has not drawn
    recently (`scene-engine.ts:380-384`). The ambient beat is 83 ms (12 fps). The preview should be
    driven like a hovered stage (30 fps) while the picker is open, or call `redraw()` after each
    `setStages`. Both meet 100 ms.
  - Under reduced motion the lease runs in `still` mode (`CardStage.tsx:81`, `:97-100`). The portrait
    then stands still in a neutral pose at `STILL_TIME` (`scenario.ts:18`). Each change repaints the
    still picture, which matches the spec edge case.
- **Back items (wings, unicorn backpack)**: these are hard to see from the front. When the back row
  changes, the portrait turns to show its back for about 1.2 s, then turns back. Under reduced motion
  the still pose is a three-quarter view, so wings and backpack show at the side.
- **Alternatives considered**:
  - Reuse an existing scene (for example `dance-circle` with one person). This needs no new scenario.
    But the lone dancer may not be centred, decor may cover items, and the character stays small.
  - A third WebGL context just for the picker. This is simpler code, but it breaks the "two contexts
    at most" rule (`card-engine.ts:3`) and costs memory.
  - Render the preview as SVG or CSS. It would not match the 3D chibi look and would not show item
    motion. It would be a second drawing of every item to maintain.
- **Risks**:
  - Size. Character height is `CHIBI_HEIGHT × CHARACTER_SCALE = 0.9 × 1.55` world units
    (`characters.ts:38-40`), over `UNITS_H = 3` per free height (`background.ts:31`, `:84-88`). So a
    character is about 46 % of the stage height: 93 px in a 200 px phone preview. To look "large",
    the portrait scenario needs its own zoom, about ×1.6, giving about 150 px. This needs a small
    engine change (a per-scenario character scale or camera zoom). The plan must decide it.
  - `SceneStage.scene` is a `SceneKey` (`useStages.ts:21`) and `SCENARIOS` is a full
    `Record<SceneKey, Scenario>` (`scene-engine.ts:111`). `portrait` must not become a `SceneKey`, or
    it shows up in the festival form's scene list (`scene-pick.ts:8-17`). Use a wider engine-side type,
    for example `StageScene = SceneKey | 'portrait'`.
  - `CardStage` keys its cast on `[id, color, name]` (`CardStage.tsx:50`). It must also key on the
    outfit, or a saved outfit does not reach the open card (FR-008). This is outside the picker, but it
    is the same bug class as `sameCast`.
  - `afterOpenAnimation` only looks for `[data-slot="sheet-content"]` (`CardStage.tsx:31-35`). The
    picker needs `[data-slot="dialog-content"]` too. Move the helper to a shared module.
  - `acquireCardEngine` keeps its card name, but the picker is now a second user. Rename it (for
    example `acquireWarmEngine`), or document it in the module comment.

## Q4. No WebGL (FR-018)

- **Decision**: When the engine import fails or `acquireCardEngine` throws (no WebGL, same path as
  `CardStage.tsx:69`, `:84-86`), the preview box keeps the sunset gradient and shows a short text
  instead of the picture: the person's name with their dot, then one line per place in plain words,
  for example "T-shirt : Torse nu · Tête : Bonnet de lutin · Main : Totem". Rows and buttons work the
  same. `data-preview="text"` marks this state.
- **Rationale**: Matches the edge case "the picker shows the choice names and a short plain-text
  description". The e2e suite turns WebGL off by default in `seed()`
  (`specs/006-living-scenes/research.md:225`). So most picker e2e specs run in this mode, and only the
  preview specs opt in to WebGL.
- **Alternatives considered**: Hide the preview box with no text. This leaves an empty top half on a
  phone.
- **Risks**: The fallback text repeats what the rows say. It is `aria-hidden` to avoid a double
  reading. The rows and the live region are the accessible source.

## Q5. Row layout, arrows and wrap-around

- **Decision**: Seven rows, in this order: T-shirt, Tête, Visage, Main, Dos, Taille, Poignets. Each
  row is `[‹] [place label over choice name] [›]`:
  - Left: `Button variant="outline"` `size-11` (44 × 44) with lucide `ChevronLeft`, accessible name
    "Tête : précédent".
  - Middle, `flex-1`, centred: the place label (`text-xs` muted) on top and the choice name
    (`text-sm font-medium`) below. The name can wrap to two lines and is never cut off. The T-shirt
    row shows a `PersonDot` swatch before the name for "Ma couleur" and the 12 colours.
  - Right: the same button with `ChevronRight`, "Tête : suivant".
  - Index arithmetic `(i ± 1 + n) % n` over the place's options. "Rien" is index 0 for item places,
    so "next" from the last item goes to "Rien" and "previous" from "Rien" goes to the last item
    (acceptance 1.2).
  - The T-shirt options are, in order: "Ma couleur", the 12 `PERSON_COLORS` named by `COLOR_NAMES`
    (`src/domain/palette.ts:23-36`: Rouge … Ardoise), then "Torse nu". The T-shirt row has no "Rien".
  - An unknown stored item (FR-015) shows "Rien". "Next" from it goes to the first item, and
    "previous" goes to the last one. An untouched row saves the raw stored value unchanged.
- **Rationale**: Text names at 14 px are up to about 190 px wide ("Oreilles de chat lumineuses").
  At 375 px the row is 311 px wide inside the padding. That leaves 311 − 88 − 16 = 207 px for the
  middle, so the longest name fits on one line and wraps cleanly at larger font sizes. Putting the
  label above the name, instead of in its own column, saves about 70 px.
- **Alternatives considered**:
  - A label column on the left. The name is then squeezed to about 135 px and most long names wrap.
  - A grid of thumbnails per place. This would need 17 extra renders, and it does not match the
    owner's "arrows" ask (D78).
- **Risks**: "Ma couleur" reads oddly on someone else's picker (Léa's, opened by Théo). FR-002 fixes
  the label, so it stays. The swatch shows which colour it is.

## Q6. "Au hasard", "Enregistrer", "Annuler", Escape, closing

- **Decision**:
  - Footer, one row on every width: "Au hasard" (outline, lucide `Dices` icon, on the left),
    "Annuler" (outline) and "Enregistrer" (primary) on the right. All `h-11`. On a phone the three
    buttons measure about 306 px, which fits in 343 px.
  - "Au hasard" draws each row from its own list with uniform chance, "Rien" and "Ma couleur"
    included, using `Math.random`. If the result equals the current draft, it draws once more.
    Nothing is saved (FR-006).
  - "Enregistrer" calls `onSaveOutfit`. When it returns true, the picker closes. When it returns
    false, the picker stays open and the app banner explains why, as the people delete does
    (`PeopleScreen.tsx:196-197`).
  - "Annuler", Escape, the close "×" ("Fermer", `dialog.tsx:68-79`) and a click on the overlay all go
    through `onOpenChange(false)`. That path drops the draft (FR-006, acceptance 1.3).
  - If the person is deleted while the picker is open, the picker closes without saving. This uses
    the same "gone" effect as the festival panel (`App.tsx:207-211`).
  - If a sync changes the person while the picker is open, the draft is kept. The preview reads the
    live person colour for "Ma couleur" (FR-013). On "Enregistrer" the latest save wins, as for names
    today (FR-014).
- **Rationale**: Every closing path except "Enregistrer" behaves like "Annuler", as FR-006 asks.
  Radix already maps Escape and outside clicks to `onOpenChange`.
- **Alternatives considered**: Ask "Abandonner les changements ?" before closing a changed draft.
  The spec does not ask for it, and it adds a step to every Escape.
- **Risks**: A stray tap on the overlay on desktop loses the draft. This is accepted by FR-006. On a
  phone the dialog is full screen, so there is no overlay to tap.

## Q7. Keyboard and screen reader

- **Decision**:
  - `DialogContent` with `DialogTitle` "Personnage de Léa" (the person's name). There is no visible
    description, so `aria-describedby={undefined}`, as in `FestivalPanel.tsx:28`.
  - Each row is `<div role="group" aria-labelledby="outfit-place-head">`, labelled by its place label.
    The arrows are real `<button>`s labelled "<Place> : précédent" / "<Place> : suivant".
  - One visually hidden live region `<p role="status" aria-live="polite">` per picker. After each
    arrow press it says "<Place> : <choix>", for example "Tête : Bonnet de lutin". After "Au hasard"
    it says "Tenue au hasard". After a failed save, the banner (`role="alert"`) speaks instead.
  - Focus on open: Radix focuses the first tabbable element, which is "T-shirt : précédent". Tab
    order: the 14 arrows row by row, then "Au hasard", "Annuler", "Enregistrer", then "Fermer".
  - Focus on close: back to the opener. From the People screen, Radix returns focus to the
    "Personnage" button. From the identity menu, the menu item is gone with the popover, so
    `onCloseAutoFocus` must focus the identity button, like the `returnFocus` fallback
    (`App.tsx:122-127`, `FestivalPanel.tsx:30-33`).
  - Every focusable element uses the 2 px magenta ring that buttons already have (`button.tsx:10`,
    `contracts/ui.md:129`).
- **Rationale**: Buttons with names match acceptance 5.3 ("each arrow is a button with a label such
  as 'Tête : suivant'"). One live region avoids seven regions reading at once after "Au hasard". A
  name on each value would be read again on each focus. The group label plus the live message is
  enough.
- **Alternatives considered**:
  - `role="spinbutton"` per row with `aria-valuetext` and Up/Down keys. This is the closest ARIA
    pattern. But it has weak support on mobile screen readers, it does not wrap around by convention,
    and it hides the two buttons that the spec names.
  - `aria-live` on each value span. Seven announcements at once after "Au hasard".
- **Risks**: Fourteen tab stops is a lot. As an option, Left and Right arrow keys on a focused arrow
  could also switch that row. This is not needed by the spec and is left out unless the plan wants it.

## Q8. Touch targets and the 375 × 812 layout

- **Decision**: Every picker control is at least 44 × 44 px: arrows `size-11`, footer buttons `h-11`,
  and the close "×" grown from `icon-sm` (28 px, `button.tsx:35-36`) to `size-11` inside the picker.
  The phone layout is the one in Q1. The picker never sets a width in px. It uses `w-full` and
  `min-w-0` with names that wrap, so 320 px still has no horizontal scroll.
- **Rationale**: FR-016 and FR-017. The shadcn defaults are 32 px (`button.tsx:27-28`, `icon: size-8`),
  below the minimum.
- **Alternatives considered**: Add a `touch` size variant to `button.tsx`. The project says to edit
  generated shadcn files only knowingly (`AGENTS.md`). Classes at the call site are enough.
- **Risks**: The new "Personnage" button in the People list is a 28 px `sm` button like its
  neighbours "Modifier" and "Supprimer" (`PeopleScreen.tsx:157-162`). FR-016 targets the picker, so
  this matches the existing row. At 375 px, three text buttons leave about 55 px for the name, which
  is then cut off. See Q9.

## Q9. Entry points

- **Decision**:
  - **People screen**: a "Personnage" button on each person line, before "Modifier"
    (`PeopleScreen.tsx:157`). Below 640 px it shows the lucide `Shirt` icon only, with the text
    "Personnage" visually hidden, so the accessible name stays "Personnage". From 640 px up it shows
    icon and text.
  - **Identity menu**: when an identity is chosen, a "Mon personnage" button between the people list
    and "Gérer les personnes" (`IdentityPicker.tsx:69-86`). The popover closes, then the picker opens
    for `me`. The item is absent when no one is chosen ("Qui es-tu ?").
- **Rationale**: FR-007 and acceptance 5.1/5.2. The icon on a phone keeps names readable in the
  People list. The accessible name is the same on every width, so tests do not depend on the width.
- **Alternatives considered**:
  - Open the picker by tapping a character in a scene. The scenes are `aria-hidden` and clicks
    already play a reaction (`contracts/ui.md:49`). Not keyboard reachable.
  - Name the button "Personnage de Léa". This is clearer for screen readers, but "Modifier" and
    "Supprimer" do not carry the name either. Keep one style for the line.
- **Risks**: Several "Personnage" buttons share one name. Tests scope them by the list item, as they
  already do for "Modifier".

## Q10. Proposed contract text for `contracts/ui.md` (feature 007)

French labels (accessible names unless noted):

| Element | Label / role |
|---|---|
| People line button | `button` "Personnage" (icon only below 640 px, same name) |
| Identity menu item | `button` "Mon personnage" (only when an identity is chosen) |
| Dialog | `role="dialog"`, title "Personnage de <nom>" |
| Row labels (visible) | "T-shirt", "Tête", "Visage", "Main", "Dos", "Taille", "Poignets" |
| Arrows | "<Ligne> : précédent", "<Ligne> : suivant" (e.g. "Tête : suivant", "T-shirt : précédent") |
| T-shirt choices | "Ma couleur", "Rouge", "Orange", "Moutarde", "Vert pomme", "Vert", "Turquoise", "Cyan", "Bleu", "Violet", "Rose", "Marron", "Ardoise", "Torse nu" |
| Empty place | "Rien" |
| Item names | FR-003 names, unchanged |
| Footer | "Au hasard", "Annuler", "Enregistrer"; close "×" keeps "Fermer" |
| Live region | `role="status"`: "<Ligne> : <choix>" after an arrow; "Tenue au hasard" after "Au hasard" |
| No-WebGL text | "<Ligne> : <choix>" lines joined by " · " (aria-hidden) |

`data-testid` list:

| `data-testid` | Element and attributes |
|---|---|
| `outfit-picker` | the `DialogContent`; `data-person-id` = the person being dressed |
| `outfit-preview` | the preview box, `aria-hidden="true"`; `data-preview` = `webgl` \| `text`; `data-scenes-ready` as on `card-stage` (also `"true"` once the engine attempt failed); `data-outfit` = the draft as `shirt:own;head:elf-hat;face:none;…` so tests check the preview input without reading pixels |
| `outfit-row` | one per row, `role="group"`; `data-place` = `shirt` \| `head` \| `face` \| `hand` \| `back` \| `waist` \| `wrists`; `data-value` = the stable key of the current choice (`own`, a colour hex, `topless`, `none`, or an item key) |
| `outfit-choice` | the choice name text inside each row |
| `outfit-announce` | the visually hidden live region |

Buttons are found by role and name (arrows, "Au hasard", "Annuler", "Enregistrer", "Personnage",
"Mon personnage"). No test id is needed for them.

- **Risks**: Item keys (`elf-hat`, `totem`, …) are owned by the data-model research. This list only
  assumes they are stable ASCII keys.
