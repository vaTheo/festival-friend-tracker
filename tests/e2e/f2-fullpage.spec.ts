import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { emptyData, festivals, seed } from './fixtures'
import { bars, calendarReady, scroller, scrollToWeek } from './helpers'

// Feature 002, Story 1: the calendar fills the whole page (FR-001 to FR-003, SC-001).

interface Grid {
  /** Bottom of the visible grid (the scroller) minus the window height, in px. */
  gap: number
  rowHeight: number
  /** Week rows that fit under the weekday header. */
  weeks: number
  /** Monday of the top visible week row and its distance to the weekday header. */
  topWeek: string
  topOffset: number
}

async function grid(page: Page): Promise<Grid> {
  return scroller(page).evaluate((el) => {
    const box = el.getBoundingClientRect()
    const headerBottom = el.querySelector('[role=columnheader]')!.getBoundingClientRect().bottom
    const cells = [...el.querySelectorAll<HTMLElement>('[role=cell][data-date]')]
    const mondays = cells.filter((_, i) => i % 7 === 0)
    const index = mondays.findIndex((c) => c.getBoundingClientRect().bottom > headerBottom + 1)
    const top = mondays[index]
    // Monday to Monday, so the row border counts.
    const rowHeight = mondays[index + 1].getBoundingClientRect().top - top.getBoundingClientRect().top
    return {
      gap: box.bottom - window.innerHeight,
      rowHeight,
      weeks: (box.bottom - headerBottom) / rowHeight,
      topWeek: top.dataset.date!,
      topOffset: top.getBoundingClientRect().top - headerBottom,
    }
  })
}

/** The app opened on the week of today, web fonts applied and rows refitted. */
async function settledOnToday(page: Page, testInfo: TestInfo) {
  // First mount of the lazy calendar (data may be empty): the test budget, not the 5 s `expect`.
  await page.getByTestId('calendar').locator('[data-date="2027-06-01"]').waitFor()
  await expect(page.getByTestId('calendar').locator('[data-date="2027-06-01"]')).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await expect.poll(async () => (await grid(page)).weeks).toBeCloseTo(targetWeeks(testInfo), 0)
  expect((await grid(page)).topWeek).toBe('2027-05-31')
}

const minRow = (testInfo: TestInfo) => (testInfo.project.name === 'phone' ? 64 : 72)
// FR-031: 4 week rows on desktop, 3 on phone.
// Rows have no upper cap (bigger scenes on tall windows); only the lower limit changes the count.
const targetWeeks = (testInfo: TestInfo) => (testInfo.project.name === 'phone' ? 3 : 4)

async function expectFullPage(page: Page, testInfo: TestInfo) {
  const g = await grid(page)
  expect(Math.abs(g.gap)).toBeLessThanOrEqual(1)
  expect(g.rowHeight).toBeGreaterThanOrEqual(minRow(testInfo) - 1)
  // Above the lower limit, 4 weeks (3 on phone) fill the space; at the limit, the count follows.
  if (g.rowHeight > minRow(testInfo)) {
    expect(g.weeks).toBeCloseTo(targetWeeks(testInfo), 1)
  }
  await expect(page.getByRole('heading', { name: 'Festivals entre copaines' })).toBeInViewport()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
}

