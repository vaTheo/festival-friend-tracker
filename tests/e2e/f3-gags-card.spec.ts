import { expect, test, type Page } from '@playwright/test'
import { festivals, seed } from './fixtures'
import { bars, calmScenes, disableWebGL, driveUntil, hoverUntilActive, sceneStages, sceneState, scrollToWeek, type SceneStageMarker } from './helpers'

// T070 (003 Story 5): rare gags in the scenes (FR-031) and the festival card stage (FR-032, R15,
// contracts/ui-delta "Festival card stage"). No `src/domain/*` import: tests/e2e has no `@/` alias.

const dialog = (page: Page) => page.getByRole('dialog')
const cardStage = (page: Page) => dialog(page).getByTestId('card-stage')
const hellfest = festivals.hellfest
// Hellfest week: Hellfest's segment 0 has a river stage there on desktop (f3-scenes, f3-robust).
const HELLFEST_WEEK = '2027-06-14'
// The first gag of a stage is drawn in 20–60 s (scene-spec `gagSchedule`).
const FIRST_GAG_MAX_MS = 60_000
// data-model "Gags": each gag comes from its scene's kind. Mirror of `GAGS` in src/domain (asserted
// there by tests/unit/scene-spec.test.ts); a drift fails both.
const GAGS_BY_KIND: Record<string, string[]> = {
  dancefloor: ['confetti'],
  circus: ['slacklineFall', 'jugglerDrop'],
  river: ['cannonballSplash'],
}

const hellfestStage = async (page: Page): Promise<SceneStageMarker | undefined> =>
  (await sceneStages(page)).find((s) => s.festivalId === hellfest.id && s.segment === 0)

/**
 * Paused clock, Hellfest's week on top, and its stage drawn and ready in `state`. `running` puts the
 * pointer on the stage: a calendar stage animates, and plays its gags, only while hovered (T090).
 */
async function showHellfestStage(page: Page, state: 'running' | 'still'): Promise<SceneStageMarker> {
  await driveUntil(page, () => bars(page, hellfest.id).count().then((n) => n > 0), true)
  // No intro (T090): `running` must come from the hover, and still boot frames are cheap.
  await calmScenes(page)
  await scrollToWeek(page, HELLFEST_WEEK)
  await driveUntil(
    page,
    async () =>
      (await hellfestStage(page)) !== undefined &&
      (await page.getByTestId('scene-overlay').getAttribute('data-scenes-ready')) === 'true',
    true,
  )
  if (state === 'running') await hoverUntilActive(page, hellfest.id, 0)
  await driveUntil(page, () => sceneState(page), state)
  return (await hellfestStage(page))!
}

/**
 * Jumps the paused clock to the stage's first gag, then runs 500 ms. Engine time is the rAF timestamp
 * (page `performance.now()`, faked by `page.clock`) modulo 600 s, and the page has already run for a
 * while: jump by what is left, not by the whole `gagAt`, or the gag may be over when we look.
 */
async function playFirstGag(page: Page, stage: SceneStageMarker): Promise<string | null> {
  expect(stage.gagAt, 'data-gag-at on the stage').not.toBeNull()
  const at = stage.gagAt! * 1000
  const pageNow = await page.evaluate(() => performance.now())
  // A page opened on an advanced clock is already past `at`: jump to the same gag one 600 s loop
  // later (this exercises the modulo).
  const loops = Math.max(0, Math.ceil((pageNow - at) / 600_000))
  await page.clock.fastForward(at + loops * 600_000 - pageNow)
  await page.clock.runFor(500)
  return (await hellfestStage(page))?.gag ?? null
}

test.describe('Story 5 (003): rare gags, motion allowed', () => {
  test.use({ reducedMotion: 'no-preference' })
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'scenes run from 768 px')
  })

  // Given Hellfest's scene running under the pointer on the paused clock
  // When the clock reaches the stage's first gag
  // Then the marker reads a gag of the scene's kind, and it clears 3 s later
  test('a scene plays its first gag at data-gag-at', async ({ page }) => {
    await seed(page, { clock: 'install' })
    await page.goto('/')
    const stage = await showHellfestStage(page, 'running')
    expect(GAGS_BY_KIND[stage.kind], `gag of a ${stage.kind} stage`).toContain(await playFirstGag(page, stage))

    // 3 s more of page time, past the gag's end. Never runFor(600_000) here: running scenes would draw
    // 18 000 frames and the governor step down. A jump then 100 ms of frames: running every frame of
    // the 3 s took ~6 s of SwiftShader per run and timed the test out under six workers.
    await page.clock.fastForward(2900)
    await page.clock.runFor(100)
    expect((await hellfestStage(page))?.gag ?? null, 'data-gag cleared after the gag').toBeNull()
  })

  // Given a page opened on a clock already past every first gag (first gags fall in 20–60 s)
  // When Hellfest's stage, hovered, reaches its first gag one 600 s loop later
  // Then it plays a gag of its kind: engine time is the rAF time modulo 600 s. Reload identity of
  // data-gag-at is f3-scenes "reload gives identical stages"; one page load here, so the test stays
  // well under 30 s under six workers (two hovered runs in one test overran it after T090).
  test('a page opened past its first gag plays it one loop later', async ({ page }) => {
    await seed(page, { clock: 'install' })
    await page.clock.fastForward(FIRST_GAG_MAX_MS)
    await page.goto('/')
    const stage = await showHellfestStage(page, 'running')
    expect(await page.evaluate(() => performance.now()), 'page time past the first gag').toBeGreaterThan(stage.gagAt! * 1000)
    expect(GAGS_BY_KIND[stage.kind], `gag of a ${stage.kind} stage`).toContain(await playFirstGag(page, stage))
  })
})

