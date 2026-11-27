import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festivals, seed, seedData } from './fixtures'
import { bars, storedData } from './helpers'

// SC-003: two tabs of the app never overwrite each other's data.

const dialog = (page: Page) => page.getByRole('dialog')

/** Writes `fft:data` from a second tab, which fires a `storage` event in the first. */
async function writeFromOtherTab(page: Page, data: AppData) {
  const other = await page.context().newPage()
  await other.goto('about:blank')
  await other.goto(new URL('/', page.url()).href)
  await other.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(data))
  await other.close()
}

test.describe('cross-tab', () => {
  test('a change in this tab keeps a person added in another tab', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().click()
    await expect(dialog(page)).toBeVisible()

    const zoe = { id: 'p-zoe', name: 'Zoé', color: '#DB2777' }
    await writeFromOtherTab(page, { ...seedData, people: [...seedData.people, zoe] })

    await dialog(page).getByRole('button', { name: 'Je ne viens plus' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je viens' })).toBeVisible()
    const saved = await storedData(page)
    expect(saved.people.map((p) => p.name)).toContain('Zoé')
    expect(saved.attendance).not.toContainEqual({ festivalId: festivals.hellfest.id, personId: 'p-theo' })
  })

  test('a festival deleted in another tab disappears and its open panel closes', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().click()
    await expect(dialog(page)).toBeVisible()

    await writeFromOtherTab(page, {
      ...seedData,
      festivals: seedData.festivals.filter((f) => f.id !== festivals.hellfest.id),
      attendance: seedData.attendance.filter((a) => a.festivalId !== festivals.hellfest.id),
    })

    await expect(dialog(page)).toBeHidden()
    await expect(bars(page, festivals.hellfest.id)).toHaveCount(0)
    // The page still works: another festival opens.
    await bars(page, festivals.download.id).first().click()
    await expect(dialog(page).getByRole('heading', { name: 'Download Festival' })).toBeVisible()
  })
})
