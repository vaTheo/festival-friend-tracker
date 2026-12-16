import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festivals, seed, seedData } from './fixtures'
import { bars, scroller } from './helpers'

const dialog = (page: Page) => page.getByRole('dialog')

async function scrollTop(page: Page): Promise<number> {
  return scroller(page).evaluate((el) => el.scrollTop)
}

/** Each text appears in the panel after the previous one. */
async function expectInOrder(page: Page, texts: string[]) {
  const content = await dialog(page).innerText()
  let from = 0
  for (const text of texts) {
    const at = content.indexOf(text, from)
    expect(at, `"${text}" after position ${from} in:\n${content}`).toBeGreaterThanOrEqual(0)
    from = at + text.length
  }
}

test.describe('Story 3: festival card', () => {
  test('clicking a bar shows every field in order; links open in a new tab', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().click()

    const panel = dialog(page)
    await expect(panel.getByRole('heading', { name: 'Hellfest' })).toBeVisible()
    await expectInOrder(page, [
      'Hellfest',
      'du 18/06/2027 à 14h00 au 21/06/2027',
      'Camping',
      'Oui',
      'Style',
      'Metal',
      'Bénévoles recherché·es',
      'Non',
      'Site du festival',
      'Billetterie',
      'Covoiturage depuis Nantes.',
      'Qui vient',
      'Théo',
      'Sam',
    ])
    await expect(panel.getByText('Léa')).toHaveCount(0)

    const site = panel.getByRole('link', { name: 'Site du festival' })
    const tickets = panel.getByRole('link', { name: 'Billetterie' })
    await expect(site).toHaveAttribute('href', 'https://hellfest.fr')
    await expect(tickets).toHaveAttribute('href', 'https://tickets.hellfest.fr')
    for (const link of [site, tickets]) {
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }

    // Opening the link gives a new tab on the right page (stubbed, no network).
    await page.context().route('https://hellfest.fr/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Hellfest</title>' }),
    )
    const [popup] = await Promise.all([page.waitForEvent('popup'), site.click()])
    await expect(popup).toHaveURL('https://hellfest.fr/')
    await popup.close()
    await expect(panel).toBeVisible()
  })

  // Given la fiche du Hellfest ouverte
  // When un lecteur d'écran lit la ligne des bénévoles
  // Then il entend « recherchés ou recherchées », et l'écran montre « recherché·es »
  test('the volunteers label is inclusive on screen and spelled out for screen readers', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().click()

    const panel = dialog(page)
    await expect(panel.getByText('Bénévoles recherché·es', { exact: true })).toHaveAttribute('aria-hidden', 'true')
    await expect(panel.getByText('Bénévoles recherchés ou recherchées', { exact: true })).toHaveClass(/sr-only/)
    await expect(panel.getByText('Bénévoles recherchés', { exact: true })).toHaveCount(0)
  })

  test('empty optional fields are hidden', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await bars(page, festivals.download.id).first().click()

    const panel = dialog(page)
    await expect(panel.getByRole('heading', { name: 'Download Festival' })).toBeVisible()
    await expectInOrder(page, ['du 20/06/2027 au 22/06/2027', 'Camping', 'Non', 'Style', 'Rock'])
    await expect(panel.getByRole('link')).toHaveCount(0)
    await expect(panel.getByText('Site du festival')).toHaveCount(0)
    await expect(panel.getByText('Billetterie')).toHaveCount(0)
    await expect(panel.getByText('à 14h00')).toHaveCount(0)
    await expect(panel.getByTestId('festival-notes')).toHaveCount(0)
  })

  test('a festival without style or attendees hides those parts too', async ({ page }) => {
    const bare: AppData = {
      ...seedData,
      festivals: [{ ...festivals.nuitsSonores, musicStyle: '' }],
      attendance: [],
    }
    await seed(page, { data: bare })
    await page.goto('/')
    await bars(page, festivals.nuitsSonores.id).first().click()
    const panel = dialog(page)
    await expect(panel.getByRole('heading', { name: 'Nuits sonores' })).toBeVisible()
    await expect(panel.getByText('Style', { exact: true })).toHaveCount(0)
    await expect(panel.getByText('Personne pour l’instant')).toBeVisible()
  })

  test('long notes scroll inside the card', { tag: '@phone' }, async ({ page }) => {
    const notes = `${'Infos pratiques. '.repeat(250)}FIN-DES-NOTES`
    const data: AppData = {
      ...seedData,
      festivals: [{ ...festivals.hellfest, notes }],
      attendance: [],
    }
    await seed(page, { data })
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().click()
    const panel = dialog(page)
    await expect(panel.getByTestId('festival-notes')).toContainText('FIN-DES-NOTES')

    const viewport = page.viewportSize()!
    const box = (await panel.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1)
    const quiVient = panel.getByText('Qui vient')
    await quiVient.scrollIntoViewIfNeeded()
    await expect(quiVient).toBeInViewport()
  })

  test('the panel slides from the right on desktop and from the bottom on phone', { tag: '@phone' }, async ({ page }, testInfo) => {
    await seed(page)
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().click()
    const panel = dialog(page)
    await expect(panel).toBeVisible()
    await expect(panel).toHaveAttribute('data-side', testInfo.project.name === 'phone' ? 'bottom' : 'right')
    // Wait for the slide-in animation to finish before measuring.
    await expect.poll(async () => (await panel.boundingBox())!.x + (await panel.boundingBox())!.width).toBeCloseTo(
      page.viewportSize()!.width,
      0,
    )
    const box = (await panel.boundingBox())!
    const viewport = page.viewportSize()!
    if (testInfo.project.name === 'phone') {
      expect(box.width).toBeCloseTo(viewport.width, 0)
      expect(box.y + box.height).toBeCloseTo(viewport.height, 0)
      // The calendar stays visible above the panel.
      expect(box.y).toBeGreaterThan(50)
    } else {
      expect(box.x).toBeGreaterThan(viewport.width / 2)
    }
  })

  test('closing the card keeps the calendar scroll position', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    // Move away from the initial position (half a row down), keeping Hellfest in view.
    await scroller(page).evaluate((el) => (el.scrollTop += 48))
    const before = await scrollTop(page)

    await bars(page, festivals.hellfest.id).first().click()
    await expect(dialog(page)).toBeVisible()
    await dialog(page).getByRole('button', { name: 'Fermer' }).click()
    await expect(dialog(page)).toBeHidden()
    expect(Math.abs((await scrollTop(page)) - before)).toBeLessThanOrEqual(1)

    // Same with the Escape key.
    await bars(page, festivals.nuitsSonores.id).first().click()
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    expect(Math.abs((await scrollTop(page)) - before)).toBeLessThanOrEqual(1)
  })
})
