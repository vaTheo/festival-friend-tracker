import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festival, people, seed, stamp } from './fixtures'
import { driveUntil, hoverStage, sceneHeads, sceneStages, scroller, type SceneStageMarker } from './helpers'

// 010 T195 (US1, FR-001 to FR-005, FR-007 to FR-009): on a touch screen the topmost fully visible
// stage runs at the smooth rate, chosen 300 ms after the last scroll, resize or card change. The
// expected stage comes from an oracle over the marker boxes, the weekday header bottom and the
// scroller bottom (border box), never from the app's own picker.

test.use({ reducedMotion: 'no-preference' })
test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'phone', 'touch boost: the desktop checks are T198'))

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
const dialog = (page: Page) => page.getByRole('dialog')
const overlay = (page: Page) => page.getByTestId('scene-overlay')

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

/** Scrolls to `top` and lets 400 ms of page time pass: past the 300 ms settle. */
async function scrollAndSettle(page: Page, top: number) {
  await scroller(page).evaluate((el, y) => { el.scrollTop = y }, top)
  await page.clock.runFor(400)
}

async function expectOracle(page: Page) {
  await driveUntil(page, () => marked(page, 'boosted'), await oracle(page), 5)
}

test.describe('topmost whole stage runs smooth (phone)', () => {
  // Given a phone with a coarse pointer and three whole stages in view
  // When the calendar has loaded
  // Then the touch mode is on, only the topmost stage is boosted and it runs smooth
  test('at load: the topmost whole stage is boosted and smooth', async ({ page }) => {
    await openCalendar(page)
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    expect(await oracle(page)).toEqual(['a:0'])
    await driveUntil(page, () => marked(page, 'boosted'), ['a:0'], 5)
    await driveUntil(page, () => marked(page, 'smooth'), ['a:0'], 5)
  })

  // Given five scroll offsets, from the top to the third row
  // When the calendar settles after each
  // Then the boosted stage is the oracle's
  test('scroll positions: the boosted stage follows the oracle', async ({ page }) => {
    const base = await openCalendar(page)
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
  test('nothing whole: no boost, no smooth, still running', async ({ page }) => {
    const base = await openCalendar(page)
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await scrollAndSettle(page, base + 2 * ROW + 100)
    expect(await oracle(page), 'test data: every stage is cut').toEqual([])
    await driveUntil(page, () => marked(page, 'boosted'), [], 5)
    expect(await marked(page, 'smooth')).toEqual([])
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'running')
  })

  // Given the first row scrolled under the header, so the second row is boosted
  // When the user scrolls the first row back into view (both rows keep a marker)
  // Then nothing changes before 300 ms and the first row is boosted at 400 ms
  test('settle: the boost moves 300 ms after the scroll, not before', async ({ page }) => {
    const base = await openCalendar(page)
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await scrollAndSettle(page, base + ROW)
    expect(await oracle(page)).toEqual(['b:0'])
    await driveUntil(page, () => marked(page, 'boosted'), ['b:0'], 5)
    await scroller(page).evaluate((el, y) => { el.scrollTop = y }, base)
    await page.clock.runFor(200)
    expect(await marked(page, 'boosted')).toEqual(['b:0'])
    await page.clock.runFor(200)
    expect(await oracle(page)).toEqual(['a:0'])
    expect(await marked(page, 'boosted')).toEqual(['a:0'])
  })

  // Given the first two rows scrolled under the header, so the third row is boosted
  // When the user flicks back up in eight 30 px steps and stops (the third row keeps its marker:
  // a row scrolled under the header loses its marker, which is not an attribute change)
  // Then no mark changes during the flick, then one change per stage that gains or loses a mark
  test('flick: no change while scrolling, one change per stage after', async ({ page }) => {
    const base = await openCalendar(page)
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await scrollAndSettle(page, base + 8 * 30)
    const from = await oracle(page)
    expect(from, 'test data: the third row is the first whole one').toEqual(['c:0'])
    await driveUntil(page, () => marked(page, 'smooth'), from, 5)
    await page.evaluate(() => {
      const w = window as unknown as { __marks: string[] }
      w.__marks = []
      new MutationObserver((records) => {
        for (const r of records) {
          const el = r.target as HTMLElement
          w.__marks.push(`${el.dataset.festivalId}:${r.attributeName}`)
        }
      }).observe(document.querySelector('[data-testid="scene-overlay"]')!, { subtree: true, attributes: true, attributeFilter: ['data-boosted', 'data-smooth'] })
    })
    const log = () => page.evaluate(() => (window as unknown as { __marks: string[] }).__marks)
    for (let i = 0; i < 8; i++) {
      await scroller(page).evaluate((el) => el.scrollBy(0, -30))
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
  test('rotate: the boost follows the oracle after each turn', async ({ page }) => {
    await openCalendar(page)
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
  test('taps: reactions and name bubbles are unchanged', async ({ page }) => {
    await openCalendar(page)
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
  test('card open: the sheet blocks the boost, closing gives it back', async ({ page }) => {
    await openCalendar(page)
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
  test('mouse wins: a hovered stage takes the smooth rate, the boosted one gets it back', async ({ page }) => {
    await openCalendar(page)
    await expect(overlay(page)).toHaveAttribute('data-boost-mode', 'touch')
    await driveUntil(page, () => marked(page, 'smooth'), ['a:0'], 5)
    await hoverStage(page, 'b')
    await driveUntil(page, () => marked(page, 'smooth'), ['b:0'], 5)
    expect(await marked(page, 'boosted')).toEqual(['a:0'])
    await page.mouse.move(5, 5)
    await driveUntil(page, () => marked(page, 'smooth'), ['a:0'], 5)
  })
})
