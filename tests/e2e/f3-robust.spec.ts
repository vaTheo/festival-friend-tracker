import { expect, test, type Page } from '@playwright/test'
import { SAND } from '../../src/domain/golden-hour'
import { festivals, seed, SEED_NOW } from './fixtures'
import {
  bars,
  disableWebGL,
  loseContext,
  restoreContext,
  sceneStages,
  sceneState,
  scenesReady,
  scrollToWeek,
  storedData,
  trackSceneEngineRequests,
} from './helpers'

// T056 (003 Story 4): calm and robust scenes (FR-023 to FR-027, SC-010). States are read on the
// `scene-overlay` root (data-model.md "Runtime state"), never on the canvas pixels.

const overlay = (page: Page) => page.getByTestId('scene-overlay')
const stageMarkers = (page: Page) => page.getByTestId('scene-stage')

// Hellfest week: stages on 14–20 June 2027. March 2028 holds no festival at all, so a viewport
// starting there shows no stage (the range reaches ~18 months ahead of SEED_NOW).
const HELLFEST_WEEK = '2027-06-14'
const EMPTY_WEEK = '2028-03-06'
const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex], [contenteditable]'

async function openApp(page: Page) {
  await seed(page)
  await page.goto('/')
  await expect(bars(page, festivals.hellfest.id).first()).toBeAttached()
}

/** Puts `monday`'s week on top and waits until the overlay has stage markers again. */
async function showStagedWeek(page: Page, monday: string) {
  await scrollToWeek(page, monday)
  await expect.poll(async () => (await sceneStages(page)).length).toBeGreaterThan(0)
  await scenesReady(page)
}

/** Animations of the header mandala that are still playing (finished ones are not returned). */
async function runningMandalaAnimations(page: Page): Promise<number> {
  const mandala = page.getByTestId('header-mandala')
  if ((await mandala.count()) === 0) return 0
  return mandala.evaluate((el) => el.getAnimations().filter((a) => a.playState === 'running').length)
}

