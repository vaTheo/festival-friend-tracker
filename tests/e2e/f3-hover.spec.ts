import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festivals, hellfestOnlyData, seed, seedData } from './fixtures'
import {
  bars,
  calmScenes,
  drag,
  driveUntil,
  hoverUntilActive,
  onBar,
  sameSpotIn,
  sceneStages,
  sceneState,
  scrollToWeek,
  stageActive,
  storedData,
  storedFestival,
} from './helpers'

// T090 (003 Story 2, owner idea for performance): on desktop a calendar stage animates only while the
// pointer is over it, every stage plays for ~2.5 s after the first ready (intro), and a new festival
// plays once with its sunrise. Read on the overlay root and the stage markers (`data-stage-active`).

test.use({ reducedMotion: 'no-preference' })

const hellfest = festivals.hellfest
const HELLFEST_WEEK = '2027-06-14'
const overlay = (page: Page) => page.getByTestId('scene-overlay')

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'scenes and hover are desktop only')
})

/**
 * Paused clock (R12), Hellfest's stage drawn and ready. `calm` ends the intro with a press as soon as
 * the calendar shows (cheaper still boot frames), then waits until all is still. With the full seed
 * Hellfest's week is scrolled to the top; `hellfestOnlyData` shows it at load with no other stage to
 * build or draw, for a test where no other stage matters (T093).
 */
async function openOnHellfest(page: Page, calm = true, data: AppData = seedData) {
  await seed(page, { clock: 'install', data })
  await page.goto('/')
  // The pointer rests on the header: nothing is hovered unless a test says so.
  await page.mouse.move(1, 1)
  await driveUntil(page, () => bars(page, hellfest.id).count().then((n) => n > 0), true)
  if (calm) await calmScenes(page)
  if (data !== hellfestOnlyData) await scrollToWeek(page, HELLFEST_WEEK)
  await driveUntil(
    page,
    async () =>
      (await sceneStages(page)).some((s) => s.festivalId === hellfest.id) &&
      (await overlay(page).getAttribute('data-scenes-ready')) === 'true',
    true,
  )
  if (calm) await driveUntil(page, () => sceneState(page), 'still', 10)
}

/** Marker keys (`festivalId:segment`) of the stages animating now. */
async function activeStages(page: Page): Promise<string[]> {
  return (await sceneStages(page)).filter((s) => s.active).map((s) => `${s.festivalId}:${s.segment}`)
}

// Given the calendar just opened with motion allowed
// When the scenes are first ready
// Then every visible stage animates (intro), and without any hover they all settle to still
test('every stage plays for the intro, then the calendar settles still', async ({ page }) => {
  await openOnHellfest(page, false)
  const stages = await sceneStages(page)
  expect(stages.length).toBeGreaterThan(1)
  expect(stages.every((s) => s.active), 'intro: every stage active').toBe(true)
  expect(await sceneState(page)).toBe('running')

  // Past the intro in one jump (performance.now based): 25 steps of every stage live cost ~20 s
  // of SwiftShader under six workers; the ease-out after it is still driven frame by frame.
  await page.clock.fastForward(2500)
  await driveUntil(page, () => sceneState(page), 'still', 10)
  expect(await activeStages(page)).toEqual([])
})

// Given the calendar settled still after its intro
// When the pointer rests on Hellfest's stage, then leaves the calendar
// Then only that stage animates; on leave it keeps moving while it eases back, then all is still
test('the hovered stage alone animates and eases back to still on leave', async ({ page }) => {
  await openOnHellfest(page)

  await hoverUntilActive(page, hellfest.id, 0)
  expect(await sceneState(page)).toBe('running')
  // Fully awake (it wakes in ~0.3 s) before the pointer leaves.
  await page.clock.runFor(500)

  await page.mouse.move(1, 1)
  await page.clock.runFor(100)
  // Not a hard freeze: 100 ms after the leave it is still easing out.
  expect(await sceneState(page)).toBe('running')
  expect(await stageActive(page, hellfest.id)).toBe(true)
  await driveUntil(page, () => sceneState(page), 'still', 10)
  expect(await activeStages(page)).toEqual([])
})

// Given the calendar settled still, the pointer off the calendar
// When a festival is added in the week on screen
// Then its stage plays with the sunrise without any hover, then settles still
test('a newly added festival plays its scene once without hover', async ({ page }) => {
  await seed(page, { clock: 'install' })
  await page.goto('/')
  await page.mouse.move(1, 1)
  await driveUntil(page, () => bars(page, hellfest.id).count().then((n) => n > 0), true)
  await calmScenes(page)
  await page.mouse.move(1, 1)
  await driveUntil(page, async () => (await sceneStages(page)).length > 0 && (await overlay(page).getAttribute('data-scenes-ready')) === 'true', true)
  await driveUntil(page, () => sceneState(page), 'still', 10)

  await page.getByRole('button', { name: 'Ajouter un festival' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Nom', { exact: true }).fill('Fête du Soleil')
  await form.getByLabel('Date de début', { exact: true }).fill('2027-06-02')
  await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-04')
  await form.getByRole('button', { name: 'Enregistrer' }).click()
  await page.mouse.move(1, 1)
  const id = (await storedData(page)).festivals.find((f) => f.name === 'Fête du Soleil')?.id
  expect(id, 'festival saved').toBeTruthy()

  await driveUntil(page, () => stageActive(page, id!), true)
  expect(await activeStages(page)).toEqual([`${id}:0`])
  // The ~3 s play in one jump, then its ease-out frame by frame (as for the intro).
  await page.clock.fastForward(3000)
  await driveUntil(page, () => sceneState(page), 'still', 10)
  expect(await stageActive(page, id!)).toBe(false)
})

// Given Hellfest's stage animated under the pointer
// When its bar is clicked, and later dragged a week later from the hovered stage
// Then the card opens, and the drag moves the festival: hover never takes the pointer from FullCalendar
test('hovering a stage keeps bar clicks and drags working', async ({ page }) => {
  await openOnHellfest(page, true, hellfestOnlyData)
  await hoverUntilActive(page, hellfest.id, 0)

  await bars(page, hellfest.id).first().click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Hellfest' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()

  await hoverUntilActive(page, hellfest.id, 0)
  const from = await onBar(page, hellfest.id, '2027-06-18')
  // Three moves are enough past FullCalendar's 5 px drag threshold; ten cost ~3 s under six workers.
  await drag(page, from, await sameSpotIn(page, from, '2027-06-18', '2027-06-25'), 3)
  await driveUntil(page, async () => (await storedFestival(page, hellfest.id)).startDate, '2027-06-25')
})
