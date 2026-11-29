import { expect, test, type Page, type Route } from '@playwright/test'
import { SAND } from '../../src/domain/golden-hour'
import { festivals, seed } from './fixtures'
import {
  bars,
  disableWebGL,
  driveUntil,
  hoverStage,
  isSceneEngineRequest,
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

/**
 * Dates of the fully visible day cells whose lower inner area differs from the first cell of the
 * same kind (weekday or weekend). On a viewport without festival every such area is plain cell
 * background, so any difference is a scene left on the canvas. The only test reading pixels: the
 * stale picture is invisible to the overlay markers (it is the bug the markers cannot see).
 */
async function cellsShowingPixels(page: Page): Promise<string[]> {
  const cells = await page.locator('[data-calendar-scroller]').evaluate((sc) => {
    const header = sc.querySelector('[role=columnheader]')
    const top = header?.getBoundingClientRect().bottom ?? sc.getBoundingClientRect().top
    const bottom = sc.getBoundingClientRect().bottom
    return [...sc.querySelectorAll<HTMLElement>('[role=cell][data-date]')]
      .map((el, i) => ({ date: el.dataset.date ?? '', weekend: i % 7 >= 5, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.top >= top - 1 && r.bottom <= bottom + 1)
      .map(({ date, weekend, r }) => ({ date, weekend, clip: { x: r.left + 16, y: r.bottom - 48, width: 96, height: 32 } }))
  })
  const reference = new Map<boolean, Buffer>()
  const different: string[] = []
  for (const { date, weekend, clip } of cells) {
    const shot = await page.screenshot({ clip, animations: 'disabled' })
    const first = reference.get(weekend)
    if (!first) reference.set(weekend, shot)
    else if (!shot.equals(first)) different.push(date)
  }
  return different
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

/**
 * Opens the app with the page clock installed and paused (seed `clock: 'install'`, R12): frames run
 * only inside `runFor`, 16 ms apart, so the governor, which also counts late frames (T061), never
 * steps down because the machine is busy. These tests check pause and resume, not speed.
 */
async function openDriven(page: Page) {
  await seed(page, { clock: 'install' })
  await page.goto('/')
  await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
}

/** `showStagedWeek` on the paused clock: the measure pass and the draws need frames to run. */
async function showDrivenWeek(page: Page, monday: string) {
  await scrollToWeek(page, monday)
  await driveUntil(
    page,
    async () => (await sceneStages(page)).length > 0 && (await overlay(page).getAttribute('data-scenes-ready')) === 'true',
    true,
  )
}

/**
 * `showDrivenWeek`, then the pointer on Hellfest's stage: on desktop a stage animates only while
 * hovered (T090), so `running` lasts past the ~2.5 s intro.
 */
async function showHoveredWeek(page: Page) {
  await showDrivenWeek(page, HELLFEST_WEEK)
  await hoverStage(page, festivals.hellfest.id, 0)
}

/**
 * Counts the page's `requestAnimationFrame` calls while the paused clock runs 500 ms (≈ 31 frames).
 * Wraps the global after load: the engine looks it up on each call (renderer.ts `createFrameLoop`).
 */
async function rafCallsOver500ms(page: Page): Promise<number> {
  await page.evaluate(() => {
    const win = window as Window & { __fftRafCalls?: number }
    const first = win.__fftRafCalls === undefined
    win.__fftRafCalls = 0
    if (!first) return
    const original = window.requestAnimationFrame
    window.requestAnimationFrame = (cb) => {
      win.__fftRafCalls!++
      return original(cb)
    }
  })
  await page.clock.runFor(500)
  return page.evaluate(() => (window as Window & { __fftRafCalls?: number }).__fftRafCalls ?? 0)
}

/** Stage identity without the governor-dependent character count. */
async function stageKeys(page: Page) {
  return (await sceneStages(page)).map(({ festivalId, segment, kind }) => ({ festivalId, segment, kind }))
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
    const before = await stageKeys(page)
    // A reload would drop this marker: it proves the scenes came back in the same document.
    await page.evaluate(() => ((window as Window & { __fftNoReload?: boolean }).__fftNoReload = true))

    await loseContext(page)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'lost')
    await expect(stageMarkers(page)).toHaveCount(0)

    await restoreContext(page)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'still')
    await scenesReady(page)
    const after = await stageKeys(page)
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

  // Given still scenes drawn on Hellfest's week (T078 regression: ghost scenes on empty weeks)
  // When the calendar scrolls to a week far from any festival
  // Then no day cell shows a picture: the canvas is cleared, not left with the last scenes
  test('a week without festival shows no leftover scene', async ({ page }) => {
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    await scrollToWeek(page, EMPTY_WEEK)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'paused')
    await scenesReady(page)
    expect(await cellsShowingPixels(page)).toEqual([])
  })

  // Given still scenes, then an empty week, then scenes again, at 1920×1080
  // When the calendar scrolls to another empty week
  // Then the scenes came back in between and the second empty week is clean too
  test('scrolling between staged and empty weeks never leaves a scene behind at 1920×1080', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    await scrollToWeek(page, EMPTY_WEEK)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'paused')
    await showStagedWeek(page, HELLFEST_WEEK)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'still')
    await scrollToWeek(page, '2028-04-03')
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'paused')
    await scenesReady(page)
    expect(await cellsShowingPixels(page)).toEqual([])
  })

  // Given still scenes on Hellfest's week (T059)
  // When the tab is hidden, then shown again
  // Then the overlay reads paused, then still and ready with the same stages
  test('a hidden tab pauses the still scenes and showing it brings them back', async ({ page }) => {
    await openApp(page)
    await showStagedWeek(page, HELLFEST_WEEK)
    expect(await sceneState(page)).toBe('still')
    const before = await stageKeys(page)

    await setTabHidden(page, true)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'paused')
    await setTabHidden(page, false)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'still')
    await scenesReady(page)
    expect(await stageKeys(page)).toEqual(before)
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

  // Given Hellfest's stage running under the pointer
  // When the tab is hidden, then shown again
  // Then the overlay reads paused, then running with the very same stages (resumes where it was)
  test('a hidden tab pauses the scenes and showing it resumes them', async ({ page }) => {
    await openDriven(page)
    await showHoveredWeek(page)
    await driveUntil(page, () => sceneState(page), 'running')
    const before = await sceneStages(page)

    await setTabHidden(page, true)
    await driveUntil(page, () => sceneState(page), 'paused')
    await setTabHidden(page, false)
    await driveUntil(page, () => sceneState(page), 'running')
    expect(await sceneStages(page)).toEqual(before)
  })

  // Given Hellfest's stage running under the pointer
  // When the calendar scrolls to a week without festival, then back (the pointer stays put)
  // Then the overlay reads paused, then running again
  test('a week without festival pauses the running scenes', async ({ page }) => {
    await openDriven(page)
    await showHoveredWeek(page)
    await driveUntil(page, () => sceneState(page), 'running')

    await scrollToWeek(page, EMPTY_WEEK)
    await driveUntil(page, () => sceneState(page), 'paused')
    await showDrivenWeek(page, HELLFEST_WEEK)
    await driveUntil(page, () => sceneState(page), 'running')
  })

  // Given Hellfest's stage running under the pointer (T059, SC-010)
  // When the system asks for reduced motion while the page is open, then stops asking
  // Then the scenes turn still and back to running, on the same canvas and with the same stages
  test('a live reduced-motion change turns the scenes still and back without a new context', async ({ page }) => {
    await openDriven(page)
    await showHoveredWeek(page)
    await driveUntil(page, () => sceneState(page), 'running')
    const before = await stageKeys(page)
    // A new canvas (hence a new WebGL context) would not carry this marker.
    await page.getByTestId('scene-canvas').evaluate((el) => el.setAttribute('data-e2e-same-canvas', ''))

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await driveUntil(page, () => sceneState(page), 'still')
    await driveUntil(page, () => overlay(page).getAttribute('data-scenes-ready'), 'true')
    expect(await stageKeys(page)).toEqual(before)

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await driveUntil(page, () => sceneState(page), 'running')
    expect(await stageKeys(page)).toEqual(before)
    await expect(page.locator('[data-testid="scene-canvas"][data-e2e-same-canvas]')).toHaveCount(1)
  })

  // Given a stage running under the pointer (T059, SC-010)
  // When the tab is hidden, or the system asks for reduced motion
  // Then the engine requests no animation frame at all, not only reports paused or still
  test('paused and still scenes request no animation frame', async ({ page }) => {
    await openDriven(page)
    await showHoveredWeek(page)
    await driveUntil(page, () => sceneState(page), 'running')
    // Control: the counter does see the running loop.
    expect(await rafCallsOver500ms(page)).toBeGreaterThan(0)

    await setTabHidden(page, true)
    await driveUntil(page, () => sceneState(page), 'paused')
    expect(await rafCallsOver500ms(page)).toBe(0)

    await setTabHidden(page, false)
    await driveUntil(page, () => sceneState(page), 'running')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await driveUntil(page, () => sceneState(page), 'still')
    expect(await rafCallsOver500ms(page)).toBe(0)
  })

  // Given a hovered stage running, every draw costing more than the 12 ms budget
  // When the governor has seen enough slow frames
  // Then level 1 caps each stage at 3 characters, and level 2 turns the scenes still
  test('slow frames step the detail down to 3 characters, then to still mode', async ({ page }) => {
    await openDriven(page)
    await showHoveredWeek(page)
    await driveUntil(page, () => sceneState(page), 'running')
    const canvas = page.getByTestId('scene-canvas')
    await expect(canvas).toHaveAttribute('data-scene-detail', '0')
    expect(Math.max(...(await sceneStages(page)).map((s) => s.characters))).toBeGreaterThan(3)

    // Frames are counted, not timed: the paused clock ticks rAF every 16 ms only inside runFor, and
    // each performance.now() call jumps 20 ms, so every draw costs 20 ms: over the 12 ms budget, under
    // the 48 ms severe line that would skip level 1 (T061).
    await page.evaluate(() => {
      const fake = performance.now.bind(performance)
      let calls = 0
      performance.now = () => fake() + 20 * ++calls
    })
    // The average passes 12 ms on the 9th frame, so level 1 comes on the 38th: 1216 ms at 32 ms a
    // frame. Level 2 needs 38 more at 48 ms (1824 ms), far from the 1.5 s mark.
    await page.clock.runFor(1500)
    await expect(canvas).toHaveAttribute('data-scene-detail', '1')
    await driveUntil(page, async () => Math.max(...(await sceneStages(page)).map((s) => s.characters)) <= 3, true)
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

// T082 (owner decision 2026-11-28, SC-011 note): a festive full-page loader covers the first load
// until the scenes are ready, 5 s at most. It never takes the pointer and never shows on phone,
// under reduced motion or once WebGL is known missing.
const pageLoader = (page: Page) => page.getByTestId('page-loader')

/** Call before `page.goto`: records on `window` whether the page loader was ever in the DOM. */
async function watchLoader(page: Page) {
  await page.addInitScript(() => {
    const win = window as Window & { __fftLoaderSeen?: boolean }
    win.__fftLoaderSeen = false
    new MutationObserver(() => {
      if (document.querySelector('[data-testid="page-loader"]')) win.__fftLoaderSeen = true
    }).observe(document, { childList: true, subtree: true })
  })
}

/**
 * `openDriven` with the scene engine's requests held until the returned `release` is called: on the
 * paused clock the scenes could otherwise draw while the bars are being driven in.
 */
async function openWithEngineHeld(page: Page): Promise<() => Promise<void>> {
  const held: Route[] = []
  let released = false
  await page.route(
    (url) => isSceneEngineRequest(url.href),
    async (route) => {
      if (released) await route.continue()
      else held.push(route)
    },
  )
  await openDriven(page)
  return async () => {
    released = true
    await Promise.all(held.splice(0).map((route) => route.continue()))
  }
}

const loaderSeen = (page: Page) =>
  page.evaluate(() => (window as Window & { __fftLoaderSeen?: boolean }).__fftLoaderSeen)

test.describe('festive page loader on desktop (motion allowed)', () => {
  test.use({ reducedMotion: 'no-preference' })
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the loader waits for desktop scenes only')
  })

  // Given motion allowed on desktop, with the page clock paused so the scenes cannot draw yet
  // When the calendar has mounted, then the scenes get ready
  // Then the busy sunrise loader covers the page without taking the pointer, then leaves
  test('the loader covers the first load, then leaves once the scenes are ready', async ({ page }) => {
    const release = await openWithEngineHeld(page)
    const loader = pageLoader(page)
    await expect(loader).toBeVisible()
    await expect(loader).toHaveAttribute('role', 'status')
    await expect(loader).toHaveText('Le festival se prépare…')
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(1)
    await expect(loader.locator('svg[aria-hidden="true"]')).toHaveCount(1)
    expect(await loader.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')

    await release()
    await showDrivenWeek(page, HELLFEST_WEEK)
    await driveUntil(page, () => loader.count(), 0)
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  })

  // Given the loader on screen and the scenes still loading (paused clock)
  // When the user clicks a festival bar through it
  // Then the card opens from that very click and the loader steps aside, scenes still not ready
  test('a click goes through the loader to the calendar', async ({ page }) => {
    await openWithEngineHeld(page)
    await expect(pageLoader(page)).toBeVisible()
    await bars(page, festivals.hellfest.id).first().click()
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Hellfest' })).toBeVisible()
    // Clock still paused: the fade runs on its own, the scenes cannot have drawn yet.
    await expect(pageLoader(page)).toHaveCount(0)
    await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'false')
  })

  // Given scenes that never get ready (the engine chunk never answers)
  // When about 5 s of page time have passed
  // Then the loader is still there at 4.5 s and gone by 5 s: the page shows anyway
  test('the page shows anyway after 5 s when the scenes never get ready', async ({ page }) => {
    // Never released: the engine import hangs, so the overlay stays loading.
    await openWithEngineHeld(page)
    const loader = pageLoader(page)
    await expect(loader).toBeVisible()

    const elapsed = await page.evaluate(() => performance.now())
    await page.clock.runFor(Math.max(0, 4500 - elapsed))
    await expect(loader).toBeAttached()
    expect(await sceneState(page)).toBe('loading')
    await driveUntil(page, () => loader.count(), 0, 15)
    expect(await sceneState(page)).toBe('loading')
    await cardOpensFromBar(page)
  })

  // Given a desktop browser without WebGL, motion allowed
  // When the scenes report unsupported
  // Then the loader is gone at once (no fade to wait for) and the card opens
  test('without WebGL the loader leaves as soon as scenes are unsupported', async ({ page }) => {
    await disableWebGL(page)
    await openDriven(page)
    await driveUntil(page, () => sceneState(page), 'unsupported')
    await expect(pageLoader(page)).toHaveCount(0)
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
    await cardOpensFromBar(page)
  })
})

test.describe('festive page loader stays away', () => {
  // Given reduced motion (config default) on desktop, or a phone
  // When the app opens and the scenes are ready
  // Then the loader never entered the DOM and nothing is busy
  test('reduced motion and phone never show the loader', async ({ page }) => {
    await watchLoader(page)
    await openApp(page)
    await scenesReady(page)
    expect(await loaderSeen(page)).toBe(false)
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  })

  test.describe('motion allowed', () => {
    test.use({ reducedMotion: 'no-preference' })
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'desktop with motion shows the loader (above)')
    })

    // Given a phone with motion allowed (scenes are off below 768 px)
    // When the app opens
    // Then the loader never entered the DOM and a bar opens its card
    test('a phone never shows the loader, even with motion allowed', async ({ page }) => {
      await watchLoader(page)
      await openApp(page)
      await scenesReady(page)
      expect(await loaderSeen(page)).toBe(false)
      await cardOpensFromBar(page)
    })
  })
})
