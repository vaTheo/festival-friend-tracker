import type { Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'

export const scroller = (page: Page) => page.locator('[data-calendar-scroller]')

export const dayCell = (page: Page, date: string) =>
  scroller(page).locator(`[role=cell][data-date="${date}"]`)

export const bars = (page: Page, festivalId: string) =>
  page.locator(`[data-testid="festival-bar"][data-festival-id="${festivalId}"]`)

/** The stored document, as the app last saved it. */
export async function storedData(page: Page): Promise<AppData> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('fft:data') ?? 'null'))
}

/** Scrolls the calendar so the week of `monday` is the top row. */
export async function scrollToWeek(page: Page, monday: string) {
  await scroller(page).evaluate((el, date) => {
    const cell = el.querySelector(`[role=cell][data-date="${date}"]`)!
    const header = el.querySelector('[role=columnheader]')!
    el.scrollTop += cell.getBoundingClientRect().top - header.getBoundingClientRect().bottom
  }, monday)
}

/**
 * Dates whose cell has a bar segment of the festival covering its centre,
 * i.e. the days the bar visibly spans.
 */
export async function barDays(page: Page, festivalId: string): Promise<string[]> {
  return scroller(page).evaluate((el, id) => {
    const segments = [
      ...document.querySelectorAll(`[data-testid="festival-bar"][data-festival-id="${id}"]`),
    ].map((s) => s.getBoundingClientRect())
    return [...el.querySelectorAll<HTMLElement>('[role=cell][data-date]')]
      .filter((cell) => {
        const r = cell.getBoundingClientRect()
        const cx = (r.left + r.right) / 2
        return segments.some(
          (s) => s.top >= r.top - 1 && s.bottom <= r.bottom + 1 && s.left <= cx && s.right >= cx,
        )
      })
      .map((cell) => cell.dataset.date!)
  }, festivalId)
}
