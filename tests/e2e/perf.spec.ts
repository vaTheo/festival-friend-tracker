import { expect, test, type Page } from '@playwright/test'
import type { AppData, Festival, Person } from '../../src/domain/types'
import { seed } from './fixtures'
import { scroller } from './helpers'

// T048 / SC-004: with 50 festivals and 10 people, scrolling and opening a card
// respond in under 1 second. Timings are attached to the report. Run with
// `npm run perf` (production build, one worker); `npm run e2e` leaves it out
// because timings on a busy dev server say little.

const colors = ['#DC2626', '#EA580C', '#CA8A04', '#65A30D', '#16A34A', '#0D9488', '#0891B2', '#2563EB', '#7C3AED', '#DB2777']

function bigData(): AppData {
  const people: Person[] = colors.map((color, i) => ({ id: `p${i}`, name: `Personne ${i + 1}`, color }))
  const festivals: Festival[] = []
  const attendance: AppData['attendance'] = []
  for (let i = 0; i < 50; i++) {
    // One festival starting every 5 days from mid-May 2027, 1 to 4 days long.
    const start = new Date(Date.UTC(2027, 4, 15 + i * 5))
    const end = new Date(start.getTime() + (i % 4) * 86_400_000)
    const iso = (d: Date) => d.toISOString().slice(0, 10)
    festivals.push({
      id: `f${i}`,
      name: `Festival numéro ${i + 1}`,
      startDate: iso(start),
      endDate: iso(end),
      startTime: null,
      endTime: null,
      camping: i % 2 === 0,
      musicStyle: 'Rock',
      volunteering: false,
      eventUrl: null,
      ticketUrl: null,
      notes: '',
      createdAt: '2027-05-01T10:00:00.000Z',
      updatedAt: '2027-05-01T10:00:00.000Z',
    })
    for (let p = 0; p < (i % 10) + 1; p++) attendance.push({ festivalId: `f${i}`, personId: `p${p}` })
  }
  return { version: 1, people, festivals, attendance }
}

async function timed(fn: () => Promise<unknown>): Promise<number> {
  const start = Date.now()
  await fn()
  return Date.now() - start
}

function record(name: string, ms: number) {
  test.info().annotations.push({ type: 'timing', description: `${name}: ${ms} ms` })
  console.log(`[${test.info().project.name}] ${name}: ${ms} ms`)
}

const bar = (page: Page, id: string) =>
  page.locator(`[data-testid="festival-bar"][data-festival-id="${id}"]`).first()

test('50 festivals and 10 people: load, scroll and open a card quickly (SC-004) @perf', async ({ page }) => {
  await seed(page, { data: bigData(), me: 'p0' })
  record(
    'load to first bar',
    await timed(async () => {
      await page.goto('/')
      await expect(bar(page, 'f3')).toBeVisible()
    }),
  )

  // Scroll a week at a time for 3 months; each step shows its new weeks within 1 s.
  const box = (await scroller(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  let slowest = 0
  for (let step = 0; step < 13; step++) {
    const before = await scroller(page).evaluate((el) => el.scrollTop)
    slowest = Math.max(
      slowest,
      await timed(async () => {
        await page.mouse.wheel(0, 96)
        await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(before)
      }),
    )
  }
  record('slowest scroll step', slowest)
  expect(slowest).toBeLessThan(1000)
  await expect(page.getByTestId('calendar-month-label')).toHaveText(/^(août|septembre) 2027$/)

  // Open a card with 10 attendees.
  const id = 'f19'
  await bar(page, id).scrollIntoViewIfNeeded()
  const open = await timed(async () => {
    await bar(page, id).click()
    await expect(page.getByRole('dialog').getByText('Personne 10')).toBeVisible()
  })
  record('open card', open)
  expect(open).toBeLessThan(1000)

  // "Je viens" toggles and the panel updates quickly too.
  const toggle = await timed(async () => {
    await page.getByRole('dialog').getByRole('button', { name: 'Je ne viens plus' }).click()
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Je viens' })).toBeVisible()
  })
  record('toggle attendance', toggle)
  expect(toggle).toBeLessThan(1000)
})
