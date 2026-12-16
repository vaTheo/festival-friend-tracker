import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festivals, seed, seedData } from './fixtures'
import {
  barDays, barEdge, bars, center, dayCell, drag, onBar, sameSpotIn, sceneStages, sceneState, scenesReady,
  scrollToWeek, storedFestival, type Point,
} from './helpers'

// Feature 003, Story 2 scenario 8 and FR-017: with the scene canvas behind the calendar, every
// pointer gesture of 001/002 (click, range selection, drag, stretch, "+N") works as before.

const dialog = (page: Page) => page.getByRole('dialog')
const confirmDialog = (page: Page) => page.getByRole('alertdialog')
const overlay = (page: Page) => page.getByTestId('scene-overlay')
const hellfest = festivals.hellfest
const nuits = festivals.nuitsSonores

/** Opens the app and waits until the scenes are drawn, with a stage for `festivalId` (every width since T129). */
async function openWithScenes(page: Page, festivalId: string, data: AppData = seedData) {
  await seed(page, { webgl: true, data })
  await page.goto('/')
  // Fails fast (expect timeout) while no overlay exists, instead of the whole test timeout.
  await expect(overlay(page)).toBeAttached()
  await scenesReady(page)
  expect(['running', 'still']).toContain(await sceneState(page))
  await expect.poll(async () => (await sceneStages(page)).some((s) => s.festivalId === festivalId)).toBe(true)
}

/**
 * What a pointer at `point` hits: whether it lands in the scene overlay, and the festival
 * of the bar it hits (the hit element, or the FullCalendar event wrapping the bar).
 */
async function hitAt(page: Page, point: Point) {
  return page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y)
    const bar = el?.closest<HTMLElement>('[data-testid="festival-bar"]')
      ?? el?.querySelector<HTMLElement>('[data-testid="festival-bar"]')
    return {
      inOverlay: !!el?.closest('[data-testid="scene-overlay"], [data-testid="scene-canvas"]'),
      festivalId: bar?.dataset.festivalId ?? null,
    }
  }, point)
}

