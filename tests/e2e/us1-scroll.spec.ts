import { expect, test, type Locator, type Page } from '@playwright/test'
import { emptyData, seed } from './fixtures'
import { calendarReady, scroller } from './helpers'

const label = (page: Page) => page.getByTestId('calendar-month-label')

/** Dates of the day cells fully inside the scroller's visible area, in DOM order. */
async function visibleDates(box: Locator): Promise<string[]> {
  return box.evaluate((el) => {
    const header = el.querySelector('[role=columnheader]')
    const top = Math.max(el.getBoundingClientRect().top, header?.getBoundingClientRect().bottom ?? 0)
    const bottom = el.getBoundingClientRect().bottom
    return [...el.querySelectorAll<HTMLElement>('[data-date]')]
      .filter((cell) => {
        const r = cell.getBoundingClientRect()
        return r.top >= top - 1 && r.bottom <= bottom + 1
      })
      .map((cell) => cell.dataset.date!)
  })
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
}

/** Visible days form one unbroken run of whole weeks (no gaps, no page flip). */
function expectContinuousWeeks(dates: string[]) {
  expect(dates.length % 7).toBe(0)
  expect(daysBetween(dates[0], dates[dates.length - 1])).toBe(dates.length - 1)
}

async function wheelDown(page: Page, rows: number) {
  const box = (await scroller(page).boundingBox())!
  // Rows follow the window height (feature 002, Story 1): wheel by one actual row.
  const row = await scroller(page).evaluate((el) => {
    const mondays = el.querySelectorAll<HTMLElement>('[role=cell][data-date]')
    return mondays[7].getBoundingClientRect().top - mondays[0].getBoundingClientRect().top
  })
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let i = 0; i < rows; i++) await page.mouse.wheel(0, row)
}

test.describe('Story 1: rolling scroll calendar', () => {
  test('opens on the week of today, highlighted, with about 4 weeks visible (3 on phone)', { tag: '@phone' }, async ({ page }, testInfo) => {
    await seed(page, { data: emptyData, me: null })
    await page.goto('/')
    const calendar = page.getByTestId('calendar')
    await calendar.waitFor()
    await expect(calendar).toBeVisible()

    const today = calendar.locator('[data-date="2027-06-01"]')
    await expect(today).toBeInViewport({ ratio: 1 })
    await expect(today).toHaveAttribute('aria-current', 'date')
    await expect(label(page)).toHaveText('juin 2027')

    const dates = await visibleDates(scroller(page))
    expect(dates[0]).toBe('2027-05-31')
    // FR-031: 4 rows on desktop, 3 on phone, plus at most one partly visible row.
    const target = testInfo.project.name === 'phone' ? 3 : 4
    expect(dates.length / 7).toBeGreaterThanOrEqual(target)
    expect(dates.length / 7).toBeLessThanOrEqual(target + 1)
    expectContinuousWeeks(dates)

    // First day of a month is labelled with the month name.
    await expect(calendar.locator('[data-date="2027-07-01"]')).toContainText('1 juillet')
  })

  test('scrolling 3 months down shows later weeks, updates the label, and "Aujourd\'hui" returns', async ({
    page,
  }) => {
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(label(page)).toHaveText('juin 2027')

    await wheelDown(page, 13)
    await expect(label(page)).toHaveText(/^(août|septembre) 2027$/)
    await expect(page.locator('[data-date="2027-06-01"]')).not.toBeInViewport()
    const later = await visibleDates(scroller(page))
    expect(later[0] > '2027-08-15').toBe(true)
    expectContinuousWeeks(later)

    await page.getByRole('button', { name: "Aujourd'hui" }).click()
    await expect(page.locator('[data-date="2027-06-01"]')).toBeInViewport({ ratio: 1 })
    await expect(label(page)).toHaveText('juin 2027')
  })

  test('the range widens near both ends without jumping', async ({ page }) => {
    await seed(page, { data: emptyData, me: null })
    await page.goto('/')
    await label(page).waitFor()
    await expect(label(page)).toHaveText('juin 2027')
    const firstBefore = await page.locator('[data-date]').first().getAttribute('data-date')

    // Jump to the very top: earlier weeks get added and the view stays on the same days.
    await scroller(page).evaluate((el) => el.scrollTo({ top: 0 }))
    await expect
      .poll(() => page.locator('[data-date]').first().getAttribute('data-date'))
      .not.toBe(firstBefore)
    // The anchored row is put back over one frame; wait for it to settle.
    await expect.poll(async () => (await visibleDates(scroller(page)))[0]).toBe(firstBefore)

    // Same at the bottom.
    const lastBefore = await page.locator('[data-date]').last().getAttribute('data-date')
    await scroller(page).evaluate((el) => el.scrollTo({ top: el.scrollHeight }))
    await expect
      .poll(() => page.locator('[data-date]').last().getAttribute('data-date'))
      .not.toBe(lastBefore)
    await expect.poll(() => visibleDates(scroller(page))).toContain(lastBefore)
  })
})
