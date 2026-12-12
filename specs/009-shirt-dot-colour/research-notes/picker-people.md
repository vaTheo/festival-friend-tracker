# Research notes: picker and People screen (009, topic picker-people)

Scope: `src/features/people/OutfitPicker.tsx`, `OutfitPreview.tsx`, `PeopleScreen.tsx`,
`IdentityPicker.tsx`, `OutfitInvite.tsx`, `PersonDot.tsx`, the wiring in
`src/features/shell/CalendarApp.tsx`, and the picker contract
(`specs/007-character-outfits/contracts/ui.md`, base `specs/001-festival-calendar-ui/contracts/ui.md`).
All paths are relative to the 009 worktree.

Dependency: these notes assume the stored data model chosen by the data-model topic. They work for
both candidate models (shirt stored as `own`/`bare`, or shirt mirrored as a hex). Where it matters,
it is said. The one helper they rely on is a pure domain function, called here
`effectiveColor(person)` = palette hex of a stored shirt colour (007 data), else `person.color`
(FR-009, spec Clarifications "Stored outfits whose shirt colour differs ... set the person's colour").
And `dotColor(person)` = `WHITE` from `src/domain/golden-hour.ts:27` when the shirt is `bare`, else
`effectiveColor(person)`.

---

## Q1. The "Haut" row choices and order

**Decision.** `SHIRT_CHOICES` becomes `[...PERSON_COLORS, 'bare']` (12 colours in swatch order, then
"Torse nu"). `'own'` leaves the cycle. The arrows still wrap: next on "Torse nu" goes to "Rouge",
previous on "Rouge" goes to "Torse nu". The row's shown value is derived from the draft: `bare` when
topless, else the draft colour (a palette hex).

**Rationale.**
- Today the list is `['own', ...PERSON_COLORS, 'bare']` (`src/domain/outfit.ts:75`), and "Ma couleur"
  is the fallback name of any non-palette value (`src/domain/outfit.ts:96`).
- The People swatches iterate `PERSON_COLORS` (`src/features/people/PeopleScreen.tsx:100`), so using
  the same constant guarantees FR-001 "in the order of the People-screen swatches".
- `stepChoice` already wraps (`src/domain/outfit.ts:100-105`). Because the shown value is always in
  the list, the "unknown value" branch of `stepChoice` is no longer hit for the shirt row: the arrows
  step from the colour the person sees (an unknown stored shirt shows the person colour, FR-009, so
  next goes to the colour after it, not to "Rouge").

**Alternatives.**
- From "Torse nu", land on the kept colour instead of "Rouge"/"Ardoise". Rejected: breaks the plain
  cyclic order of FR-001 and is surprising with arrows.
- Keep `'own'` hidden in the list for old data. Rejected: FR-001 removes it; old data is handled by
  `effectiveColor`.

**Risks.**
- A stored person colour that is a hex but not a palette colour (the stored schema accepts any hex,
  `src/domain/schema.ts:157`; only the form restricts to the palette, `schema.ts:218`). The row would
  show a value outside the cycle. Proposal: show its dot and the name "Autre couleur"; next goes to
  "Rouge", previous to "Torse nu" (the existing `stepChoice` rule). Never reachable again once left.
  Rare (only data from outside the app). Open point for the plan; owner wording not needed if the
  plan prefers snapping to the first palette colour instead.
- `choiceName('shirt', 'own')` must keep answering (old unknown data, the "Au hasard" announcement):
  return the colour name of the person colour, not "Ma couleur". `choiceName` then needs the colour:
  `choiceName('shirt', value, color)` or a picker-local helper.

---

## Q2. The picker draft

**Decision.** The draft gains the colour and a "touched" mark for the shirt row:

```ts
interface PickerDraft {
  outfit: Outfit          // as today: item, extras of a newer app, stored shirt value
  /** Null while the "Haut" row is untouched: colour and topless-ness then follow the live person. */
  shirt: { color: PersonColor; bare: boolean } | null
}
```

- Shown shirt value: `draft.shirt` when set, else from the live `person` prop
  (`bare` if the stored shirt is `bare`, else `effectiveColor(person)`).
- An arrow press or "Au hasard" sets `draft.shirt`. Landing on a colour sets `color` to it and
  `bare: false`. Landing on "Torse nu" sets `bare: true` and leaves `color` at the colour the person
  had when the row was first touched (not the last colour stepped through).
- The draft colour is never written anywhere before "Enregistrer".

