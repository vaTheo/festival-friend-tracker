import { expect, test, type Page } from '@playwright/test'
import { FakeSupabase } from '../support/fake-supabase'
import { SEED_NOW, festivals, seed, seedData } from './fixtures'
import { bars, driveUntil, sceneStages, scenesReady, scrollToWeek } from './helpers'
import { fillFake, GROUP_CODE, openJoined, rpcCalls, withUuids } from './supabase-mock'

// 006 T124 (US4, FR-023 to FR-026a): the ambiance follows today's date, the card's "Avant" / "Pendant" /
// "Après" switch changes it for that festival on the card and the calendar, and the choice lives in
// page memory only. Hellfest runs Fri 18 to Mon 21 June 2027 and crosses a week boundary.

const dialog = (page: Page) => page.getByRole('dialog')
const cardStage = (page: Page) => dialog(page).getByTestId('card-stage')
const radio = (page: Page, name: string) => dialog(page).getByRole('radiogroup', { name: 'Ambiance' }).getByRole('radio', { name })
const hellfest = festivals.hellfest
const WEEK = '2027-06-14'

const DATES = [
  { label: 'avant', now: new Date(2027, 5, 10, 12), ambiance: 'before', button: 'Avant' },
  { label: 'pendant', now: new Date(2027, 5, 19, 12), ambiance: 'during', button: 'Pendant' },
  { label: 'après', now: new Date(2027, 5, 25, 12), ambiance: 'after', button: 'Après' },
] as const

async function openCard(page: Page) {
  await bars(page, hellfest.id).first().click()
  await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
}

/** Ambiances of every Hellfest stage on the calendar (desktop only: no scenes below 768 px). */
async function calendarAmbiances(page: Page): Promise<string[]> {
  return (await sceneStages(page)).filter((s) => s.festivalId === hellfest.id).map((s) => s.ambiance)
}

async function openApp(page: Page, now: Date) {
  await seed(page, { webgl: true, now })
  await page.goto('/')
  await expect(bars(page, hellfest.id).first()).toBeAttached()
}

test.describe('Feature 006 US4: the ambiance', () => {
  for (const { label, now, ambiance, button } of DATES) {
    // Given today is before, inside or after Hellfest
    // When its card opens
    // Then the card stage and the switch show the ambiance of the dates, and so does the calendar
    test(`follows the dates (${label})`, async ({ page }, testInfo) => {
      await openApp(page, now)
      if (testInfo.project.name === 'desktop') {
        await scrollToWeek(page, WEEK)
        await scenesReady(page)
        await expect.poll(() => calendarAmbiances(page)).toEqual([ambiance, ambiance])
      }
      await openCard(page)
      await expect(cardStage(page)).toHaveAttribute('data-ambiance', ambiance)
      await expect(radio(page, button)).toHaveAttribute('aria-checked', 'true')
      await expect(dialog(page).getByRole('radiogroup', { name: 'Ambiance' }).getByRole('radio')).toHaveCount(3)
      await expect(dialog(page).getByRole('radiogroup', { name: 'Ambiance' }).locator('[aria-checked="true"]')).toHaveCount(1)
    })
  }

  // Given today is before Hellfest
  // When "Après" is pressed in its card, the card closed, and the page reloaded
  // Then the card and the calendar showed "after" (only Hellfest, the others kept their dates), and the reload follows the dates again
  test('the switch updates the card and the calendar, a reload resets it', async ({ page }, testInfo) => {
    await openApp(page, DATES[0].now)
    await openCard(page)
    await radio(page, 'Après').click()
    await expect(radio(page, 'Après')).toHaveAttribute('aria-checked', 'true')
    await expect(radio(page, 'Avant')).toHaveAttribute('aria-checked', 'false')
    await expect(cardStage(page)).toHaveAttribute('data-ambiance', 'after')
    await radio(page, 'Pendant').click()
    await expect(cardStage(page)).toHaveAttribute('data-ambiance', 'during')
    await radio(page, 'Après').click()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    if (testInfo.project.name === 'desktop') {
      await scrollToWeek(page, WEEK)
      await scenesReady(page)
      await expect.poll(() => calendarAmbiances(page)).toEqual(['after', 'after'])
      const others = (await sceneStages(page)).filter((s) => s.festivalId !== hellfest.id).map((s) => s.ambiance)
      expect(others).not.toContain('after')
    }
    await page.reload()
    await expect(bars(page, hellfest.id).first()).toBeAttached()
    await openCard(page)
    await expect(cardStage(page)).toHaveAttribute('data-ambiance', 'before')
    await expect(radio(page, 'Avant')).toHaveAttribute('aria-checked', 'true')
  })

  // Given the switch in its card
  // When the arrow keys move the focus along the three buttons
  // Then each one selects its ambiance, and only the selected one is a tab stop
  test('the arrow keys move through the three ambiances', async ({ page }) => {
    await openApp(page, DATES[1].now)
    await openCard(page)
    await radio(page, 'Pendant').focus()
    await page.keyboard.press('ArrowRight')
    await expect(radio(page, 'Après')).toBeFocused()
    await expect(radio(page, 'Après')).toHaveAttribute('aria-checked', 'true')
    await expect(radio(page, 'Pendant')).toHaveAttribute('tabindex', '-1')
    await page.keyboard.press('ArrowRight')
    await expect(radio(page, 'Avant')).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(radio(page, 'Après')).toBeFocused()
    await expect(cardStage(page)).toHaveAttribute('data-ambiance', 'after')
  })

  // Given a switch to "Après" and back
  // When storage is read
  // Then every key of localStorage is exactly what it was before
  test('nothing is written to localStorage', async ({ page }) => {
    await openApp(page, DATES[0].now)
    const snapshot = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))
    await openCard(page)
    const before = await snapshot()
    await radio(page, 'Après').click()
    await expect(cardStage(page)).toHaveAttribute('data-ambiance', 'after')
    await radio(page, 'Pendant').click()
    await expect(cardStage(page)).toHaveAttribute('data-ambiance', 'during')
    expect(await snapshot()).toBe(before)
  })

  // Given a joined device
  // When the ambiance is switched
  // Then no push leaves for the group: the switch is not part of the data
  test('nothing is sent to the group', async ({ page }) => {
    const shared = withUuids(seedData)
    const id = shared.festivals.find((f) => f.name === 'Hellfest')!.id
    const fake = new FakeSupabase({ now: () => SEED_NOW.getTime() + 3_600_000 })
    fake.changeCode(GROUP_CODE)
    fillFake(fake, shared)
    await openJoined(page, fake, { data: shared, me: shared.people[0].id })
    await bars(page, id).first().click()
    await radio(page, 'Après').click()
    await expect(cardStage(page)).toHaveAttribute('data-ambiance', 'after')
    await page.clock.runFor(5_000)
    expect(rpcCalls(fake, 'fft_push')).toHaveLength(0)
  })
})

