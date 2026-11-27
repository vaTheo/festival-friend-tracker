import { expect, test, type Page } from '@playwright/test'
import { emptyData, festivals, seed } from './fixtures'
import { bars, scrollToWeek } from './helpers'

// T046 screenshot loop (quickstart.md): seeded data, date frozen at 2027-06-01,
// every state at 1280×800 (desktop project) and 375×812 (phone project).
// Run with `npm run screenshots`; images land in test-results/screenshots/.

const dialog = (page: Page) => page.getByRole('dialog')

async function shoot(page: Page, name: string) {
  // Let sheet and dialog animations finish.
  await page.waitForTimeout(400)
  const project = test.info().project.name
  await page.screenshot({ path: `test-results/screenshots/${name}-${project}.png` })
}

async function openApp(page: Page, options: Parameters<typeof seed>[1] = {}) {
  await seed(page, options)
  await page.goto('/')
  await expect(page.getByTestId('calendar-month-label')).toHaveText('juin 2027')
}

async function openHellfest(page: Page) {
  await bars(page, festivals.hellfest.id).first().click()
  await expect(dialog(page)).toBeVisible()
}

test.describe('screenshots @screenshots', () => {
  test('01 empty calendar', async ({ page }) => {
    await openApp(page, { data: emptyData, me: null })
    await shoot(page, '01-empty-calendar')
  })

  test('02 filled calendar', async ({ page }) => {
    await openApp(page)
    await shoot(page, '02-filled-calendar')
  })

  test('03 scrolled +3 months', async ({ page }) => {
    await openApp(page)
    await scrollToWeek(page, '2027-08-30')
    await expect(page.getByTestId('calendar-month-label')).toHaveText('septembre 2027')
    await shoot(page, '03-scrolled-3-months')
  })

  test('04 add form', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    await expect(dialog(page)).toBeVisible()
    await shoot(page, '04-add-form')
  })

  test('05 form errors', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    await dialog(page).getByLabel('Date de début').fill('2027-06-20')
    await dialog(page).getByLabel('Date de fin').fill('2027-06-18')
    await dialog(page).getByLabel('Lien du festival').fill('pas un lien')
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog(page).getByText(/nom/i).first()).toBeVisible()
    await shoot(page, '05-form-errors')
  })

  test('06 range selection', async ({ page }, testInfo) => {
    await openApp(page)
    const cell = (date: string) => page.locator(`[role=cell][data-date="${date}"]`)
    if (testInfo.project.name === 'phone') {
      // First tap: the hint shows until the last day is tapped.
      await cell('2027-06-15').click()
      await expect(page.getByText('Choisis le dernier jour')).toBeVisible()
      await shoot(page, '06-range-selection')
      await cell('2027-06-17').click()
    } else {
      const a = (await cell('2027-06-15').boundingBox())!
      const b = (await cell('2027-06-17').boundingBox())!
      await page.mouse.move(a.x + a.width / 2, a.y + a.height - 10)
      await page.mouse.down()
      await page.mouse.move(b.x + b.width / 2, b.y + b.height - 10, { steps: 5 })
      await shoot(page, '06-range-selection')
      await page.mouse.up()
    }
    await expect(dialog(page).getByLabel('Date de début')).toHaveValue('2027-06-15')
    await shoot(page, '06b-range-prefilled-form')
  })

  test('07 festival card', async ({ page }) => {
    await openApp(page)
    await openHellfest(page)
    await shoot(page, '07-festival-card')
  })

  test('08 after Je viens', async ({ page }) => {
    await openApp(page, { me: 'p-lea' })
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Je viens' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
    await shoot(page, '08-after-je-viens')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    await shoot(page, '08b-dots-on-calendar')
  })

  test('09 identity picker', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    await expect(page.getByRole('button', { name: 'Gérer les personnes' })).toBeVisible()
    await shoot(page, '09-identity-picker')
  })

  test('10 people screen', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Personnes' }).click()
    await expect(dialog(page)).toBeVisible()
    await shoot(page, '10-people-screen')
  })

  test('11 delete confirmation', async ({ page }) => {
    await openApp(page)
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Supprimer' }).click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await shoot(page, '11-delete-confirmation')
  })

  test('12 storage error banner', async ({ page }) => {
    await openApp(page)
    // The browser storage becomes full after the app loaded.
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
    })
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Je ne viens plus' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alert')).toBeVisible()
    await shoot(page, '12-storage-error-banner')
  })

  test('13 edit form', async ({ page }) => {
    await openApp(page)
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Modifier' }).click()
    await shoot(page, '13-edit-form')
  })
})
