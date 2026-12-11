import { expect, test, type Page } from '@playwright/test'
import { festivals, seed } from './fixtures'
import { bars, disableWebGL } from './helpers'

// T070 (003 Story 5): the festival card stage (FR-032, R15, contracts/ui-delta "Festival card
// stage"). The 003 rare gags were removed by 006 T108 (research R2). No `src/domain/*` import:
// tests/e2e has no `@/` alias.

const dialog = (page: Page) => page.getByRole('dialog')
const cardStage = (page: Page) => dialog(page).getByTestId('card-stage')
const hellfest = festivals.hellfest

interface CardOrder {
  /** `data-scenes-ready` of the card stage when it first appeared. */
  firstReady: string | null
  /** What the card showed when the stage first read ready. */
  atReady: { heading: boolean; quiVient: boolean } | null
}

type CardOrderWindow = Window & { __fftCardOrder?: CardOrder }

/** Records, in the page, the card stage's first readiness and what the card showed by then. */
async function watchCardOrder(page: Page): Promise<void> {
  await page.evaluate(() => {
    const order: CardOrder = { firstReady: null, atReady: null }
    ;(window as CardOrderWindow).__fftCardOrder = order
    let seen = false
    const check = () => {
      const stage = document.querySelector('[data-testid="card-stage"]')
      if (!stage) return
      if (!seen) {
        seen = true
        order.firstReady = stage.getAttribute('data-scenes-ready')
      }
      if (order.atReady || stage.getAttribute('data-scenes-ready') !== 'true') return
      const card = stage.closest('[role="dialog"]')
      const headings = [...(card?.querySelectorAll('h1, h2, h3, [role="heading"]') ?? [])]
      order.atReady = {
        heading: headings.some((h) => h.textContent?.includes('Hellfest')),
        quiVient: card?.textContent?.includes('Qui vient') ?? false,
      }
    }
    new MutationObserver(check).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-scenes-ready'],
    })
  })
}

/** The card without a stage scene: gradient box ready at once, no canvas, every field still there. */
async function expectGradientOnlyCard(page: Page) {
  await bars(page, hellfest.id).first().click()
  const panel = dialog(page)
  await expect(panel.getByRole('heading', { name: 'Hellfest' })).toBeVisible()
  await expect(cardStage(page)).toHaveAttribute('data-scenes-ready', 'true')
  await expect(cardStage(page)).toHaveAttribute('aria-hidden', 'true')
  await expect(cardStage(page).locator('canvas')).toHaveCount(0)
  for (const text of ['du 18/06/2027 à 14h00 au 21/06/2027', 'Metal', 'Covoiturage depuis Nantes.', 'Qui vient', 'Théo', 'Sam']) {
    await expect(panel.getByText(text, { exact: true }).first()).toBeVisible()
  }
  for (const name of ['Site du festival', 'Billetterie']) {
    await expect(panel.getByRole('link', { name })).toBeVisible()
  }
  for (const name of ['Modifier', 'Choisir', 'Je ne viens plus', 'Supprimer']) {
    await expect(panel.getByRole('button', { name, exact: true })).toBeVisible()
  }
}

test.describe('Story 5 (003): festival card stage', () => {
  // Given the desktop calendar with WebGL
  // When Théo opens Hellfest's card
  // Then the heading and « Qui vient » are shown before the card stage reads ready, with its own canvas
  test('desktop: the card information comes before the stage scene', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the stage scene is desktop only')
    await seed(page, { webgl: true })
    await page.goto('/')
    await watchCardOrder(page)
    await bars(page, hellfest.id).first().click()

    await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
    await expect(cardStage(page)).toHaveAttribute('aria-hidden', 'true')
    await expect(cardStage(page)).toHaveAttribute('data-scenes-ready', 'true')
    const order = await page.evaluate(() => (window as CardOrderWindow).__fftCardOrder)
    expect(order?.firstReady, 'the stage is not ready the moment it appears').not.toBe('true')
    expect(order?.atReady).toEqual({ heading: true, quiVient: true })
    await expect(cardStage(page).locator('canvas')).toHaveCount(1)
    // Two WebGL contexts at most: the calendar overlay and the card stage.
    expect(await page.locator('canvas').count()).toBeLessThanOrEqual(2)
    expect((await cardStage(page).boundingBox())?.height).toBeCloseTo(160, 0)
  })

  // Given the desktop calendar on a browser without WebGL
  // When Théo opens Hellfest's card
  // Then the card stage is a ready gradient with no canvas, and nothing else is missing
  test('desktop without WebGL: gradient card stage, ready at once', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the phone project is checked below')
    await disableWebGL(page)
    await seed(page)
    await page.goto('/')
    await expectGradientOnlyCard(page)
  })

  // Given the phone calendar
  // When Théo opens Hellfest's card
  // Then the card stage is a ready gradient with no canvas, and nothing else is missing
  test('phone: gradient card stage, ready at once', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone-only contract')
    await seed(page)
    await page.goto('/')
    await expectGradientOnlyCard(page)
  })
})
