# Research notes: dot renderers (009)

Scope: every place that shows a person's colour, and how each changes so that the dot shows the
displayed colour (white while topless, outlined) and the scene shirt equals the dot.
Read only; no code changed. Line numbers are from branch `009-shirt-dot-colour` at `3267e8b`.

## Q1. Where is a person's colour shown today?

**Decision**: there are 8 dot renderers, 1 People-screen swatch group, and 1 scene path. All read
`person.color` directly. They must all read one helper instead.

| # | Place | Code | Reads today |
|---|---|---|---|
| 1 | Festival bar dots (`attendee-dot`) | `src/features/calendar/FestivalBar.tsx:130-142` (own `<span>`, not `PersonDot`, `ring-1 sm:ring-2 ring-sand`, inline `backgroundColor: person.color` at :140) | `person.color` |
| 2 | Festival card "Qui vient" chips | `src/features/festival/FestivalCard.tsx:169` | `person.color` via `PersonDot` |
| 3 | Attendee picker rows | `src/features/festival/AttendeePicker.tsx:41` | `person.color` via `PersonDot` |
| 4 | Identity list rows | `src/features/people/IdentityPicker.tsx:31` | `person.color` via `PersonDot` |
| 5 | Identity button "Je suis : …" (on the dusk header) | `src/features/people/IdentityPicker.tsx:70` | `me.color` via `PersonDot` |
| 6 | People screen list line | `src/features/people/PeopleScreen.tsx:164` | `person.color` via `PersonDot` |
| 7 | Picker "Haut" row swatch (`outfit-swatch`) | `src/features/people/OutfitPicker.tsx:40,61,72` (`swatchOf`: hex, else `person.color`, `null` when bare) | draft shirt |
| 8 | Picker preview, no-WebGL text mode | `src/features/people/OutfitPreview.tsx:134` | `person.color` (ignores the draft) |
| 9 | People form swatches + default value | `src/features/people/PeopleScreen.tsx:37-40` (`freeColor`), `:61` (edit default), `:100-121` (radios) | `person.color` |
| 10 | Scene shirt | `src/domain/scene-people.ts:20-22` (`castMember`), `src/domain/outfit.ts:107-125` (`resolveOutfit`, `lookKey`, `outfitOfLook`), `src/features/scenes/engine/characters.ts:330-331,268-288` (`chibi` uses `outfit.shirt`, skin when null) | stored shirt hex, else `person.color` |

Not a renderer: name bubbles carry no dot and no colour. `src/features/scenes/NameBubbles.tsx:66-75`
is a dusk pill with the name only. The spec's "name bubbles" item in FR-002 needs no code; the plan
should say so, so nobody adds a dot there.

`Character.colour` (`characters.ts:350`) is written but never read in `src/` (grep of `.colour`
finds only `useStages.ts:84`, `living-stage.ts:156`, `portrait.ts:22`, `characters.ts:330`, all on
`CastMember`). Candidate dead code in the touched scope.

No `data-person-color` attribute exists in `src`, `tests` or `specs` (grep empty). Tests read the
inline `background-color` instead (Q6).

**Risks**: a new renderer added later that reads `person.color` would show the underlying colour of a
topless person. Mitigation in Q2 (one helper) and Q6 (a unit test that scans for `.color` in
`src/features` dot code is not worth it; a review rule is enough).

## Q2. One pure helper

**Decision**: add to `src/domain/outfit.ts` (pure, no React, already owns shirt rules):

```ts
/** The person's colour as worn (009): a palette shirt saved by 007 wins, else Person.color. */
export const personColour = (p: { color: string; outfit?: Outfit }): string =>
  paletteHex(p.outfit?.shirt ?? '') ?? p.color

/** Dot colour everywhere (009 FR-002, FR-003): white while topless, else the worn colour. Derived, never stored. */
export const displayedDotColour = (p: { color: string; outfit?: Outfit }): string =>
  p.outfit?.shirt === 'bare' ? WHITE : personColour(p)
```

