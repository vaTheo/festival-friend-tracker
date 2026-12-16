import { expect, test, type Page } from '@playwright/test'
import type { AppData, Festival } from '../../src/domain/types'
import { festival as festivalOf, people, seed, stamp } from './fixtures'
import { driveUntil, sceneHeads, scenePick, sceneStages, sceneState, type Point, type SceneHead } from './helpers'

// 006 T120 (US3, FR-019 to FR-021, research R10): a click or tap on a character is claimed by the
// overlay (its reaction plays, the calendar gets nothing); anywhere else the calendar behaves as in
// 001-003. Characters are found through the calendar canvas hook `__fftSceneInfo.heads()` (webdriver
// only, contracts/ui.md), never from pixels. Motion allowed on the paused clock: a character stays
// where `heads()` saw it until the test moves the clock.

test.use({ reducedMotion: 'no-preference' })

const dialog = (page: Page) => page.getByRole('dialog')

/** Mon 7 to Fri 11 June 2027: on the second week row shown at load (1 June). */
const clickFest: Festival = { ...festivalOf({ id: 'f-click', name: 'Fête des clics', startDate: '2027-06-07', endDate: '2027-06-11' }), scene: 'dance-circle' }

function clickData(coming: readonly { id: string }[]): AppData {
  return {
    version: 3,
    people: [people.theo, people.lea, people.sam],
    festivals: [clickFest],
    attendance: coming.map((p) => ({ festivalId: clickFest.id, personId: p.id, updatedAt: stamp })),
  }
}

async function headOf(page: Page, personId: string): Promise<SceneHead> {
  const head = (await sceneHeads(page)).find((h) => h.personId === personId)
  if (!head) throw new Error(`no head drawn for ${personId}`)
  return head
}

/** `data-reaction` of the festival's cast stage. */
async function reaction(page: Page): Promise<string | null> {
  return (await sceneStages(page)).find((s) => s.festivalId === clickFest.id && s.cast)?.reaction ?? null
}

/**
 * Opens the calendar with `coming` on the stage and waits until their characters are drawn. Also the
 * check "sceneHeads reads no head before the canvas exists": read inside `driveUntil` on the paused
 * clock, the heads hook must answer at once before the canvas exists, or the clock never moves to the
 * idle load and the measure that create it.
 */
async function openStage(page: Page, coming: readonly { id: string }[]) {
  await seed(page, { clock: 'install', webgl: true, data: clickData(coming) })
  await page.goto('/')
  await expect(page.getByTestId('scene-canvas')).toHaveCount(0)
  expect(await sceneHeads(page)).toEqual([])
  await driveUntil(page, async () => (await sceneStages(page)).find((s) => s.festivalId === clickFest.id && s.cast)?.active ?? false, true)
  await driveUntil(page, async () => (await sceneHeads(page)).length, coming.length)
}

/**
 * A point of the cast stage's free area (under the bars, inside one day cell) that hits no
 * character, with the date of its cell.
 */
async function missOnStage(page: Page): Promise<Point & { date: string }> {
  const stage = (await sceneStages(page)).find((s) => s.festivalId === clickFest.id && s.cast)!
  const { x, y, width, height } = stage.box
  for (const fx of [0.1, 0.9, 0.3, 0.7, 0.5]) {
    for (const fy of [0.92, 0.75]) {
      const at = { x: x + width * fx, y: y + height * fy }
      if ((await scenePick(page, at)) !== null) continue
      const date = await page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[role=cell][data-date]')?.dataset.date ?? null,
        at,
      )
      if (date) return { ...at, date }
    }
  }
  throw new Error('every probed point of the stage hits a character')
}

// T129: the mouse block runs on desktop, the tap block on the phone (FR-032, a tap acting as a click).
function skipUnlessDesktop(projectName: string) {
  test.skip(projectName !== 'desktop', 'mouse clicks, drags and hover; the phone taps below')
}

