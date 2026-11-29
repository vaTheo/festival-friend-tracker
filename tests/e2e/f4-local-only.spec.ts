import { expect, test } from '@playwright/test'
import { festivals, people, seed, SEED_NOW, seedData } from './fixtures'
import { bars, storedData } from './helpers'

// Feature 004, local-only build (no Supabase configured): the calendar behaves as before and a
// document written by an older app (version 1, no `updatedAt` on people and rows) keeps working.

const EPOCH = '1970-01-01T00:00:00.000Z'

/** `seedData` as the app wrote it before feature 004. */
const version1 = JSON.stringify({
  version: 1,
  festivals: seedData.festivals,
  people: seedData.people.map(({ id, name, color }) => ({ id, name, color })),
  attendance: seedData.attendance.map(({ festivalId, personId }) => ({ festivalId, personId })),
})

test.describe('Feature 004: fft:data version 1 still opens', () => {
  // Given a version 1 document left by the previous app, Théo as identity
  // When the calendar opens and Théo clicks « Je viens » on Nuits sonores
  // Then the bars show, nothing is rewritten on load, and the save stores version 2 with stamps
  test('a version 1 document shows its bars and is saved as version 2 by « Je viens »', async ({ page }) => {
    await seed(page, { rawData: version1 })
    await page.goto('/')
    await expect(bars(page, festivals.hellfest.id).first()).toBeVisible()
    await expect(bars(page, festivals.nuitsSonores.id).first()).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('fft:data'))).toBe(version1)

    await bars(page, festivals.nuitsSonores.id).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Je viens' }).click()
    await expect(dialog.getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()

    const saved = await storedData(page)
    expect(saved.version).toBe(2)
    expect(saved.people.map((p) => p.updatedAt)).toEqual(seedData.people.map(() => EPOCH))
    expect(saved.attendance).toContainEqual({ festivalId: festivals.hellfest.id, personId: people.theo.id, updatedAt: EPOCH })
    expect(saved.attendance).toContainEqual({
      festivalId: festivals.nuitsSonores.id,
      personId: people.theo.id,
      updatedAt: SEED_NOW.toISOString(),
    })
  })
})
