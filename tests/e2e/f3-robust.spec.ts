import { expect, test, type Page } from '@playwright/test'
import { SAND } from '../../src/domain/golden-hour'
import { festivals, seed } from './fixtures'
import {
  bars,
  calendarReady,
  disableWebGL,
  driveUntil,
  holdCalendar,
  holdSceneEngine,
  hoverStage,
  loseContext,
  overlay,
  rafCallsOver500ms,
  restoreContext,
  sceneStages,
  sceneState,
  scenesReady,
  scrollAndAwait,
  scroller,
  scrollTop,
  scrollToWeek,
  setTabHidden,
  storedData,
  trackSceneEngineRequests,
  type SceneEngineRequest,
} from './helpers'
import { newDevice } from './supabase-mock'

// T056 (003 Story 4): calm and robust scenes (FR-023 to FR-027, SC-010). States are read on the
// `scene-overlay` root (data-model.md "Runtime state"), never on the canvas pixels, but for
// `cellsShowingPixels` and `pictureAroundNudge` (pictures the markers cannot see).

const stageMarkers = (page: Page) => page.getByTestId('scene-stage')

// Hellfest week: stages on 14–20 June 2027. March 2028 holds no festival at all, so a viewport
// starting there shows no stage (the range reaches ~18 months ahead of SEED_NOW).
const HELLFEST_WEEK = '2027-06-14'
// Nuits sonores and Hellfest's first days: five stages on a phone, two of them decor only (capture 24).
const JUNE_WEEK = '2027-06-07'
const EMPTY_WEEK = '2028-03-06'
const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex], [contenteditable]'

async function openApp(page: Page, webgl = true) {
  await seed(page, { webgl })
  await page.goto('/')
  await calendarReady(page)
}

/** `work` with its outcome as text (never rejects) and whether it has settled yet. */
function tracked(work: Promise<unknown>): { outcome: Promise<string>; settled: () => boolean } {
  let settled = false
  const outcome = work
    .then(
      () => 'done',
      (error: Error) => `failed: ${error.message}`,
    )
    .finally(() => {
      settled = true
    })
  return { outcome, settled: () => settled }
}

/**
 * With the calendar held (`caught`), waits 7 s of page time past the held request and the page's `load`
 * (where a mount wait after `goto`/`reload` starts), then checks `wait` is still waiting: a wait on
 * the 5 s `expect` default has given up by then, with 2 s to spare for a loaded machine.
 */
async function outlastExpectDefault(page: Page, caught: Promise<void>, wait: { settled: () => boolean }) {
  await caught
  await page.waitForLoadState('load')
  // `seed` freezes `Date`, not `performance.now`: the page's own clock counts the hold.
  const since = await page.evaluate(() => performance.now())
  await page.waitForFunction((start) => performance.now() > start + 7_000, since)
  expect(wait.settled(), 'the mount wait must outlast the 5 s expect default').toBe(false)
  await expect(page.locator('[data-testid="festival-bar"]')).toHaveCount(0)
}

/** Puts `monday`'s week on top and waits until the overlay has stage markers again. */
async function showStagedWeek(page: Page, monday: string) {
  await scrollToWeek(page, monday)
  await scenesReady(page)
  await expect.poll(async () => (await sceneStages(page)).length).toBeGreaterThan(0)
  await scenesReady(page)
}

/**
 * Dates of the fully visible day cells whose lower inner area differs from the first cell of the
 * same kind (weekday or weekend). On a viewport without festival every such area is plain cell
 * background, so any difference is a scene left on the canvas. It reads pixels: the stale picture is
 * invisible to the overlay markers (it is the bug the markers cannot see).
 */