test.describe('Story 2 (003): calendar input over the scenes', () => {
  test.describe('desktop, scenes on', () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'mouse gestures; the phone taps below')
    })

    // One page for the old tests in turn (017, the perf-scenes pattern): Hellfest, Nuits sonores and
    // Eurockéennes with their scenes, plus six one-day festivals on Sun 20 June (more than the row shows)
    // for "+N". Dialogs close with Escape between tests; the delete runs last.
    test.describe('one page', () => {
      test.describe.configure({ mode: 'serial' })
      const shared: { page?: Page } = {}
      test.beforeAll(async ({ browser }, testInfo) => {
        if (testInfo.project.name !== 'desktop') return
        const extra = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => ({
          ...festivals.download,
          id: `f-extra-${n}`,
          name: `Autre ${n}`,
          startDate: '2027-06-20',
          endDate: '2027-06-20',
        }))
        // Not the `page` fixture, which lives for one test; `browser.newPage` takes the project's use options.
        shared.page = await browser.newPage()
        await openWithScenes(shared.page, hellfest.id, { ...seedData, festivals: [...seedData.festivals, ...extra] })
        await expect.poll(async () => (await sceneStages(shared.page!)).some((s) => s.festivalId === nuits.id)).toBe(true)
      })
      test.afterAll(async () => {
        await shared.page?.context().close()
      })

      // Given Hellfest shows its scene behind its bar
      // When the user clicks the bar
      // Then the pointer reaches the bar, not the overlay, and its card opens
      test('clicking a bar over its scene opens the card', async () => {
        const page = shared.page!
        const point = await onBar(page, hellfest.id, '2027-06-19')
        expect(await hitAt(page, point)).toEqual({ inOverlay: false, festivalId: hellfest.id })

        await page.mouse.click(point.x, point.y)
        await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(dialog(page)).toHaveCount(0)
      })

      // Given eight festivals on Sun 20 June, more than the row shows, with scenes on
      // When the user clicks "+N"
      // Then its popover sits above the canvas: the hidden bar is hit by the pointer and opens its card
      test('"+N" opens its popover above the canvas', async () => {
        const page = shared.page!
        await dayCell(page, '2027-06-20').getByText(/^\+\d/).click()
        const hidden = bars(page, 'f-extra-F').last()
        await expect(hidden).toBeVisible()
        expect(await hitAt(page, await center(hidden))).toEqual({ inOverlay: false, festivalId: 'f-extra-F' })

        await hidden.click()
        await expect(dialog(page).getByRole('heading', { name: 'Autre F' })).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(dialog(page)).toHaveCount(0)
        await expect(hidden).toBeHidden()
      })

      // Given Nuits sonores (9–13 June) with its scene
      // When the user stretches its right edge to Fri 11, then its left edge to Mon 7
      // Then only the end, then only the start changes, as in 002
      test('stretching an edge over the scene changes only the start or the end', async () => {
        const page = shared.page!
        const end = await barEdge(page, nuits.id, 'end')
        expect((await hitAt(page, end)).inOverlay).toBe(false)
        await drag(page, end, await sameSpotIn(page, end, '2027-06-13', '2027-06-11'))
        await expect(page.getByText('« Nuits sonores » déplacé du 09/06 au 11/06')).toBeVisible()
        expect(await storedFestival(page, nuits.id)).toMatchObject({ startDate: '2027-06-09', endDate: '2027-06-11' })

        const start = await barEdge(page, nuits.id, 'start')
        await drag(page, start, await sameSpotIn(page, start, '2027-06-09', '2027-06-07'))
        await expect(page.getByText('« Nuits sonores » déplacé du 07/06 au 11/06')).toBeVisible()
        expect(await storedFestival(page, nuits.id)).toMatchObject({ startDate: '2027-06-07', endDate: '2027-06-11' })
        expect(await barDays(page, nuits.id)).toEqual(['2027-06-07', '2027-06-08', '2027-06-09', '2027-06-10', '2027-06-11'])
      })

      // Given the week of 28 June, whose Wed–Sat show the Eurockéennes stage
      // When the user drags over the empty days Mon 28 to Tue 29 June
      // Then the add form opens with those dates and an empty name
      test('dragging over empty days opens the prefilled form', async () => {
        const page = shared.page!
        const eurock = festivals.eurockeennes.id
        await scrollToWeek(page, '2027-06-21')
        await expect.poll(async () => (await sceneStages(page)).some((s) => s.festivalId === eurock)).toBe(true)
        await scenesReady(page)

        const from = await center(dayCell(page, '2027-06-28'))
        expect((await hitAt(page, from)).inOverlay).toBe(false)
        await drag(page, from, await center(dayCell(page, '2027-06-29')))

        const form = dialog(page)
        await expect(form.getByLabel('Date de début', { exact: true })).toHaveValue('2027-06-28')
        await expect(form.getByLabel('Date de fin', { exact: true })).toHaveValue('2027-06-29')
        await expect(form.getByLabel('Nom', { exact: true })).toHaveValue('')
        await page.keyboard.press('Escape')
        await expect(dialog(page)).toHaveCount(0)
      })

      // Given Hellfest shows its scene
      // When the user deletes Hellfest from its card
      // Then its stages disappear, the other festivals keep theirs, and the scenes are ready again
      test('deleting a festival removes its stages', async () => {
        const page = shared.page!
        await bars(page, hellfest.id).first().click()
        await dialog(page).getByRole('button', { name: 'Supprimer' }).click()
        await confirmDialog(page).getByRole('button', { name: 'Supprimer' }).click()
        await expect(bars(page, hellfest.id)).toHaveCount(0)

        await expect.poll(async () => (await sceneStages(page)).filter((s) => s.festivalId === hellfest.id)).toEqual([])
        // Download overlapped Hellfest on 20–21 June; alone now, it is the top bar there.
        await expect.poll(async () => (await sceneStages(page)).some((s) => s.festivalId === festivals.download.id)).toBe(true)
        await scenesReady(page)
      })
    })
  })

  test.describe('phone, scenes on (T129)', { tag: '@phone' }, () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'touch gestures')
    })

    // One page for both taps (017): the card closes with Escape before the range.
    test.describe('one page', () => {
      test.describe.configure({ mode: 'serial' })
      const shared: { page?: Page } = {}
      test.beforeAll(async ({ browser }, testInfo) => {
        if (testInfo.project.name !== 'phone') return
        // Not the `page` fixture, which lives for one test; `browser.newPage` takes the project's use options.
        shared.page = await browser.newPage()
        await openWithScenes(shared.page, hellfest.id)
      })
      test.afterAll(async () => {
        await shared.page?.context().close()
      })

      // Given the phone calendar with Hellfest's scene drawn
      // When the user taps the Hellfest bar
      // Then the pointer reaches the bar and its card opens
      test('tapping a bar over its scene opens the card', async () => {
        const page = shared.page!
        const bar = bars(page, hellfest.id).first()
        expect(await hitAt(page, await center(bar))).toEqual({ inOverlay: false, festivalId: hellfest.id })
        await bar.tap()
        await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(dialog(page)).toHaveCount(0)
      })

      // Given the phone calendar with the scenes drawn
      // When the user taps Tue 6 then Thu 8 July
      // Then the add form opens with those dates
      test('two-tap range selection opens the prefilled form over the scenes', async () => {
        const page = shared.page!
        await scrollToWeek(page, '2027-06-28')
        await dayCell(page, '2027-07-06').tap()
        await expect(page.getByText('Choisis le dernier jour')).toBeVisible()
        await expect(dayCell(page, '2027-07-06')).toHaveClass(/range-start/)
        await dayCell(page, '2027-07-08').tap()

        const form = dialog(page)
        await expect(form.getByLabel('Date de début', { exact: true })).toHaveValue('2027-07-06')
        await expect(form.getByLabel('Date de fin', { exact: true })).toHaveValue('2027-07-08')
      })
    })
  })
})
