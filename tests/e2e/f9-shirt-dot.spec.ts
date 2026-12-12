import { expect, test, type Locator, type Page } from '@playwright/test'
import { festivals, people, seed, seedData } from './fixtures'
import { bars, storedData } from './helpers'

// 009 US2: a topless person's dot is white with an ink border, everywhere a dot shows (FR-002, FR-003,
// FR-007). Computed styles, so the test reads what the eye sees.

const WHITE = 'rgb(255, 255, 255)'
const INK = 'rgb(43, 15, 46)'
const SAND = 'rgb(255, 241, 220)'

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
  // The sand ring (a box-shadow) stays around the border, so the dot reads on light and dark bars alike.
  await expect(dot).toHaveCSS('box-shadow', new RegExp(SAND.replace(/[()]/g, '\\$&')))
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

// 009 FR-015 (contracts/ui.md "Swatches under the row"): the 21 swatches under the picker's "Haut" row,
// tapped or keyed, fit the screen and stay in step with the row, its dot and the preview.
test.describe('swatches (FR-015)', () => {
  const picker = (page: Page) => page.getByTestId('outfit-picker')
  const shirtRow = (page: Page) => picker(page).locator('[data-testid="outfit-row"][data-place="shirt"]')
  const swatch = (page: Page, name: string) => picker(page).getByRole('radiogroup', { name: 'Haut' }).getByRole('radio', { name, exact: true })

  async function openPicker(page: Page) {
    await seed(page)
    await page.goto('/')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    const line = page.getByRole('dialog', { name: 'Personnes' }).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await line.getByRole('button', { name: 'Personnage' }).click()
    await expect(picker(page)).toBeVisible()
  }

  test('21 swatches of 44 × 44 px, no horizontal scroll, footer in view', async ({ page }) => {
    await openPicker(page)
    const all = picker(page).getByTestId('shirt-swatch')
    await expect(all).toHaveCount(21)
    const viewport = page.viewportSize()!
    for (const one of await all.all()) {
      const box = (await one.boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
    }
    const scroll = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, inner: window.innerWidth }))
    expect(scroll.width).toBeLessThanOrEqual(scroll.inner)
    for (const name of ['Au hasard', 'Annuler', 'Enregistrer']) {
      const box = (await picker(page).getByRole('button', { name }).boundingBox())!
      expect(box.y + box.height, name).toBeLessThanOrEqual(viewport.height)
    }
    await expect(swatch(page, 'Vert')).toHaveAttribute('aria-checked', 'true')
  })

  test('a tap moves the row, its dot and the preview; "Enregistrer" saves that colour', async ({ page }) => {
    await openPicker(page)
    await swatch(page, 'Corail').click()
    await expect(shirtRow(page).getByTestId('outfit-choice')).toHaveText('Corail')
    await expect(shirtRow(page).getByTestId('outfit-dot')).toHaveAttribute('data-dot', '#F32451')
    await expect(picker(page).getByTestId('outfit-preview')).toHaveAttribute('data-outfit', '#F32451|none')
    await expect(swatch(page, 'Corail')).toHaveAttribute('aria-checked', 'true')
    await expect(swatch(page, 'Vert')).toHaveAttribute('aria-checked', 'false')
    await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker(page)).toHaveCount(0)
    const lea = (await storedData(page)).people.find((p) => p.id === people.lea.id)
    expect(lea?.color).toBe('#F32451')
    expect(lea?.outfit?.shirt).toBe('own')
  })

  test('keyboard: End checks "Torse nu", the arrows wrap to "Rouge"', async ({ page }) => {
    await openPicker(page)
    await swatch(page, 'Vert').focus()
    await page.keyboard.press('End')
    await expect(swatch(page, 'Torse nu')).toBeFocused()
    await expect(shirtRow(page).getByTestId('outfit-dot')).toHaveAttribute('data-dot', 'white')
    await page.keyboard.press('ArrowRight')
    await expect(swatch(page, 'Rouge')).toBeFocused()
    await expect(shirtRow(page)).toHaveAttribute('data-value', '#DC2626')
  })
})

// 009 FR-005 (research R12): the People swatch and the picker's "Haut" row are one colour, seen from two places.
test.describe('two places (FR-005)', () => {
  const sheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })
  const line = (page: Page) => sheet(page).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })

  async function openPeople(page: Page) {
    await seed(page)
    await page.goto('/')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    await expect(sheet(page)).toBeVisible()
  }

  test('a swatch save moves the picker row and preview', async ({ page }) => {
    await openPeople(page)
    await line(page).getByRole('button', { name: 'Modifier' }).click()
    await sheet(page).getByRole('radio', { name: 'Corail' }).check()
    await sheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await line(page).getByRole('button', { name: 'Personnage' }).click()
    const picker = page.getByTestId('outfit-picker')
    await expect(picker.locator('[data-testid="outfit-row"][data-place="shirt"]').getByTestId('outfit-choice')).toHaveText('Corail')
    await expect(picker.getByTestId('outfit-preview')).toHaveAttribute('data-outfit', '#F32451|none')
  })

  test('a picker save moves the swatch of the open edit form', async ({ page }) => {
    await openPeople(page)
    await line(page).getByRole('button', { name: 'Modifier' }).click()
    await expect(sheet(page).getByRole('radio', { name: 'Vert', exact: true })).toBeChecked()
    await line(page).getByRole('button', { name: 'Personnage' }).click()
    const picker = page.getByTestId('outfit-picker')
    await picker.getByRole('radiogroup', { name: 'Haut' }).getByRole('radio', { name: 'Corail', exact: true }).click()
    await picker.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker).toHaveCount(0)
    await expect(sheet(page).getByRole('radio', { name: 'Corail' })).toBeChecked()
    await expect(sheet(page).getByRole('radio', { name: 'Vert', exact: true })).not.toBeChecked()
  })
})