test.describe('click on a character (desktop)', () => {
  test.beforeEach(({}, testInfo) => skipUnlessDesktop(testInfo.project.name))

  // One page for five checks on Léa alone (017, the perf-scenes pattern). The miss click, which wants
  // no reaction, runs first: a reaction stays on the marker for 9 s of page time.
  test.describe('Léa alone, one page', () => {
    test.describe.configure({ mode: 'serial' })
    const shared: { page?: Page } = {}
    test.beforeAll(async ({ browser }, testInfo) => {
      if (testInfo.project.name !== 'desktop') return
      // Not the `page` fixture, which lives for one test; `browser.newPage` takes the project's use options.
      shared.page = await browser.newPage()
      await openStage(shared.page, [people.lea])
    })
    test.afterAll(async () => {
      await shared.page?.context().close()
    })

    // Given Léa on the stage
    // When the user clicks a spot of the stage no character covers
    // Then the calendar gets it as before: that day is selected and the add form opens with it
    test('a click elsewhere on the stage selects the day as before', async () => {
      const page = shared.page!
      const miss = await missOnStage(page)
      await page.mouse.click(miss.x, miss.y)

      const form = dialog(page)
      await expect(form.getByLabel('Date de début', { exact: true })).toHaveValue(miss.date)
      await expect(form.getByLabel('Date de fin', { exact: true })).toHaveValue(miss.date)
      expect(await reaction(page)).toBeNull()
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)
    })

    // Given Léa alone on the Fête des clics stage
    // When the user clicks her head
    // Then her reaction plays (data-reaction = her id) and nothing opens: no card, no add form
    test('clicking a character plays its reaction and opens nothing', async () => {
      const page = shared.page!
      const lea = await headOf(page, people.lea.id)
      expect(await scenePick(page, lea)).toEqual({ festivalId: clickFest.id, personId: people.lea.id })

      await page.mouse.click(lea.x, lea.y)
      await driveUntil(page, () => reaction(page), people.lea.id)
      await expect(dialog(page)).toHaveCount(0)
    })

    // Given Léa alone on the stage
    // When the user clicks her
    // Then a bubble with her name shows, over her head, readable and out of the accessibility tree
    test('clicking a character shows its name bubble above its head', async () => {
      const page = shared.page!
      const lea = await headOf(page, people.lea.id)
      await page.mouse.click(lea.x, lea.y)
      const bubble = page.getByTestId('scene-name-bubble')
      await expect(bubble).toHaveText(people.lea.name)
      await expect(bubble).toBeVisible()
      const box = (await bubble.boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(lea.y)
      expect(Math.abs(box.x + box.width / 2 - lea.x)).toBeLessThan(2)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(await page.getByText(people.lea.name, { exact: true }).evaluateAll((els) => els.every((el) => el.closest('[aria-hidden=true]')))).toBe(true)
    })

    // Given Léa on the stage
    // When the page scrolls and she moves with the stage
    // Then the bubble stays over her head
    test('the bubble follows the head when the calendar scrolls', async () => {
      const page = shared.page!
      const lea = await headOf(page, people.lea.id)
      await page.mouse.click(lea.x, lea.y)
      await expect(page.getByTestId('scene-name-bubble')).toBeVisible()
      await page.mouse.move(2, 2)
      await page.locator('[data-calendar-scroller]').evaluate((el) => el.scrollBy(0, 30))
      // The click bubble lasts 3 s of page time: wait for the scroll to reach the pose in at most 1.5 s.
      await driveUntil(page, async () => (await headOf(page, people.lea.id)).y < lea.y - 10, true, 15)
      const moved = await headOf(page, people.lea.id)
      expect(moved.y).toBeLessThan(lea.y)
      const box = (await page.getByTestId('scene-name-bubble').boundingBox())!
      expect(Math.abs(box.x + box.width / 2 - moved.x)).toBeLessThan(2)
      expect(box.y + box.height).toBeLessThanOrEqual(moved.y)
    })

    // Given Léa's bubble shown by a click
    // When the user presses a spot of the stage no character covers
    // Then the bubble leaves and the calendar gets the press as before
    test('a press elsewhere clears the bubble', async () => {
      const page = shared.page!
      const lea = await headOf(page, people.lea.id)
      await page.mouse.click(lea.x, lea.y)
      await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.lea.name)
      const miss = await missOnStage(page)
      await page.mouse.click(miss.x, miss.y)
      await expect(page.getByTestId('scene-name-bubble')).toHaveCount(0)
      await expect(dialog(page)).toBeVisible()
    })
  })

  // Given Léa alone on the stage
  // When the user presses on her and drags to the next day
  // Then no day range is selected: the press belongs to the character
  test('a drag that starts on a character selects no days', async ({ page }) => {
    await openStage(page, [people.lea])
    const lea = await headOf(page, people.lea.id)
    await page.mouse.move(lea.x, lea.y)
    await page.mouse.down()
    await page.mouse.move(lea.x + 120, lea.y, { steps: 3 })
    await page.mouse.up()
    await driveUntil(page, () => reaction(page), people.lea.id)
    await expect(dialog(page)).toHaveCount(0)
  })

  // Given Léa and Sam on the stage
  // When the user clicks Léa, then Sam while Léa's reaction plays
  // Then the latest click wins: the stage reacts for Sam
  test('a second click on another character wins', async ({ page }) => {
    await openStage(page, [people.lea, people.sam])
    const lea = await headOf(page, people.lea.id)
    await page.mouse.click(lea.x, lea.y)
    await driveUntil(page, () => reaction(page), people.lea.id)

    const sam = await headOf(page, people.sam.id)
    await page.mouse.click(sam.x, sam.y)
    await driveUntil(page, () => reaction(page), people.sam.id)
    await expect(dialog(page)).toHaveCount(0)
  })

  // Given Léa on the stage
  // When the user drags from a spot no character covers to the next day
  // Then the two days are selected as before
  test('a drag from elsewhere on the stage selects days as before', async ({ page }) => {
    await openStage(page, [people.lea])
    const miss = await missOnStage(page)
    const cell = (await page.locator(`[role=cell][data-date="${miss.date}"]`).boundingBox())!
    // One cell to the right, or to the left from the stage's last day.
    const dx = miss.date === clickFest.endDate ? -cell.width : cell.width
    // Read before the drag: the form's overlay covers the calendar afterwards.
    const other = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[role=cell][data-date]')?.dataset.date ?? '',
      { x: miss.x + dx, y: miss.y },
    )
    await page.mouse.move(miss.x, miss.y)
    await page.mouse.down()
    await page.mouse.move(miss.x + dx, miss.y, { steps: 3 })
    await page.mouse.up()

    const form = dialog(page)
    const [start, end] = [miss.date, other].sort()
    await expect(form.getByLabel('Date de début', { exact: true })).toHaveValue(start)
    await expect(form.getByLabel('Date de fin', { exact: true })).toHaveValue(end)
  })

  // Given Léa on the stage
  // When the user clicks the festival bar above her
  // Then its card opens as before (a bar is never claimed)
  test('a click on the bar over a character stage opens the card', async ({ page }) => {
    await openStage(page, [people.lea])
    await page.locator(`[data-testid="festival-bar"][data-festival-id="${clickFest.id}"]`).first().click()
    await expect(dialog(page).getByRole('heading', { name: clickFest.name })).toBeVisible()
  })

  // Given Léa on the stage with the mouse away
  // When the mouse hovers her head, then leaves the calendar
  // Then the bubble shows while hovering and is gone after, with no reaction and nothing opened
  test('hovering a character shows its name until the mouse leaves', async ({ page }) => {
    await openStage(page, [people.lea, people.sam])
    await expect(page.getByTestId('scene-name-bubble')).toHaveCount(0)
    const sam = await headOf(page, people.sam.id)
    await page.mouse.move(sam.x - 3, sam.y)
    await page.mouse.move(sam.x, sam.y)
    await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.sam.name)
    expect(await reaction(page)).toBeNull()
    await page.mouse.move(2, 2)
    await expect(page.getByTestId('scene-name-bubble')).toHaveCount(0)
  })

  // Given a press on Léa that the browser turns into a native pan (pointercancel, as a touch scroll does)
  // When the press is cancelled
  // Then her name stays shown, and the next press elsewhere reaches the calendar (the claim ended)
  test('a press on a character cancelled by a pan keeps the name bubble', async ({ page }) => {
    await openStage(page, [people.lea])
    const lea = await headOf(page, people.lea.id)
    await page.mouse.move(lea.x, lea.y)
    await page.mouse.down()
    // A press alone (no click yet) renders on the page clock: drive it, well under the bubble's 3 s.
    await driveUntil(page, () => page.getByTestId('scene-name-bubble').count(), 1, 5)
    await page.locator('[data-calendar-scroller]').dispatchEvent('pointercancel', { isPrimary: true, pointerType: 'touch' })
    await page.mouse.move(2, 2)
    await page.mouse.up()
    await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.lea.name)

    const miss = await missOnStage(page)
    await page.mouse.click(miss.x, miss.y)
    await expect(page.getByTestId('scene-name-bubble')).toHaveCount(0)
    await expect(dialog(page).getByLabel('Date de début', { exact: true })).toHaveValue(miss.date)
  })

  // Given Léa on a running stage, motion allowed at load
  // When reduced motion is switched on while the page runs, then the user clicks her
  // Then the stage goes still, her name shows and no reaction plays (FR-037 through setMode)
  test('switched on live, a click shows the name bubble and plays no reaction', async ({ page }) => {
    await openStage(page, [people.lea])
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await driveUntil(page, () => sceneState(page), 'still')
    const lea = await headOf(page, people.lea.id)
    await page.mouse.click(lea.x, lea.y)
    await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.lea.name)
    await page.clock.runFor(100)
    expect(await reaction(page)).toBeNull()
    await expect(dialog(page)).toHaveCount(0)
  })

  // Given reduced motion
  // When the user clicks a character
  // Then only the name bubble shows: no reaction plays (FR-037)
  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })
    test('a click shows the name bubble and plays no reaction', async ({ page }) => {
      await seed(page, { clock: 'install', webgl: true, data: clickData([people.lea]) })
      await page.goto('/')
      await driveUntil(page, async () => (await sceneHeads(page)).length, 1)
      const lea = await headOf(page, people.lea.id)
      await page.mouse.click(lea.x, lea.y)
      await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.lea.name)
      expect(await reaction(page)).toBeNull()
      await expect(dialog(page)).toHaveCount(0)
    })
  })
})

