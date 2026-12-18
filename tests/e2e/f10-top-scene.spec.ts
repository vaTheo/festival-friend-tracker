import { isDeepStrictEqual } from 'node:util'
import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festival, people, seed, stamp } from './fixtures'
import {
  dialog, driveUntil, hoverStage, overlay, rafCallsOver500ms, sceneHeads, sceneStages, sceneState,
  scrollAndAwait, scroller, setTabHidden, type SceneStageMarker,
} from './helpers'

// 010 T195 (US1, FR-001 to FR-005, FR-007 to FR-009): on a touch screen the topmost fully visible
// stage runs at the smooth rate, chosen 300 ms after the last scroll, resize or card change. The
// expected stage comes from an oracle over the marker boxes, the weekday header bottom and the
// scroller bottom (border box), never from the app's own picker. T198 adds the priorities (reduced
// motion, hidden tab, slow frames, empty stage on top) and the desktop mouse-only checks.

const fest = (id: string, startDate: string, endDate: string) => ({
  ...festival({ id, name: `Fête ${id}`, startDate, endDate }),
  scene: 'dance-circle' as const,
})
const comes = (festivalId: string, personId: string) => ({ festivalId, personId, updatedAt: stamp })

/** Three festivals with friends on three week rows (215 px each on the phone), then an empty one three rows further. */
const topData: AppData = {
  version: 3,
  people: [people.theo, people.lea, people.sam],
  festivals: [fest('a', '2027-06-01', '2027-06-05'), fest('b', '2027-06-07', '2027-06-11'), fest('c', '2027-06-14', '2027-06-18'), fest('e', '2027-07-12', '2027-07-16')],
  attendance: [comes('a', people.lea.id), comes('b', people.lea.id), comes('b', people.sam.id), comes('c', people.theo.id)],
}

const ROW = 215
const key = (s: SceneStageMarker) => `${s.festivalId}:${s.segment}`

/** Opens the calendar and returns its first scrollTop: the page opens on today's week, not on 0. */
async function openCalendar(page: Page): Promise<number> {
  await seed(page, { clock: 'install', webgl: true, data: topData })
  await page.goto('/')
  await driveUntil(page, async () => (await sceneStages(page)).filter((s) => s.active).length, 3)
  return scroller(page).evaluate((el) => el.scrollTop)
}

/** Keys of the markers carrying `data-boosted` or `data-smooth`. */
async function marked(page: Page, mark: 'boosted' | 'smooth'): Promise<string[]> {
  return (await sceneStages(page)).filter((s) => s[mark]).map(key)
}

/**
 * The key the topmost-whole rule gives: stage boxes inside the band from the weekday header bottom
 * to the scroller bottom (1 px slack) and clear of an open dialog, topmost then leftmost.
 */
async function oracle(page: Page): Promise<string[]> {
  const stages = await sceneStages(page)
  const bandTop = await page.locator('[role=columnheader]').first().evaluate((el) => el.getBoundingClientRect().bottom)
  const bandBottom = await scroller(page).evaluate((el) => el.getBoundingClientRect().bottom)
  // boundingBox() waits for the element: ask only when a dialog is there.
  const sheet = (await dialog(page).count()) ? await dialog(page).first().boundingBox() : null
  const whole = stages.filter((s) => {
    const { x, y, width, height } = s.box
    if (y < bandTop - 1 || y + height > bandBottom + 1) return false
    if (!sheet) return true
    const across = Math.min(x + width, sheet.x + sheet.width) - Math.max(x, sheet.x)
    const down = Math.min(y + height, sheet.y + sheet.height) - Math.max(y, sheet.y)
    return !(across > 1 && down > 1)
  })
  whole.sort((p, q) => p.box.y - q.box.y || p.box.x - q.box.x)
  return whole.length ? [key(whole[0])] : []
}

/** Scrolls to `top` and lets 400 ms of page time pass after the scroll event: past the 300 ms settle. */
async function scrollAndSettle(page: Page, top: number) {
  // Already there: no scroll event will come, and nothing to settle from.
  if (Math.round(await scroller(page).evaluate((el) => el.scrollTop)) !== Math.round(top)) await scrollAndAwait(page, top)
  await page.clock.runFor(400)
}