/** Fakes a tab switch: Playwright has no API to hide a page, so the document reports it. */
async function setTabHidden(page: Page, hidden: boolean) {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') })
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

/** Opens the Hellfest card from its bar, checks it, and closes it. */
async function cardOpensFromBar(page: Page) {
  await bars(page, festivals.hellfest.id).first().click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Hellfest' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
}

/** Adds "Garorock" through the form and checks it was stored. */
async function addFestivalSaves(page: Page) {
  await page.getByRole('button', { name: 'Ajouter un festival' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Nom', { exact: true }).fill('Garorock')
  await form.getByLabel('Date de début', { exact: true }).fill('2027-06-24')
  await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-27')
  await form.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(form).toBeHidden()
  expect((await storedData(page)).festivals.map((f) => f.name)).toContain('Garorock')
}

test.describe('robust scenes on desktop (reduced motion)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'scenes run from 768 px; the phone project is checked below')
  })

  // Given the browser asks for reduced motion (config default)
  // When the calendar shows Hellfest's week
  // Then scenes are still and ready, and the header mandala does not turn
  test('reduced motion gives still scenes and a still mandala', async ({ page }) => {
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    expect(await sceneState(page)).toBe('still')
    await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'true')
    await expect.poll(() => runningMandalaAnimations(page)).toBe(0)
  })

  // Given a browser without WebGL
  // When the calendar opens
  // Then the overlay is unsupported and ready, no canvas, no message, and the calendar works
  test('without WebGL the calendar works and shows nothing about it', async ({ page }) => {
    await disableWebGL(page)
    await openApp(page)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'unsupported')
    await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'true')
    await expect(page.getByTestId('scene-canvas')).toHaveCount(0)
    await expect(page.locator('[data-sonner-toast]')).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await cardOpensFromBar(page)
    await addFestivalSaves(page)
    // Nothing retried behind the user's back: still no canvas after the edits.
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'unsupported')
    await expect(page.getByTestId('scene-canvas')).toHaveCount(0)
  })

  // Given still scenes on Hellfest's week
  // When the WebGL context is lost, then restored
  // Then the overlay reads lost without stages, then still and ready with the same stages, no reload
  test('context loss hides scenes and restore brings them back without reload', async ({ page }) => {
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    const before = (await sceneStages(page)).map(({ festivalId, segment, kind }) => ({ festivalId, segment, kind }))
    // A reload would drop this marker: it proves the scenes came back in the same document.
    await page.evaluate(() => ((window as Window & { __fftNoReload?: boolean }).__fftNoReload = true))

    await loseContext(page)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'lost')
    await expect(stageMarkers(page)).toHaveCount(0)

    await restoreContext(page)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'still')
    await scenesReady(page)
    const after = (await sceneStages(page)).map(({ festivalId, segment, kind }) => ({ festivalId, segment, kind }))
    expect(after).toEqual(before)
    expect(await page.evaluate(() => (window as Window & { __fftNoReload?: boolean }).__fftNoReload)).toBe(true)
  })

  // Given still scenes
  // When the calendar scrolls to a week far from any festival
  // Then the overlay reads paused and ready
  test('a week without festival pauses the still scenes', async ({ page }) => {
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    await scrollToWeek(page, EMPTY_WEEK)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'paused')
    await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'true')
  })

  // Given scenes drawn on Hellfest's week
  // When assistive technologies read the calendar
  // Then the scene elements are aria-hidden, hold nothing focusable and add no accessibility node
  test('scenes stay out of the accessibility tree', async ({ page }) => {
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    for (const id of ['scene-overlay', 'card-stage']) {
      const el = page.getByTestId(id)
      // The card stage arrives with Story 5; until then there is nothing to check.
      if ((await el.count()) === 0) continue
      await expect(el).toHaveAttribute('aria-hidden', 'true')
      await expect(el.locator(FOCUSABLE)).toHaveCount(0)
    }
    const calendar = page.getByTestId('calendar')
    const withScenes = await calendar.ariaSnapshot()
    expect(withScenes).not.toMatch(/scene|canvas|presentation/i)
    // Oracle: removing the overlay must not change what assistive technologies read.
    await overlay(page).evaluate((el) => el.remove())
    expect(await calendar.ariaSnapshot()).toBe(withScenes)
  })

  // Given the engine requests are tracked from navigation
  // When the calendar opens
  // Then the first engine request starts after the first festival bar is visible (R11)
  test('the engine loads after the first festival bar is visible', async ({ page }) => {
    const requests = trackSceneEngineRequests(page)
    // Stamped node-side like `startedAt`: the page clock is faked by seed(), and its fake
    // `performance` has no resource timing to compare with.
    let firstBarAt: number | null = null
    await page.exposeFunction('__fftBarVisible', () => {
      firstBarAt ??= Date.now()
    })
    await page.addInitScript(() => {
      const win = window as Window & { __fftBarVisible?: () => void }
      const observer = new MutationObserver(() => {
        const bar = document.querySelector('[data-testid="festival-bar"]')
        if (!bar?.checkVisibility({ visibilityProperty: true })) return
        observer.disconnect()
        win.__fftBarVisible?.()
      })
      observer.observe(document, { childList: true, subtree: true, attributes: true })
    })
    await openApp(page)
    await scenesReady(page)
    expect(firstBarAt).not.toBeNull()
    expect(requests.length).toBeGreaterThan(0)
    expect(requests[0].startedAt).toBeGreaterThanOrEqual(firstBarAt!)
  })

  // Given scenes and the header mandala on screen
  // When the page is printed
  // Then neither the scene overlay nor the mandala is shown
  test('print hides the scenes and the mandala', async ({ page }) => {
    await openApp(page)
    await scenesReady(page)
    await expect(overlay(page)).toBeVisible()
    await expect(page.getByTestId('header-mandala')).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    await expect(overlay(page)).toBeHidden()
    await expect(page.getByTestId('header-mandala')).toBeHidden()
  })

  test.describe('dark system theme', () => {
    test.use({ colorScheme: 'dark' })

    // Given the system asks for a dark theme
    // When the app opens
    // Then the Golden Hour sand background stays (no dark variant in 003)
    test('keeps the sand background', async ({ page }) => {
      await openApp(page)
      const background = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--background').trim().toUpperCase(),
      )
      expect(background).toBe(SAND)
    })
  })
})

