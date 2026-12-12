# Research notes: tests, contracts and docs (009 shirt colour is the dot colour)

Scope: every test, contract, book page and constitution line that encodes the 007 rule
"the dot keeps `Person.color` whatever shirt is worn" (007 FR-013), what each becomes, and a test plan.
Read only; nothing outside this folder was edited. Line numbers are from `main` at `6c6de1d`.

Working assumptions (owned by the data/domain notes, restated so this plan is testable):

- Stored `shirt` keeps the 007 shape: `'own'` (wear my colour) | `'bare'` | legacy palette hex | unknown.
  No new stored value, so `fft:data` stays version 4 and `schema.ts` tests do not move.
- One pure helper in `src/domain/outfit.ts` (name to settle in plan; here `personColour` and `dotColour`):
  `personColour(p)` = palette hex stored in `shirt` (legacy 007 data) else `p.color`;
  `dotColour(p)` = `WHITE` token when `shirt === 'bare'`, else `personColour(p)`. Derived, never stored.
- A picker save writes `color` and `outfit` in ONE person write (one `updatedAt`, one queued change):
  a colour choice writes `color = hex`, `shirt = 'own'`; "Torse nu" writes `shirt = 'bare'`, `color` kept.
- A People-screen swatch writes `color`; if the stored shirt is a legacy hex it also rewrites it to `'own'`
  (else the dot would not move); `'bare'` and unknown shirts are kept.

---

## Q1. Which unit tests encode the 007 rule, and what happens to each?

**Decision**: rewrite 9 unit files, extend 4, leave the engine-level scene sweeps untouched.

| File:line | Today (007) | 009 action |
|---|---|---|
| `tests/unit/outfit.test.ts:58-64` | `SHIRT_CHOICES = ['own', ...PERSON_COLORS, 'bare']`, "Ma couleur" name | Rewrite: 12 colours then `'bare'`; no "Ma couleur" |
| `tests/unit/outfit.test.ts:71` | `stepChoice(SHIRT_CHOICES,'bare',1) === 'own'` | Rewrite: wraps to `#DC2626` (Rouge) |
| `tests/unit/outfit.test.ts:78` | unknown shirt reads "Ma couleur" | Rewrite: reads as the person colour's name |
| `tests/unit/outfit.test.ts:84-113` | `resolveOutfit` with hex shirt ≠ colour keeps the hex | Keep the shirt result; add `personColour`/`dotColour` cases (see Q6) |
| `tests/unit/outfit-picker.test.tsx:77-87` | swatch shows person colour for "Ma couleur" | Rewrite: swatch = row colour, white dot for "Torse nu" (FR-004 dot beside the row) |
| `tests/unit/outfit-picker.test.tsx:100-113` | `onSave(id, outfit)` | Rewrite: save carries colour + outfit |
| `tests/unit/outfit-picker.test.tsx:147-156` | unknown `#123456` shows "Ma couleur" | Rewrite label to the person colour name; keep "saved back untouched" |
| `tests/unit/outfit-picker.test.tsx:188-195` | "Ma couleur follows the new colour" on rerender | Rewrite: an untouched shirt row follows a synced colour; a touched row keeps the draft |
| `tests/unit/store-v4.test.ts:119-168` | `setOutfit` with `'own'` / hex shirt | Rewrite around the new combined save; keep no-op, unknown person, queue-once cases |
| `tests/unit/store-v4.test.ts:173-181` | `updatePerson keeps the outfit` | Keep for `'bare'`; add: legacy hex shirt becomes `'own'` on a swatch change |
| `tests/unit/store-v4.test.ts:186-194` | unknown `#123456` round-trips | Keep unchanged (FR-009 point 4) |
| `tests/unit/sync-outfit.test.ts:125-141` | latest save wins with `shirt:'#16A34A'` | Rewrite: the latest save wins on colour AND shirt together, dot = shirt after sync |
| `tests/unit/scene-people.test.ts:25-40` | `castMember.colour = Person.color` (comment cites FR-013, `src/domain/scene-people.ts:10`) | Rewrite: `colour` = displayed colour; add a legacy-hex member and a topless one |
| `tests/unit/festival-bar.test.tsx:87-111` | "dots keep the exact Person.color", sand ring | Rewrite: dot = `dotColour`; add white dot + its outline class |
| `tests/unit/contrast.test.ts` | no white-dot pair | Extend (Q8) |
| `tests/unit/people.test.ts:78-92` | `updatePerson` recolours | Extend with the legacy-hex rewrite |
| `tests/unit/no-color-literals.test.ts` | guards literals | No change; the white dot must use `WHITE` / a token (FR-013) |
| `tests/unit/schema.test.ts:220-276` | `catch('own')`, keeps unknown | No change (stored shape unchanged) |
| `tests/unit/scenes/*-outfits.test.ts`, `scenes/outfits.test.ts:197-230`, `scene-characters.test.ts:27-72`, `scene-batching.test.ts:399` | engine takes a resolved shirt hex | No change: the engine still draws the hex it is given |
| `tests/unit/scene-colors.test.ts:17-50`, `contrast.test.ts:106-118` | decor/item colours ≥ 60 RGB from person colours | No change; white is not a person colour (spec Assumptions) |
| `tests/unit/outfit-invite.test.tsx:20` | `shirt:'own'` fixture | No change |