test.describe('Story 5 (003): no gag under reduced motion', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'scenes run from 768 px')
  })

  // Given the browser asks for reduced motion (config default) and Hellfest's scene is still
  // When ten minutes of page time pass, past every scheduled gag
  // Then no stage marker ever reads data-gag and the scenes stay still
  test('reduced motion never plays a gag', async ({ page }) => {
    await seed(page, { clock: 'install' })
    await page.goto('/')
    await showHellfestStage(page, 'still')

    await page.clock.runFor(600_000)
    expect(await sceneState(page)).toBe('still')
    const stages = await sceneStages(page)
    expect(stages.length).toBeGreaterThan(0)
    expect(stages.filter((s) => s.gag !== null)).toEqual([])
  })
})

interface CardOrder {
  /** `data-scenes-ready` of the card stage when it first appeared. */
  firstReady: string | null
  /** What the card showed when the stage first read ready. */
  atReady: { heading: boolean; quiVient: boolean } | null
}

type CardOrderWindow = Window & { __fftCardOrder?: CardOrder }

/** Records, in the page, the card stage's first readiness and what the card showed by then. */
async function watchCardOrder(page: Page): Promise<void> {
  await page.evaluate(() => {
    const order: CardOrder = { firstReady: null, atReady: null }
    ;(window as CardOrderWindow).__fftCardOrder = order
    let seen = false
    const check = () => {
      const stage = document.querySelector('[data-testid="card-stage"]')
      if (!stage) return
      if (!seen) {
        seen = true
        order.firstReady = stage.getAttribute('data-scenes-ready')
      }
      if (order.atReady || stage.getAttribute('data-scenes-ready') !== 'true') return
      const card = stage.closest('[role="dialog"]')
      const headings = [...(card?.querySelectorAll('h1, h2, h3, [role="heading"]') ?? [])]
      order.atReady = {
        heading: headings.some((h) => h.textContent?.includes('Hellfest')),
        quiVient: card?.textContent?.includes('Qui vient') ?? false,
      }
    }
    new MutationObserver(check).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-scenes-ready'],
    })
  })
}

/** The card without a stage scene: gradient box ready at once, no canvas, every field still there. */
async function expectGradientOnlyCard(page: Page) {
  await bars(page, hellfest.id).first().click()
  const panel = dialog(page)
  await expect(panel.getByRole('heading', { name: 'Hellfest' })).toBeVisible()
  await expect(cardStage(page)).toHaveAttribute('data-scenes-ready', 'true')
  await expect(cardStage(page)).toHaveAttribute('aria-hidden', 'true')
  await expect(cardStage(page).locator('canvas')).toHaveCount(0)
  for (const text of ['du 18/06/2027 à 14h00 au 21/06/2027', 'Metal', 'Covoiturage depuis Nantes.', 'Qui vient', 'Théo', 'Sam']) {
    await expect(panel.getByText(text, { exact: true }).first()).toBeVisible()
  }
  for (const name of ['Site du festival', 'Billetterie']) {
    await expect(panel.getByRole('link', { name })).toBeVisible()
  }
  for (const name of ['Modifier', 'Choisir', 'Je ne viens plus', 'Supprimer']) {
    await expect(panel.getByRole('button', { name, exact: true })).toBeVisible()
  }
}

test.describe('Story 5 (003): festival card stage', () => {
  // Given the desktop calendar with WebGL
  // When Théo opens Hellfest's card
  // Then the heading and « Qui vient » are shown before the card stage reads ready, with its own canvas
  test('desktop: the card information comes before the stage scene', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the stage scene is desktop only')
    await seed(page)
    await page.goto('/')
    await watchCardOrder(page)
    await bars(page, hellfest.id).first().click()

    await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
    await expect(cardStage(page)).toHaveAttribute('aria-hidden', 'true')
    await expect(cardStage(page)).toHaveAttribute('data-scenes-ready', 'true')
    const order = await page.evaluate(() => (window as CardOrderWindow).__fftCardOrder)
    expect(order?.firstReady, 'the stage is not ready the moment it appears').not.toBe('true')
    expect(order?.atReady).toEqual({ heading: true, quiVient: true })
    await expect(cardStage(page).locator('canvas')).toHaveCount(1)
    // Two WebGL contexts at most: the calendar overlay and the card stage.
    expect(await page.locator('canvas').count()).toBeLessThanOrEqual(2)
    expect((await cardStage(page).boundingBox())?.height).toBeCloseTo(160, 0)
  })

  // Given the desktop calendar on a browser without WebGL
  // When Théo opens Hellfest's card
  // Then the card stage is a ready gradient with no canvas, and nothing else is missing
  test('desktop without WebGL: gradient card stage, ready at once', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the phone project is checked below')
    await disableWebGL(page)
    await seed(page)
    await page.goto('/')
    await expectGradientOnlyCard(page)
  })

  // Given the phone calendar
  // When Théo opens Hellfest's card
  // Then the card stage is a ready gradient with no canvas, and nothing else is missing
  test('phone: gradient card stage, ready at once', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone-only contract')
    await seed(page)
    await page.goto('/')
    await expectGradientOnlyCard(page)
  })
})
