import { expect, test, type Locator, type Page } from '@playwright/test'
import { festivals, hellfestOnlyData, people, seed } from './fixtures'
import { bars, calmScenes, center, disableWebGL, drag, driveUntil, onBar, sameSpotIn, sceneStages, scrollToWeek, storedData } from './helpers'

// T064 (003 Story 3): micro-animations (FR-003, FR-021 to FR-023, research R14, contracts/ui-delta
// "Motion"). CSS animations follow the document timeline, not `page.clock`: wait on `finished`.

test.use({ reducedMotion: 'no-preference' })

const dialog = (page: Page) => page.getByRole('dialog')
const addButton = (page: Page) => page.getByRole('button', { name: 'Ajouter un festival' })
const hellfest = festivals.hellfest
const jazz = festivals.jazzAVienne

/** Adds a festival on 2–4 June 2027, in the week shown at load, and returns its stored id. */
async function addSunFestival(page: Page): Promise<string> {
  await addButton(page).click()
  const form = dialog(page)
  await form.getByLabel('Nom', { exact: true }).fill('Fête du Soleil')
  await form.getByLabel('Date de début', { exact: true }).fill('2027-06-02')
  await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-04')
  await form.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog(page)).toHaveCount(0)
  const added = (await storedData(page)).festivals.find((f) => f.name === 'Fête du Soleil')
  expect(added, 'festival saved').toBeTruthy()
  return added!.id
}

/** End times (ms) of the animations of `id`'s sunrise segment (`data-fresh` + `animate-sunrise`), read on its first frame. */
async function freshAnimationEndTimes(page: Page, id: string): Promise<number[]> {
  const handle = await page.waitForFunction((festivalId) => {
    const bar = document.querySelector(`[data-testid="festival-bar"][data-festival-id="${festivalId}"][data-fresh="true"]`)
    const animations = bar?.classList.contains('animate-sunrise') ? bar.getAnimations({ subtree: true }) : []
    return animations.length > 0 && animations.map((a) => Number(a.effect?.getComputedTiming().endTime ?? Infinity))
  }, id)
  return (await handle.jsonValue()) as number[]
}

/**
 * Names of the dots of `festivalId`'s first segment that carry `data-pulse`, read in the page on the
 * first frame where one does. Start it before the action: the 500 ms pulse can be over by the time
 * a later round trip looks, under six workers (T069 flake).
 */
async function pulsingDots(page: Page, festivalId: string): Promise<string[]> {
  const handle = await page.waitForFunction((id) => {
    const bar = document.querySelector(`[data-testid="festival-bar"][data-festival-id="${id}"]`)
    const names = [...(bar?.querySelectorAll('[data-testid="attendee-dot"][data-pulse="true"]') ?? [])].map(
      (dot) => dot.getAttribute('title') ?? '',
    )
    return names.length > 0 && names
  }, festivalId)
  return (await handle.jsonValue()) as string[]
}

/** Resolves once every animation and transition on `locator` (subtree included) has ended. */
async function settle(locator: Locator): Promise<void> {
  await locator.evaluate(async (el) => {
    // A cancelled animation rejects `finished`; it has ended all the same.
    await Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished))
  })
}

/** Box and text of every bar segment, plus the styles an animation could leave behind (ids differ per run). */
async function barSnapshot(page: Page) {
  return page.locator('[data-testid="festival-bar"]').evaluateAll((nodes) =>
    (nodes as HTMLElement[]).map((el) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return {
        text: el.innerText,
        box: [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10),
        opacity: s.opacity,
        transform: s.transform,
        clipPath: s.clipPath,
      }
    }),
  )
}

const overlayState = (page: Page) => page.getByTestId('scene-overlay').getAttribute('data-scene-state')
const hellfestJumps = async (page: Page) =>
  (await sceneStages(page)).some((s) => s.festivalId === hellfest.id && s.jump)