**Rationale.**
- Today the whole draft is a snapshot taken at open (`OutfitPicker.tsx:92`), and the only live value
  is `person.color` for the "Ma couleur" swatch (`OutfitPicker.tsx:40`, test
  `tests/unit/outfit-picker.test.tsx:188`).
- If the colour were also a snapshot, a picker opened only to change the accessory would, on save,
  write back the colour of open time and silently undo a colour change made meanwhile in another tab
  or pulled by sync. "Untouched rows are saved back as they were" is already the 007 rule
  (`OutfitPicker.tsx:91`, 007 FR-015); for the colour, "as it is now" is the safe reading.
- Keeping the open-time colour under "Torse nu" honours "the person's colour is kept underneath"
  (FR-003): stepping from Orange through Ardoise to reach "Torse nu" must not leave Ardoise as the
  hidden colour.

**Alternatives.**
- Snapshot everything at open (simplest). Rejected: lost update of the colour, see above.
- Close or reset the picker when the person changes elsewhere. Rejected: loses the user's work;
  007 keeps the draft (`tests/unit/outfit-picker.test.tsx:188`).
- Hidden colour under "Torse nu" = last colour stepped through. Rejected: an accidental recolour that
  the white dot hides until the next shirt choice.

**Risks.**
- Two concurrent writers still race: tab A touched the row (draft Orange), tab B saves Blue, tab A
  saves Orange. Orange wins. That is the spec's "the next save wins; nothing is half-applied"
  (spec Edge Cases), and the save writes colour and outfit in one update (Q4), so dot and shirt never
  disagree.
- The preview must use the shown value, not `person.color`: today it is
  `castMember({ ...person, outfit: draft })` (`OutfitPreview.tsx:48`). It becomes
  `castMember({ ...person, color: shown.color, outfit: { ...draft.outfit, shirt: shown.bare ? 'bare' : 'own' } })`
  (or the hex, per the data model).

---

## Q3. The dot beside the row

**Decision.** The existing swatch in the "Haut" row (`OutfitPicker.tsx:61`, `:72`) is always shown and
becomes the dot preview: `data-testid="outfit-dot"`, `data-dot` = the hex, or `white` for
"Torse nu". It uses `PersonDot` with the shown dot colour (white from `WHITE`,
`src/domain/golden-hour.ts:27`), so it carries the same visible outline as every white dot (the
outline itself is the dots topic). It stays inside the `outfit-choice` span, before the name, a bit
larger than today (`size-4` instead of `size-3.5`) so white reads. It is `aria-hidden` (PersonDot
default, `PersonDot.tsx:9`). It changes in the same render as the arrow press, like the preview
(`OutfitPreview.tsx:111`).

The no-WebGL preview line uses the same dot: `PersonDot color={dot}` instead of
`person.color` (`OutfitPreview.tsx:134`).

**Rationale.** FR-004 asks for "the dot the person will have, following the row at once; white for
Torse nu". Today the swatch disappears for "Torse nu" (`OutfitPicker.tsx:40`, `:72`), which is the only
case the owner made new. Renaming the test id marks the meaning change (dot, not shirt swatch) and
breaks the old tests on purpose (FR-012).

**Alternatives.**
- Keep `outfit-swatch`. Workable, but the old name hides that a white swatch is now expected.
- A separate dot outside the row, next to the title or the preview. Rejected: farther from the
  arrows; the owner said "next to the row".
- A visible hint "Ta pastille prend la couleur du haut". Not asked; adds a string and height on a
  phone layout already budgeted (007 R24). Left out; the dot moving with the shirt says it.

**Risks.** A white dot on the white dialog surface (`--card` / `--popover` are `#FFFFFF`,
`src/index.css:82-84`) is invisible without an outline. The current `ring-sand` (`PersonDot.tsx:11`) is
not enough (`#FFF1DC` on white). The dots topic must give white dots a dark outline token; the picker
test must check the outline (SC-004, 3:1).

---

## Q4. One save writes colour and outfit together

**Decision.** Replace `onSave(personId, outfit)` with
`onSave(personId: string, look: { color: string; outfit: Outfit }): boolean` through the whole chain:
`OutfitPicker` -> `PeopleScreen.onSaveOutfit` and `IdentityPicker.onSaveOutfit` -> `CalendarApp`
(`setOutfit`, `CalendarApp.tsx:242`, `:350`) -> the store. In the store, `setOutfit` becomes `setLook`
(or `setOutfit` gains the colour): one pure transform, one `store.update`, one `updatedAt`.