type Boost = { key: string; at: number }
// The watchers keep their log on the page's window, read back by a later `evaluate` (optional: a cast from `window` needs it).
type BoostWindow = Window & { __boostAt?: Boost[]; __boostObserver?: MutationObserver }
type MarksWindow = Window & { __marks?: string[]; __marksObserver?: MutationObserver }

/** Records the page time at which each stage gains `data-boosted`; returns the reader. */
async function watchBoostTimes(page: Page): Promise<() => Promise<{ key: string; at: number }[]>> {
  await page.evaluate(() => {
    const w = window as BoostWindow
    // The page is shared (017): a second watcher would log each boost twice.
    w.__boostObserver?.disconnect()
    const log: Boost[] = (w.__boostAt = [])
    w.__boostObserver = new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement
        if (el.dataset.boosted === 'true') log.push({ key: `${el.dataset.festivalId}:${el.dataset.segment}`, at: performance.now() })
      }
    })
    w.__boostObserver.observe(document.querySelector('[data-testid="scene-overlay"]')!, { subtree: true, attributes: true, attributeFilter: ['data-boosted'] })
  })
  return () => page.evaluate(() => (window as BoostWindow).__boostAt!)
}

/**
 * The boost lands 300 ms after the scroll event the app received, plus at most one 16 ms animation
 * frame for the measure pass that arms the timer (useStages).
 */
async function expectBoostAfter(page: Page, boostTimes: () => Promise<{ key: string; at: number }[]>, key: string, scrolledAt: number) {
  await page.clock.runFor(296)
  expect(await marked(page, 'boosted'), 'nothing moves before 300 ms').not.toContain(key)
  await driveUntil(page, () => marked(page, 'boosted'), [key], 7)
  const landed = (await boostTimes()).filter((b) => b.key === key)
  expect(landed, `one boost of ${key}`).toHaveLength(1)
  const wait = landed[0].at - scrolledAt
  expect(wait).toBeGreaterThanOrEqual(300)
  expect(wait).toBeLessThanOrEqual(316)
}

/** Logs every `data-boosted` and `data-smooth` change as `festivalId:attribute`; returns the reader. */
async function watchMarks(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const w = window as MarksWindow
    // The page is shared (017): a second watcher would log each change twice.
    w.__marksObserver?.disconnect()
    const log: string[] = (w.__marks = [])
    w.__marksObserver = new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement
        log.push(`${el.dataset.festivalId}:${r.attributeName}`)
      }
    })
    w.__marksObserver.observe(document.querySelector('[data-testid="scene-overlay"]')!, { subtree: true, attributes: true, attributeFilter: ['data-boosted', 'data-smooth'] })
  })
  return () => page.evaluate(() => (window as MarksWindow).__marks!)
}

/** Waits until two reads 100 ms of page time apart give the same marker boxes: the scroll has reached the markers. */
async function settleMarkers(page: Page) {
  const boxes = async () => (await sceneStages(page)).map((s) => `${key(s)}@${s.box.x},${s.box.y}`)
  let last = await boxes()
  await driveUntil(page, async () => {
    const now = await boxes()
    const same = isDeepStrictEqual(now, last)
    last = now
    return same
  }, true)
}

async function expectOracle(page: Page) {
  await driveUntil(page, () => marked(page, 'boosted'), await oracle(page), 5)
}