test.describe('tap on a character (phone)', { tag: '@phone' }, () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'phone', 'phone tap path'))

  /** The two-tap range hint, read on the paused clock (FullCalendar answers a tap from a timer). */
  const hintShown = (page: Page) => driveUntil(page, () => page.getByText('Choisis le dernier jour').count(), 1, 10)

  // One page for three checks on Léa alone (017): the free tap, which wants no reaction, runs first
  // and ends its range with the hint's « Annuler », so the next taps start from a clean calendar.
  test.describe('Léa alone, one page', () => {
    test.describe.configure({ mode: 'serial' })
    const shared: { page?: Page } = {}
    test.beforeAll(async ({ browser }, testInfo) => {
      if (testInfo.project.name !== 'phone') return
      // Not the `page` fixture, which lives for one test; `browser.newPage` takes the project's use options.
      shared.page = await browser.newPage()
      await openStage(shared.page, [people.lea])
    })
    test.afterAll(async () => {
      await shared.page?.context().close()
    })

    // Given Léa on the stage
    // When the user taps a spot of the stage no character covers
    // Then the two-tap range starts on that day as before (FR-021), with no reaction
    test('tapping elsewhere on the stage starts the range as before', async () => {
      const page = shared.page!
      const miss = await missOnStage(page)
      await page.touchscreen.tap(miss.x, miss.y)
      await hintShown(page)
      await expect(page.locator(`[role=cell][data-date="${miss.date}"]`)).toHaveClass(/range-start/)
      expect(await reaction(page)).toBeNull()
      await page.getByRole('status').filter({ hasText: 'Choisis le dernier jour' }).getByRole('button', { name: 'Annuler' }).tap()
      await expect(page.getByText('Choisis le dernier jour')).toHaveCount(0)
    })

    // Given Léa alone on the Fête des clics stage, on a phone
    // When the user taps her head
    // Then her reaction plays, her name shows above her head and nothing opens (FR-019, FR-020)
    test('tapping a character plays its reaction, shows its name and opens nothing', async () => {
      const page = shared.page!
      const lea = await headOf(page, people.lea.id)
      await page.touchscreen.tap(lea.x, lea.y)
      await driveUntil(page, () => reaction(page), people.lea.id)
      const bubble = page.getByTestId('scene-name-bubble')
      await expect(bubble).toHaveText(people.lea.name)
      const box = (await bubble.boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(lea.y)
      await expect(dialog(page)).toHaveCount(0)
      await expect(page.getByText('Choisis le dernier jour')).toHaveCount(0)
    })

    // Given Léa's name shown by a tap
    // When the user taps a spot no character covers
    // Then the name leaves and the calendar gets the tap
    test('a tap elsewhere clears the name bubble', async () => {
      const page = shared.page!
      const lea = await headOf(page, people.lea.id)
      await page.touchscreen.tap(lea.x, lea.y)
      await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.lea.name)
      const miss = await missOnStage(page)
      await page.touchscreen.tap(miss.x, miss.y)
      await expect(page.getByTestId('scene-name-bubble')).toHaveCount(0)
      await hintShown(page)
    })
  })

  // Given Léa and Sam on the stage
  // When the user taps Léa, then Sam while Léa's reaction plays
  // Then the latest tap wins: Sam reacts and his name replaces hers
  test('a second tap on another character wins', async ({ page }) => {
    await openStage(page, [people.lea, people.sam])
    const lea = await headOf(page, people.lea.id)
    await page.touchscreen.tap(lea.x, lea.y)
    await driveUntil(page, () => reaction(page), people.lea.id)
    const sam = await headOf(page, people.sam.id)
    await page.touchscreen.tap(sam.x, sam.y)
    await driveUntil(page, () => reaction(page), people.sam.id)
    await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.sam.name)
    await expect(dialog(page)).toHaveCount(0)
  })

  // Given Léa on the stage
  // When the user taps the festival bar above her
  // Then its card opens as before (a bar is never claimed)
  test('a tap on the bar over a character stage opens the card', async ({ page }) => {
    await openStage(page, [people.lea])
    const bar = page.locator(`[data-testid="festival-bar"][data-festival-id="${clickFest.id}"]`).first()
    const box = (await bar.boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(dialog(page).getByRole('heading', { name: clickFest.name })).toBeVisible()
  })

  // Given reduced motion on a phone
  // When the user taps a character
  // Then only its name shows: no reaction plays (FR-037)
  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })
    test('a tap shows the name bubble and plays no reaction', async ({ page }) => {
      await seed(page, { clock: 'install', webgl: true, data: clickData([people.lea]) })
      await page.goto('/')
      await driveUntil(page, async () => (await sceneHeads(page)).length, 1)
      const lea = await headOf(page, people.lea.id)
      await page.touchscreen.tap(lea.x, lea.y)
      await expect(page.getByTestId('scene-name-bubble')).toHaveText(people.lea.name)
      expect(await reaction(page)).toBeNull()
      await expect(dialog(page)).toHaveCount(0)
    })
  })
})