**Rationale**: the 007 split lives in three pure places only: `SHIRT_CHOICES` / `choiceName`
(`src/domain/outfit.ts:79,94-98`), `castMember` (`src/domain/scene-people.ts:10,21`) and the dot call sites
(`FestivalBar.tsx:140`, `PersonDot` users `FestivalCard.tsx:169`, `IdentityPicker.tsx:31,70`,
`PeopleScreen.tsx:164`, `AttendeePicker.tsx:41`, `OutfitPreview.tsx:134`, `OutfitPicker.tsx:40`).
The scene engine (`characters.ts:330`) already draws whatever resolved hex it gets, so its tests hold.

**Alternatives**: delete the 007 tests and write fresh 009 files. Rejected: the FR-015 "unknown kept"
cases in the same files are still true and cheap to keep.

**Risks**: branch `008-inclusive-wording` also edits `tests/unit/outfit.test.ts` (+5 lines) and
`src/domain/outfit.ts` (1 line, totem text): expect a small merge conflict. New French text must follow
008's inclusive wording.

---

## Q2. Which e2e specs and screenshots encode the 007 rule?

**Decision**: rewrite 4 e2e specs, adjust 3, and replace 2 screenshot states.

| File:line | Today (007) | 009 action |
|---|---|---|
| `tests/e2e/f7-outfit-scenes.spec.ts:5-9` (header) | "'Ma couleur' follows a later colour change" | Reword header for 009 |
| `tests/e2e/f7-outfit-scenes.spec.ts:86-104` | Théo and Sam both in red: looks equal, dots stay blue/orange | Rewrite into US5: same colour, both dots red, bubbles still name each one |
| `tests/e2e/f7-outfit-scenes.spec.ts:107-126` | "Ma couleur follows, a fixed colour does not"; Sam keeps red | Rewrite into US3: a swatch change moves the shirt too, also for a legacy hex shirt |
| `tests/e2e/f7-picker.spec.ts:38-53` | opens on "Ma couleur", `data-value='own'`, `data-outfit='own\|none'` | Rewrite: opens on "Vert" (Léa), `data-value='#16A34A'` |
| `tests/e2e/f7-picker.spec.ts:75-82` | previous from "Ma couleur" = "Torse nu", then 2× next = "Rouge" | Rewrite: previous from Vert = Vert pomme, wrap Ardoise → Torse nu → Rouge |
| `tests/e2e/f7-picker.spec.ts:89-107` | saves `{shirt:'bare', item:'elf-hat'}` | Keep, add: colour kept, dot white everywhere |
| `tests/e2e/f7-picker.spec.ts:238-253` | unknown item, `shirt:'own'` seeded | Keep (still a valid stored value) |
| `tests/e2e/f7-picker.spec.ts:260-271` | `data-outfit='own\|elf-hat'` | Update expected marker |
| `tests/e2e/f7-sync.spec.ts:84` | `not.toHaveText('Ma couleur')` | Rewrite: B shows the colour A chose, and B's dots too |
| `tests/e2e/f7-sync.spec.ts:119-133,155` | `toHaveText('Ma couleur')` | Rewrite to the person's colour name |
| `tests/e2e/f7-pixels.spec.ts:80-108` (@scenes) | 'a fixed colour does not follow a new person colour' | Replace by the SC-003 equality test (Q7) |
| `tests/e2e/f6-cast.spec.ts:101-125` | Sam (orange) in `#DC2626`: look key only | Keep the key; add Sam's dot is red (legacy hex read) |
| `tests/e2e/f7-invite.spec.ts:95` | `shirt:'own'` fixture | No change |
| `tests/e2e/screenshots.spec.ts:155-164` (`OUTFIT_CAST`) | mixes `'own'`, `bare`, `PALETTE[5]` | Keep as legacy data; dots now follow it |
| `tests/e2e/screenshots.spec.ts:549-575` (`53`, `53c`) | picker after arrows, "Ma couleur" in shot | Re-shoot; add `55-picker-topless-white-dot` |
| `tests/e2e/screenshots.spec.ts:587-634` (`50-outfit-*`) | comment "'Ma couleur', a fixed colour and topless mixed" | Reword comment; re-shoot (dots change) |
| `tests/support/outfit-casts.ts:14-28` | `shirtOf(i)`: own / fixed hex ≠ colour / bare | Keep: it is exactly the legacy mix SC-003 needs; reword its comment |

