import { expect, test, type Locator, type Page } from '@playwright/test'
import { festivals, people, seed, seedData } from './fixtures'
import { bars } from './helpers'

// 009 US2: a topless person's dot is white with an ink border, everywhere a dot shows (FR-002, FR-003,
// FR-007). Computed styles, so the test reads what the eye sees.

const WHITE = 'rgb(255, 255, 255)'
const INK = 'rgb(43, 15, 46)'

// Léa goes topless; Théo (me) and Sam keep their colour. Léa comes to Eurockéennes.
const topless = {
  ...seedData,
  people: seedData.people.map((p) => (p.id === people.lea.id ? { ...p, outfit: { shirt: 'bare', item: 'none' } } : p)),
}

const dotOf = (scope: Locator) => scope.locator('span[aria-hidden="true"].rounded-full').first()

async function expectWhiteDot(dot: Locator) {
  await expect(dot).toBeVisible()
  await expect(dot).toHaveCSS('background-color', WHITE)
  await expect(dot).toHaveCSS('border-top-width', '1px')
  await expect(dot).toHaveCSS('border-top-color', INK)
  await expect(dot).toHaveCSS('border-top-style', 'solid')
}

async function open(page: Page, me: string = people.theo.id) {
  await seed(page, { data: topless, me })
  await page.goto('/')
  await expect(bars(page, festivals.eurockeennes.id).first()).toBeVisible()
}

test.describe('white dot visible (US2)', () => {
  test('festival bar: white fill, ink border, name kept in title and aria-label', async ({ page }) => {
    await open(page)
    const bar = bars(page, festivals.eurockeennes.id).first()
    const dot = bar.locator('[data-testid="attendee-dot"][title="Léa"]')
    await expectWhiteDot(dot)
    await expect(bar.locator('[data-slot="festival-dots"]')).toHaveAttribute('aria-label', /Léa/)
    // Others keep their colour and no border.
    await expect(bar.locator('[data-testid="attendee-dot"][title="Sam"]')).toHaveCSS('background-color', 'rgb(234, 88, 12)')
    await expect(bar.locator('[data-testid="attendee-dot"][title="Sam"]')).toHaveCSS('border-top-width', '0px')
  })

  test('print media keeps the ink border', async ({ page }) => {
    await open(page)
    await page.emulateMedia({ media: 'print' })
    await expectWhiteDot(bars(page, festivals.eurockeennes.id).first().locator('[data-testid="attendee-dot"][title="Léa"]'))
  })

  test('card, People line and identity button', async ({ page }) => {
    await open(page, people.lea.id)
    await expectWhiteDot(dotOf(page.getByRole('banner').getByRole('button', { name: /Je suis : Léa/ })))

    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    const sheet = page.getByRole('dialog', { name: 'Personnes' })
    const line = sheet.getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await expectWhiteDot(dotOf(line))
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()

    await bars(page, festivals.eurockeennes.id).first().click()
    const card = page.getByRole('dialog')
    const item = card.getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await expectWhiteDot(dotOf(item))
    await expect(item).toContainText('Léa')
  })
})
