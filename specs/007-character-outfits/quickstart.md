# Quickstart: validate the character outfits (feature 007)

Prerequisites: worktree `../festival-friend-tracker-007` on branch `007-character-outfits`, built on the
finished 006; `npm ci`; Playwright browsers installed (`.agents/skills/e2e-test-execution/SKILL.md`).
Run commands from the worktree root. Use dedicated ports so no other checkout's server is hit
(006 used 5186/4186; use 5187/4187 here). Never open a headed browser on the owner's screen.

## 1. Gates (every batch)

```bash
npm run typecheck      # no errors
npm run test           # unit: outfit domain, schema v4, store, sync, items, dress, scene sweeps, picker, invitation
npm run e2e            # desktop + phone, WebGL off except preview and scene specs
npm run screenshots    # open every capture of touched states, fix, repeat
```

Expected: all green; no capture with an item cut by the bar band, floating, or a control under 44 px on
phone.

## 2. Requirement checks

Every FR and SC maps to at least one check below.

| Covers | Check | Expected |
|---|---|---|
| US1-1, US1-2, FR-003, FR-004 | `tests/e2e/f7-picker.spec.ts`: Théo without outfit, open "Personnage", press "Accessoire : suivant" 3 times; then go to "Bracelets fluo" and press once more; then "Accessoire : précédent" | `data-value="bucket-hat"`, choice "Bob à motifs"; next from "Bracelets fluo" → "Rien"; previous from "Rien" → "Bracelets fluo". "Haut" cycles the 14 shirt choices and wraps the same way |
| US1-3, US1-4, FR-006 | same spec: change rows, then "Annuler", Escape, "Fermer", a click outside; then change and "Enregistrer" | `fft:data` unchanged after each cancel path; after "Enregistrer" Théo's `outfit` is `{ shirt, item }` with the new values, the dialog is closed |
| US1-5, FR-006 | press "Au hasard" (Math.random stubbed in the component test) | both rows change, live region says "Tenue au hasard : …", `fft:data` unchanged |
| FR-005 | `f7-picker` WebGL test, clock installed | preview `data-outfit` follows a press within 100 ms of page time; at most 2 WebGL contexts |
| FR-001, FR-002, FR-015 | unit `outfit.test.ts`, `schema.test.ts` | one item at most; shirt `own` / `bare` / palette hex; unknown item kept in data and shown "Rien"; extra keys kept within limits |
| US2, FR-009, FR-011, SC-005 (unit) | `npm run test -- tests/unit/scenes` (outfit sweep, tallest items, groups 1-15, one pass per hand item) | no item outside the stage or over `ceiling(z)`, no visible hand item in a busy hand, two-hand items in their socket when either hand is busy, two-hand act lists match each `SCENE.md` |
| US2-1, US2-3, US2-4, FR-010 | unit `scenes/outfits.test.ts` | elf-hat tip, antennae, wings, poi move between two times and stop in still mode; LED ears and bracelets unlit only in "after"; wings fold and the unicorn pack hides face up; the ring stays level and floats |
| FR-008, SC-003 (local) | `tests/e2e/f7-outfit-scenes.spec.ts`: save an elf hat for Théo, `page.clock.runFor(1000)` | Théo's entry in every `scene-stage` and the open `card-stage` `data-outfits` shows `elf-hat` |
| FR-012, SC-007 | unit `scene-characters.test.ts`, `outfit.test.ts`; `f7-sync` old data | no crown, bandana, top hat or fringe on anyone without an outfit; a v3 document shows every person as `<own hex>\|none`; `fft:data` not rewritten until a save, then `version: 4` |
| US3, FR-013, SC-006 | `tests/e2e/f7-identity.spec.ts`: two friends, same shirt and same item | hover bubbles show each name in each person's colour; dots and bars keep each colour |
| US3-3 | unit `outfit.test.ts`; e2e recolour Théo on the People screen | `'own'` shirt resolves to the new colour; a fixed shirt colour does not move |
| US4, FR-014, SC-003 (sync) | `tests/e2e/f7-sync.spec.ts` (`FakeSupabase`, `openJoined`, `newDevice`) | device A's save reaches device B after one cycle; two offline edits → the later save wins; an unknown item from the server stays in `fft:data` |
| US5, FR-007, FR-016, FR-017 | `f7-picker` keyboard and phone tests | "Personnage" and "Mon personnage" open the picker; arrows named "Haut : suivant", "Accessoire : précédent"; live region announces the choice; Escape cancels; at 375 × 812 and 1280 × 800 no horizontal scroll, every picker control ≥ 44 × 44 px |
| FR-018 | `f7-picker` default (WebGL off) | `data-preview="text"` with "Haut : … · Accessoire : …" and the item description; save works |
| FR-019 | unit `scene-colors.test.ts`, the existing no-colour-literal check | item colours are named constants ≥ 60 RGB from every person colour; no literal in `src/features/` |
| FR-020 | unit per scene (two-hand act list vs `SCENE.md`) | the seven `SCENE.md` files have an "Outfit items" paragraph matching the code |
| FR-021 | `tests/e2e/f7-invite.spec.ts`, unit `outfit-invite.test.tsx` | "Habille ton personnage" shows in the header and on "me"'s People line only while "me" has no outfit; absent with no identity and for other people; opens the picker; every other control still works; gone after "Enregistrer" and after a pulled outfit |
| SC-001 | `f7-picker` phone: open, press, save, timed in page actions | open from "Habille ton personnage", one press, "Enregistrer": 3 taps; the owner confirms under 30 s on a real phone after release |
| Edge: deleted | delete the person in a second tab while the picker is open | picker closes, nothing saved |
| Edge: reduced motion | preview capture and unit still mode | still three-quarter pose, items not moving, no back turn |
| Edge: 13+ costly items | unit cost guard with 15 people in wings / totem / poi; capture 55 | no extra draw with multi-draw; stage readable |

## 3. Pixels (opt-in)

```bash
npx playwright test --project=desktop --grep @scenes tests/e2e/f7-pixels.spec.ts
```

Expected: per scene, 0 changed pixels in the bar band (minus the 2 px edge) between "8 friends with the
tallest items" and "the same 8 with no item"; changed pixels on the stage above the floor; a fixed shirt
colour unchanged after a recolour.

## 4. Performance (SC-004)

```bash
npm run perf           # constitution SC-004 of 001: < 1 s scroll and card open, 50 festivals, 10 people
```

Then the same-run comparison against the 006 build (R32), alone on the machine, headless on the real
GPU:

```bash
node specs/007-character-outfits/measurements/app/appbench.mjs --outfits costly --reps 2 --window 15000 --settle 3000
```

`--outfits costly` gives every person an outfit with wings, a totem or poi, in turn. Expected: for
ambient and hover, mean main thread (new) ≤ 1.10 × old and graphics process (new) ≤ 1.10 × old, from
the same run; draw calls per picture about unchanged. Between +7 % and +13 %: rerun with `--reps 4
--window 25000`. The 006 T132 figures (`specs/006-living-scenes/performance.md`) are quoted beside the
result for reference only. Results in `specs/007-character-outfits/performance.md`.

## 5. Owner review

- Captures 50-55 (R31): every scene dressed at 1280, 1920 and 375 with all 17 items and the three shirt
  kinds; each item close up; the before / during / after ambiances (glow); the picker states; the
  invitation; 15 friends in costly items.
- The final report lists the session calls (three shirt kinds, top hat and bandana kept, invitation
  placement, saving the plain look ends the invitation) and the constitution V amendment, for the owner
  to confirm or change. Real-phone check after release (SC-001).