**Rationale**: `grep -rn "Ma couleur\|'own'" tests` returns only these places; every other `outfit`
use either passes a resolved hex to the engine or is a fixture with `'own'`/`'bare'`, both still valid.

**Alternatives**: keep the 007 test names and flip their assertions. Rejected: names like "a fixed colour
does not follow" would lie under 009.

**Risks**: `f7-pixels` and `f6-pixels` run only with `npm run scenes` (`package.json:17`), never in
`npm run e2e`; the SC-003 pixel proof must be run on purpose before closing the feature.

---

## Q3. Which `specs/007-character-outfits` contract lines change?

**Decision**: amend, do not rewrite; add one "Amended by 009" line at the top of each file.

- `contracts/ui.md:60` "Haut" choices: drop "Ma couleur" (13 choices: 12 colours, "Torse nu").
- `contracts/ui.md:65-66` `data-value`: the effective palette hex or `bare` (or an unknown value kept as is).
- `contracts/ui.md:73` "an unknown shirt shows 'Ma couleur'": becomes "shows the person colour's name".
- `contracts/ui.md:75-76` swatch: becomes the dot beside the row (FR-004): the row colour, white for "Torse nu".
- `contracts/ui.md:44-45` `data-outfit` example `own|elf-hat`: `#16A34A|elf-hat` (if the draft holds the hex).
- `contracts/ui.md:111-113` "attendance dots and festival bars are unchanged (FR-013)": replace by
  "dots show the displayed colour (009): the shirt colour, white while topless".
- `contracts/storage.md:20` keep `"own" | "bare" | hex`, mark the hex as legacy-read only.
- `contracts/storage.md:25` "store 'own' for 'Ma couleur'": becomes "a colour save writes `color` and `shirt:'own'` together".
- `contracts/storage.md:28-31` `updatePerson ... MUST keep outfit unchanged`: add the legacy-hex rewrite.
- `data-model.md:20,56,62,69,80,110` and `research.md:R7` (`:103-112`): add a pointer "superseded by 009 FR-002".

**Rationale**: 007 is merged history; spec-kit artefacts of a closed feature are amended with a
pointer, as the constitution's Sync Impact Report does for older versions.

**Alternatives**: put the whole new contract only in `specs/009-*/contracts/`. Possible, but FR-012
names the 007 contracts explicitly.

**Risks**: two sources for the picker contract (001 and 007) drift again; keep 001 short and point to 007.

---

## Q4. Which lines of `specs/001-festival-calendar-ui/contracts/ui.md` change?

**Decision**:

- `:27` festival bar dots: add "colour = the person's displayed colour (009): white with an outline while topless".
- `:50` "A person who never saved an outfit reads `<own hex>|none`": unchanged; add "a legacy hex shirt is also the dot colour".
- `:126` People screen: "the 12 swatches set the person colour, shared with the 'Haut' row (009 FR-005)"; a topless person's dot is white.
- `:133` preview text "Haut : <choix>": the choice is now a colour name or "Torse nu".
- `:134` rows: drop "Ma couleur"; "'Haut' shows a colour swatch except for 'Torse nu'" becomes the dot beside the row, white for "Torse nu".
- Identity button (`:14` and the header dot from `IdentityPicker.tsx:70`): its dot follows the displayed colour.