// One page for the whole chain (017, the perf-scenes pattern): `openCalendar` once in `beforeAll`, each
// test starting from its own scroll; the hidden-tab and slow-frames tests (which wrap `performance.now`
// for good) run last. Reduced motion stays its own page below.
test.describe('topmost whole stage runs smooth (phone)', { tag: '@phone' }, () => {
  test.describe.configure({ mode: 'serial' })
  test.use({ reducedMotion: 'no-preference' })
  const shared: { page?: Page; base: number } = { base: 0 }
  test.beforeAll(async ({ browser }, testInfo) => {
    if (testInfo.project.name !== 'phone') return
    // Not the `page` fixture, which lives for one test; `browser.newPage` takes the project's use options.
    shared.page = await browser.newPage()
    shared.base = await openCalendar(shared.page)
  })
  test.afterAll(async () => {
    await shared.page?.context().close()
  })
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'phone', 'touch boost'))
  /** The shared page scrolled back to where it opened and settled, as a fresh load had it. */
  async function atLoad(): Promise<Page> {
    await scrollAndSettle(shared.page!, shared.base)
    return shared.page!
  }

  // Given a phone with a coarse pointer and three whole stages in view
  // When the calendar has loaded
  // Then the touch mode is on, only the topmost stage is boosted and it runs smooth
  test('at load: the topmost whole stage is boosted and smooth', async () => {
    const page = shared.page!
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    expect(await oracle(page)).toEqual(['a:0'])
    await driveUntil(page, () => marked(page, 'boosted'), ['a:0'], 5)
    await driveUntil(page, () => marked(page, 'smooth'), ['a:0'], 5)
  })

  // Given five scroll offsets, from the top to the third row
  // When the calendar settles after each
  // Then the boosted stage is the oracle's
  test('scroll positions: the boosted stage follows the oracle', async () => {
    const { page, base } = { page: shared.page!, base: shared.base }
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    const seen = new Set<string>()
    for (const top of [0, 100, 215, 330, 450]) {
      await scrollAndSettle(page, base + top)
      const want = await oracle(page)
      want.forEach((k) => seen.add(k))
      await driveUntil(page, () => marked(page, 'boosted'), want, 5)
    }
    expect(seen.size, 'the offsets exercise several stages').toBeGreaterThanOrEqual(3)
  })

  // Given the third stage cut by the header and the empty one far below the bottom
  // When the user stops there
  // Then no stage is boosted or smooth and the scenes keep running
  test('nothing whole: no boost, no smooth, still running', async () => {
    const { page, base } = { page: shared.page!, base: shared.base }
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await scrollAndSettle(page, base + 2 * ROW + 100)
    expect(await oracle(page), 'test data: every stage is cut').toEqual([])
    await driveUntil(page, () => marked(page, 'boosted'), [], 5)
    expect(await marked(page, 'smooth')).toEqual([])
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'running')
  })

  // Given the first row scrolled under the header, so the second row is boosted
  // When the user scrolls the first row back into view (both rows keep a marker)
  // Then nothing changes before 300 ms after the scroll event and the first row is boosted by 316 ms
  test('settle: the boost moves 300 ms after the scroll, not before', async () => {
    const { page, base } = { page: shared.page!, base: shared.base }
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await scrollAndSettle(page, base + ROW)
    expect(await oracle(page)).toEqual(['b:0'])
    await driveUntil(page, () => marked(page, 'boosted'), ['b:0'], 5)
    const boostTimes = await watchBoostTimes(page)
    const scrolledAt = await scrollAndAwait(page, base)
    await expectBoostAfter(page, boostTimes, 'a:0', scrolledAt)
    expect(await oracle(page)).toEqual(['a:0'])
  })

  // Given the second row boosted and a browser that delivers the next scroll event 120 ms late
  // When the user scrolls the first row back into view
  // Then the 300 ms count starts at the event the app received, not at the scrollTop write
  test('settle counts from the scroll the app received, even when the browser delivers it late', async () => {
    const { page, base } = { page: shared.page!, base: shared.base }
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await scrollAndSettle(page, base + ROW)
    await driveUntil(page, () => marked(page, 'boosted'), ['b:0'], 5)
    const boostTimes = await watchBoostTimes(page)
    // A capture listener on the target runs before the app's: it hides the browser's event, which
    // the test hands over later, as a frame delivered late under load would (useStages listens to 'scroll').
    await scroller(page).evaluate((el, y) => {
      el.addEventListener('scroll', (e) => e.stopImmediatePropagation(), { capture: true, once: true })
      el.scrollTop = y
    }, base)
    await page.clock.runFor(120)
    expect(await marked(page, 'boosted'), 'the app has not seen the scroll yet').toEqual(['b:0'])
    const scrolledAt = await scroller(page).evaluate((el) => {
      el.dispatchEvent(new Event('scroll'))
      return performance.now()
    })
    await expectBoostAfter(page, boostTimes, 'a:0', scrolledAt)
  })

  // Given the second row boosted
  // When the user scrolls half a row, then 200 ms later back to the first row
  // Then the second scroll restarts the wait: the boost moves once, 300 ms after the last scroll
  test('settle: a second scroll inside the wait restarts the 300 ms', async () => {
    const { page, base } = { page: shared.page!, base: shared.base }
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await scrollAndSettle(page, base + ROW)
    await driveUntil(page, () => marked(page, 'boosted'), ['b:0'], 5)
    const boostTimes = await watchBoostTimes(page)
    const log = await watchMarks(page)
    await scrollAndAwait(page, base + ROW / 2)
    await page.clock.runFor(200)
    const lastAt = await scrollAndAwait(page, base)
    await expectBoostAfter(page, boostTimes, 'a:0', lastAt)
    const changes = await log()
    expect(changes.filter((c) => c === 'a:data-boosted')).toHaveLength(1)
    expect(changes.filter((c) => c === 'b:data-boosted')).toHaveLength(1)
  })

  // Given the first two rows scrolled under the header, so the third row is boosted
  // When the user flicks back up in eight 30 px steps and stops (the third row keeps its marker:
  // a row scrolled under the header loses its marker, which is not an attribute change)
  // Then no mark changes during the flick, then one change per stage that gains or loses a mark
  test('flick: no change while scrolling, one change per stage after', async () => {
    const { page, base } = { page: shared.page!, base: shared.base }
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await scrollAndSettle(page, base + 8 * 30)
    const from = await oracle(page)
    expect(from, 'test data: the third row is the first whole one').toEqual(['c:0'])
    await driveUntil(page, () => marked(page, 'smooth'), from, 5)
    const log = await watchMarks(page)
    for (let i = 1; i <= 8; i++) {
      await scrollAndAwait(page, base + (8 - i) * 30)
      await page.clock.runFor(100)
    }
    expect(await log(), 'nothing moves during the flick').toEqual([])
    await page.clock.runFor(1000)
    const want = await oracle(page)
    expect(want).toEqual(['a:0'])
    expect(await marked(page, 'boosted')).toEqual(want)
    const changes = await log()
    const count = (k: string) => changes.filter((c) => c === k).length
    expect(count('c:data-boosted')).toBe(1)
    expect(count('a:data-boosted')).toBe(1)
    for (const id of ['a', 'b', 'c', 'e']) expect(count(`${id}:data-smooth`), `smooth changes of ${id}`).toBeLessThanOrEqual(1)
  })

  // Given the phone turned to landscape and back
  // When the layout settles after each turn
  // Then the boosted stage is the oracle's
  test('rotate: the boost follows the oracle after each turn', async () => {
    const page = await atLoad()
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await page.setViewportSize({ width: 812, height: 375 })
    await page.clock.runFor(400)
    await expectOracle(page)
    await page.setViewportSize({ width: 375, height: 812 })
    await page.clock.runFor(400)
    expect(await oracle(page)).toEqual(['a:0'])
    await expectOracle(page)
  })

  // Given Léa on the boosted stage and Sam on the next one
  // When the user taps Léa's head, then Sam's
  // Then each reacts with its name bubble as before and no card opens
  test('taps: reactions and name bubbles are unchanged', async () => {
    const page = await atLoad()
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await driveUntil(page, async () => (await sceneHeads(page)).length, 4)
    const reaction = async (id: string) => (await sceneStages(page)).find((s) => s.festivalId === id && s.cast)?.reaction ?? null
    const lea = (await sceneHeads(page)).find((h) => h.festivalId === 'a' && h.personId === people.lea.id)!
    await page.touchscreen.tap(lea.x, lea.y)
    await driveUntil(page, () => reaction('a'), people.lea.id)
    await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.lea.name)
    const sam = (await sceneHeads(page)).find((h) => h.festivalId === 'b' && h.personId === people.sam.id)!
    await page.touchscreen.tap(sam.x, sam.y)
    await driveUntil(page, () => reaction('b'), people.sam.id)
    await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.sam.name)
    await expect(dialog(page)).toHaveCount(0)
  })

  // Given the first stage boosted
  // When the user taps its bar and the card sheet opens, then closes it
  // Then no stage under the sheet keeps the boost; on close and settle the oracle's stage has it back
  test('card open: the sheet blocks the boost, closing gives it back', async () => {
    const page = await atLoad()
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await driveUntil(page, () => marked(page, 'boosted'), ['a:0'], 5)
    const bar = (await page.locator('[data-testid="festival-bar"][data-festival-id="a"]').first().boundingBox())!
    await page.touchscreen.tap(bar.x + bar.width / 2, bar.y + bar.height / 2)
    await expect(dialog(page)).toBeVisible()
    await page.clock.runFor(400)
    const open = await oracle(page)
    expect(open, 'the sheet covers the first stage').not.toContain('a:0')
    await driveUntil(page, () => marked(page, 'boosted'), open, 5)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await page.clock.runFor(400)
    expect(await oracle(page)).toEqual(['a:0'])
    await driveUntil(page, () => marked(page, 'boosted'), ['a:0'], 5)
  })

  // Given a phone with a mouse as well
  // When the mouse rests over another stage, then leaves
  // Then that stage runs smooth instead of the boosted one; the boosted one gets it back on leave
  test('mouse wins: a hovered stage takes the smooth rate, the boosted one gets it back', async () => {
    const page = await atLoad()
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await driveUntil(page, () => marked(page, 'smooth'), ['a:0'], 5)
    await hoverStage(page, 'b')
    await driveUntil(page, () => marked(page, 'smooth'), ['b:0'], 5)
    expect(await marked(page, 'boosted')).toEqual(['a:0'])
    await page.mouse.move(5, 5)
    await driveUntil(page, () => marked(page, 'smooth'), ['a:0'], 5)
  })

  // Given the boosted stage running smooth
  // When the tab is hidden
  // Then the scenes pause, nothing is smooth and no animation frame is requested
  test('hidden tab: paused, not smooth, no animation frame', async () => {
    const page = await atLoad()
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await driveUntil(page, () => marked(page, 'smooth'), ['a:0'], 20)
    expect(await rafCallsOver500ms(page), 'control: the loop runs').toBeGreaterThan(0)
    await setTabHidden(page, true)
    await driveUntil(page, () => sceneState(page), 'paused')
    expect(await marked(page, 'smooth')).toEqual([])
    expect(await rafCallsOver500ms(page)).toBe(0)
    await setTabHidden(page, false)
    await driveUntil(page, () => sceneState(page), 'running')
    await driveUntil(page, () => marked(page, 'smooth'), ['a:0'], 20)
  })

  // Given the boosted stage smooth and every draw costing 20 ms (method of f3-robust)
  // When the governor has seen a few seconds of slow frames
  // Then detail 2, scenes still and nothing smooth, as for a hovered stage (last: it keeps the slow clock)
  test('slow frames: detail 2, still, not smooth', async () => {
    const page = await atLoad()
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await driveUntil(page, () => marked(page, 'smooth'), ['a:0'], 20)
    const canvas = page.getByTestId('scene-canvas')
    await expect(canvas).toHaveAttribute('data-scene-detail', '0')
    await page.evaluate(() => {
      const fake = performance.now.bind(performance)
      let calls = 0
      performance.now = () => fake() + 20 * ++calls
    })
    await page.clock.runFor(4000)
    await expect(canvas).toHaveAttribute('data-scene-detail', '2')
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'still')
    expect(await marked(page, 'smooth')).toEqual([])
  })
})