// T136 (FR-019, FR-020, research R10/R18): the card stage is one more stage, the only one holding a
// cast too narrow for the calendar; its characters answer a click or a tap the same way, with the
// larger card pick radius, and their name shows inside the card stage.
test.describe('click or tap on a character of the card stage', () => {
  const cardStage = (page: Page) => page.getByTestId('card-stage')

  /** Heads drawn on the card canvas (automation hook, client px). */
  const cardHeads = (page: Page): Promise<SceneHead[]> =>
    cardStage(page).locator('canvas').evaluate((el) => (el as HTMLCanvasElement & { __fftSceneInfo: { heads(): SceneHead[] } }).__fftSceneInfo.heads())

  /** Opens the festival's card from its bar and waits until `count` characters are drawn on its stage. */
  async function openCard(page: Page, count: number) {
    const bar = page.locator(`[data-testid="festival-bar"][data-festival-id="${clickFest.id}"]`).first()
    const box = (await bar.boundingBox())!
    if (test.info().project.name === 'phone') await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    else await bar.click()
    await expect(dialog(page).getByRole('heading', { name: clickFest.name })).toBeVisible()
    await driveUntil(page, () => cardStage(page).getAttribute('data-scenes-ready'), 'true')
    await driveUntil(page, async () => (await cardHeads(page)).length, count)
  }

  async function press(page: Page, at: Point) {
    if (test.info().project.name === 'phone') await page.touchscreen.tap(at.x, at.y)
    else await page.mouse.click(at.x, at.y)
  }

  // One page, Léa and Sam coming with their card open, for both card checks (017).
  test.describe('Léa and Sam on the card stage, one page', { tag: '@phone' }, () => {
    test.describe.configure({ mode: 'serial' })
    const shared: { page?: Page } = {}
    test.beforeAll(async ({ browser }) => {
      // Not the `page` fixture, which lives for one test; `browser.newPage` takes the project's use options.
      shared.page = await browser.newPage()
      await openStage(shared.page, [people.lea, people.sam])
      await openCard(shared.page, 2)
    })
    test.afterAll(async () => {
      await shared.page?.context().close()
    })

    // Given Léa and Sam coming, their card open
    // When the user clicks (desktop) or taps (phone) Léa on the card stage, then Sam
    // Then Léa reacts and her name shows over her head in the card; then Sam's press wins
    test('a press on a card character plays its reaction and shows its name', async () => {
      const page = shared.page!
      const lea = (await cardHeads(page)).find((h) => h.personId === people.lea.id)!
      await press(page, lea)
      await driveUntil(page, () => cardStage(page).getAttribute('data-reaction'), people.lea.id)
      const bubble = cardStage(page).getByTestId('scene-name-bubble')
      await expect(bubble).toHaveText(people.lea.name)
      await expect(bubble).toBeVisible()
      expect((await bubble.boundingBox())!.y).toBeLessThan(lea.y)
      const sam = (await cardHeads(page)).find((h) => h.personId === people.sam.id)!
      await press(page, sam)
      await driveUntil(page, () => cardStage(page).getAttribute('data-reaction'), people.sam.id)
      await expect(bubble).toHaveText(people.sam.name)
      await expect(dialog(page)).toHaveCount(1)
    })

    // Given Léa (and Sam) on the card stage, the last press's reaction over
    // When the user presses the card sky (its top right corner, no character), then Léa, then the sky
    // Then the first press plays nothing; Léa's name shows, and the next press on the sky clears it;
    // the card stays open
    test('a press on the card sky plays nothing and clears the name', async () => {
      const page = shared.page!
      // A click stays on the scene for CLICK_KEEP_S (9 s) of scene time: jump past the previous test's,
      // as a fresh card had none. The mouse leaves Sam first, or his hover name would stay (desktop).
      if (test.info().project.name !== 'phone') await page.mouse.move(2, 2)
      await page.clock.fastForward(9_500)
      await driveUntil(page, () => cardStage(page).getAttribute('data-reaction'), null)
      await expect(cardStage(page).getByTestId('scene-name-bubble')).toHaveCount(0)
      const box = (await cardStage(page).boundingBox())!
      const sky = { x: box.x + box.width - 12, y: box.y + 12 }
      await press(page, sky)
      await page.clock.runFor(100)
      expect(await cardStage(page).getAttribute('data-reaction')).toBeNull()
      await expect(cardStage(page).getByTestId('scene-name-bubble')).toHaveCount(0)
      await press(page, (await cardHeads(page)).find((h) => h.personId === people.lea.id)!)
      await expect(cardStage(page).getByTestId('scene-name-bubble')).toHaveText(people.lea.name)
      await press(page, sky)
      await expect(cardStage(page).getByTestId('scene-name-bubble')).toHaveCount(0)
      await expect(dialog(page)).toHaveCount(1)
    })
  })
})
