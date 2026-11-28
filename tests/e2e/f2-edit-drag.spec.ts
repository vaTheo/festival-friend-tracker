import { expect, test, type Locator, type Page } from '@playwright/test'
import type { AppData, Festival } from '../../src/domain/types'
import { festivals, people, seed, seedData } from './fixtures'
import { barDays, bars, dayCell, scroller, storedData } from './helpers'

// Feature 002, Story 3: "Modifier" at the top of the card, and on desktop
// drag a bar to move a festival or stretch its edges (FR-009, FR-009b).

const dialog = (page: Page) => page.getByRole('dialog')
const hellfest = festivals.hellfest
const nuits = festivals.nuitsSonores

// Two days, from 22:00 to 04:00: shrinking it to one day breaks the time rule.
const nightOwl: Festival = {
  ...festivals.nuitsSonores,
  id: 'f-night-owl',
  name: 'Night Owl',
  startDate: '2027-06-23',
  endDate: '2027-06-24',
  startTime: '22:00',
  endTime: '04:00',
}
const withNightOwl: AppData = { ...seedData, festivals: [...seedData.festivals, nightOwl] }

// One day, Wed 16 June, from 20:00 to 23:30: back on one day, late times break the time rule.
const lateSet: Festival = {
  ...festivals.jazzAVienne,
  id: 'f-late-set',
  name: 'Late Set',
  startDate: '2027-06-16',
  endDate: '2027-06-16',
}
const withLateSet: AppData = { ...seedData, festivals: [...seedData.festivals, lateSet] }

type Point = { x: number; y: number }

async function storedFestival(page: Page, id: string) {
  return (await storedData(page)).festivals.find((f) => f.id === id)!
}