test.describe('Story 3 (003): micro-animations', () => {
  // Given the calendar with motion allowed
  // When the user adds a festival
  // Then its first segment rises like a sun, within 1 s, and the animation ends
  test('a new festival gets a sunrise on its first segment that ends within 1 s', async ({ page }) => {
    // A CSS check: since the antialiased canvas (006 T105) a software-GL frame under six workers
    // could outlast the 700 ms sunrise before the first poll saw it.
    await disableWebGL(page)
    await seed(page)
    await page.goto('/')
    const id = await addSunFestival(page)

    const first = bars(page, id).first()
    // Read in the page on the first frame that shows it: under six workers a separate round trip
    // after `toHaveAttribute` could land after the 700 ms sunrise (T069 flake).
    const ends = await freshAnimationEndTimes(page, id)
    expect(ends.length, 'the sunrise is a running CSS animation').toBeGreaterThan(0)
    for (const end of ends) expect(end).toBeLessThanOrEqual(1000)
    await settle(first)
  })

  // Given identity Théo, who is not coming to Jazz à Vienne
  // When Théo presses « Je viens »
  // Then only his new dot pulses
  test('"Je viens" makes the new dot pulse', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await scrollToWeek(page, '2027-07-05')
    await bars(page, jazz.id).first().click()
    const pulsing = pulsingDots(page, jazz.id)
    await dialog(page).getByRole('button', { name: 'Je viens' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
    expect(await pulsing).toEqual(['Théo'])
  })

  // Given Hellfest with Théo and Sam coming
  // When Léa is ticked in the « Qui vient » picker and saved
  // Then Léa's dot pulses and the dots already there do not
  test('the "Qui vient" picker makes only the added dot pulse', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    // Nothing pulses on load.
    await expect(bars(page, hellfest.id).first().locator('[data-testid="attendee-dot"][data-pulse]')).toHaveCount(0)

    await bars(page, hellfest.id).first().click()
    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    await dialog(page).getByTestId('attendee-picker').getByRole('checkbox', { name: 'Léa' }).click()
    const pulsing = pulsingDots(page, hellfest.id)
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
    // Théo and Sam were already there: only Léa's dot pulses.
    expect(await pulsing).toEqual(['Léa'])
  })

  // Given the calendar and the toast after a bar was moved
  // When the toast appears
  // Then it rises, and « Annuler » keeps its name with an undo icon spinning once
  test('the move toast rises and its "Annuler" icon spins once', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'dragging bars is desktop only')
    await seed(page)
    await page.goto('/')
    const from = await onBar(page, hellfest.id, '2027-06-18')
    await drag(page, from, await sameSpotIn(page, from, '2027-06-18', '2027-06-25'))

    const toast = page.locator('[data-sonner-toast]', { hasText: '« Hellfest » déplacé du 25/06 au 28/06' })
    await expect(toast).toBeVisible()
    await toast.hover() // Sonner pauses its timer while hovered.
    await expect(toast).toHaveClass(/\banimate-toast-rise\b/)
    const undo = toast.getByRole('button', { name: 'Annuler', exact: true })
    await expect(undo).toHaveAccessibleName('Annuler')
    await expect(undo.locator('svg.animate-spin-once')).toHaveCount(1)
  })

  test.describe('desktop', () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'scenes and fine-pointer hover are desktop only')
    })

    // Given still scenes with Hellfest's stage on screen (intro over, nothing hovered) and identity Léa, not coming yet
    // When Léa presses « Je viens »
    // Then Hellfest's stage animates without hover (T090) and its marker reads data-jump while her
    //      character jumps, and not after 1.2 s
    test('"Je viens" makes the matching scene character jump once', async ({ page }) => {
      // Hellfest alone, on screen at load: no scroll and no other stage to build (T093, < 15 s under six workers).
      await seed(page, { clock: 'install', me: people.lea.id, data: hellfestOnlyData })
      await page.goto('/')
      await driveUntil(page, () => bars(page, hellfest.id).count().then((n) => n > 0), true)
      // Driving the 2.5 s intro frame by frame costs ~20 s of SwiftShader: end it as a user would.
      await calmScenes(page)
      await driveUntil(page, async () => (await sceneStages(page)).some((s) => s.festivalId === hellfest.id), true)
      await driveUntil(page, () => overlayState(page), 'still')

      // Opened from the keyboard: the pointer never rests on a stage, so only the jump can wake it
      // (a click would hover it and cost an ease-out to drive before the toggle, T093).
      await page.getByRole('button', { name: /Hellfest/ }).first().focus()
      await page.keyboard.press('Enter')
      await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
      await driveUntil(page, () => overlayState(page), 'still')
      await dialog(page).getByRole('button', { name: 'Je viens' }).click()
      await expect(dialog(page).getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
      await driveUntil(page, () => hellfestJumps(page), true)
      expect((await sceneStages(page)).find((s) => s.festivalId === hellfest.id && s.segment === 0)?.active).toBe(true)

      // 1.2 s of page time in one jump and one 100 ms step of frames (the 0.8 s jump lands on the first
      // frame past it): driving the 12 frames with the card stage live cost ~2 s under six workers.
      await page.clock.fastForward(1100)
      await page.clock.runFor(100)
      expect(await hellfestJumps(page)).toBe(false)
    })

    // Given the calendar with a fine pointer
    // When the mouse rests on a bar, then on a button
    // Then the bar's gradient sweeps and the button lifts
    test('hover sweeps a bar gradient and lifts a button', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      const bar = bars(page, festivals.nuitsSonores.id).first()
      await page.mouse.move(1, 790)
      const restPosition = await bar.evaluate((el) => getComputedStyle(el).backgroundPosition)
      await bar.hover()
      await expect.poll(() => bar.evaluate((el) => getComputedStyle(el).backgroundPosition)).not.toBe(restPosition)

      const button = addButton(page)
      const restTop = (await button.boundingBox())!.y
      await button.hover()
      await expect.poll(async () => (await button.boundingBox())!.y).toBeLessThan(restTop - 1)
    })
  })

  test.describe('phone', () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'touch behaviour')
    })

    // Given the calendar on a touch screen
    // When the user taps a bar and a button
    // Then neither keeps a hover style once the tap and its animations are over
    test('a tap leaves no hover style behind', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      const bar = bars(page, festivals.nuitsSonores.id).first()
      const restPosition = await bar.evaluate((el) => getComputedStyle(el).backgroundPosition)
      await bar.tap()
      await expect(dialog(page)).toBeVisible()
      await settle(bar)
      expect(await bar.evaluate((el) => getComputedStyle(el).backgroundPosition)).toBe(restPosition)
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)

      // Behind the open modal the button leaves the accessibility tree.
      const button = page.getByRole('button', { name: 'Ajouter un festival', includeHidden: true })
      const rest = (await button.boundingBox())!
      await button.tap()
      await expect(dialog(page)).toBeVisible()
      await settle(button)
      expect(await button.boundingBox()).toEqual(rest)
    })

    // Given the calendar on a touch screen
    // When a pointer is held down on a button
    // Then the button shrinks (:active scale 0.97), and comes back once released
    test('pressing a button scales it down', async ({ page }) => {
      await seed(page)
      await page.goto('/')
      const button = page.getByRole('button', { name: 'Personnes' })
      await settle(button)
      const rest = (await button.boundingBox())!
      const at = await center(button)
      await page.mouse.move(at.x, at.y)
      await page.mouse.down()
      // Width only changes with a scale: the old 1 px press translate leaves it alone.
      await expect.poll(async () => (await button.boundingBox())!.width).toBeLessThan(rest.width * 0.99)
      await page.mouse.up()
    })
  })

  // Given the same festival added with motion allowed and in a reduced-motion run
  // When every animation has ended
  // Then the bars' boxes, texts and final styles are the same in both runs
  test('after the animations the bars equal those of a reduced-motion run', async ({ page, context }) => {
    // Bars only: the scenes would cost two SwiftShader pages and pushed this test past its time
    // under six workers (T069). Both pages refuse WebGL, so the comparison stays like for like.
    await disableWebGL(page)
    await seed(page)
    await page.goto('/')
    await addSunFestival(page)
    await settle(page.locator('[data-calendar-scroller]'))
    await page.mouse.move(1, 1)
    await settle(page.locator('[data-calendar-scroller]'))
    const moving = await barSnapshot(page)
    await page.close()

    const still = await context.newPage()
    await still.emulateMedia({ reducedMotion: 'reduce' })
    await disableWebGL(still)
    await seed(still)
    await still.goto('/')
    await addSunFestival(still)
    await still.mouse.move(1, 1)
    await settle(still.locator('[data-calendar-scroller]'))
    expect(moving.some((b) => b.text.includes('Fête du Soleil'))).toBe(true)
    expect(await barSnapshot(still)).toEqual(moving)
  })
})
