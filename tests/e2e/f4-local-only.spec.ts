import { expect, test, type Page } from '@playwright/test'
import { festivals, people, seed, SEED_NOW, seedData } from './fixtures'
import { bars, calendarReady, storedData } from './helpers'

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
  // Then the bars show, nothing is rewritten on load, and the save stores the current version (4 since feature 007) with stamps
  test('a version 1 document shows its bars and is saved as the current version by « Je viens »', async ({ page }) => {
    await seed(page, { rawData: version1 })
    await page.goto('/')
    await calendarReady(page)
    await expect(bars(page, festivals.hellfest.id).first()).toBeVisible()
    await expect(bars(page, festivals.nuitsSonores.id).first()).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('fft:data'))).toBe(version1)

    await bars(page, festivals.nuitsSonores.id).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Je viens' }).click()
    await expect(dialog.getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()

    const saved = await storedData(page)
    expect(saved.version).toBe(4)
    expect(saved.people.map((p) => p.updatedAt)).toEqual(seedData.people.map(() => EPOCH))
    expect(saved.attendance).toContainEqual({ festivalId: festivals.hellfest.id, personId: people.theo.id, updatedAt: EPOCH })
    expect(saved.attendance).toContainEqual({
      festivalId: festivals.nuitsSonores.id,
      personId: people.theo.id,
      updatedAt: SEED_NOW.toISOString(),
    })
  })
})

/** Every request leaving the app's origin, collected from now on. */
function offOrigin(page: Page): string[] {
  const seen: string[] = []
  const origin = new URL(test.info().project.use.baseURL ?? 'http://localhost').origin
  page.on('request', (request) => {
    const url = new URL(request.url())
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== origin) seen.push(request.url())
  })
  return seen
}

/** Opens Nuits sonores and presses « Je viens »: one saved edit. */
async function comeToNuitsSonores(page: Page) {
  await bars(page, festivals.nuitsSonores.id).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Je viens' }).click()
  await expect(dialog.getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
}

test.describe('Feature 004: a build without Supabase stays local-only (FR-007, SC-008)', () => {
  // Given a build without VITE_SUPABASE_URL / VITE_SUPABASE_KEY and no dev override
  // When the calendar opens and Théo saves an edit
  // Then no code screen, no sync indicator, no fft:sync key and no request off the origin
  test('no code screen, no indicator, no fft:sync and no network', async ({ page }) => {
    const requests = offOrigin(page)
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(bars(page, festivals.hellfest.id).first()).toBeVisible()
    await expect(page.getByTestId('code-screen')).toHaveCount(0)
    await expect(page.getByTestId('sync-status')).toHaveCount(0)
    await comeToNuitsSonores(page)
    expect(await page.evaluate(() => localStorage.getItem('fft:sync'))).toBeNull()
    expect(requests).toEqual([])
  })

  // Given a stale fft:sync left by a configured build (token refused, code changed)
  // When the local-only build opens and Théo saves an edit
  // Then the calendar shows as before and fft:sync is neither read for a gate nor rewritten
  test('a stale fft:sync is ignored and left untouched', async ({ page }) => {
    const requests = offOrigin(page)
    // The state that shows the code screen with its notice in a configured build.
    await seed(page, { sync: { joined: true, token: null, notice: 'code-changed', lastOutcome: 'rejected' } })
    await page.goto('/')
    const before = await page.evaluate(() => localStorage.getItem('fft:sync'))
    await calendarReady(page)
    await expect(bars(page, festivals.hellfest.id).first()).toBeVisible()
    await expect(page.getByTestId('code-screen')).toHaveCount(0)
    await expect(page.getByTestId('code-notice')).toHaveCount(0)
    await expect(page.getByTestId('sync-status')).toHaveCount(0)
    await comeToNuitsSonores(page)
    expect(await page.evaluate(() => localStorage.getItem('fft:sync'))).toBe(before)
    expect(requests).toEqual([])
  })
})
