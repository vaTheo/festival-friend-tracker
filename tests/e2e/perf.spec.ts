import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { bigData, seed } from './fixtures'
import { hoverStage, sceneStages, scenesReady, scroller } from './helpers'

// T048 / SC-004: with 50 festivals and 10 people, scrolling and opening a card
// respond in under 1 second. Timings are attached to the report. Run with
// `npm run perf` (production build, one worker); `npm run e2e` leaves it out
// because timings on a busy dev server say little.

// 003 R17: scenes animated (motion allowed) is the worst case the budgets must hold under. No trace:
// it snapshots the DOM at every action, which added ~150 ms per load and grows with the node count (T061).
// 016: no offline worker, so its first-visit downloads never weigh on the budgets measured since 003.
test.use({ reducedMotion: 'no-preference', trace: 'off', serviceWorkers: 'block' })

// SC-011: "Before" medians of 5 at 24b4d16 (T003 code), re-measured by T061 with the frame-stamped
// load below under the same machine load; see specs/003-golden-hour-design/perf-baseline.md.
// The median after 003 may be at most 10 % slower.
const BASELINE_MEDIAN: Record<string, number> = { desktop: 631, phone: 658 }
const SC011_FACTOR = 1.1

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

/**
 * The hovered stage runs, or the governor already stepped to still mode (level 2: nothing animates,
 * hover or not; SwiftShader may get there within seconds). Either way the gesture is
 * measured on the engine's real render state, not on its lazy boot (T061, T090).
 */