/** Opens `data` on the paused clock and waits until the first stage has its marker and is ready. */
async function openData(page: Page, data: AppData) {
  await seed(page, { clock: 'install', webgl: true, data })
  await page.goto('/')
  await driveUntil(page, async () => (await sceneStages(page)).length > 0 && (await overlay(page).getAttribute('data-scenes-ready')) === 'true', true)
}

test.describe('priorities over the boost (phone)', { tag: '@phone' }, () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'phone', 'touch boost'))

  // Given a phone that asks for reduced motion (the project default) and a whole stage on top
  // When the calendar has loaded
  // Then the stage is boosted but still, nothing is smooth and no animation frame is requested (SC-004)
  test('reduced motion: still, never smooth, no animation frame', async ({ page }) => {
    await openData(page, topData)
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await driveUntil(page, () => sceneState(page), 'still')
    expect(await marked(page, 'smooth')).toEqual([])
    expect(await page.locator('[data-smooth]').count()).toBe(0)
    expect(await rafCallsOver500ms(page)).toBe(0)
    expect(await marked(page, 'smooth')).toEqual([])
  })

  test.describe('motion allowed', () => {
    test.use({ reducedMotion: 'no-preference' })

    // Given an empty festival on the first row and festivals with friends below
    // When the calendar has loaded
    // Then the empty stage is the boosted one and stays still; no other stage is boosted or smooth
    test('empty on top: boosted, not smooth, nothing else marked', async ({ page }) => {
      const data: AppData = {
        ...topData,
        festivals: [fest('e', '2027-06-01', '2027-06-05'), fest('b', '2027-06-07', '2027-06-11'), fest('c', '2027-06-14', '2027-06-18')],
        attendance: [comes('b', people.lea.id), comes('c', people.theo.id)],
      }
      await openData(page, data)
      await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
      await driveUntil(page, () => marked(page, 'boosted'), ['e:0'], 20)
      expect((await sceneStages(page)).filter((s) => s.festivalId === 'e')).toHaveLength(1)
      const log = await watchMarks(page)
      await page.clock.runFor(1000)
      expect(await marked(page, 'boosted')).toEqual(['e:0'])
      expect(await marked(page, 'smooth')).toEqual([])
      // SC-004: the empty stage never takes the smooth rate, not even for one frame.
      expect(await log(), 'no smooth change on any stage').toEqual([])
    })
  })
})