**Rationale**: these are the only lines of the 001 contract that mention dots, swatches, the "Haut" row or look keys.

**Risks**: branch 008 edits this file (6 lines) and `book/.../030-ui-contract.md`: merge order matters.

---

## Q5. Book pages and the constitution

**Decision**: update 7 book pages and the constitution in the same change set as the code.

- `book/src/specs/architecture/050-scene-overlay.md:382-387` "Looks": "the shirt is the person's displayed colour
  (009: the same colour as their dot)"; "own shirt colour" wording stays.
- `700-adr/ADR-0010-outfit-items-in-scene-engine.md:14,30`: add "Amended by ADR-0011 / 009": no "Ma couleur",
  no shirt colour independent of the dot. Prefer a short new ADR-0011 "Shirt colour is the dot colour" and
  list it in `700-adr/README.md` and `book/src/SUMMARY.md` (AGENTS.md: new page declared in the same lot).
- `700-adr/ADR-0005-golden-hour-design-tokens.md:65-68`: "the only other place a person colour appears is
  that person's own scene character"; add the white dot exception.
- `040-design-system.md:60-61`: "Attendee dots show the person's colour inside a sand ring; a topless
  person's dot is white with an ink ring" (the task named this page; the rule lives here).
- `040-golden-hour-tokens.md:118-119`: same sentence for `FestivalBar` / `PersonDot`; name the token used.
- `020-data-and-storage.md:12,37`: "a colour save writes `color` and `shirt:'own'`"; legacy hex read; no version bump.
- `030-ui-contract.md:28`: "Haut" = the 12 colours then "Torse nu", with the dot beside it.
- `tests/AGENTS.md:60-61`: list the new 009 screenshot states.
- `src/domain/scene-people.ts:10` comment cites 007 FR-013: update with the code.

Constitution (`.specify/memory/constitution.md`):

- Version **3.1.0 → 3.2.0** (MINOR). Governance (`:159-163`): MINOR = "materially expanded requirements";
  3.1.0 itself was MINOR for the opposite move (`:3-6`). The principle is not removed nor redefined as a
  whole; one rule bullet changes. Alternative 4.0.0 (MAJOR) only if the reviewer reads "dots MUST show
  the exact `Person.color`" turning into "white while topless" as a redefinition.
- Replace the first rule bullet (`:98-105`) with, for example:

  > - Person colour keeps its meaning: a person colour MAY appear only on something that stands for that
  >   person, never as decoration: their attendee dots and their own scene character, whose shirt and dot
  >   are one setting and MUST show the same colour. One exception: while a person is topless, their dot
  >   is white (the `WHITE` token) with an outline visible on every background, and their colour is kept
  >   for when they wear a shirt again. Bar and scene colours come from palettes separate from the person
  >   palette. Two people MAY share a colour; a name, never a colour alone, identifies a person.

- Sync Impact Report: same form as today (`:1-38`): new head block "Version change: 3.1.0 -> 3.2.0",
  "3.2.0 (MINOR): principle V ... (feature 009-shirt-dot-colour, owner decisions D88, D89)", Modified
  principles, Rationale, Added/Removed sections "None", the four template lines with ✅, Follow-up TODOs.
  Then move the 3.1.0 block under "Previous report (3.1.0, feature 007-character-outfits):" and keep the
  3.0.0 one. Footer `:165`: `**Version**: 3.2.0 | ... | **Last Amended**: <date>`.

**Rationale**: FR-011 asks to remove the 3.1.0 exception text and record a new version; the file's own
history shows how (3.0.0 kept as "Previous report").

**Risks**: AGENTS.md says the constitution is read by agents; leaving 3.1.0 text while code follows 009 would
make every review flag a violation. Land the constitution in the first commit of the feature.

---

## Q6. Unit tests to add (helper, migration, store round trip)

**Decision**:

1. `tests/unit/outfit.test.ts` (helper), table-driven over every stored shape:
   - `'own'` → person colour, dot = colour; `'bare'` → dot `WHITE`, `personColour` = colour (kept);
   - palette hex ≠ colour (legacy 007) → both = the hex; lower-case hex → upper-case;
   - unknown `#123456` / `'x'.repeat(40)` → person colour; no outfit → person colour (FR-010);
   - for all 12 × 12 (colour, legacy hex) pairs: `personColour === resolveOutfit(p).shirt` (dot = shirt, data half of SC-003).
   - `SHIRT_CHOICES` = 12 colours in `COLOR_NAMES` order, then `'bare'`; arrows wrap both ways.
2. `tests/unit/store-v4.test.ts` (migration = read-time only, SC-005):
   - a v4 document with every shirt shape loads deep-equal to storage, nothing written, no backup key,
     nothing queued (no rewrite until a save);
   - colour save: one write sets `color` and `shirt:'own'`, one `updatedAt`, ONE queued person change;
   - "Torse nu" save: `shirt:'bare'`, `color` unchanged; then a colour save restores a colour (US2-2);
   - swatch on a topless person: `color` changes, `shirt` stays `'bare'` (US2-3);
   - swatch on a legacy hex shirt: `color` = swatch, `shirt` → `'own'`, unknown item and extra keys kept;
   - unknown shirt `#123456` survives a swatch change and a picker save with the row untouched (FR-009.4).
3. Store round trip (`createAppStore(new FakeStorage())`): save colour → reload a second store from the
   same storage → `dotColour` and `resolveOutfit().shirt` equal for every person.
4. `tests/unit/sync-outfit.test.ts`: two devices, A picks orange in the picker, B picks blue with a swatch
   later; after sync both hold blue and `dotColour === shirt` on both (US3-3, FR-008).
5. `tests/unit/scene-people.test.ts`: `castMember.colour === dotColour(person)` and the look's shirt is
   that colour (or `bare`) for all shapes; `sameCast` sees a swatch change as a change.

**Rationale**: the rule is pure; one exhaustive table in Vitest is cheaper and stricter than e2e.

**Risks**: if the plan instead keeps the hex in `shirt` (no `'own'` normalisation) the store cases change,
not the helper cases.

---

## Q7. E2E per story, and the SC-003 pixel check

**Decision**: one new spec `tests/e2e/f9-shirt-dot.spec.ts` (desktop + phone), plus the @scenes pixel test.

- US1: picker on Léa, next until "Orange", the dot beside the row is orange at once; "Enregistrer";
  within 1 s (`expect.poll`, no timeout raise) the bar dots, card dots, People dot, identity dot are
  `rgb(234, 88, 12)` and `scene-stage` `data-outfits` reads `p-lea=#EA580C|none`. US1-2: "Annuler",
  Escape and "Fermer" change nothing. US1-3: walk all 13 choices with the arrow and read the names.
- US2: "Torse nu" → every dot computed `background-color` white and visible (outline, see Q8), look
  key `bare`, screen-reader name (`title` / list label "Viennent : …") unchanged; then a colour restores it.
- US3: swatch → picker shows it; picker → swatch is `aria-checked`. Two-device version reuses
  `twoDevices` / `FakeSupabase` from `f7-sync.spec.ts`.
- US4: seed the 007 legacy mix (`tests/support/outfit-casts.ts` people), assert dots = look-key shirts,
  `fft:data` unchanged byte for byte after load.
- US5: two friends in one colour; hover/tap each head shows the right `scene-name-bubble`; card lists both names.
- Phone 375 px: picker row + dot fit, 44 px controls (reuse the `f7-picker.spec.ts:166` checks).

SC-003, data half (fast, in `npm run e2e`): for each of the 7 `SCENE_KEYS` × 3 ambiances (`ambiance-switch`)
× the stage sizes the calendar shows (desktop row, phone row, card stage), parse `data-outfits` and
compare each shirt with that person's `attendee-dot` colour (`bare` ↔ white). Use the legacy cast so
"hex ≠ color" data is covered.