- `color` = shown colour (the touched draft colour, or the live `effectiveColor(person)` when the row
  is untouched). It is validated with `isPaletteColor` and stored in palette case.
- `outfit.shirt` = `bare` when topless, else the data model's "wear my colour" value; an untouched row
  keeps the stored value, including an unknown value of a newer app (FR-009).
- No change when both colour and outfit are equal to the stored ones (as `setOutfit` today,
  `src/storage/store.ts:187`), except that a person without an outfit who saves the plain look still
  writes it (007 rule: the invitation goes away).
- The deleted-person guard stays (`store.ts:643-647`).

**Rationale.**
- Today colour and outfit are two separate writers: `updatePerson` (`store.ts:173-177`) and
  `setOutfit` (`store.ts:183-189`), each stamping `updatedAt`. Calling both from the picker would make
  two queued sync changes and a window where the dot and the shirt disagree, or a half save if the
  second write fails (storage full). FR-008 and the edge case "nothing is half-applied" forbid that.
- The person row is the unit of "latest save wins" for sync (spec FR-008, Edge Cases), so one stamp
  for both fields keeps dot and shirt together on every device.

**Alternatives.**
- Call `updatePerson` then `setOutfit`. Rejected: two writes, see above; `updatePerson` also needs
  the name and re-runs the unique-name check.
- Put the hex in `outfit.shirt` and let the store copy it to `color`. Possible under the "mirrored"
  data model, but it hides a colour write inside an outfit write and keeps the "shirt differs from
  colour" state representable.

**Risks.**
- `PeopleScreen` prop names (`onSaveOutfit`) and the unit tests asserting
  `onSave('p-lea', { shirt: 'own', item: 'none' })` (`tests/unit/outfit-picker.test.tsx:112`) change.
- The People-screen form (`PeopleScreen.tsx:56-63`) holds its own copy of the colour. With the
  picker being a modal dialog over the People sheet, both cannot be edited at the same moment on one
  device, but the form keeps `defaultValues` from when it opened; see Q5.

---

## Q5. People-screen swatches and the shirt (US3)

**Decision.**
- The swatch form stays as is (12 radios, `aria-label` = `COLOR_NAMES`, `PeopleScreen.tsx:99-121`).
  Its default checked swatch is `effectiveColor(editing)`, not `editing.color`
  (`PeopleScreen.tsx:61`), so an old outfit with a different shirt colour shows the colour the person
  really has (US3-2, FR-009).
- Saving the form (`updatePerson`) keeps the outfit (`store.ts:175`), so a topless person stays
  topless with a white dot (US2-3, FR-005). It must also clear the old-data case: if the stored shirt
  is a palette hex (007 data), it is rewritten to the "wear my colour" value (or to the new hex under
  the mirrored model). Otherwise the stale hex would still win in `effectiveColor` and the swatch
  change would seem to do nothing.
- The person-line dot (`PeopleScreen.tsx:164`) and the identity button dot (`IdentityPicker.tsx:306`)
  and the "Qui es-tu ?" list dots (`IdentityPicker.tsx:267`) use `dotColor(person)`: white when
  topless.
- While topless, the checked swatch is the kept colour. No swatch is white; white is never a person
  colour (spec Assumptions).

**Rationale.** FR-005: "a swatch change sets the shirt colour, and a shirt change moves the swatch".
With one stored colour, moving the swatch is automatic as soon as both read `effectiveColor`.

**Alternatives.**
- Disable or hide the swatches while topless. Rejected: the owner kept the swatches, and US2-3 says
  the change applies and shows once a shirt is chosen.
- Add a "Torse nu" option to the form. Rejected: not asked; the picker owns the shirt.

**Risks.**
- The form keeps its defaults from when it opened (`useForm` `defaultValues`, `PeopleScreen.tsx:58`).
  If "Modifier" is open and the picker saves a new colour for the same person, the form still shows the
  old colour, and saving the form brings it back. That is the existing behaviour for a sync pull
  while editing, and "latest save wins" holds, but it is easy to hit on one device: "Modifier" then
  "Personnage" on the same line. Proposal: key the form on `editing.id + effectiveColor(editing)` so
  it resets when the colour changes underneath (`PeopleScreen.tsx:194`), or close the edit form when
  the picker opens for that person. The plan picks one; the reset is one line.
- `freeColor` (`PeopleScreen.tsx:37-40`) should count `effectiveColor`, not `p.color`, so a new person
  is not given a colour already worn through an old shirt.

