import { expect, test, type Page } from '@playwright/test'
import { festivals, seed } from './fixtures'
import { bars, calendarReady, dayCell, dialog, scroller, scrollTop } from './helpers'

// T047 fixes found in reviews and the screenshot loop.

/** SC-005: the page itself never scrolls sideways. */
async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

// Optional: a cast from `window` needs it; `recordClosingPanel` sets it before the reader runs.
type ClosingWindow = Window & { __closing?: string[] }

/**
 * Records the panel title and whether its body is empty on every DOM change
 * while the panel is animating out, until `stop` is called.
 */
async function recordClosingPanel(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as ClosingWindow).__closing = seen
    new MutationObserver(() => {
      const closing = document.querySelector('[data-slot=sheet-content][data-state=closed]')
      if (!closing) return
      const title = closing.querySelector('[data-slot=sheet-title]')?.textContent ?? ''
      const body = closing.querySelector('[data-slot=sheet-header] + div')?.textContent ?? ''
      seen.push(`${title}|${body.length > 0 ? 'body' : 'empty'}`)
    }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
  })
  return () => page.evaluate(() => (window as ClosingWindow).__closing!)
}

test.describe('polish', () => {
  test('at 375 px nothing scrolls sideways: calendar, festival panel, people screen', { tag: '@phone' }, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone width only')
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(bars(page, festivals.hellfest.id).first()).toBeVisible()
    await expectNoHorizontalScroll(page)

    await bars(page, festivals.hellfest.id).first().click()
    await expect(dialog(page)).toBeVisible()
    await expectNoHorizontalScroll(page)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()

    await page.getByRole('button', { name: 'Personnes' }).click()
    await expect(dialog(page)).toBeVisible()
    await expectNoHorizontalScroll(page)
  })

  test('month starts use a short label on phone so they fit their cell', { tag: '@phone' }, async ({ page }, testInfo) => {
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    const label = dayCell(page, '2027-07-01').locator('[aria-hidden=true]').first()
    await expect(label).toHaveText(testInfo.project.name === 'phone' ? '1 juil.' : '1 juillet')
    // The label never runs wider than its cell.
    const fits = await dayCell(page, '2027-09-01').evaluate((cell) => {
      const top = cell.querySelector<HTMLElement>('[aria-hidden=true]')!
      return top.scrollWidth <= cell.clientWidth
    })
    expect(fits).toBe(true)
  })

  test('the closing panel keeps its title and content during the slide-out', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().click()
    await expect(dialog(page)).toBeVisible()
    const stop = await recordClosingPanel(page)
    await dialog(page).getByRole('button', { name: 'Fermer' }).click()
    await expect(dialog(page)).toBeHidden()
    const seen = await stop()
    expect(seen.length).toBeGreaterThan(0)
    expect(new Set(seen)).toEqual(new Set(['Hellfest|body']))
  })

  test('the edit form is titled "Modifier le festival"', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().click()
    await dialog(page).getByRole('button', { name: 'Modifier' }).click()
    await expect(dialog(page).getByRole('heading', { name: 'Modifier le festival' })).toBeVisible()
  })

  test('opening a panel cancels a pending two-tap range selection', { tag: '@phone' }, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'two-tap selection is the phone behaviour')
    await seed(page)
    await page.goto('/')
    await dayCell(page, '2027-06-15').click()
    await expect(page.getByText('Choisis le dernier jour')).toBeVisible()

    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    await expect(page.getByText('Choisis le dernier jour')).toBeHidden()

    // The next tap starts a new selection instead of finishing the old one.
    await dayCell(page, '2027-06-16').click()
    await expect(page.getByText('Choisis le dernier jour')).toBeVisible()
    await expect(dialog(page)).toBeHidden()
  })

  test('closing the people screen keeps the calendar scroll position', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(bars(page, festivals.hellfest.id).first()).toBeVisible()
    await scroller(page).evaluate((el) => (el.scrollTop += 48))
    const before = await scrollTop(page)

    await page.getByRole('button', { name: 'Personnes' }).click()
    await expect(dialog(page)).toBeVisible()
    await dialog(page).getByRole('button', { name: 'Fermer' }).click()
    await expect(dialog(page)).toBeHidden()
    expect(Math.abs((await scrollTop(page)) - before)).toBeLessThanOrEqual(1)

    await page.getByRole('button', { name: 'Personnes' }).click()
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    expect(Math.abs((await scrollTop(page)) - before)).toBeLessThanOrEqual(1)
  })
})
