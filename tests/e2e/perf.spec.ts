import { expect, test, type BrowserContext, type Page } from '@playwright/test'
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

function record(name: string, ms: number | string) {
  test.info().annotations.push({ type: 'timing', description: `${name}: ${ms} ms` })
  console.log(`[${test.info().project.name}] ${name}: ${ms} ms`)
}

const bar = (page: Page, id: string) =>
  page.locator(`[data-testid="festival-bar"][data-festival-id="${id}"]`).first()

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

/** Opens a fresh seeded page and returns the ms from navigation to the first visible bar. */
async function loadToFirstBar(context: BrowserContext): Promise<number> {
  const fresh = await context.newPage()
  await seed(fresh, { data: bigData(), me: 'p0' })
  const ms = await timed(async () => {
    await fresh.goto('/')
    await expect(bar(fresh, 'f3')).toBeVisible()
  })
  await fresh.close()
  return ms
}

test('50 festivals and 10 people: load, scroll and open a card quickly (SC-004) @perf', async ({ context, page }) => {
  // 003 R17: one wall-clock sample is too noisy (it moves with machine load), so the value is the
  // median of 5 fresh pages (logged only; SC-011 compares it with specs/003-golden-hour-design/perf-baseline.md).
  const samples: number[] = []
  for (let i = 0; i < 5; i++) samples.push(await loadToFirstBar(context))
  samples.forEach((ms, i) => record(`load to first bar sample ${i + 1}`, ms))
  record('load to first bar (median of 5)', median(samples))

  await seed(page, { data: bigData(), me: 'p0' })
  await page.goto('/')
  await expect(bar(page, 'f3')).toBeVisible()

  // Scroll a week at a time for 3 months; each step shows its new weeks within 1 s.
  const box = (await scroller(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const steps: number[] = []
  for (let step = 0; step < 13; step++) {
    const before = await scroller(page).evaluate((el) => el.scrollTop)
    steps.push(
      await timed(async () => {
        await page.mouse.wheel(0, 96)
        await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(before)
      }),
    )
  }
  record('scroll steps', steps.join(' / '))
  const slowest = Math.max(...steps)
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

/** Resolves once the browser has painted the next frame (pending work included). */
const nextFrame = (page: Page) =>
  page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))))

const cellCenter = async (page: Page, date: string) => {
  const box = (await page.locator(`[role=cell][data-date="${date}"]`).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

type DropTimer = { dropTimer?: Promise<number> }

/**
 * Releases the mouse and returns the ms from the browser's mouseup to the painted toast
 * holding `text`. Timed in the page: FullCalendar ends a drop in a timer, so a Playwright
 * poll would add its own 100 ms steps.
 */
async function dropToToast(page: Page, text: string): Promise<number> {
  await page.evaluate((text) => {
    ;(window as DropTimer).dropTimer = new Promise<number>((resolve) => {
      let start = 0
      addEventListener('mouseup', () => (start = performance.now()), { capture: true, once: true })
      new MutationObserver((_, observer) => {
        const toasts = [...document.querySelectorAll('[data-sonner-toast]')]
        if (!toasts.some((el) => el.textContent?.includes(text))) return
        observer.disconnect()
        requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - start), 0))
      }).observe(document.body, { childList: true, subtree: true, characterData: true })
    })
  }, text)
  await page.mouse.up()
  const ms = Math.round(await page.evaluate(() => (window as DropTimer).dropTimer!))
  await expect(page.locator('[data-sonner-toast]', { hasText: text })).toBeVisible()
  return ms
}

/** Moves the held mouse to `to` in `steps` steps; returns the slowest step, frame included. */
async function slowestStep(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps: number) {
  let slowest = 0
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps
    const y = from.y + ((to.y - from.y) * i) / steps
    slowest = Math.max(slowest, await timed(async () => {
      await page.mouse.move(x, y)
      await nextFrame(page)
    }))
  }
  return slowest
}

// Given 50 festivals and 10 people on the production build (desktop)
// When a bar is dragged one week later, then another bar is stretched by one day
// Then each drag step and each drop paint within the SC-004 budget of 1 s (timings recorded)
test('50 festivals: dragging and stretching a bar stays responsive (002 Story 3) @perf', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'dragging bars is desktop only')
  await seed(page, { data: bigData(), me: 'p0' })
  await page.goto('/')
  // f5: 9–10 June 2027; f6: 14–16 June 2027.
  await expect(bar(page, 'f5')).toBeVisible()

  const barBox = (await bar(page, 'f5').boundingBox())!
  const from = { x: (await cellCenter(page, '2027-06-09')).x, y: barBox.y + barBox.height / 2 }
  const shift = (await cellCenter(page, '2027-06-16')).y - (await cellCenter(page, '2027-06-09')).y
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  const dragStep = await slowestStep(page, from, { x: from.x, y: from.y + shift }, 10)
  record('slowest drag step', dragStep)
  const drop = await dropToToast(page, '« Festival numéro 6 » déplacé du 16/06 au 17/06')
  record('drop to painted toast', drop)

  const resizeBox = (await bar(page, 'f6').boundingBox())!
  const edge = { x: resizeBox.x + resizeBox.width - 2, y: resizeBox.y + resizeBox.height / 2 }
  const dayWidth = (await cellCenter(page, '2027-06-15')).x - (await cellCenter(page, '2027-06-14')).x
  await page.mouse.move(edge.x, edge.y)
  await page.mouse.down()
  const resizeStep = await slowestStep(page, edge, { x: edge.x + dayWidth, y: edge.y }, 10)
  record('slowest resize step', resizeStep)
  const resize = await dropToToast(page, '« Festival numéro 7 » déplacé du 14/06 au 17/06')
  record('resize release to painted toast', resize)

  // Wished for: steps under 100 ms, drop under 300 ms. FullCalendar re-renders every
  // rendered week (~105) on each drag state change, so only a shorter range would get there.
  for (const ms of [dragStep, resizeStep, drop, resize]) expect(ms).toBeLessThan(1000)
})
