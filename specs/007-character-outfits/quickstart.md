# Quickstart: validate the character outfits (feature 007)

Prerequisites: worktree `../festival-friend-tracker-007` on branch `007-character-outfits`, built on the
finished 006; `npm ci`; Playwright browsers installed (`.agents/skills/e2e-test-execution/SKILL.md`).
Run commands from the worktree root. Use dedicated ports so no other checkout's server is hit
(006 used 5186/4186; use 5187/4187 here). Never open a headed browser on the owner's screen.

## 1. Gates (every batch)

```bash
npm run typecheck      # no errors
npm run test           # unit: outfit domain, schema v4, store, sync, items, dress, scene sweeps, picker
npm run e2e            # desktop + phone, WebGL off except preview and scene specs
npm run screenshots    # open every capture of touched states, fix, repeat
```

Expected: all green; no capture with an item cut by the bar band, floating, or a control under 44 px on
phone.

## 2. Story checks

| Story | Check | Expected |
|---|---|---|
| 1 Dress up | `tests/e2e/f7-picker.spec.ts`; seed Théo with `outfit.head = 'none'`, open "Personnage", press "Tête : suivant" 3 times | `data-value="bucket-hat"`, choice "Bob à motifs"; 6 more presses of "suivant" → "Rien" (wrap); "Tête : précédent" from "Rien" → "Bandana" |
| 1 Save / cancel | same spec: change rows, then "Annuler", Escape, "Fermer"; then change and "Enregistrer" | `fft:data` unchanged after each cancel path; after "Enregistrer" Théo's `outfit` holds the new values, the dialog is closed |
| 1 Au hasard | press "Au hasard" | rows change, live region says "Tenue au hasard", `fft:data` unchanged |
| 2 Scenes | `npm run test -- tests/unit/scenes` (outfit sweep with the tallest outfit, one pass per hand item) | no item outside the stage or over `ceiling(z)`, no visible hand item in a busy hand, two-hand act lists match each `SCENE.md` |
| 2 Within 1 s | `tests/e2e/f7-outfit-scenes.spec.ts`: save an elf hat for Théo, `page.clock.runFor(1000)` | Théo's entry in every stage's `data-outfits` shows `elf-hat` |
| 3 Identity | `tests/e2e/f7-identity.spec.ts`: two friends, same shirt and items | hover bubbles show each name in each person's colour; dots and bars keep each colour |
| 3 Ma couleur | unit `outfit.test.ts`; e2e recolour Théo on the People screen | `'own'` shirt resolves to the new colour; a fixed shirt colour does not move |
| 4 Sync | `tests/e2e/f7-sync.spec.ts` (`FakeSupabase`, `openJoined`) | device A's save reaches device B after one cycle; two offline edits → the later save wins; an unknown item from the server stays in `fft:data` |
| 4 Old data | open a version 3 document (`store-v2.test.ts` v4 block, `f7-sync`) | every person on the surprise look; `fft:data` not rewritten until a save, then `version: 4` |
| 5 Access | `f7-picker` keyboard and phone tests | "Personnage" and "Mon personnage" open the picker; arrows named "Tête : suivant"; Escape cancels; at 375 × 812 no horizontal scroll and every arrow ≥ 44 × 44 px |
| Edge: no WebGL | `f7-picker` default (WebGL off) | `data-preview="text"` with "<Ligne> : <choix>" lines; save works |
| Edge: deleted | delete the person in a second tab while the picker is open | picker closes, nothing saved |
| Edge: reduced motion | preview capture under reduced motion | still three-quarter pose, items not moving |

## 3. Pixels (opt-in)

```bash
npx playwright test --project=desktop --grep @scenes tests/e2e/f7-pixels.spec.ts
```

Expected: per scene, 0 changed pixels in the bar band (minus the 2 px edge) between "full outfit" and
"no items"; changed pixels on the stage above the floor; a fixed shirt colour unchanged after a recolour.

## 4. Performance (SC-004)

```bash
npm run perf           # constitution SC-004 of 001: < 1 s scroll and card open, 50 festivals, 10 people
```

Then the same-run comparison against the 006 build (R32), alone on the machine, headless on the real
GPU:

```bash
node specs/007-character-outfits/measurements/app/appbench.mjs --outfits full --reps 2 --window 15000 --settle 3000
```

Expected: for ambient and hover, mean main thread (new) ≤ 1.10 × old and graphics process (new) ≤
1.10 × old, from the same run; draw calls per picture about unchanged. Between +7 % and +13 %: rerun with
`--reps 4 --window 25000`. Results in `specs/007-character-outfits/performance.md`.

## 5. Owner review

- Captures 50-54 (R31): every scene dressed at 1280, 1920 and 375; each item close up; Le camp before /
  during / after (glow); the picker states.
- The final report lists the session calls (one item per place, three shirt kinds, top hat and bandana
  kept, surprise look) and the shirt-colour tension with constitution V, for the owner to confirm or
  change. Real-phone check after release.