test.describe('mouse only (desktop)', () => {
  test.use({ reducedMotion: 'no-preference' })
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'desktop', 'mouse device'))

  for (const [width, height] of [[1280, 800], [640, 400]]) {
    // Given a mouse-only device at this window size
    // When the calendar scrolls and settles, then the mouse rests on a stage, then leaves
    // Then nothing is ever boosted and only the hovered stage is smooth (desktop unchanged)
    test(`${width} x ${height}: no boost, hover alone gives the smooth rate`, async ({ page }) => {
      await seed(page, { clock: 'install', webgl: true, data: topData })
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await driveUntil(page, async () => (await sceneStages(page)).filter((s) => s.active).length > 0, true)
      await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'mouse')
      await scrollAndSettle(page, (await scroller(page).evaluate((el) => el.scrollTop)) + 40)
      expect(await marked(page, 'boosted')).toEqual([])
      expect(await marked(page, 'smooth')).toEqual([])
      // Aim from settled markers: a box read mid-update would put the pointer off the stage.
      await settleMarkers(page)
      const target = (await sceneStages(page)).find((s) => s.active && s.box.y > 0 && s.box.y < height - 60)!
      expect(target, 'an active stage in view').toBeTruthy()
      await hoverStage(page, target.festivalId, target.segment)
      await driveUntil(page, () => marked(page, 'smooth'), [key(target)])
      expect(await marked(page, 'boosted')).toEqual([])
      await page.mouse.move(2, 2)
      await driveUntil(page, () => marked(page, 'smooth'), [], 20)
      expect(await marked(page, 'boosted')).toEqual([])
    })
  }

  // Given a device with no coarse pointer (a touch laptop that hides it)
  // When a mouse presses the calendar, then a finger or a pen does
  // Then the mouse press keeps `mouse`; the touch or pen press switches to `touch` and, after the
  // settle, the oracle's stage is boosted (contracts/ui.md: "once a finger or a pen has pressed")
  for (const pointerType of ['touch', 'pen']) {
    test(`first ${pointerType} press switches a mouse device to the touch boost`, async ({ page }) => {
      await seed(page, { clock: 'install', webgl: true, data: topData })
      await page.goto('/')
      await driveUntil(page, async () => (await sceneStages(page)).filter((s) => s.active).length > 0, true)
      await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'mouse')
      const press = (type: string) => scroller(page).dispatchEvent('pointerdown', { pointerType: type, isPrimary: true, clientX: 2, clientY: 2 })
      await press('mouse')
      await page.clock.runFor(400)
      await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'mouse')
      expect(await marked(page, 'boosted')).toEqual([])
      await press(pointerType)
      await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
      await page.clock.runFor(400)
      const want = await oracle(page)
      expect(want, 'test data: a whole stage is in view').toHaveLength(1)
      await driveUntil(page, () => marked(page, 'boosted'), want, 5)
    })
  }
})