test.describe('Feature 002, Story 1: the calendar fills the page', () => {
  for (const [name, data] of [
    ['empty', emptyData],
    ['seeded', undefined],
  ] as const) {
    test(`the grid reaches the bottom of the window, ${name}`, { tag: '@phone' }, async ({ page }, testInfo) => {
      // Given the app at the project size (1280×800 or 375×812)
      // When it opens
      // Then the grid touches the bottom of the window, rows within the limits, no horizontal scroll
      await seed(page, { data, me: data ? null : undefined })
      await page.goto('/')
      await page.getByTestId('calendar').locator('[data-date="2027-06-01"]').waitFor()
      await expect(page.getByTestId('calendar').locator('[data-date="2027-06-01"]')).toBeVisible()
      await expectFullPage(page, testInfo)
    })
  }

  test('a taller weekday header (web font swap) refits the rows', { tag: '@phone' }, async ({ page }, testInfo) => {
    // Given the calendar laid out, then the weekday header grows without the window changing (003 T019:
    // Bricolage Grotesque loads after the first layout and its line box is taller than the fallback's)
    // When the header is 20 px taller
    // Then 4 weeks (3 on phone) fill the space under the new header again and the week of today stays aligned on top
    await seed(page)
    await page.goto('/')
    await settledOnToday(page, testInfo)
    const before = await grid(page)
    await page.addStyleTag({ content: '[role=columnheader] { padding-block: 10px !important }' })
    await expect.poll(async () => (await grid(page)).weeks).toBeCloseTo(targetWeeks(testInfo), 0)
    await expectFullPage(page, testInfo)
    const g = await grid(page)
    expect(g.topWeek).toBe(before.topWeek)
    expect(Math.abs(g.topOffset - before.topOffset)).toBeLessThanOrEqual(1)
  })

  test('a header that grows then shrinks back refits the rows both times', { tag: '@phone' }, async ({ page }, testInfo) => {
    // Given the weekday header grew a lot (worst case of a font swap, phone and desktop)
    // When the extra height is removed again
    // Then the rows refit after each change, with no gap under the grid
    await seed(page, { data: emptyData, me: null })
    await page.goto('/')
    await settledOnToday(page, testInfo)
    const before = await grid(page)
    const style = await page.addStyleTag({ content: '[role=columnheader] { padding-block: 24px !important }' })
    await expect.poll(async () => (await grid(page)).weeks).toBeCloseTo(targetWeeks(testInfo), 0)
    await style.evaluate((el) => (el as Element).remove())
    await expect.poll(async () => (await grid(page)).weeks).toBeCloseTo(targetWeeks(testInfo), 0)
    await expectFullPage(page, testInfo)
    await expect(page.getByTestId('calendar-month-label')).toHaveText('juin 2027')
    const g = await grid(page)
    expect(g.topWeek).toBe(before.topWeek)
    expect(Math.abs(g.topOffset - before.topOffset)).toBeLessThanOrEqual(1)
  })

  test('resizing keeps the top week and fills the new height', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'a phone window is not resized')
    // Given the calendar scrolled to the week of 21 June
    // When the window gets shorter, then much taller
    // Then the same week stays at the top and the grid fills each new height
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(page.getByTestId('calendar').locator('[data-date="2027-06-01"]')).toBeVisible()
    await scrollToWeek(page, '2027-06-21')
    expect((await grid(page)).topWeek).toBe('2027-06-21')

    for (const size of [{ width: 1280, height: 600 }, { width: 1920, height: 1080 }]) {
      const before = (await grid(page)).rowHeight
      await page.setViewportSize(size)
      await expect.poll(async () => (await grid(page)).rowHeight).not.toBe(before)
      const g = await grid(page)
      expect(g.topWeek).toBe('2027-06-21')
      expect(Math.abs(g.topOffset)).toBeLessThanOrEqual(1)
      await expectFullPage(page, testInfo)
    }
  })

  test('an error banner shown while a panel is open keeps the top week once it closes', async ({ page }) => {
    // Given the calendar on the week of 14 June and a browser storage that became full
    // When "Je ne viens plus" fails on the Hellfest card (the banner shrinks the calendar) and the card closes
    // Then the week of 14 June is still the top row
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(page.getByTestId('calendar').locator('[data-date="2027-06-01"]')).toBeVisible()
    await scrollToWeek(page, '2027-06-14')
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
    })
    await bars(page, festivals.hellfest.id).first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Je ne viens plus' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect.poll(async () => (await grid(page)).topWeek).toBe('2027-06-14')
    expect(Math.abs((await grid(page)).topOffset)).toBeLessThanOrEqual(1)
  })

  test('a resize while a panel is open keeps the top week once it closes', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'a phone window is not resized')
    // Given the calendar on the week of 14 June with the Hellfest card open
    // When the window gets shorter and the card closes
    // Then the week of 14 June is still the top row
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(page.getByTestId('calendar').locator('[data-date="2027-06-01"]')).toBeVisible()
    await scrollToWeek(page, '2027-06-14')
    await bars(page, festivals.hellfest.id).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 600 })
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect.poll(async () => (await grid(page)).topWeek).toBe('2027-06-14')
    expect(Math.abs((await grid(page)).topOffset)).toBeLessThanOrEqual(1)
  })
})

test.describe('Feature 002, Story 1 at 1920×1080', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })

  test('a tall window shows 4 taller rows, with no empty band', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'desktop size')
    // Given a 1920×1080 window
    // When the app opens
    // Then 4 rows fill the space (about 230 px each, not 6 rows capped at 160 px) and the grid touches the bottom
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    await expect(page.getByTestId('calendar').locator('[data-date="2027-06-01"]')).toBeVisible()
    const g = await grid(page)
    expect(g.rowHeight).toBeGreaterThan(200)
    expect(g.weeks).toBeCloseTo(4, 1)
    await expectFullPage(page, testInfo)
  })
})