---

## Q6. Cancel, close, deleted person, invitation

**Decision.** No change in behaviour. "Annuler", "Fermer", Escape and a click outside drop the
draft (`OutfitPicker.tsx:44`, `:140-155`); the dot preview and the colour die with it, nothing was
written. A deleted person closes the picker (`OutfitPicker.tsx:46`, `IdentityPicker.tsx:292`). The
invitation still keys on `me.outfit === undefined` (`OutfitInvite.tsx:16`); a picker save always
writes an outfit, so it still disappears after the first save.

**Rationale.** FR-004 "cancelling or closing MUST change nothing"; nothing in the draft reaches the
store before `save` (`OutfitPicker.tsx:107-109`).

**Risks.** A People-screen swatch change does not write an outfit, so the invitation stays after a
colour change from the form. That is right (no outfit chosen yet), but say it in the contract.

---

## Q7. "Au hasard"

**Decision.** Keep the uniform draw on both rows (007 R25), now over 13 shirt choices. A colour draw
changes the dot preview too; a "Torse nu" draw keeps the hidden colour (Q2). The announcement keeps
its form: "Tenue au hasard : <haut>, <accessoire>", where <haut> is a colour name or "Torse nu".

**Rationale.** `randomLook` (`OutfitPicker.tsx:33-37`) only needs the list change; "Ma couleur" in its
comment goes away. Nothing is saved, so a surprise colour is undone by "Annuler".

**Alternatives.** Draw only the accessory, since the shirt now changes the person's dot. Reasonable,
but changes a 007 behaviour the owner did not mention ("Fine for the rest"). Left as an open option
for the plan.

---

## Q8. Labels, test ids, keyboard, announcements, French strings

**Decision.**
- Removed string: "Ma couleur" (row choice, text preview, announcements).
- New string, only for a non-palette stored colour: "Autre couleur" (Q1 risk). Optional; drop it if
  the plan snaps such colours to the palette.
- Unchanged strings: "Haut", "Accessoire", "<Ligne> : précédent/suivant", "Au hasard", "Annuler",
  "Enregistrer", "Fermer", "Personnage de <nom>", "Torse nu", the 12 `COLOR_NAMES`
  (`src/domain/palette.ts:23-36`), "Couleur" on the People form.
- Announcements unchanged in form: "Haut : Orange", "Haut : Torse nu". The dot is decorative, and the
  colour name already says the dot colour; for "Torse nu" the white dot is a rule stated in the
  contract, not announced at each press.
- Keyboard and focus: unchanged (focus on "Haut : précédent", same tab order; the dot is not
  focusable).
- Test attributes:
  - `outfit-row[data-place=shirt]` `data-value` = the shown value: a palette hex (palette case) or
    `bare`; never `own`.
  - New `outfit-dot` with `data-dot` = hex or `white`, replacing `outfit-swatch`.
  - `outfit-preview` `data-outfit` = `<shown shirt>|<item>`, shirt part = hex or `bare` (the item part
    stays the raw draft value, so an unknown item still reads as stored).
- Branch `008-inclusive-wording` rewords visible strings (`git log`: a4224df). The picker strings
  above are not person-gendered, but the merge order must be checked for `PeopleScreen.tsx` and
  `OutfitInvite.tsx` ("Habille ton personnage").

---

## Q9. Contract delta for `contracts/ui.md`

Proposed text for `specs/009-shirt-dot-colour/contracts/ui.md`, to be merged into
`specs/001-festival-calendar-ui/contracts/ui.md` ("People screen", "Outfit picker") in the shipping
batch. It amends `specs/007-character-outfits/contracts/ui.md` "Picker".

