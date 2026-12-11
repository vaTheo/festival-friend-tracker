import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festivals, seed, seedData, stamp } from './fixtures'
import { bars, sceneStages, scenesReady, scrollToWeek, storedData } from './helpers'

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

    const zoe = { id: 'p-zoe', name: 'Zoé', color: '#DB2777', updatedAt: stamp }
    await writeFromOtherTab(page, { ...seedData, people: [...seedData.people, zoe] })

    await dialog(page).getByRole('button', { name: 'Je ne viens plus' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je viens' })).toBeVisible()
    const saved = await storedData(page)
    expect(saved.people.map((p) => p.name)).toContain('Zoé')
    expect(saved.attendance.some((a) => a.festivalId === festivals.hellfest.id && a.personId === 'p-theo')).toBe(false)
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

  // T053, 006 T108: Given Hadra's stage shown in this tab (tab B), Léa coming
  // When tab A adds Théo to Hadra
  // Then the cast `scene-stage` of Hadra here draws two characters, without a reload
  test('after a "Je viens" in tab A, the cast stage of that festival in tab B gains a character', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'scenes run from 768 px')
    await seed(page, { webgl: true })
    await page.goto('/')
    await expect(bars(page, festivals.hadra.id).first()).toBeAttached()
    await scrollToWeek(page, '2027-07-12')
    const hadraCast = async () =>
      (await sceneStages(page)).filter((s) => s.festivalId === festivals.hadra.id && s.cast).map((s) => s.attendeeCharacters)
    await expect.poll(hadraCast).toEqual([1])

    await writeFromOtherTab(page, {
      ...seedData,
      attendance: [...seedData.attendance, { festivalId: festivals.hadra.id, personId: 'p-theo', updatedAt: stamp }],
    })

    await expect.poll(hadraCast).toEqual([2])
    await scenesReady(page)
  })
})