and make `resolveOutfit` use `personColour` for its shirt. Invariant to unit-test for every
`SHIRT_CHOICES` value, every palette colour, unknown values and no outfit:
`resolveOutfit(p).shirt ?? WHITE === displayedDotColour(p)`. That single test is the data half of
SC-003 ("no shirt disagrees with the dot").

**Rationale**:
- `resolveOutfit` already computes `paletteHex(shirt) ?? person.color` (`src/domain/outfit.ts:110`).
  The dot only has to read the same thing. One function, two callers, no drift.
- The read-time precedence "palette shirt beats `Person.color`" satisfies FR-009 / US4.2 ("a stored
  shirt colour becomes the person's colour for dots and scenes") and SC-005 ("nothing is rewritten
  until someone saves") without a load migration.
- An unknown shirt value (newer app) falls back to `person.color` (US4.4), as `paletteHex` returns
  undefined for it.
- The picker passes `{ ...person, outfit: draft }`, so the row dot and the preview follow the draft
  at once (FR-004) with the same helper; `OutfitPreview.tsx:48` already does this for `castMember`.

**Alternatives**:
- Helper on `Person` in `store.ts`: rejected, renderers and the engine need it without the store.
- Migrate on load (bump version, copy shirt hex into `color`, set shirt to "wear my colour"): simpler
  readers, but rewrites data on open, against SC-005. Left to the data-model lane to decide; the
  helper stays correct either way (after a migration `personColour` just returns `color`).
- Return `{ colour, bare }`: not needed, `WHITE` is never a person colour (`src/domain/palette.ts:5-18`),
  so `colour === WHITE` identifies the topless dot.

**Risks**:
- Write paths must keep shirt and colour equal, or the helper shows the shirt. A People-screen swatch
  change (FR-005) must also rewrite a hex `outfit.shirt` (or set it to the "wear my colour" value);
  a picker save must set `color`. Coordinate with the storage/sync lane.
- `freeColor` (`PeopleScreen.tsx:37-40`) and the edit default (`:61`) must use `personColour`, else
  US3.2 fails: a person saved orange in the picker under 007 data would show their old swatch.

## Q3. The white token

**Decision**: use the existing `WHITE = '#FFFFFF'` from `src/domain/golden-hour.ts:27` (mirror of
`--card` / `--popover`, `:61-62`). No new token. Inline `backgroundColor` like every other dot, so
`tests/unit/no-color-literals.test.ts` stays green (the literal lives in `src/domain`).

**Rationale**: FR-013 asks for colours from the design tokens; `WHITE` is one and is already pinned
by `tests/unit/tokens.test.ts` through `CSS_TOKENS`.

**Alternatives**: Tailwind `bg-white` (not a project token, constitution V); a new `--bare-dot` token
(one more name for the same value, no gain).

**Risks**: none known.

## Q4. The outline

**Decision**: keep the sand ring on every dot, and add a 1 px ink border only on the white dot:
`color === WHITE && 'border border-ink'` in `PersonDot`. The white dot then reads white, ink line,
sand ring, background.

**Rationale**: contrast computed with the WCAG formula of `src/domain/contrast.ts` (scratch script):

| Background (where) | white | sand ring | ink border | best edge |
|---|---|---|---|---|
| SAND page, card chips (`FestivalCard.tsx:166`) | 1.11 | 1.00 | 15.59 | 15.59 |
| WHITE card, popover, dialog, People line | 1.00 | 1.11 | 17.35 | 17.35 |
| MUTED hover (`AttendeePicker.tsx:36`) | 1.24 | 1.12 | 13.95 | 13.95 |
| BLUSH (selected identity row, bar stop) | 1.71 | 1.53 | 10.16 | 10.16 |
| SUN bar stop | 1.54 | 1.38 | 11.29 | 11.29 |
| TANGERINE bar stop | 2.84 | 2.55 | 6.12 | 6.12 |
| CORAL bar stop | 3.00 | 2.69 | 5.79 | 5.79 |
| MANGO bar stop | 2.05 | 1.84 | 8.45 | 8.45 |
| MAGENTA bar stop | 5.86 | 5.27 | 2.96 | 5.27 (sand) |
| BERRY bar stop | 8.11 | 7.29 | 2.14 | 7.29 (sand) |
| TERRACOTTA_DEEP bar stop | 5.90 | 5.31 | 2.94 | 5.31 (sand) |
| DUSK header (identity button) | 14.92 | 13.41 | 1.16 | 13.41 (sand) |

Bar stops are `BAR_PAIRS` (`src/domain/bar-colors.ts:26-37`). With ink border plus sand ring, the
weakest edge on any background is 5.27:1, above the 3:1 of SC-004. Ink alone fails on the dark bars
and the dusk header (2.14 to 2.96, 1.16); sand alone fails on every light background; MUTED_INK fails
on TANGERINE, CORAL and the dark stops. A `border` (not a ring) also sits inside `size-2`/`size-3`,
so the dot does not grow, and borders print even when the browser drops backgrounds and shadows.

**Alternatives**: swap the sand ring for an ink ring on the white dot (fails SC-004 on dark bars and
the header); a `shadow-glow` halo (not crisp at 8 px); an outline offset (grows the hit area of the
bar row and is clipped by `overflow-clip` at `FestivalBar.tsx:125-128`).

**Risks**:
- On the 8 px bar dot a 1 px border leaves a 6 px white centre; check it in the screenshot loop at
  375 px. If it looks heavy, the bar can use `border-[0.5px]` only on desktop; decide from captures.
- `FestivalBar` draws its own `<span>` (`:130-142`). Either render `PersonDot` there (it accepts
  `className`, `title`, `data-*`, `onAnimationEnd`; its `aria-hidden` is harmless inside the
  `role="img"` container at `:121-123`) or share one class constant. Recommend `PersonDot`, so the
  outline rule lives once.
- Print: `src/index.css:263-271` only hides scenes. Browsers drop background colours by default when
  printing, so coloured dots may already vanish on paper (pre-existing, not verified: no browser run
  here). The ink border prints regardless, so the white dot stays visible. If the plan wants
  coloured dots on paper too, add `print-color-adjust: exact` on dots and check one print capture.

## Q5. How each renderer changes

**Decision**:
1. `FestivalBar.tsx:130-142`: render `PersonDot` with `color={displayedDotColour(person)}`, keep
   `data-testid`, `title`, `data-pulse`, size and ring classes. `title` and the container
   `aria-label` (`:122-123`) stay names only (FR-007).
2. `FestivalCard.tsx:169`, `AttendeePicker.tsx:41`, `IdentityPicker.tsx:31,70`,
   `PeopleScreen.tsx:164`: `color={displayedDotColour(person)}`. Names already sit next to each dot.
3. `PersonDot.tsx:6-14`: add the white-dot border (Q4); update its comment. Optionally take
   `person` instead of `color` so callers cannot pass `person.color` by mistake; then the picker
   passes `{ ...person, outfit: draft }`.
4. `OutfitPicker.tsx:39-40,61,72`: delete `swatchOf`; the "Haut" row always shows
   `PersonDot` with `displayedDotColour({ ...person, outfit: draft })`, white for "Torse nu" (US1.4).
   Keep `data-testid="outfit-swatch"` (rename to `outfit-dot` only if `contracts/ui.md` changes too).
   The row's text already names the choice, so the dot stays `aria-hidden`.
5. `OutfitPreview.tsx:134`: use the draft, `displayedDotColour({ ...person, outfit: draft })`, so the
   no-WebGL card matches the row (it shows `person.color` today even after a draft change).
6. `PeopleScreen.tsx:37-40,61`: `freeColor` and the edit default read `personColour(p)`. The
   swatch radios stay the 12 palette colours; there is no white swatch (white is derived only).
7. `scene-people.ts:10-11,20-22`: `colour: personColour(person)` and fix the comment (it cites the
   removed 007 FR-013). The shirt already comes from `resolveOutfit` via the look key, so the scene
   shirt equals the dot once `resolveOutfit` uses `personColour`.
8. `characters.ts:330,350`, `portrait.ts:22`: unchanged logic; the look key carries the shirt hex
   or `bare`. Drop `Character.colour` if typecheck confirms nobody reads it.

**Rationale**: every renderer then reads one function; the shirt and the dot come from the same
`personColour`.

**Risks**: `useStages.ts:84` and `living-stage.ts:156` compare `CastMember.colour`; with
`personColour` a 007 person whose shirt hex differs from `color` already rebuilds on the right
value. A topless person changing colour on the People screen changes `colour` but not the look, so
one needless redraw; harmless.

## Q6. Tests that assert dot colours

**Decision**: rewrite or extend these.

Unit:
- `tests/unit/festival-bar.test.tsx:12,87-93` ("dots keep the exact Person.color"): assert
  `displayedDotColour`; add a topless attendee (white, ink border) and a 007 person with a hex shirt
  different from `color` (dot = shirt).
- `tests/unit/outfit-picker.test.tsx:77-86` (swatch for "Ma couleur", null when topless) and
  `:191-194` (live colour): rewrite; topless shows a white `outfit-swatch`, not none.
- `tests/unit/scene-people.test.ts:20,27-40`: `colour` is `personColour`; add a hex-shirt case.
- `tests/unit/outfit.test.ts:59-102`: owned by the choices lane, but add here the invariant
  `resolveOutfit(p).shirt ?? WHITE === displayedDotColour(p)` over all choices.
- `tests/unit/contrast.test.ts`: add "white dot edge >= 3:1 on every dot background" over the
  table of Q4 (SAND, WHITE, MUTED, BLUSH, every `BAR_PAIRS` stop, DUSK), taking per background the
  best of ink and sand. This is SC-004 as a unit test.

e2e:
- `tests/e2e/f7-outfit-scenes.spec.ts:86-104` ("two friends in one outfit keep their own dot"):
  now both dots are red `rgb(220, 38, 38)`; the names still tell them apart (US5).
- `tests/e2e/f7-outfit-scenes.spec.ts:106-126` ("Ma couleur follows, a fixed colour does not"):
  replace by "a swatch change moves the shirt and the dot; topless stays white".
- `tests/e2e/f7-pixels.spec.ts:82-110` (fixed colour does not follow a new person colour): rewrite
  for the linked rule.
- `tests/e2e/f3-identity.spec.ts:114-126` (`expectDots`): compare with `displayedDotColour`, keep
  the sand-ring check, and check the ink border on a white dot.
- `tests/e2e/f7-picker.spec.ts:46` expects `data-value="own"`; depends on the choices lane.
- Unchanged (people without outfits): `us4-attendance.spec.ts:62,76`, `us5-people.spec.ts:75`,
  `f4-sync.spec.ts:147`, `a11y.spec.ts:49` (title = name, FR-007).
- Add: a topless person in `screenshots.spec.ts` on a light bar (CORAL/SUN), a dark bar
  (BERRY), the card, the People line, the identity button and the picker, desktop and 375 px.

Contracts to update with the code: `specs/001-festival-calendar-ui/contracts/ui.md:27` ("dots keep
the exact `Person.color`") and `:13,118,126,133`; `specs/007-character-outfits/contracts/ui.md:75`
(swatch for "Ma couleur") and `:112-113` (dots unchanged, FR-013).

**Risks**: the old tests encode 007 FR-013 and will fail by design; they must be rewritten in the
same lot, not deleted, so SC-003/SC-004 stay covered.