/** Fading flags of Hellfest's calendar stages (`data-fading`, FR-026a). */
async function calendarFades(page: Page): Promise<(string | null)[]> {
  return (await sceneStages(page)).filter((s) => s.festivalId === hellfest.id).map((s) => s.fading)
}

/** Paused clock, Hellfest's week on screen and drawn, its card open on "Avant". */
async function openDriven(page: Page) {
  await seed(page, { webgl: true, clock: 'install', now: DATES[0].now })
  await page.goto('/')
  await driveUntil(page, () => bars(page, hellfest.id).count().then((n) => n > 0), true)
  await scrollToWeek(page, WEEK)
  await driveUntil(page, () => calendarAmbiances(page), ['before', 'before'])
  await openCard(page)
  await driveUntil(page, () => cardStage(page).getAttribute('data-scenes-ready'), 'true')
}

// T125 review: the 0.3 s cross-fade seen from outside the engine (calendar markers, desktop only).
test.describe('Feature 006 US4: the cross-fade', () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'desktop', 'calendar scenes run from 768 px'))

  test.describe('motion allowed', () => {
    test.use({ reducedMotion: 'no-preference' })

    // Given Hellfest's stages drawn "before", motion allowed
    // When "Après" is pressed in its card
    // Then its calendar stages report a fade in flight, and none once the 0.3 s have passed
    test('a switch fades for about 0.3 s, then stops', async ({ page }) => {
      await openDriven(page)
      expect(await calendarFades(page)).toEqual([null, null])
      await radio(page, 'Après').click()
      await driveUntil(page, () => calendarFades(page), ['true', 'true'], 3)
      await expect.poll(() => calendarAmbiances(page)).toEqual(['after', 'after'])
      await driveUntil(page, () => calendarFades(page), [null, null], 5)
    })
  })

  // Given reduced motion (the default of these tests)
  // When "Après" is pressed
  // Then the stages switch at once: no fade is ever reported
  test('reduced motion switches without a fade', async ({ page }) => {
    await openDriven(page)
    await radio(page, 'Après').click()
    for (let i = 0; i < 4; i++) {
      await page.clock.runFor(100)
      expect(await calendarFades(page)).toEqual([null, null])
    }
    expect(await calendarAmbiances(page)).toEqual(['after', 'after'])
  })
})
