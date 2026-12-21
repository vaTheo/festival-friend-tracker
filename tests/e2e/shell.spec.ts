import { expect, test } from '@playwright/test'
import { emptyData, seed } from './fixtures'
import { calendarReady } from './helpers'

test('seeded app opens on 1 June 2027 with the shell and no error', { tag: '@phone' }, async ({ page }) => {
  await seed(page)
  await page.goto('/')
  await calendarReady(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByRole('heading', { name: 'Festivals entre copaines' })).toBeVisible()
  await expect(page).toHaveTitle('Festivals entre copaines')
  await expect(page.getByRole('button', { name: /Je suis : Théo/ })).toBeVisible()
  for (const name of ["Aujourd'hui", 'Ajouter un festival', 'Personnes']) {
    await expect(page.getByRole('button', { name })).toBeVisible()
  }
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await page.evaluate(() => new Date().toDateString())).toBe('Tue Jun 01 2027')

  // No horizontal scroll, also at phone width.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)

  // Reload keeps what is stored rather than seeding again.
  await page.evaluate(() => localStorage.removeItem('fft:me'))
  await page.reload()
  await calendarReady(page)
  await expect(page.getByRole('button', { name: 'Qui es-tu ?' })).toBeVisible()
})

test('empty seed and broken data', async ({ page, browser }) => {
  await seed(page, { data: emptyData, me: null })
  await page.goto('/')
  await page.getByRole('button', { name: 'Qui es-tu ?' }).waitFor()
  await expect(page.getByRole('button', { name: 'Qui es-tu ?' })).toBeVisible()

  // Its own browser context: a tab of the same one would see the broken
  // write through the storage event and back it up first (cross-tab sync).
  const context = await browser.newContext({ baseURL: new URL(page.url()).origin })
  const broken = await context.newPage()
  await seed(broken, { rawData: '{broken' })
  await broken.goto('/')
  await broken.getByRole('alert').waitFor()
  await expect(broken.getByRole('alert')).toContainText(
    'Données illisibles, le calendrier repart de zéro',
  )
  await context.close()
})