async function hoveredSceneSettled(page: Page) {
  const overlay = page.getByTestId('scene-overlay')
  const canvas = page.getByTestId('scene-canvas')
  await expect
    .poll(async () => (await overlay.getAttribute('data-scene-state')) === 'running' || (await canvas.getAttribute('data-scene-detail')) === '2')
    .toBe(true)
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

/** Page side of `loadToFirstBar`: reports the first animation frame where bar `id` is visible. */
function watchFirstBar(id: string) {
  const win = window as Window & { __fftFirstBar?: () => void }
  const check = () => {
    const el = document.querySelector(`[data-testid="festival-bar"][data-festival-id="${id}"]`)
    if (el?.checkVisibility({ visibilityProperty: true })) win.__fftFirstBar?.()
    else requestAnimationFrame(check)
  }
  requestAnimationFrame(check)
}

/**
 * Opens a fresh seeded page and returns the ms from navigation to the first visible bar. Stamped by
 * the page on the frame it shows up (node-side clock, `page.clock` fakes the page's): `expect`'s
 * 100 / 250 / 500 ms re-polls would round a 50 ms change up to a whole step (T061).
 */
async function loadToFirstBar(context: BrowserContext): Promise<number> {
  const fresh = await context.newPage()
  await seed(fresh, { webgl: true, data: bigData(), me: 'p0' })
  let shownAt = 0
  await fresh.exposeFunction('__fftFirstBar', () => {
    shownAt ||= Date.now()
  })
  await fresh.addInitScript(watchFirstBar, 'f3')
  const start = Date.now()
  await fresh.goto('/')
  await expect(bar(fresh, 'f3')).toBeVisible()
  await expect.poll(() => shownAt).toBeGreaterThan(0)
  await fresh.close()
  return shownAt - start
}

test('50 festivals and 10 people: load, scroll and open a card quickly (SC-004) @perf', async ({ context, page }) => {
  // 003 R17: one wall-clock sample is too noisy (it moves with machine load), so the value is the
  // median of 5 fresh pages, compared with the T003 baseline (SC-011).
  const samples: number[] = []
  for (let i = 0; i < 5; i++) samples.push(await loadToFirstBar(context))
  samples.forEach((ms, i) => record(`load to first bar sample ${i + 1}`, ms))
  const loadMedian = median(samples)
  record('load to first bar (median of 5)', loadMedian)
  const baseline = BASELINE_MEDIAN[test.info().project.name]
  expect(baseline, 'no SC-011 baseline for this project').toBeDefined()
  expect(loadMedian).toBeLessThanOrEqual(baseline * SC011_FACTOR)

  await seed(page, { webgl: true, data: bigData(), me: 'p0' })
  await page.goto('/')
  await expect(bar(page, 'f3')).toBeVisible()
  // Scroll only once a scene animates under the pointer (desktop: stages with friends animate, the
  // hovered one at 30, 006 R8), so the budget covers the render loop too; the wheel keeps the pointer on the calendar and
  // the stage under it animates at every step. A phone has no hover (T129): its stages with friends
  // animate on the ambient beat while it scrolls, the narrow ones keeping the decor only.
  await scenesReady(page)
  if (test.info().project.name === 'desktop') {
    const [first] = await sceneStages(page)
    await hoverStage(page, first.festivalId, first.segment)
    await hoveredSceneSettled(page)
  } else {
    await expect(page.getByTestId('scene-overlay')).toHaveAttribute('data-scene-state', 'running')
    // The wheel scrolls what is under the pointer: put it on the calendar (desktop already is).
    const box = (await scroller(page).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  }

  // Scroll a week at a time for 3 months; each step shows its new weeks within 1 s.
  const steps: number[] = []
  // One wheel notch per week row: rows are taller since 006 T128 (3 a page on phone), a fixed 96 px fell short of 3 months.
  const week = await scroller(page).evaluate((el) => el.querySelector('[role=cell][data-date]')!.getBoundingClientRect().height)
  for (let step = 0; step < 13; step++) {
    const before = await scroller(page).evaluate((el) => el.scrollTop)
    steps.push(
      await timed(async () => {
        await page.mouse.wheel(0, week)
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

  // The card stage's engine starts after the open animation (FR-032); a tap during that one-off warm-up
  // waits for it (~0.7 s on SwiftShader, T129), so it is timed on its own and the toggle after it.
  record('card stage ready', await timed(() => expect(page.getByTestId('card-stage')).toHaveAttribute('data-scenes-ready', 'true')))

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
  await seed(page, { webgl: true, data: bigData(), me: 'p0' })
  await page.goto('/')
  // f5: 9–10 June 2027; f6: 14–16 June 2027.
  await expect(bar(page, 'f5')).toBeVisible()
  // As the scroll loop: measure the gesture on running scenes, not on the engine's lazy boot (first
  // builds and shader compiles), which otherwise lands mid-drag and made one step ~1.2 s (T061). The
  // pointer rests on f5's bar, inside its stage: that stage runs at 30 while hovered (006 R8).
  await expect(page.getByTestId('scene-overlay')).toHaveAttribute('data-scenes-ready', 'true')

  const barBox = (await bar(page, 'f5').boundingBox())!
  const from = { x: (await cellCenter(page, '2027-06-09')).x, y: barBox.y + barBox.height / 2 }
  const shift = (await cellCenter(page, '2027-06-16')).y - (await cellCenter(page, '2027-06-09')).y
  await page.mouse.move(from.x, from.y)
  await hoveredSceneSettled(page)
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

/** Offset (px) of the week row of `monday` from the bottom of the weekday header: 0 when it is the top row. */
const topRowOffset = (page: Page, monday: string) =>
  scroller(page).evaluate((el, date) => {
    const cell = el.querySelector(`[role=cell][data-date="${date}"]`)
    const header = el.querySelector('[role=columnheader]')
    return cell && header ? Math.round(cell.getBoundingClientRect().top - header.getBoundingClientRect().bottom) : null
  }, monday)

// 006 T136 bugfix: where rows hit their height cap, the first row-fit's deferred restore ran after the
// scroll to today and put the first rendered week back on top, which then widened the range: the
// production build opened six months early (StrictMode hid it on the dev server, so this runs @perf).
for (const viewport of [
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
]) {
  test(`production build opens on today's week at ${viewport.width}×${viewport.height} @perf`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop sizes; the phone opens on today in the SC-004 test')
    await page.setViewportSize(viewport)
    await seed(page, { webgl: true, data: bigData(), me: 'p0' })
    await page.goto('/')
    await scenesReady(page)
    // The pending row-fit frame and the widen it triggered are long done once the scenes are ready.
    await expect(page.getByTestId('calendar-month-label')).toHaveText('juin 2027')
    // SEED_NOW is Tuesday 1 June 2027: its week starts on Monday 31 May.
    await expect.poll(() => topRowOffset(page, '2027-05-31')).toBe(0)
  })
}