```markdown
# UI contract delta: Shirt colour is the dot colour (feature 009)

Base: `specs/001-festival-calendar-ui/contracts/ui.md` as amended by 007. Labels are French.

## Dots everywhere

- A person's dot shows the person colour, or white while the person is topless ("Torse nu").
  This applies to festival bars, attendance lists, name bubbles, the identity button ("Je suis :
  <nom>"), the "Qui es-tu ?" list, the People screen lines and the picker.
- A white dot always has a visible outline (contrast at least 3:1 against its background).
  Dots stay decorative (`aria-hidden`); the name next to them, or the title, names the person.

## People screen

- The "Couleur" swatches (12 radios named by `COLOR_NAMES`) set the person colour, which is also
  the shirt colour. The checked swatch is the colour the person has now, including a colour that came
  from a shirt saved with feature 007.
- Saving a swatch never changes "Torse nu": a topless person keeps a white dot; the new colour shows
  once a shirt colour is chosen in the picker. A swatch change does not save an outfit, so the
  "Habille ton personnage" invitation stays until a picker save.
- No swatch is white.

## Outfit picker

### Rows

| `data-place` | Label | Choices, in arrow order |
|---|---|---|
| `shirt` | Haut | "Rouge", "Orange", "Moutarde", "Vert pomme", "Vert", "Turquoise", "Cyan", "Bleu", "Violet", "Rose", "Marron", "Ardoise", "Torse nu" |
| `item` | Accessoire | unchanged |

- "Ma couleur" is removed. The colour names are `COLOR_NAMES` in `PERSON_COLORS` order, the order of
  the People-screen swatches.
- On open the "Haut" row shows the person's colour, or "Torse nu" when topless. A shirt stored with
  feature 007, or an unknown value of a newer app, shows the person's colour.
- Arrows wrap: "Haut : suivant" on "Torse nu" shows "Rouge"; "Haut : précédent" on "Rouge" shows
  "Torse nu". They step from the choice shown.
- Shirt row `data-value` = the choice shown: a palette hex or `bare` (never `own`).
- Inside the "Haut" row, before the choice name, the dot the person will have:
  `<span data-testid="outfit-dot" data-dot="<hex>|white" aria-hidden="true">`, always present, white
  (with its outline) for "Torse nu". It changes on the same press as the choice name.
- While the "Haut" row is untouched, it follows the person's live colour (another tab, a sync pull);
  once touched, it keeps the draft.

### Preview

- `data-outfit` = `<shown shirt>|<item>`: shirt part a palette hex or `bare`, item part the raw draft
  value, e.g. `#EA580C|elf-hat`, `bare|none`.
- The character wears the shown colour. Without WebGL the text line shows the dot (white when
  topless), the name, and "Haut : <couleur ou Torse nu> · Accessoire : <choix>".

### Footer

- "Enregistrer" saves the colour and the outfit in one change (one save, one sync change): the
  person's dot and every scene shirt take the colour within one second, or the dot turns white for
  "Torse nu" (the person colour is kept). If the save is refused, nothing is saved and the picker
  stays open.
- "Annuler", "Fermer", Escape and a click outside save nothing: colour, dot and outfit stay as they
  were.
- "Au hasard" draws from the 13 "Haut" choices and the "Accessoire" choices; nothing saved. Drawing
  "Torse nu" keeps the person colour underneath.

### Announcements

Unchanged form: "Haut : <couleur>" or "Haut : Torse nu" after an arrow; "Tenue au hasard : <haut>,
<accessoire>" after "Au hasard". "Ma couleur" is never announced.

### Keyboard and touch

Unchanged. The dot is not focusable.

## Calendar and card stages

- `data-outfits` look keys: shirt part = the person colour hex, or `bare`. A person's look-key hex
  always equals the colour of their dots.
```

---

## Files touched (for the plan)

- `src/domain/outfit.ts`: `SHIRT_CHOICES`, `choiceName` (no "Ma couleur"), `effectiveColor`,
  `dotColor` (or in a new `src/domain/person-colour.ts`).
- `src/features/people/OutfitPicker.tsx`: draft shape, shown value, `outfit-dot`, `onSave(look)`.
- `src/features/people/OutfitPreview.tsx`: takes the shown colour; dot in text mode.
- `src/features/people/PeopleScreen.tsx`: `effectiveColor` defaults, `dotColor` on lines,
  `freeColor`, form reset, `onSaveOutfit` -> `onSaveLook`.
- `src/features/people/IdentityPicker.tsx`: `dotColor` on the button and list; prop rename.
- `src/features/people/PersonDot.tsx`: white outline (dots topic).
- `src/features/shell/CalendarApp.tsx:242`, `:350`: wire the new store action.
- `src/storage/store.ts:173-189`, `:632-648`: `updatePerson` normalises an old hex shirt; `setLook`.
- Tests to rewrite: `tests/unit/outfit-picker.test.tsx` (lines 51, 61, 77-95, 112, 150, 171, 176,
  188-200), `tests/e2e/f7-picker.spec.ts` (lines 38-66, 242-268), `tests/e2e/screenshots.spec.ts`
  (the "Ma couleur" mix at 587), `tests/unit/people.test.ts`, `tests/e2e/us5-people.spec.ts`.