test.describe('robust scenes on desktop (motion allowed)', () => {
  test.use({ reducedMotion: 'no-preference' })
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'scenes run from 768 px')
  })

  // Given running scenes on Hellfest's week
  // When the tab is hidden, then shown again
  // Then the overlay reads paused, then running with the very same stages (resumes where it was)
  test('a hidden tab pauses the scenes and showing it resumes them', async ({ page }) => {
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'running')
    const before = await sceneStages(page)

    await setTabHidden(page, true)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'paused')
    await setTabHidden(page, false)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'running')
    expect(await sceneStages(page)).toEqual(before)
  })

  // Given running scenes on Hellfest's week
  // When the calendar scrolls to a week without festival, then back
  // Then the overlay reads paused, then running again
  test('a week without festival pauses the running scenes', async ({ page }) => {
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'running')

    await scrollToWeek(page, EMPTY_WEEK)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'paused')
    await showStagedWeek(page, HELLFEST_WEEK)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'running')
  })

  // Given running scenes whose every draw costs more than the 12 ms budget
  // When the governor has seen enough slow frames
  // Then level 1 caps each stage at 3 characters, and level 2 turns the scenes still
  test('slow frames step the detail down to 3 characters, then to still mode', async ({ page }) => {
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'running')
    const canvas = page.getByTestId('scene-canvas')
    await expect(canvas).toHaveAttribute('data-scene-detail', '0')
    expect(Math.max(...(await sceneStages(page)).map((s) => s.characters))).toBeGreaterThan(3)

    // Frames are counted, not timed: the page clock, installed and paused now, ticks rAF every 16 ms
    // only inside runFor, and each performance.now() call jumps 1 s, so every draw is over budget.
    await page.clock.install({ time: SEED_NOW })
    await page.clock.pauseAt(SEED_NOW.getTime() + 1000)
    await page.evaluate(() => {
      const fake = performance.now.bind(performance)
      let calls = 0
      performance.now = () => fake() + 1000 * ++calls
    })
    // Level 0 draws every 32 ms: 30 slow frames take 960 ms; 1.5 s is far from the 30 more frames
    // at 48 ms (1440 ms) that level 1 needs before level 2.
    await page.clock.runFor(1500)
    await expect(canvas).toHaveAttribute('data-scene-detail', '1')
    await expect.poll(async () => Math.max(...(await sceneStages(page)).map((s) => s.characters))).toBeLessThanOrEqual(3)
    await page.clock.runFor(2000)
    await expect(canvas).toHaveAttribute('data-scene-detail', '2')
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'still')
    await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'true')
  })
})

test.describe('robust calendar on phone', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone-only contract')
  })

  // Given the phone under reduced motion
  // When the app opens
  // Then the header mandala, if displayed, does not turn
  test('reduced motion keeps the mandala still', async ({ page }) => {
    await openApp(page)
    await expect.poll(() => runningMandalaAnimations(page)).toBe(0)
  })

  // Given a phone browser without WebGL
  // When the calendar is used
  // Then scenes read off (engine never imported), the card opens, a festival saves, no side scroll
  test('without WebGL everything works and the engine is never requested', async ({ page }) => {
    const requests = trackSceneEngineRequests(page)
    await disableWebGL(page)
    await openApp(page)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'off')
    await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'true')
    await cardOpensFromBar(page)
    await addFestivalSaves(page)
    expect(requests).toEqual([])
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
  })
})