async function cellsShowingPixels(page: Page): Promise<string[]> {
  const cells = await page.locator('[data-calendar-scroller]').evaluate((sc) => {
    const header = sc.querySelector('[role=columnheader]')
    const top = header?.getBoundingClientRect().bottom ?? sc.getBoundingClientRect().top
    const bottom = sc.getBoundingClientRect().bottom
    const all = [...sc.querySelectorAll<HTMLElement>('[role=cell][data-date]')]
      .map((el, i) => ({ date: el.dataset.date ?? '', weekend: i % 7 >= 5, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.top >= top - 1 && r.bottom <= bottom + 1)
    // One clip size for every cell, inside the narrowest one (a phone day is about 53 px, T129).
    const width = Math.min(96, Math.floor(Math.min(...all.map(({ r }) => r.width))) - 16)
    return all.map(({ date, weekend, r }) => ({ date, weekend, clip: { x: Math.ceil(r.left) + 8, y: Math.round(r.bottom) - 48, width, height: 32 } }))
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

/** Resolves after two animation frames of the page. */
function nextTwoFrames(page: Page): Promise<unknown> {
  return page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

/**
 * The scroller's picture, then its picture after a 1 px scroll down and back once the scenes are
 * ready again. A still picture reported ready is final: the two must be the same bytes (item 3).
 */
async function pictureAroundNudge(page: Page): Promise<{ before: Buffer; after: Buffer }> {
  const before = await scroller(page).screenshot({ animations: 'disabled' })
  const top = await scrollTop(page)
  for (const to of [top + 1, top]) {
    await scrollAndAwait(page, to)
    // The measure pass and its draw run on the frames after the scroll event.
    await nextTwoFrames(page)
    await scenesReady(page)
  }
  return { before, after: await scroller(page).screenshot({ animations: 'disabled' }) }
}

/** Animations of the header mandala that are still playing (finished ones are not returned). */
async function runningMandalaAnimations(page: Page): Promise<number> {
  const mandala = page.getByTestId('header-mandala')
  if ((await mandala.count()) === 0) return 0
  return mandala.evaluate((el) => el.getAnimations().filter((a) => a.playState === 'running').length)
}

/**
 * Opens the app with the page clock installed and paused (seed `clock: 'install'`, R12): frames run
 * only inside `runFor`, 16 ms apart, so the governor, which also counts late frames (T061), never
 * steps down because the machine is busy. These tests check pause and resume, not speed.
 */
async function openDriven(page: Page) {
  await seed(page, { webgl: true, clock: 'install' })
  await page.goto('/')
  // The calendar chunk arrives in real time (T062), not in page time: driving the clock to wait for
  // it spent the 50 steps before the fetch ended. Bars render without frames, so wait in real time.
  await calendarReady(page)
}

/**
 * On a touch device the boost (010) lands 300 ms of page time after the last layout: wait for it
 * before a snapshot of the stages, or the snapshot can be taken before it and differ later.
 */
async function boostSettled(page: Page) {
  if ((await overlay(page).getAttribute('data-boost-mode')) !== 'touch') return
  await driveUntil(page, async () => (await sceneStages(page)).some((s) => s.boosted), true)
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

/** `showDrivenWeek`, then the pointer on Hellfest's stage, which then runs at 30 (006 R8). */
async function showHoveredWeek(page: Page) {
  await showDrivenWeek(page, HELLFEST_WEEK)
  await hoverStage(page, festivals.hellfest.id, 0)
}

/** Stage identity without the governor-dependent character count. */
async function stageKeys(page: Page) {
  return (await sceneStages(page)).map(({ festivalId, segment, scene }) => ({ festivalId, segment, scene }))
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

// Desktop since 017: scenes run at every width (FR-032, T129), but only the print test checks a phone layout (@phone).
test.describe('robust scenes (reduced motion)', () => {

  // 017: these checks share one page load, in this order: the two that watch from navigation first,
  // the accessibility one last (its oracle removes the overlay). Serial, on a page made in `beforeAll`
  // by `newDevice` (the project's viewport, locale, zone and reduced motion): the `page` fixture lives
  // for one test only.
  test.describe('on one page load', () => {
    test.describe.configure({ mode: 'serial' })
    let page: Page
    let requests: SceneEngineRequest[] = []
    // Stamped node-side like `startedAt`: the page clock is faked by seed(), and its fake
    // `performance` has no resource timing to compare with.
    let firstBarAt: number | null = null

    test.beforeAll(async ({ browser }, testInfo) => {
      page = await (await newDevice(browser, testInfo)).newPage()
      requests = trackSceneEngineRequests(page)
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
      await watchLoader(page)
      await openApp(page)
    })

    test.afterAll(async () => {
      await page?.context().close()
    })

    // Given the engine requests are tracked from navigation
    // When the calendar opens
    // Then the first engine request starts after the first festival bar is visible (R11)
    test('the engine loads after the first festival bar is visible', async () => {
      await scenesReady(page)
      expect(firstBarAt).not.toBeNull()
      expect(requests.length).toBeGreaterThan(0)
      expect(requests[0].startedAt).toBeGreaterThanOrEqual(firstBarAt!)
    })

    // Given reduced motion (config default), desktop
    // When the app opens and the scenes are ready
    // Then the loader never entered the DOM and nothing is busy
    test('reduced motion never shows the loader', async () => {
      await scenesReady(page)
      expect(await loaderSeen(page)).toBe(false)
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
    })

    // Given the browser asks for reduced motion (config default)
    // When the calendar shows Hellfest's week
    // Then scenes are still and ready, and the header mandala does not turn
    test('reduced motion gives still scenes and a still mandala', async () => {
      await showStagedWeek(page, HELLFEST_WEEK)
      expect(await sceneState(page)).toBe('still')
      await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'true')
      await expect.poll(() => runningMandalaAnimations(page)).toBe(0)
    })

    // Given still scenes on Hellfest's week (T059)
    // When the tab is hidden, then shown again
    // Then the overlay reads paused, then still and ready with the same stages
    test('a hidden tab pauses the still scenes and showing it brings them back', async () => {
      expect(await sceneState(page)).toBe('still')
      const before = await stageKeys(page)

      await setTabHidden(page, true)
      await expect(overlay(page)).toHaveAttribute('data-scene-state', 'paused')
      await setTabHidden(page, false)
      await expect(overlay(page)).toHaveAttribute('data-scene-state', 'still')
      await scenesReady(page)
      expect(await stageKeys(page)).toEqual(before)
    })

    // Given still scenes on Hellfest's week
    // When the WebGL context is lost, then restored
    // Then the overlay reads lost without stages, then still and ready with the same stages, no reload
    test('context loss hides scenes and restore brings them back without reload', async () => {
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

    // Given scenes drawn on Hellfest's week
    // When assistive technologies read the calendar
    // Then the scene elements are aria-hidden, hold nothing focusable and add no accessibility node
    test('scenes stay out of the accessibility tree', async () => {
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

  // Given still scenes drawn on Hellfest's week (T078 regression: ghost scenes on empty weeks)
  // When the calendar scrolls to a week far from any festival
  // Then the overlay reads paused and ready, and no day cell shows a picture: the canvas is cleared, not left with the last scenes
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

  // Given still scenes on the June week (capture 24: five stages on a phone, two decor only), reported ready
  // When the calendar scrolls 1 px down and back
  // Then the picture is the same: no stage was left drawn directly, its still unpainted, at readiness
  test('a still picture reported ready does not change on a 1 px scroll and back', { tag: '@phone' }, async ({ page }) => {
    await openApp(page)
    await scrollToWeek(page, JUNE_WEEK)
    await scenesReady(page)
    await expect.poll(async () => (await sceneStages(page)).some((s) => s.festivalId === festivals.nuitsSonores.id)).toBe(true)
    await scenesReady(page)
    // Touch (010): the boost lands 300 ms after the last layout; the picture waits for it.
    if ((await overlay(page).getAttribute('data-boost-mode')) === 'touch') {
      await expect.poll(async () => (await sceneStages(page)).some((s) => s.boosted)).toBe(true)
    }
    const { before, after } = await pictureAroundNudge(page)
    expect(after.equals(before), 'the picture changed after readiness').toBe(true)
  })

  // Given the scene engine held until the calendar shows the June week, so every stage is built and drawn in one draw
  // When the engine arrives and reports ready
  // Then more stages than one draw paints are all painted: a 1 px scroll and back changes no pixel
  test('stages all built in one draw are painted before the scenes are ready', async ({ page }) => {
    const engine = await holdSceneEngine(page)
    await openApp(page)
    await scrollToWeek(page, JUNE_WEEK)
    await expect(page.getByTestId('calendar-month-label')).toHaveText('juin 2027')
    await engine.release()
    await scenesReady(page)
    // Two stills are painted per draw (renderer PAINTS_PER_DRAW): three stages or more need later draws.
    expect((await sceneStages(page)).length).toBeGreaterThan(2)
    const { before, after } = await pictureAroundNudge(page)
    expect(after.equals(before), 'the picture changed after readiness').toBe(true)
  })

  // Given the calendar screen held past the 5 s `expect` default, as on a loaded machine
  // When the app opens through `openApp`
  // Then the open still waits for the first bar, and finishes once the calendar arrives (018 item 16)
  test('opening waits for a calendar that takes more than 5 s to mount', { tag: '@phone' }, async ({ page }) => {
    const calendar = await holdCalendar(page)
    const opening = tracked(openApp(page, false))
    await outlastExpectDefault(page, calendar.caught, opening)
    await calendar.release()
    expect(await opening.outcome).toBe('done')
  })

  // Given the app open, then reloaded with the calendar screen held past the 5 s `expect` default
  // When the mount wait runs again on the new document
  // Then it still waits, and the bars come back once the calendar arrives
  test('after a reload, the mount wait outlasts a calendar slower than 5 s', async ({ page }) => {
    await openApp(page, false)
    const calendar = await holdCalendar(page)
    const reopening = tracked(page.reload().then(() => calendarReady(page)))
    await outlastExpectDefault(page, calendar.caught, reopening)
    await calendar.release()
    expect(await reopening.outcome).toBe('done')
    await expect(bars(page, festivals.hellfest.id)).toHaveCount(2)
  })

  // Given scenes and the header mandala on screen
  // When the page is printed
  // Then neither the scene overlay nor the mandala is shown
  test('print hides the scenes and the mandala', { tag: '@phone' }, async ({ page }, testInfo) => {
    await openApp(page)
    await scenesReady(page)
    await expect(overlay(page)).toBeVisible()
    // The header mandala is hidden under 700 px (f3-identity): the phone checks the overlay only.
    const mandala = testInfo.project.name === 'desktop'
    if (mandala) await expect(page.getByTestId('header-mandala')).toBeVisible()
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
      // Reads a CSS token only: no scene engine to start (017).
      await openApp(page, false)
      const background = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--background').trim().toUpperCase(),
      )
      expect(background).toBe(SAND)
    })
  })
})

test.describe('robust scenes (motion allowed)', () => {
  test.use({ reducedMotion: 'no-preference' })

  // 017: the five checks share one page load (Hellfest's stage running under the pointer), the
  // slow-frames one last (it wraps `performance.now`). Serial, on a page made by `newDevice`, which
  // passes the project's `reducedMotion: 'reduce'` explicitly: motion is allowed again by `emulateMedia`.
  test.describe.configure({ mode: 'serial' })
  let page: Page

  test.beforeAll(async ({ browser }, testInfo) => {
    page = await (await newDevice(browser, testInfo)).newPage()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openDriven(page)
    await showHoveredWeek(page)
  })

  test.afterAll(async () => {
    await page?.context().close()
  })

  // Given Hellfest's stage running under the pointer
  // When the tab is hidden, then shown again
  // Then the overlay reads paused, then running with the very same stages (resumes where it was)
  test('a hidden tab pauses the scenes and showing it resumes them', async () => {
    await driveUntil(page, () => sceneState(page), 'running')
    await boostSettled(page)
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
  test('a week without festival pauses the running scenes', async () => {
    await driveUntil(page, () => sceneState(page), 'running')

    await scrollToWeek(page, EMPTY_WEEK)
    await driveUntil(page, () => sceneState(page), 'paused')
    await showDrivenWeek(page, HELLFEST_WEEK)
    await driveUntil(page, () => sceneState(page), 'running')
  })

  // Given Hellfest's stage running under the pointer (T059, SC-010)
  // When the system asks for reduced motion while the page is open, then stops asking
  // Then the scenes turn still and back to running, on the same canvas and with the same stages
  test('a live reduced-motion change turns the scenes still and back without a new context', async () => {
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
  test('paused and still scenes request no animation frame', async () => {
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
    // Still pictures are painted a few per frame until ready (item 3); frames stop then.
    await driveUntil(page, () => overlay(page).getAttribute('data-scenes-ready'), 'true')
    expect(await rafCallsOver500ms(page)).toBe(0)
  })

  // Given a hovered stage running at 30, every draw costing more than its 13 ms budget (006 R8)
  // When the governor has seen about two seconds of slow frames
  // Then the scenes go still (level 2) at once: no 3-character level any more (FR-001)
  test('slow frames turn the scenes still, with every character kept', async () => {
    // The test before left the system asking for reduced motion; the empty-week scroll may have
    // moved the stage from under the pointer, so hover it again (the governor test needs 30 fps).
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await hoverStage(page, festivals.hellfest.id, 0)
    await driveUntil(page, () => sceneState(page), 'running')
    const canvas = page.getByTestId('scene-canvas')
    await expect(canvas).toHaveAttribute('data-scene-detail', '0')
    const characters = Math.max(...(await sceneStages(page)).map((s) => s.characters))
    expect(characters).toBeGreaterThan(1)

    // Frames are counted, not timed: the paused clock ticks rAF every 16 ms only inside runFor, and
    // each performance.now() call jumps 20 ms, so every draw costs at least 20 ms, over 40 % of the
    // hovered 33 ms period: the average passes the budget within ~12 frames, then 2 s of them step down.
    await page.evaluate(() => {
      const fake = performance.now.bind(performance)
      let calls = 0
      performance.now = () => fake() + 20 * ++calls
    })
    await page.clock.runFor(1000)
    await expect(canvas).toHaveAttribute('data-scene-detail', '0')
    await page.clock.runFor(3000)
    await expect(canvas).toHaveAttribute('data-scene-detail', '2')
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'still')
    await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'true')
    expect(Math.max(...(await sceneStages(page)).map((s) => s.characters))).toBe(characters)
  })
})

test.describe('robust calendar on phone', { tag: '@phone' }, () => {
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
  // Then scenes read unsupported and ready without a canvas, the card opens, a festival saves, no side scroll
  test('without WebGL everything works', async ({ page }) => {
    await disableWebGL(page)
    await openApp(page)
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'unsupported')
    await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'true')
    await expect(page.getByTestId('scene-canvas')).toHaveCount(0)
    await cardOpensFromBar(page)
    await addFestivalSaves(page)
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
  })
})

// T082 (owner decision 2026-11-28, SC-011 note): a festive full-page loader covers the first load
// until the scenes are ready, 5 s at most. It never takes the pointer and never shows under reduced
// motion or once WebGL is known missing; phones get it too since T129.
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
  const engine = await holdSceneEngine(page)
  await openDriven(page)
  return engine.release
}

const loaderSeen = (page: Page) =>
  page.evaluate(() => (window as Window & { __fftLoaderSeen?: boolean }).__fftLoaderSeen)

test.describe('festive page loader (motion allowed)', () => {
  test.use({ reducedMotion: 'no-preference' })

  // Given motion allowed, with the page clock paused so the scenes cannot draw yet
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
