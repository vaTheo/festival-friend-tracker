---
name: test-creation
description: Write the tests of a new feature or a bug fix in festival-friend-tracker (Vitest unit tests, Playwright e2e specs). Use when writing, adding or planning tests for a feature, a story or a bug, before creating any file under tests/.
---

# Créer les tests d'une fonctionnalité ou d'un correctif

Les obligations vivent dans `tests/AGENTS.md` (liste « Créer les tests d'une nouvelle
fonctionnalité » en tête, détail dans « Règles ») ; ce skill en est la procédure et donne deux
squelettes conformes. En cas de doute, `tests/AGENTS.md` tranche.

## Procédure

1. Lire la liste en tête de `tests/AGENTS.md` et la spec de la fonctionnalité (stories, FR, SC) :
   chaque exigence visible reçoit au moins un test qui échoue sans le code.
2. Répartir : logique pure (`src/domain/`, store, `src/sync/`) en Vitest ; parcours utilisateur,
   mise en page et scènes en Playwright. Ne pas tester en e2e ce qu'un test unitaire prouve.
3. Côté code, poser un `data-testid` dans le dossier `src/features/<feature>/` sur chaque élément que la
   spec lit sans rôle ni libellé, et l'ajouter à `specs/001-festival-calendar-ui/contracts/ui.md`
   (ou au contrat UI de la feature).
4. Écrire les tests à partir des squelettes ci-dessous, en réutilisant `fixtures.ts` et `helpers.ts`.
   Un bug : un test qui le reproduit et un test de robustesse (limite, volume, 375 px, deux onglets).
5. Les voir rouges pour la bonne raison (avant le code, ou code de correction retiré), puis
   implémenter jusqu'au vert.
6. `npm run quick -- --list` : la nouvelle spec doit apparaître pour un fichier de la feature ;
   `npx vitest run tests/unit/e2e-links.test.ts` le vérifie pour toutes les specs.
7. Changement visible : ajouter l'état dans `tests/e2e/screenshots.spec.ts`, lancer
   `npm run screenshots`, ouvrir les captures desktop et phone (skill `e2e-test-execution`).
8. `npm run quick` avant le commit ; `npm run typecheck`, `npm run test`, `npm run e2e` complet et la
   CI avant la PR.
9. Dans le même commit : inventaire de « Organisation des dossiers » de `tests/AGENTS.md` (une ligne
   par nouvelle spec ou nouveau fichier de test), `book/src/specs/dev-guide/003-testing.md` si une
   commande ou une règle change.

## Squelette e2e (`tests/e2e/fNNN-<sujet>.spec.ts`)

```ts
// NNN: <ce que la spec prouve, en une ligne> (specs/NNN-<feature>/spec.md, FR-xxx).
import { expect, test } from '@playwright/test'
import { festivals, seed } from './fixtures'
import { bars, calendarReady } from './helpers'

test.describe('NNN <sujet>', () => {
  // Given le calendrier seedé, Hellfest visible au chargement
  // When Théo ouvre la carte du Hellfest
  // Then la carte montre son nom
  test('the Hellfest card opens from its bar', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await bars(page, festivals.hellfest.id).first().click()
    await expect(page.getByRole('dialog').getByRole('heading', { name: festivals.hellfest.name })).toBeVisible()
  })

  // Given le calendrier seedé, sur desktop et sur phone (375 px)
  // When Théo ouvre la carte du Hellfest
  // Then la carte tient dans la largeur, sans défilement horizontal
  test('the card fits the screen width', { tag: '@phone' }, async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await bars(page, festivals.hellfest.id).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
})
```

- `@phone` seulement quand la mise en page phone ou le toucher compte : le test tourne alors sur
  desktop et sur phone (sans lui, desktop seul) ; un geste propre au phone (`tap`) branche sur
  `testInfo.project.name`, jamais un `test.skip` du desktop sans `@phone`.
- Élément propre à la feature : `page.getByTestId('<id>')`, id écrit sous `src/features/<feature>/`.
- Scènes : `seed(page, { webgl: true })`, puis `scenesReady(page)` ; pour `running` / `active`,
  `seed(page, { webgl: true, clock: 'install' })` et `driveUntil(page, lecture, attendu)`.
- Synchro : `enableSync`, `mockSupabase(page, fake)` et `openJoined` de `supabase-mock.ts`.
- Plusieurs tests sur la même page : `test.describe.configure({ mode: 'serial' })`, page ouverte dans
  `beforeAll`, fermée dans `afterAll` (modèle : `f3-robust`).

## Squelette unitaire (`tests/unit/<module>.test.ts`)

```ts
// NNN: <règle prouvée, en une ligne> (specs/NNN-<feature>/data-model.md).
import { describe, expect, test } from 'vitest'
import { addDays } from '@/domain/dates'

describe('NNN addDays', () => {
  // Given le dernier jour de juin
  // When on ajoute un jour
  // Then on passe au 1er juillet
  test('crosses the end of a month', () => {
    expect(addDays('2027-06-30', 1)).toBe('2027-07-01')
  })
})
```

- Stockage : `createAppStore(new FakeStorage())` (`tests/unit/fake-storage.ts`), jamais
  `window.localStorage` mocké à la main.
- Synchro : `fakeTransport(fake)` et `device(fake, options)` de `tests/support/`, minuteurs factices
  de Vitest pour le temps.
- Composant React : Testing Library (`render`, `screen.getByRole`), comme `outfit-picker.test.tsx`.
