import { expect, test, type Page } from '@playwright/test'
import { people, seed } from './fixtures'
import { boxOf, calendarReady, picker, storedData } from './helpers'

// 007 Story 1 (FR-021, contracts/ui.md "Invitation"): "Habille ton personnage" for "me" while they have
// no saved outfit. WebGL is off (seed default). Seeded Théo is "me" and has no outfit.

const invite = (page: Page, place: 'header' | 'people') => page.locator(`[data-testid="outfit-invite"][data-place="${place}"]`)
const identity = (page: Page) => page.getByRole('button', { name: /Je suis : Théo/ })
const openPeople = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()

test.describe('007 invitation', () => {
  // Given "me" without outfit
  // Then the header carries the invitation right after the identity button, and Théo's People line too, not Léa's
  test('shows in the header and on "me"\'s People line only', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(invite(page, 'header')).toBeVisible()
    await expect(invite(page, 'header')).toHaveAccessibleName('Habille ton personnage')
    await openPeople(page)
    const sheet = page.getByRole('dialog', { name: 'Personnes' })
    const lines = sheet.getByRole('listitem')
    await expect(lines.filter({ hasText: 'Théo' }).locator('[data-testid="outfit-invite"]')).toHaveCount(1)
    await expect(lines.filter({ hasText: 'Léa' }).locator('[data-testid="outfit-invite"]')).toHaveCount(0)
    await expect(sheet.locator('[data-testid="outfit-invite"]')).toHaveCount(1)
  })

  // Given nobody is identified, then no invitation anywhere
  test('absent without identity', async ({ page }) => {
    await seed(page, { me: null })
    await page.goto('/')
    await calendarReady(page)
    await expect(page.getByRole('button', { name: 'Qui es-tu ?' })).toBeVisible()
    await expect(page.getByTestId('outfit-invite')).toHaveCount(0)
    await openPeople(page)
    await expect(page.getByTestId('outfit-invite')).toHaveCount(0)
  })

  // When the header invitation is pressed, then the picker opens for "me"; saving ends both invitations
  // and focus lands on the identity button
  test('header: opens the picker for "me"; saving ends it and focus goes to the identity button', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await invite(page, 'header').click()
    await expect(picker(page)).toHaveAttribute('data-person-id', people.theo.id)
    await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker(page)).toHaveCount(0)
    await expect(page.getByTestId('outfit-invite')).toHaveCount(0)
    await expect(identity(page)).toBeFocused()
    // Choosing the plain look counts as choosing (data-model.md "State transitions").
    expect((await storedData(page)).people.find((p) => p.id === people.theo.id)?.outfit).toBeDefined()
    await openPeople(page)
    await expect(page.getByTestId('outfit-invite')).toHaveCount(0)
  })

  // When the People invitation is pressed and the picker cancelled, then nothing is saved and it stays
  test('People: opens the picker; cancel keeps the invitation, save ends it', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPeople(page)
    const sheet = page.getByRole('dialog', { name: 'Personnes' })
    await invite(page, 'people').click()
    await expect(picker(page)).toHaveAttribute('data-person-id', people.theo.id)
    await picker(page).getByRole('button', { name: 'Annuler' }).click()
    await expect(invite(page, 'people')).toBeFocused()
    expect((await storedData(page)).people.find((p) => p.id === people.theo.id)?.outfit).toBeUndefined()
    await invite(page, 'people').click()
    await picker(page).getByRole('button', { name: 'Haut : suivant' }).click()
    await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(sheet.getByTestId('outfit-invite')).toHaveCount(0)
    await expect(sheet.getByRole('listitem').filter({ hasText: 'Théo' }).getByRole('button', { name: 'Personnage', exact: true })).toBeFocused()
  })

  // Given the invitation, then no other control is blocked (no dialog opens by itself)
  test('never blocks: no dialog at load, the other controls work', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    // Mounted first: before the lazy calendar, "no dialog" holds for any app.
    await calendarReady(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    await expect(page.getByRole('dialog', { name: 'Ajouter un festival' })).toBeVisible()
  })

  // Given an outfit pulled from another tab (as a sync would write it), then the invitation disappears
  test('an outfit written by another tab hides it', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(invite(page, 'header')).toBeVisible()
    const data = await storedData(page)
    const dressed = { ...data, people: data.people.map((p) => (p.id === people.theo.id ? { ...p, outfit: { shirt: 'own', item: 'none' } } : p)) }
    const other = await page.context().newPage()
    await other.goto(new URL('/', page.url()).href)
    await other.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(dressed))
    await other.close()
    await expect(page.getByTestId('outfit-invite')).toHaveCount(0)
  })

  // Given the phone width, then the header invitation is icon-only with a 44 px box, the page does not
  // scroll sideways, and the People link is 44 px high
  test('phone 375 px: icon-only 44 px header chip, no horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await seed(page)
    await page.goto('/')
    const box = await boxOf(invite(page, 'header'))
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
    await expect(invite(page, 'header')).toHaveAccessibleName('Habille ton personnage')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await openPeople(page)
    expect((await boxOf(invite(page, 'people'))).height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  // Given the phone width (375 px and the narrower 360 px)
  // When the header shows the invitation
  // Then the chip stays on the title's row beside the identity button: the header is no taller (T159 review)
  for (const width of [375, 360]) {
    test(`phone ${width} px: the header chip shares the title row`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 })
      await seed(page)
      await page.goto('/')
      const banner = page.getByRole('banner')
      const centre = (box: { y: number; height: number }) => box.y + box.height / 2
      const chip = await boxOf(invite(page, 'header'))
      const me = await boxOf(identity(page))
      const title = await boxOf(banner.getByRole('heading', { name: 'Festivals entre copaines' }))
      expect(Math.abs(centre(chip) - centre(me))).toBeLessThanOrEqual(2)
      expect(Math.abs(centre(chip) - centre(title))).toBeLessThanOrEqual(4)
      expect(chip.x).toBeGreaterThan(me.x + me.width)
      expect(chip.x + chip.width).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    })
  }
})