async function center(locator: Locator): Promise<Point> {
  const box = (await locator.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** Point on the festival bar segment, straight above the centre of day `date`. */
async function onBar(page: Page, festivalId: string, date: string, segment = 0): Promise<Point> {
  const bar = (await bars(page, festivalId).nth(segment).boundingBox())!
  return { x: (await center(dayCell(page, date))).x, y: bar.y + bar.height / 2 }
}

/** Point just inside the left or right end of a bar segment, where its resize edge is. */
async function barEdge(page: Page, festivalId: string, side: 'start' | 'end', segment = 0): Promise<Point> {
  const bar = (await bars(page, festivalId).nth(segment).boundingBox())!
  return { x: side === 'start' ? bar.x + 2 : bar.x + bar.width - 2, y: bar.y + bar.height / 2 }
}

/** `from` moved to the same spot in day `date`'s cell as it had in day `fromDate`'s cell. */
async function sameSpotIn(page: Page, from: Point, fromDate: string, date: string): Promise<Point> {
  const a = (await dayCell(page, fromDate).boundingBox())!
  const b = (await dayCell(page, date).boundingBox())!
  return { x: from.x + b.x - a.x, y: from.y + b.y - a.y }
}

/** Writes `fft:data` from a second tab, which fires a `storage` event in the first. */
async function writeFromOtherTab(page: Page, data: AppData) {
  const other = await page.context().newPage()
  await other.goto(new URL('/', page.url()).href)
  await other.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(data))
  await other.close()
}

/** Drags Hellfest from Fri 18 to Fri 25 June and keeps its undo toast open (hover pauses Sonner's timer). */
async function moveHellfestTo25(page: Page) {
  const from = await onBar(page, hellfest.id, '2027-06-18')
  await drag(page, from, await sameSpotIn(page, from, '2027-06-18', '2027-06-25'))
  const toast = page.getByText('« Hellfest » déplacé du 25/06 au 28/06')
  await expect(toast).toBeVisible()
  await toast.hover()
}

/** `data` with festival `id` changed by `fields`. */
function withFestival(data: AppData, id: string, fields: Partial<Festival>): AppData {
  return { ...data, festivals: data.festivals.map((f) => (f.id === id ? { ...f, ...fields } : f)) }
}

/**
 * Sonner pauses its timers while the page is hidden: a 6 s undo toast cannot
 * expire during slow drags on a loaded machine.
 */
async function pauseToastTimers(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

async function drag(page: Page, from: Point, to: Point) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
  await page.mouse.up()
}

/** Elements of the bar segments showing a resize cursor (the stretch handles). */
async function resizeHandles(page: Page, festivalId: string): Promise<number> {
  return bars(page, festivalId)
    .first()
    .evaluate((bar) => {
      const event = bar.closest('a, [role=button], [tabindex]') ?? bar.parentElement!
      return [...event.querySelectorAll('*')].filter((el) => getComputedStyle(el).cursor.includes('resize')).length
    })
}

test.describe('Story 3 (002): edit a festival easily', () => {
  test.describe('desktop', () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'dragging bars is desktop only')
    })

    // Given Hellfest from Fri 18 to Mon 21 June, from 14:00, with Théo and Sam
    // When the user drags its bar two days later and drops it
    // Then it runs Sun 20 to Wed 23 June, keeps its time and people, a toast says so, and a reload keeps it
    test('dragging a bar moves the festival and keeps its length, times and people', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      const from = await onBar(page, hellfest.id, '2027-06-18')
      await drag(page, from, await sameSpotIn(page, from, '2027-06-18', '2027-06-20'))

      await expect(page.getByText('« Hellfest » déplacé du 20/06 au 23/06')).toBeVisible()
      await expect(dialog(page)).toHaveCount(0)
      expect(await barDays(page, hellfest.id)).toEqual(['2027-06-20', '2027-06-21', '2027-06-22', '2027-06-23'])
      const stored = await storedFestival(page, hellfest.id)
      expect(stored).toMatchObject({ startDate: '2027-06-20', endDate: '2027-06-23', startTime: '14:00', endTime: null })
      expect(stored.updatedAt).not.toBe(hellfest.updatedAt)
      const coming = (await storedData(page)).attendance.filter((a) => a.festivalId === hellfest.id)
      expect(coming.map((a) => a.personId).sort()).toEqual([people.sam.id, people.theo.id])

      await page.reload()
      expect(await barDays(page, hellfest.id)).toEqual(['2027-06-20', '2027-06-21', '2027-06-22', '2027-06-23'])
    })

    // Given Nuits sonores from Wed 9 to Sun 13 June
    // When the user stretches its right edge to Fri 11, then its left edge to Mon 7
    // Then only the end, then only the start changes
    test('stretching an edge changes only the start or the end', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      expect(await resizeHandles(page, nuits.id)).toBeGreaterThan(0)

      const end = await barEdge(page, nuits.id, 'end')
      await drag(page, end, await sameSpotIn(page, end, '2027-06-13', '2027-06-11'))
      await expect(page.getByText('« Nuits sonores » déplacé du 09/06 au 11/06')).toBeVisible()
      expect(await storedFestival(page, nuits.id)).toMatchObject({ startDate: '2027-06-09', endDate: '2027-06-11' })

      const start = await barEdge(page, nuits.id, 'start')
      await drag(page, start, await sameSpotIn(page, start, '2027-06-09', '2027-06-07'))
      await expect(page.getByText('« Nuits sonores » déplacé du 07/06 au 11/06')).toBeVisible()
      expect(await storedFestival(page, nuits.id)).toMatchObject({ startDate: '2027-06-07', endDate: '2027-06-11' })
      expect(await barDays(page, nuits.id)).toEqual(['2027-06-07', '2027-06-08', '2027-06-09', '2027-06-10', '2027-06-11'])
    })

    // Given Night Owl on 23–24 June from 22:00 to 04:00
    // When the user shrinks it to one day (end time before start time)
    // Then the change is refused: the bar goes back, "Dates impossibles" shows, nothing is saved
    test('an impossible result puts the bar back and says "Dates impossibles"', async ({ page }) => {
      await seed(page, { data: withNightOwl })
      await page.goto('/')
      const end = await barEdge(page, nightOwl.id, 'end')
      await drag(page, end, await sameSpotIn(page, end, '2027-06-24', '2027-06-23'))

      await expect(page.getByText('Dates impossibles')).toBeVisible()
      await expect.poll(() => barDays(page, nightOwl.id)).toEqual(['2027-06-23', '2027-06-24'])
      expect(await storedFestival(page, nightOwl.id)).toMatchObject({ startDate: '2027-06-23', endDate: '2027-06-24' })
    })

    // Given Hellfest was just moved by a drag
    // When the user clicks "Annuler" in the toast
    // Then Hellfest is back on 18–21 June, on screen, in storage and after a reload
    test('"Annuler" in the toast restores the previous dates', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      const from = await onBar(page, hellfest.id, '2027-06-18')
      await drag(page, from, await sameSpotIn(page, from, '2027-06-18', '2027-06-25'))
      await expect(page.getByText('« Hellfest » déplacé du 25/06 au 28/06')).toBeVisible()

      await page.getByRole('button', { name: 'Annuler' }).click()
      await expect.poll(() => barDays(page, hellfest.id)).toEqual(['2027-06-18', '2027-06-19', '2027-06-20', '2027-06-21'])
      expect(await storedFestival(page, hellfest.id)).toMatchObject({ startDate: '2027-06-18', endDate: '2027-06-21', startTime: '14:00' })

      await page.reload()
      expect(await barDays(page, hellfest.id)).toEqual(['2027-06-18', '2027-06-19', '2027-06-20', '2027-06-21'])
    })

    // Given Hellfest was moved to 25–28 June, then another tab moved it to 1–4 July
    // When the user clicks "Annuler" in this tab
    // Then the newer change is kept and "Impossible d'annuler" shows
    test('"Annuler" refuses to overwrite a change made in another tab', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      await moveHellfestTo25(page)
      const elsewhere = { ...(await storedData(page)) }
      elsewhere.festivals = elsewhere.festivals.map((f) =>
        f.id === hellfest.id ? { ...f, startDate: '2027-07-01', endDate: '2027-07-04' } : f,
      )
      await writeFromOtherTab(page, elsewhere)
      await expect.poll(() => barDays(page, hellfest.id)).toContain('2027-07-01')

      await page.getByRole('button', { name: 'Annuler' }).click()
      await expect(page.getByText("Impossible d'annuler")).toBeVisible()
      expect(await storedFestival(page, hellfest.id)).toMatchObject({ startDate: '2027-07-01', endDate: '2027-07-04' })
    })

    // Given Hellfest was moved, then deleted in another tab
    // When the user clicks "Annuler"
    // Then nothing comes back and "Impossible d'annuler" shows
    test('"Annuler" on a festival deleted in another tab says it cannot undo', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      await moveHellfestTo25(page)
      const elsewhere = await storedData(page)
      await writeFromOtherTab(page, {
        ...elsewhere,
        festivals: elsewhere.festivals.filter((f) => f.id !== hellfest.id),
        attendance: elsewhere.attendance.filter((a) => a.festivalId !== hellfest.id),
      })
      await expect(bars(page, hellfest.id)).toHaveCount(0)

      await page.getByRole('button', { name: 'Annuler' }).click()
      await expect(page.getByText("Impossible d'annuler")).toBeVisible()
      await expect(bars(page, hellfest.id)).toHaveCount(0)
      expect((await storedData(page)).festivals.some((f) => f.id === hellfest.id)).toBe(false)
    })

    // Given Hellfest was just moved (undo toast showing)
    // When a second drag is refused ("Dates impossibles")
    // Then the Hellfest undo toast stays and still works
    test('a refused drag keeps the undo of the previous move', async ({ page }) => {
      await seed(page, { data: withNightOwl })
      await page.goto('/')
      await moveHellfestTo25(page)
      await pauseToastTimers(page)
      const end = await barEdge(page, nightOwl.id, 'end')
      await drag(page, end, await sameSpotIn(page, end, '2027-06-24', '2027-06-23'))
      await expect(page.getByText('Dates impossibles')).toBeVisible()

      // Still there, stacked behind the error toast; its button still undoes the move.
      const undoToast = page.locator('[data-sonner-toast]').filter({ hasText: '« Hellfest » déplacé du 25/06 au 28/06' })
      await expect(undoToast).toHaveCount(1)
      // Hovering the front toast spreads the stack so the older one can be clicked.
      await page.getByText('Dates impossibles').hover()
      await undoToast.getByRole('button', { name: 'Annuler' }).click()
      await expect.poll(async () => (await storedFestival(page, hellfest.id)).startDate).toBe('2027-06-18')
    })

    // Given Hellfest was just dragged to 25–28 June
    // When the user drags Nuits sonores to 2–6 June, then clicks "Annuler"
    // Then the toast named Nuits sonores, and only Nuits sonores goes back (memoised calendar options)
    test('a second drag on another festival gets its own toast and undo', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      await pauseToastTimers(page)
      await moveHellfestTo25(page)
      const from = await onBar(page, nuits.id, '2027-06-09')
      await drag(page, from, await sameSpotIn(page, from, '2027-06-09', '2027-06-02'))

      await expect(page.getByText('« Nuits sonores » déplacé du 02/06 au 06/06')).toBeVisible()
      await expect(page.getByText(/« Hellfest » déplacé/)).toHaveCount(0)
      expect(await storedFestival(page, hellfest.id)).toMatchObject({ startDate: '2027-06-25', endDate: '2027-06-28' })
      expect(await storedFestival(page, nuits.id)).toMatchObject({ startDate: '2027-06-02', endDate: '2027-06-06' })
      expect(await barDays(page, hellfest.id)).toEqual(['2027-06-25', '2027-06-26', '2027-06-27', '2027-06-28'])
      expect(await barDays(page, nuits.id)).toEqual(['2027-06-02', '2027-06-03', '2027-06-04', '2027-06-05', '2027-06-06'])

      await page.getByRole('button', { name: 'Annuler' }).click()
      await expect.poll(() => barDays(page, nuits.id)).toEqual(['2027-06-09', '2027-06-10', '2027-06-11', '2027-06-12', '2027-06-13'])
      expect(await storedFestival(page, nuits.id)).toMatchObject({ startDate: '2027-06-09', endDate: '2027-06-13' })
      expect(await storedFestival(page, hellfest.id)).toMatchObject({ startDate: '2027-06-25', endDate: '2027-06-28' })
      expect(await barDays(page, hellfest.id)).toEqual(['2027-06-25', '2027-06-26', '2027-06-27', '2027-06-28'])
    })

    // Given Hellfest was dragged, then Nuits sonores renamed "Nuits sonores 2027" through its form
    // When the user drags Nuits sonores to 2–6 June, then clicks "Annuler"
    // Then the toast uses the new name, and the undo restores its dates only, keeping the new name
    test('a drag after a form edit uses the edited festival', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      await pauseToastTimers(page)
      await moveHellfestTo25(page)

      await bars(page, nuits.id).first().click()
      await dialog(page).getByRole('button', { name: 'Modifier' }).click()
      await dialog(page).getByLabel('Nom', { exact: true }).fill('Nuits sonores 2027')
      await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
      await expect(dialog(page).getByRole('heading', { name: 'Nuits sonores 2027' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)

      const from = await onBar(page, nuits.id, '2027-06-09')
      await drag(page, from, await sameSpotIn(page, from, '2027-06-09', '2027-06-02'))
      await expect(page.getByText('« Nuits sonores 2027 » déplacé du 02/06 au 06/06')).toBeVisible()
      expect(await storedFestival(page, nuits.id)).toMatchObject({ name: 'Nuits sonores 2027', startDate: '2027-06-02', endDate: '2027-06-06' })
      expect(await barDays(page, nuits.id)).toEqual(['2027-06-02', '2027-06-03', '2027-06-04', '2027-06-05', '2027-06-06'])

      await page.getByRole('button', { name: 'Annuler' }).click()
      await expect.poll(() => barDays(page, nuits.id)).toEqual(['2027-06-09', '2027-06-10', '2027-06-11', '2027-06-12', '2027-06-13'])
      expect(await storedFestival(page, nuits.id)).toMatchObject({ name: 'Nuits sonores 2027', startDate: '2027-06-09', endDate: '2027-06-13' })
      expect(await storedFestival(page, hellfest.id)).toMatchObject({ startDate: '2027-06-25', endDate: '2027-06-28' })
    })

    // Given Late Set (one day, 20:00–23:30) was stretched to 16–17 June, then another tab set it 23:00–02:00
    // When the user clicks "Annuler"
    // Then one day from 23:00 to 02:00 is impossible: "Impossible d'annuler", nothing changes
    test('"Annuler" refuses old dates that break the festival\'s current times', async ({ page }) => {
      await seed(page, { data: withLateSet })
      await page.goto('/')
      await pauseToastTimers(page)
      const end = await barEdge(page, lateSet.id, 'end')
      await drag(page, end, await sameSpotIn(page, end, '2027-06-16', '2027-06-17'))
      await expect(page.getByText('« Late Set » déplacé du 16/06 au 17/06')).toBeVisible()

      const late = withFestival(await storedData(page), lateSet.id, { startTime: '23:00', endTime: '02:00' })
      await writeFromOtherTab(page, late)
      await expect.poll(async () => (await storedFestival(page, lateSet.id)).startTime).toBe('23:00')

      await page.getByRole('button', { name: 'Annuler' }).click()
      await expect(page.getByText("Impossible d'annuler")).toBeVisible()
      expect(await storedData(page)).toEqual(late)
      expect(await barDays(page, lateSet.id)).toEqual(['2027-06-16', '2027-06-17'])
    })

    // Given Nuits sonores 9–13 June without times, and storage changed (no event) to 22:00–04:00
    // When the user shrinks it to Wed 9 only, valid for the stale copy but not the stored one
    // Then the bar goes back and "Dates impossibles" shows instead of a silent revert
    test('a drag refused against fresher stored data says "Dates impossibles"', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      // A same-tab write fires no storage event: the page keeps its stale copy.
      const fresher = withFestival(seedData, nuits.id, { startTime: '22:00', endTime: '04:00' })
      await page.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(fresher))
      const end = await barEdge(page, nuits.id, 'end')
      await drag(page, end, await sameSpotIn(page, end, '2027-06-13', '2027-06-09'))

      await expect(page.getByText('Dates impossibles')).toBeVisible()
      await expect(page.getByText(/déplacé du/)).toHaveCount(0)
      await expect(page.getByRole('alert')).toHaveCount(0)
      await expect.poll(() => barDays(page, nuits.id)).toEqual(['2027-06-09', '2027-06-10', '2027-06-11', '2027-06-12', '2027-06-13'])
      expect(await storedData(page)).toEqual(fresher)
    })

    // Given Hellfest was just moved (undo toast showing) and storage then changed Nuits sonores to 22:00–04:00 (no event)
    // When the user shrinks Nuits sonores to one day
    // Then "Dates impossibles" shows and the Hellfest undo still works
    test('a drag refused against fresher data keeps the previous undo', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      await pauseToastTimers(page)
      await moveHellfestTo25(page)
      const fresher = withFestival(await storedData(page), nuits.id, { startTime: '22:00', endTime: '04:00' })
      await page.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(fresher))
      const end = await barEdge(page, nuits.id, 'end')
      await drag(page, end, await sameSpotIn(page, end, '2027-06-13', '2027-06-09'))

      await expect(page.getByText('Dates impossibles')).toBeVisible()
      expect(await storedFestival(page, nuits.id)).toMatchObject({ startDate: '2027-06-09', endDate: '2027-06-13' })
      const undoToast = page.locator('[data-sonner-toast]').filter({ hasText: '« Hellfest » déplacé du 25/06 au 28/06' })
      await expect(undoToast).toHaveCount(1)
      await page.getByText('Dates impossibles').hover()
      await undoToast.getByRole('button', { name: 'Annuler' }).click()
      await expect.poll(async () => (await storedFestival(page, hellfest.id)).startDate).toBe('2027-06-18')
    })

    // Given the browser storage became full after loading
    // When the user drags a bar
    // Then the bar goes back, the storage banner explains, and "Dates impossibles" does not show
    test('a storage failure during a drag shows the banner, not "Dates impossibles"', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      await page.evaluate(() => {
        Storage.prototype.setItem = () => {
          throw new DOMException('Quota exceeded', 'QuotaExceededError')
        }
      })
      const from = await onBar(page, hellfest.id, '2027-06-18')
      await drag(page, from, await sameSpotIn(page, from, '2027-06-18', '2027-06-20'))

      await expect(page.getByRole('alert')).toBeVisible()
      await expect.poll(() => barDays(page, hellfest.id)).toEqual(['2027-06-18', '2027-06-19', '2027-06-20', '2027-06-21'])
      await expect(page.getByText('Dates impossibles')).toHaveCount(0)
      await expect(page.getByText(/déplacé du/)).toHaveCount(0)
    })

    // Given FullCalendar 7 hashes its class names
    // When the auto-scroll guard looks for a bar under the pointer
    // Then the bar's event element carries role=button
    test('bars sit in a role=button event element (auto-scroll guard)', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      const role = await bars(page, nuits.id).first().evaluate((bar) => bar.closest('[role=button]')?.contains(bar) ?? false)
      expect(role).toBe(true)
    })

    // Given bars can be dragged
    // When the user simply clicks a bar
    // Then its card opens and no date changes
    test('a click on a draggable bar still opens its card', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      await bars(page, hellfest.id).first().click()
      await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
      expect(await storedFestival(page, hellfest.id)).toMatchObject({ startDate: '2027-06-18', endDate: '2027-06-21' })
    })

    // Given Nuits sonores on the first visible weeks
    // When the user drags its bar and holds it at the bottom edge of the calendar
    // Then the calendar scrolls and the drop lands on a later week
    test('holding a dragged bar at the bottom edge scrolls the calendar', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      const box = (await scroller(page).boundingBox())!
      const before = await scroller(page).evaluate((el) => el.scrollTop)
      const from = await onBar(page, nuits.id, '2027-06-09')

      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(from.x, box.y + box.height - 10, { steps: 8 })
      await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(before + 300)
      await page.mouse.up()

      await expect(page.getByText(/« Nuits sonores » déplacé du/)).toBeVisible()
      const moved = await storedFestival(page, nuits.id)
      // The last row visible before the drag was the week of 28 June; length is kept.
      expect(moved.startDate > '2027-07-04').toBe(true)
      expect(await barDays(page, nuits.id)).toHaveLength(5)
    })
  })

  test.describe('phone', () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'phone layout')
    })

    // Given the phone bottom sheet with Hellfest's card
    // When the user looks at it without scrolling
    // Then "Modifier" sits in the header next to the name, inside the window
    test('"Modifier" is in the card header, visible without scrolling', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      await bars(page, hellfest.id).first().tap()
      const heading = dialog(page).getByRole('heading', { name: 'Hellfest' })
      const edit = dialog(page).getByRole('button', { name: 'Modifier' })
      await expect(heading).toBeVisible()
      await expect(edit).toBeInViewport({ ratio: 1 })
      const [h, e] = [(await heading.boundingBox())!, (await edit.boundingBox())!]
      // Same row as the name.
      expect(Math.abs(h.y + h.height / 2 - (e.y + e.height / 2))).toBeLessThan(h.height)

      await edit.tap()
      await expect(dialog(page).getByRole('heading', { name: 'Modifier le festival' })).toBeVisible()
    })

    // Given the phone calendar
    // When the user looks at a bar
    // Then it has no stretch handles (dragging is desktop only)
    test('bars have no drag handles on phone', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      await expect(bars(page, nuits.id).first()).toBeVisible()
      expect(await resizeHandles(page, nuits.id)).toBe(0)
    })
  })
})