SC-003, pixel half (`@scenes`, `npm run scenes`): pixels cannot be matched by colour (toon steps and sunset
light, `f6-pixels.spec.ts:10-13`). Prove equality by identity instead: per scene, capture document A where
person 0 is `{color: X, shirt:'own'}` and document B where person 0 is `{color: Y, shirt: X}` (legacy).
Under 009 the pixels must be identical (`changedPixels(...).count === 0`) AND the person's dot must read
X in both. Add a positive control per scene: `{color: Z, shirt:'own'}` moves ≥ `MIN_PIXELS`. That is 7
scenes × 3 loads; keep one test per scene (budget rule `tests/AGENTS.md:43`).

**Rationale**: the "difference" method already exists (`tests/support/pixels.ts`, `f7-pixels.spec.ts`);
identity of two pictures is stronger than colour matching and immune to lighting.

**Alternatives**: sample shirt pixels and compare hue with the dot. Rejected: the repo already found it
unreliable (`f6-pixels.spec.ts:11-13`).

**Risks**: software GL is slow; desktop only, one worker, as today. Ambiances × sizes are covered only by
the data half; say so in the PR.

---

## Q8. The white-dot contrast check (SC-004)

**Decision**: keep the sand ring and add a 1 px ink inner ring (a `border`, so it prints) on the white dot.
Unit test in `tests/unit/contrast.test.ts`: for every background B in {`SAND`, `WHITE` (card, sheet,
dialog), `MUTED`, `DUSK` (header), each stop of the 10 `BAR_PAIRS`}, assert
`max(contrast(SAND, B), contrast(INK, B)) >= 3` and `contrast(INK, WHITE) >= 3`.

Measured with the WCAG formula (scratch script, same as `src/domain/contrast.ts`):

- a sand ring alone fails on light surfaces: sand/white 1.11, sand/sun 1.38, sand/blush 1.53;
- an ink ring alone fails on dark bars: ink/magenta 2.96, ink/terracotta deep 2.94, ink/berry 2.14, ink/dusk 1.16;
- sand + ink together: the weakest background still has one ring ≥ 5.27 (magenta with sand), so every
  background passes.

E2E: on each place the dot appears (bar, card, People, picker row, identity button), read the computed
`background-color` (white) and `border-color` (ink); under `page.emulateMedia({ media: 'print' })`
(pattern of `f3-robust.spec.ts:325-332`) the border is still there. Screenshot states: white dot on a
light bar, a dark bar, the card, the People screen, the header, desktop and phone.

**Rationale**: SC-004 says "outline at least 3:1 against every background"; no single ring colour does
that on both the light and the dark bars, but two rings do.

**Alternatives**: an ink ring only, and accept the white fill (≥ 5.86) as the visible edge on dark bars.
Simpler, but a strict reading of SC-004 ("outline") fails on 3 bar stops and on the header.

**Risks**: the bar dot is 8 px with a 1 px ring on phone (`FestivalBar.tsx:139`): an extra 1 px ring
leaves 6 px of white. Check it in the phone screenshots. Tailwind `ring` is a box-shadow; Chromium drops
it in print without "background graphics", so the ink edge must be a `border`.

---

## Q9. Gaps found while reading

- The name bubble has no dot (`src/features/scenes/NameBubbles.tsx:66-75`: dusk pill with the name only),
  yet US1-1 and FR-002 say "her dot ... on her name bubble". Either the spec drops that word or the
  bubble gains a dot. Clarify before tasks.
- 007 devices that never update will show a topless person's dot in their colour, not white (they do not
  know the rule). The data still agrees; only the dot differs. Note it as a known limit like
  `specs/007-character-outfits/contracts/storage.md:52`.
- `tests/unit/outfit-picker.test.tsx:188` shows the picker reacting to a sync while open; with colour and
  shirt now one field, decide whether an untouched "Haut" row follows a synced colour (proposal: yes).

---

## Commands

```bash
npm run typecheck
npx vitest run tests/unit/outfit.test.ts tests/unit/store-v4.test.ts tests/unit/outfit-picker.test.tsx \
  tests/unit/sync-outfit.test.ts tests/unit/scene-people.test.ts tests/unit/festival-bar.test.tsx tests/unit/contrast.test.ts
npm run test                 # all unit tests
npm run e2e                  # desktop + phone, includes f9-shirt-dot and rewritten f7 specs
npm run scenes               # @scenes: f7-pixels SC-003 equality per scene (desktop, 1 worker)
npm run screenshots          # then open every touched state (picker, white dot on bars/card/People/header)
npm run build
```
