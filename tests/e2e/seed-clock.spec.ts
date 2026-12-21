import { expect, test, type Page } from '@playwright/test'
import { installClock, pauseClock, seed } from './fixtures'

// Feature 017: `seed(page, { clock: 'install' })` pauses the page clock at exactly `now`, however
// loaded the machine is (bugfix: under load it failed with « Cannot fast-forward to the past »).

const pageNow = (page: Page) => page.evaluate(() => Date.now())

test.describe('seed() installs a clock paused at now', () => {
  // Given the page clock installed by seed's first step, then left running until it moved on
  // When seed's second step pauses it at `now` (a loaded machine puts real time between the two)
  // Then the pause succeeds and the page reads exactly `now`
  test('regression: real time between install and pause does not break the pause', async ({ page }) => {
    const now = new Date(2027, 5, 1, 12, 0, 0)
    const start = await installClock(page, now)
    await expect.poll(() => pageNow(page)).toBeGreaterThan(start.getTime())
    await pauseClock(page, now)
    expect(await pageNow(page)).toBe(now.getTime())
  })

  // @phone: the phone project opens its context with `isMobile` and touch, a different page setup the
  // clock install and replay must also survive.
  // Given a `now` years in the past, on desktop and phone
  // When the app opens on the installed clock, then reloads
  // Then the page reads exactly `now` each time: the seconds a reload takes do not move the clock
  test('a past now stays exact and paused across load and reload', { tag: '@phone' }, async ({ page }) => {
    const now = new Date(2001, 0, 15, 9, 30, 0)
    await seed(page, { clock: 'install', now })
    await page.goto('/')
    // No bar in 2001: the first mount is awaited on the label itself, at the test budget.
    await page.getByTestId('calendar-month-label').waitFor()
    await expect(page.getByTestId('calendar-month-label')).toBeVisible()
    expect(await pageNow(page)).toBe(now.getTime())
    await page.reload()
    await page.getByTestId('calendar-month-label').waitFor()
    await expect(page.getByTestId('calendar-month-label')).toBeVisible()
    expect(await pageNow(page)).toBe(now.getTime())
  })
})
