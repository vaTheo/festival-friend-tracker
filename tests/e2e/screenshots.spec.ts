import { expect, test, type Locator, type Page } from '@playwright/test'
import { SCENE_KEYS, type SceneKey } from '../../src/domain/scene-pick'
import type { AppData, Outfit } from '../../src/domain/types'
import { bigData, emptyData, festivals, hellfestOnlyData, people as seedPeople, seed, seedData, stamp } from './fixtures'
import { bars, calendarReady, dialog, disableWebGL, driveUntil, hoverStage, sceneHeads, sceneStages, sceneState, scenesReady, scrollToWeek } from './helpers'
import { FakeSupabase } from '../support/fake-supabase'
import { CAST_KEYS, castData, castFestival, castPeople, UNDER_WAY, type CastName } from '../support/outfit-casts'
import { HAIR_NAMES, ITEM_KEYS } from '../../src/domain/outfit'
import { PERSON_COLORS } from '../../src/domain/palette'
import { SCENE_HAIR_CHOICES, SCENE_SKIN } from '../../src/domain/golden-hour'
import type { Change } from '../../src/sync/types'
import { enableSync, fillFake, GROUP_CODE, mockSupabase, withUuids } from './supabase-mock'

// T046 screenshot loop (quickstart.md): seeded data, date frozen at 2027-06-01,
// every state at 1280×800 (desktop project) and 375×812 (phone project); 003 (T018) adds a
// 1920×1080 copy of every desktop state, `<name>-desktop-1920.png`.
// Run with `npm run screenshots`; images land in test-results/screenshots/.

const LARGE = { width: 1920, height: 1080 }
const PALETTE = ['#2563EB', '#16A34A', '#EA580C', '#9333EA', '#DB2777', '#0891B2', '#CA8A04', '#4F46E5']
const NAMES = ['Théo', 'Léa', 'Sam', 'Zoé', 'Hugo', 'Inès', 'Max', 'Nina']

/**
 * 020 T006: the turning mandalas are CSS animations on the real clock (`page.clock` cannot hold them),
 * so every capture pins them at 0 ms, the pose they keep under reduced motion. Any `spin` is caught (the sync and toast
 * spinners too, drawn at angle 0); the loader's own is frozen by 33.
 */
async function freezeMandalas(page: Page) {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      if (!(animation instanceof CSSAnimation) || animation.animationName !== 'spin') continue
      const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null
      if (target?.closest('[data-testid="page-loader"]')) continue
      animation.pause()
      animation.currentTime = 0
    }
  })
}

/** Webfonts loaded and every scene stage drawn: the capture shows the final frame. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  // A resize keeps the same stages, so readiness stays true: two frames let the measure pass (queued
  // by the ResizeObserver) redraw at the new size, or running scenes are captured stretched (T062).
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  // The overlay lands with T042; until then there is no scene to wait for.
  if ((await page.locator('[data-testid="scene-overlay"]').count()) > 0) await scenesReady(page)
  // T073: an open festival card waits for its stage (scene drawn on desktop, gradient at once otherwise).
  const stage = page.getByTestId('card-stage')
  if ((await stage.count()) > 0) await expect(stage).toHaveAttribute('data-scenes-ready', 'true')
  // 007 T156: an open outfit picker waits for its preview (portrait drawn, or the text without WebGL).
  const preview = page.getByTestId('outfit-preview')
  if ((await preview.count()) > 0) await expect(preview).toHaveAttribute('data-scenes-ready', 'true')
  // T082: the page loader fades out once the scenes are ready; the capture shows the calendar, not the fade.
  await expect(page.getByTestId('page-loader')).toHaveCount(0)
  await freezeMandalas(page)
}

/** `<name>-phone.png`, `<name>-desktop.png`, or `<name>-desktop-1920.png` when the desktop page is 1920 wide. */
function shotPath(page: Page, name: string): string {
  const project = test.info().project.name
  const suffix = project === 'desktop' && page.viewportSize()?.width === LARGE.width ? 'desktop-1920' : project
  return `test-results/screenshots/${name}-${suffix}.png`
}

interface ShootOptions {
  large?: boolean
  /** Runs right before each capture, e.g. to pause an animation midway again after a resize. */
  prepare?: () => Promise<void>
}

async function shoot(page: Page, name: string, { large = true, prepare }: ShootOptions = {}) {
  // Let sheet and dialog animations finish.
  await page.waitForTimeout(400)
  await settled(page)
  await prepare?.()
  await page.screenshot({ path: shotPath(page, name) })
  const size = page.viewportSize()
  // Desktop states also at 1920×1080, unless already at that size or mid-gesture: a resize under a
  // held mouse button moves the bars away from the pointer (those tests run a 1920 pass of their own).
  if (!large || test.info().project.name !== 'desktop' || !size || size.width === LARGE.width) return
  await page.setViewportSize(LARGE)
  await settled(page)
  await prepare?.()
  await page.screenshot({ path: shotPath(page, name) })
  // Back to the project size so the rest of the test runs on the layout it was written for.
  await page.setViewportSize(size)
  await settled(page)
}

// Midway times (ms) of the Story 3 captures: rise 450 ms with rays at their brightest, pulse
// 500 ms, toast and icon 700 ms (motion tokens in src/index.css).
const SUNRISE_AT = 220
const PULSE_AT = 200
const TOAST_AT = 350
// Page loader: the 2.4 s sunrise is nearly done, the sun sits just above the horizon line.
const LOADER_AT = 1100
const FRESH = '[data-testid="festival-bar"][data-fresh]'
const PULSE = '[data-testid="attendee-dot"][data-pulse]'

/** Pauses every animation of `locator`'s elements (pseudo-elements included) at `at` ms; returns how many. */
async function freezeAnimations(locator: Locator, at: number): Promise<number> {
  return locator.evaluateAll((nodes, time) => {
    const all = nodes.flatMap((node) => node.getAnimations({ subtree: true }))
    for (const animation of all) {
      animation.pause()
      animation.currentTime = time
    }
    return all.length
  }, at)
}

/**
 * From now on, pauses at `at` ms the animations of any element matching `selector` the moment it
 * appears (MutationObserver, so even a 500 ms pulse that starts and ends inside one heavy `runFor`
 * is caught). Call before the action that starts the animation.
 */
async function freezeOnAppear(page: Page, selector: string, at: number) {
  await page.evaluate(
    ({ selector, at }) => {
      const freeze = () => {
        for (const el of document.querySelectorAll(selector)) {
          for (const animation of el.getAnimations({ subtree: true })) {
            if (animation.playState === 'paused') continue
            animation.pause()
            animation.currentTime = at
          }
        }
      }
      new MutationObserver(freeze).observe(document.body, { subtree: true, childList: true, attributes: true })
    },
    { selector, at },
  )
}

/** Far above the page time `driveUntil` reaches before scenes are ready (about 2 s seen, 020 T006). */
const PIN_STEP_MS = 10_000
const pinnedAt = new WeakMap<Page, number>()

/**
 * Moves the paused clock to the next 10 s checkpoint: a pose is a function of page time, and the number of
 * `driveUntil` steps before readiness follows machine load (020 T006, re-recorded). The first pin must
 * not be overrun; later ones follow time the test drove itself after a pin.
 */
async function pinClock(page: Page) {
  const now = await page.evaluate(() => performance.now())
  const last = pinnedAt.get(page)
  if (last === undefined) expect(now, 'page time already past the first checkpoint').toBeLessThan(PIN_STEP_MS - 100)
  const target = Math.ceil((now + 100) / PIN_STEP_MS) * PIN_STEP_MS
  pinnedAt.set(page, target)
  await page.clock.fastForward(target - 100 - now)
  await page.clock.runFor(100)
}

/**
 * `shoot` for a page on the installed, paused clock: frames only run inside `runFor`, so `settled`'s
 * rAF wait would never resolve. Frames are driven until the scenes are drawn, the clock is pinned
 * (`pinClock`), then `freeze` runs again. `pin: false` for a test that pinned before its timed action.
 */
async function shootDriven(page: Page, name: string, freeze: () => Promise<unknown>, { large = true, pin = true } = {}) {
  const capture = async () => {
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const overlay = page.locator('[data-testid="scene-overlay"]')
    await driveUntil(page, () => overlay.getAttribute('data-scenes-ready'), 'true')
    await driveUntil(page, () => page.getByTestId('page-loader').count(), 0)
    if (pin) await pinClock(page)
    await freeze()
    await freezeMandalas(page)
    await page.screenshot({ path: shotPath(page, name) })
  }
  await capture()
  const size = page.viewportSize()
  if (!large || test.info().project.name !== 'desktop' || !size || size.width === LARGE.width) return
  await page.setViewportSize(LARGE)
  // A resize keeps readiness true: two driven frames let the measure pass redraw at the new size.
  await page.clock.runFor(100)
  await capture()
  await page.setViewportSize(size)
}

/** Hellfest alone, stored with `scene`, `count` friends coming (006 T118, T125, T134). */
function friendsAt(scene: SceneKey, count: number): AppData {
  const people = NAMES.slice(0, count).map((name, i) => ({ id: `p-${i}`, name, color: PALETTE[i], updatedAt: stamp }))
  return {
    version: 3,
    people,
    festivals: [{ ...festivals.hellfest, scene }],
    attendance: people.map((p) => ({ festivalId: festivals.hellfest.id, personId: p.id, updatedAt: stamp })),
  }
}

const fiveFriendsAt = (scene: SceneKey) => friendsAt(scene, 5)

/** One outfit per friend of 26b: head, face, hand, both hands, back, waist and wrist items. */
const OUTFIT_CAST: Outfit[] = [
  { shirt: 'own', item: 'elf-hat' },
  { shirt: 'bare', item: 'flower-crown' },
  { shirt: PALETTE[5], item: 'kaleido-glasses' },
  { shirt: 'own', item: 'totem' },
  { shirt: 'own', item: 'poi' },
  { shirt: 'own', item: 'wings' },
  { shirt: 'own', item: 'flamingo-ring' },
  { shirt: 'own', item: 'led-cat-ears' },
]

const AMBIANCE_RADIOS = [['Avant', 'before'], ['Pendant', 'during'], ['Après', 'after']] as const

// Scene time is page time (rAF ms); the "before" act loops every 30 s and its campers sit by pitched
// tents, backpacks down, from 9 to 23 s (BEFORE_LOOP, SETTLED in src/features/scenes/engine/ambiance-acts.ts).
const BEFORE_LOOP_S = 30
const SETTLED_AT_S = 12

/** Page milliseconds until the next "before" loop reaches SETTLED_AT_S. */
async function msToSettledCamp(page: Page): Promise<number> {
  const nowS = (await page.evaluate(() => performance.now())) / 1000
  return Math.round((((SETTLED_AT_S - (nowS % BEFORE_LOOP_S)) % BEFORE_LOOP_S) + BEFORE_LOOP_S) % BEFORE_LOOP_S * 1000) + 300
}

/** The box of Hellfest's calendar cast segment, once its stages all show `ambiance` (desktop). */
async function hellfestCastBox(page: Page, ambiance: string) {
  const mine = async () => (await sceneStages(page)).filter((s) => s.festivalId === festivals.hellfest.id)
  await driveUntil(page, async () => (await mine()).every((s) => s.ambiance === ambiance), true)
  return (await mine()).find((s) => s.cast)!.box
}

async function openApp(page: Page, options: Parameters<typeof seed>[1] = {}) {
  await seed(page, { webgl: true, ...options })
  await page.goto('/')
  // First mount of the lazy calendar (options may hold no bar): the test budget, not the 5 s `expect`.
  await page.getByTestId('calendar-month-label').waitFor()
  await expect(page.getByTestId('calendar-month-label')).toHaveText('juin 2027')
}

async function openHellfest(page: Page) {
  await bars(page, festivals.hellfest.id).first().click()
  await expect(dialog(page)).toBeVisible()
}

/** The seeded calendar on the installed, paused clock, Hellfest's card open with its stage drawn. */
async function openHellfestCardDriven(page: Page) {
  await seed(page, { webgl: true, clock: 'install' })
  await page.goto('/')
  await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
  await openHellfest(page)
  await driveUntil(page, () => dialog(page).getByTestId('card-stage').getAttribute('data-scenes-ready'), 'true')
}

/** Hellfest's card switched to "Après" at a pinned page time: a pin inside the capture would end the cross-fade. */
async function switchToAfter(page: Page) {
  await openHellfestCardDriven(page)
  // What shootDriven waits for before its pin: a font landing after the pin moves the layout.
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await driveUntil(page, () => page.getByTestId('scene-overlay').getAttribute('data-scenes-ready'), 'true')
  await driveUntil(page, () => page.getByTestId('page-loader').count(), 0)
  await pinClock(page)
  await page.clock.runFor(100)
  await dialog(page).getByRole('radio', { name: 'Après' }).click()
}

/** Hellfest card with the attendee picker open and Léa ticked, not saved yet. */
async function pickLea(page: Page) {
  await openApp(page)
  await openHellfest(page)
  await dialog(page).getByRole('button', { name: 'Choisir' }).click()
  await dialog(page).getByRole('checkbox', { name: 'Léa' }).click()
  await dialog(page).getByTestId('attendee-picker').scrollIntoViewIfNeeded()
}

/** The People sheet open; Léa's line in it (007 T156). */
async function leaInPeople(page: Page): Promise<Locator> {
  await openApp(page)
  await page.getByRole('button', { name: 'Personnes' }).click()
  return dialog(page).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
}

/** Opens the outfit picker from `person`'s "Personnage" button and waits for its drawn preview. */
async function openPicker(person: Locator): Promise<Locator> {
  await person.getByRole('button', { name: 'Personnage' }).click()
  const picker = person.page().getByTestId('outfit-picker')
  await expect(picker.getByTestId('outfit-preview')).toHaveAttribute('data-preview', 'webgl')
  return picker
}

/** The seeded document with everyone topless: every dot white with its ink ring (009). */
const allTopless = (): AppData => ({ ...seedData, people: seedData.people.map((p) => ({ ...p, outfit: { shirt: 'bare', item: 'none' } })) })

/**
 * Puts `monday`'s week on the top row and waits until each festival of `stages` has a stage of that
 * scene (any scene when null), so the capture is not taken on the previous scroll position's markers.
 */
async function showSceneWeek(page: Page, monday: string, month: string, stages: [string, string | null][]) {
  await scrollToWeek(page, monday)
  await expect(page.getByTestId('calendar-month-label')).toHaveText(month)
  // Right after `openApp`: the engine can take longer to start than the poll's 5 s (tests/AGENTS.md).
  await scenesReady(page)
  await expect
    .poll(async () => {
      const shown = await sceneStages(page)
      return stages.filter(([id, scene]) => !shown.some((s) => s.festivalId === id && (!scene || s.scene === scene)))
    })
    .toEqual([])
}

test.describe('screenshots @screenshots', () => {
  test('01 empty calendar', async ({ page }) => {
    await openApp(page, { data: emptyData, me: null })
    await shoot(page, '01-empty-calendar')
  })

  test('02 filled calendar', async ({ page }) => {
    await openApp(page)
    await shoot(page, '02-filled-calendar')
  })

  test('03 scrolled +3 months', async ({ page }) => {
    await openApp(page)
    await scrollToWeek(page, '2027-08-30')
    await expect(page.getByTestId('calendar-month-label')).toHaveText('septembre 2027')
    await shoot(page, '03-scrolled-3-months')
  })

  test('04 add form', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    await expect(dialog(page)).toBeVisible()
    await shoot(page, '04-add-form')
  })

  test('05 form errors', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    await dialog(page).getByLabel('Date de début').fill('2027-06-20')
    await dialog(page).getByLabel('Date de fin').fill('2027-06-18')
    await dialog(page).getByLabel('Lien du festival').fill('pas un lien')
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog(page).getByText(/nom/i).first()).toBeVisible()
    await shoot(page, '05-form-errors')
  })

  // A drag is tied to the layout it started on, so the desktop drag has its own 1920 pass.
  for (const viewport of [null, LARGE]) {
    test(`06 range selection${viewport ? ' at 1920×1080' : ''}`, async ({ page }, testInfo) => {
      const phone = testInfo.project.name === 'phone'
      test.skip(phone && !!viewport, 'the phone has one size')
      if (viewport) await page.setViewportSize(viewport)
      await openApp(page)
      const cell = (date: string) => page.locator(`[role=cell][data-date="${date}"]`)
      if (phone) {
        // First tap: the hint shows until the last day is tapped.
        await cell('2027-06-15').click()
        await expect(page.getByText('Choisis le dernier jour')).toBeVisible()
        await shoot(page, '06-range-selection')
        await cell('2027-06-17').click()
      } else {
        const a = (await cell('2027-06-15').boundingBox())!
        const b = (await cell('2027-06-17').boundingBox())!
        await page.mouse.move(a.x + a.width / 2, a.y + a.height - 10)
        await page.mouse.down()
        await page.mouse.move(b.x + b.width / 2, b.y + b.height - 10, { steps: 5 })
        await shoot(page, '06-range-selection', { large: false })
        await page.mouse.up()
      }
      await expect(dialog(page).getByLabel('Date de début')).toHaveValue('2027-06-15')
      await expect(dialog(page).getByLabel('Date de fin')).toHaveValue('2027-06-17')
      await shoot(page, '06b-range-prefilled-form', { large: false })
    })
  }

  test('07 festival card', async ({ page }) => {
    await openApp(page)
    await openHellfest(page)
    await shoot(page, '07-festival-card')
  })

  test('08 after Je viens', async ({ page }) => {
    await openApp(page, { me: 'p-lea' })
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Je viens' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
    await shoot(page, '08-after-je-viens')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    await shoot(page, '08b-dots-on-calendar')
  })

  test('09 identity picker', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    await expect(page.getByRole('button', { name: 'Gérer les personnes' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mon personnage' })).toBeVisible()
    await shoot(page, '09-identity-picker')
    // 007 T157: the same menu leads to Théo's own picker.
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    await expect(page.getByTestId('outfit-picker').getByTestId('outfit-preview')).toHaveAttribute('data-preview', 'webgl')
    await shoot(page, '09b-identity-my-character')
  })

  test('10 people screen', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Personnes' }).click()
    await expect(dialog(page)).toBeVisible()
    await shoot(page, '10-people-screen')
  })

  test('11 delete confirmation', async ({ page }) => {
    await openApp(page)
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Supprimer' }).click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await shoot(page, '11-delete-confirmation')
  })

  test('12 storage error banner', async ({ page }) => {
    await openApp(page)
    // The browser storage becomes full after the app loaded.
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
    })
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Je ne viens plus' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alert')).toBeVisible()
    await shoot(page, '12-storage-error-banner')
  })

  test('13 edit form', async ({ page }) => {
    await openApp(page)
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Modifier' }).click()
    await shoot(page, '13-edit-form')
  })

  test('13b edit form scene', async ({ page }) => {
    await openApp(page)
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Modifier' }).click()
    await dialog(page).getByLabel('Scène', { exact: true }).scrollIntoViewIfNeeded()
    await shoot(page, '13b-edit-form-scene')
  })

  test('13c card scene line', async ({ page }) => {
    await openApp(page)
    await openHellfest(page)
    await expect(dialog(page).getByText(/^Scène : /)).toBeVisible()
    await shoot(page, '13c-card-scene-line')
  })

  test('14 card attendee picker', async ({ page }) => {
    await pickLea(page)
    await shoot(page, '14-card-attendee-picker')
  })

  // Split from 14: six captures with the 1920 copies are too many for one test's time budget.
  test('14b card after save', async ({ page }) => {
    await pickLea(page)
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Choisir' })).toBeVisible()
    await shoot(page, '14b-card-after-save')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    await shoot(page, '14c-dots-after-save')
  })

  test('15 add form qui vient', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    // The end of the form: "Qui vient" and the buttons under it.
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).scrollIntoViewIfNeeded()
    await shoot(page, '15-add-form-qui-vient')
  })

  test('16 edit form qui vient', async ({ page }) => {
    await openApp(page)
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Modifier' }).click()
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).scrollIntoViewIfNeeded()
    await shoot(page, '16-edit-form-qui-vient')
  })

  test('17 no people picker', async ({ page }) => {
    await openApp(page, { data: { ...seedData, people: [], attendance: [] }, me: null })
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    await expect(dialog(page).getByText('Aucune personne pour l’instant')).toBeVisible()
    await shoot(page, '17-no-people-picker')
  })

  test('18 long people list', async ({ page }) => {
    const names = ['Théo', 'Léa', 'Sam', 'Zoé', 'Hugo', 'Inès', 'Malo', 'Nina', 'Oscar', 'Jeanne-Charlotte de La Rochefoucauld']
    const colors = ['#2563EB', '#16A34A', '#EA580C', '#9333EA', '#DB2777', '#0891B2', '#CA8A04', '#DC2626', '#4F46E5', '#059669']
    const many: AppData = {
      ...seedData,
      people: names.map((name, i) => ({ id: `p-${i}`, name, color: colors[i], updatedAt: stamp })),
      attendance: ['p-0', 'p-3', 'p-9'].map((personId) => ({ festivalId: festivals.hellfest.id, personId, updatedAt: stamp })),
    }
    await openApp(page, { data: many, me: 'p-0' })
    await openHellfest(page)
    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    const list = dialog(page).getByTestId('attendee-picker')
    await list.scrollIntoViewIfNeeded()
    await shoot(page, '18-long-people-list')
    await list.evaluate((el) => el.scrollTo({ top: el.scrollHeight }))
    await shoot(page, '18b-long-people-list-scrolled')
  })

  // Story 3 (002): drag and stretch are desktop only.
  for (const viewport of [null, LARGE]) {
    test(`19 bar drag and move toast${viewport ? ' at 1920×1080' : ''}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'dragging bars is desktop only')
      if (viewport) await page.setViewportSize(viewport)
      await openApp(page)
      const cell = (date: string) => page.locator(`[role=cell][data-date="${date}"]`)
      const bar = (await bars(page, festivals.hellfest.id).first().boundingBox())!
      const from = (await cell('2027-06-18').boundingBox())!
      const to = (await cell('2027-06-25').boundingBox())!
      const y = bar.y + bar.height / 2
      await page.mouse.move(from.x + from.width / 2, y)
      await page.mouse.down()
      await page.mouse.move(to.x + to.width / 2, y + to.y - from.y, { steps: 10 })
      await shoot(page, '19-bar-mid-drag', { large: false })
      await page.mouse.up()
      await expect(page.getByText('« Hellfest » déplacé du 25/06 au 28/06')).toBeVisible()
      await shoot(page, '19b-after-move-toast', { large: false })
    })

    test(`20 bar stretch and impossible dates${viewport ? ' at 1920×1080' : ''}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'stretching bars is desktop only')
      if (viewport) await page.setViewportSize(viewport)
      const nightOwl = { ...festivals.nuitsSonores, id: 'f-night-owl', name: 'Night Owl', startDate: '2027-06-23', endDate: '2027-06-24', startTime: '22:00', endTime: '04:00' }
      await openApp(page, { data: { ...seedData, festivals: [...seedData.festivals, nightOwl] } })
      const cell = (date: string) => page.locator(`[role=cell][data-date="${date}"]`)
      const bar = (await bars(page, nightOwl.id).first().boundingBox())!
      const shift = (await cell('2027-06-23').boundingBox())!.x - (await cell('2027-06-24').boundingBox())!.x
      const edge = { x: bar.x + bar.width - 2, y: bar.y + bar.height / 2 }
      await page.mouse.move(edge.x, edge.y)
      await shoot(page, '20-bar-edge-hover', { large: false })
      await page.mouse.down()
      await page.mouse.move(edge.x + shift, edge.y, { steps: 10 })
      await shoot(page, '20b-bar-mid-stretch', { large: false })
      await page.mouse.up()
      await expect(page.getByText('Dates impossibles')).toBeVisible()
      await shoot(page, '20c-dates-impossibles', { large: false })
    })
  }

  test('23 undo refused', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'dragging bars is desktop only')
    await openApp(page)
    const cell = (date: string) => page.locator(`[role=cell][data-date="${date}"]`)
    const bar = (await bars(page, festivals.hellfest.id).first().boundingBox())!
    const from = (await cell('2027-06-18').boundingBox())!
    const to = (await cell('2027-06-25').boundingBox())!
    const y = bar.y + bar.height / 2
    await page.mouse.move(from.x + from.width / 2, y)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, y + to.y - from.y, { steps: 10 })
    await page.mouse.up()
    const moved = page.getByText('« Hellfest » déplacé du 25/06 au 28/06')
    await expect(moved).toBeVisible()
    // Hovering pauses the 6 s toast timer while the other tab loads.
    await moved.hover()
    // Another tab deletes Hellfest meanwhile, then "Annuler" is pressed.
    const other = await page.context().newPage()
    await other.goto('/')
    await other.evaluate((id) => {
      const data = JSON.parse(localStorage.getItem('fft:data')!)
      data.festivals = data.festivals.filter((f: { id: string }) => f.id !== id)
      data.attendance = data.attendance.filter((a: { festivalId: string }) => a.festivalId !== id)
      localStorage.setItem('fft:data', JSON.stringify(data))
    }, festivals.hellfest.id)
    await other.close()
    await expect(bars(page, festivals.hellfest.id)).toHaveCount(0)
    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect(page.getByText("Impossible d'annuler")).toBeVisible()
    await shoot(page, '23-undo-refused')
  })

  // 003 Story 2 (T047): sky windows must sit inside their days, under bars and day chips, never
  // over the weekday header. The phone captures the same weeks with its narrower stages (T129).
  test('24 scenes in June', async ({ page }) => {
    await openApp(page)
    await showSceneWeek(page, '2027-06-07', 'juin 2027', [
      [festivals.nuitsSonores.id, null],
      [festivals.hellfest.id, 'living-festival'],
    ])
    await shoot(page, '24-scenes-june')
  })

  test('25 scenes across a week boundary', async ({ page }) => {
    await openApp(page)
    // Hellfest (Fri 18 → Mon 21) has one stage per week row; Download under it on 20–21 June.
    await showSceneWeek(page, '2027-06-14', 'juin 2027', [[festivals.hellfest.id, 'living-festival']])
    await shoot(page, '25-scenes-crossing-week')
  })

  test('26 dancefloor scene', async ({ page }) => {
    await openApp(page)
    await showSceneWeek(page, '2027-07-12', 'juillet 2027', [[festivals.hadra.id, 'living-festival']])
    await shoot(page, '26-scene-dancefloor')
  })

  // 006 T118: one capture per scene, Hellfest stored with that scene and five friends coming.
  // Both projects since T129: the phone shows the narrow width class of each scene.
  for (const scene of SCENE_KEYS) {
    test(`26-${scene} scene with five people`, async ({ page }) => {
      await openApp(page, { data: fiveFriendsAt(scene), me: 'p-0' })
      await showSceneWeek(page, '2027-06-14', 'juin 2027', [[festivals.hellfest.id, scene]])
      await shoot(page, `26-scene-${scene}`)
    })
  }

  // 007 T147: a full-outfit cast (eight people, eight items, one topless, one in another colour),
  // in the calendar and on the card stage during the festival (the whole circle), both projects.
  test('26b full-outfit cast', async ({ page }) => {
    const data = friendsAt('dance-circle', OUTFIT_CAST.length)
    data.people = data.people.map((p, i) => ({ ...p, outfit: OUTFIT_CAST[i] }))
    await openApp(page, { data, me: 'p-0' })
    await showSceneWeek(page, '2027-06-14', 'juin 2027', [[festivals.hellfest.id, 'dance-circle']])
    await shoot(page, '26b-full-outfit-cast')
    await openHellfest(page)
    const stage = dialog(page).getByTestId('card-stage')
    await dialog(page).getByRole('radio', { name: 'Pendant' }).click()
    await expect(stage).toHaveAttribute('data-ambiance', 'during')
    await expect(stage).toHaveAttribute('data-outfits', /p-7=/)
    await shoot(page, '26b-full-outfit-cast-card')
  })

  // 009 T177: Léa (me) goes topless; her white ringed dot on a light bar (Nuits sonores), a dark bar
  // (Hellfest, where she joins Théo and Sam), the Hellfest card and the header button.
  test('26c topless dot', async ({ page }) => {
    const data = {
      ...seedData,
      people: seedData.people.map((p) => (p.id === seedPeople.lea.id ? { ...p, outfit: { shirt: 'bare', item: 'none' } } : p)),
      attendance: [...seedData.attendance, { festivalId: festivals.hellfest.id, personId: seedPeople.lea.id, updatedAt: stamp }],
    }
    await openApp(page, { data, me: seedPeople.lea.id })
    await expect(page.getByRole('banner').getByRole('button', { name: /Je suis : Léa/ })).toBeVisible()
    await shoot(page, '26c-topless-dot-bars-header')
    await openHellfest(page)
    const lea = dialog(page).getByRole('listitem').filter({ hasText: 'Léa' })
    await lea.scrollIntoViewIfNeeded()
    await expect(lea).toBeInViewport()
    await shoot(page, '26c-topless-dot-card')
  })

  // 007 T156: the outfit picker opened from Léa's "Personnage" button, on the plain look (her green
  // shirt, dot included) then dressed (elf hat, topless: white dot) after the arrows; desktop two columns, phone full screen.
  test('53 outfit picker', async ({ page }) => {
    const lea = await leaInPeople(page)
    await shoot(page, '53d-people-personnage')
    await openPicker(lea)
    await shoot(page, '53-picker')
  })

  // Split from 53: every still is painted before each capture now, at both sizes (2026-12 item 3), and
  // three captures with their 1920 copies passed the 30 s budget.
  test('53b outfit picker dressed', async ({ page }) => {
    const picker = await openPicker(await leaInPeople(page))
    await picker.getByRole('button', { name: 'Accessoire : suivant' }).click()
    // 009: "Torse nu" is five steps back from Léa's "Vert" (the 21 colours then "Torse nu").
    for (let i = 0; i < 5; i++) await picker.getByRole('button', { name: 'Haut : précédent' }).click()
    await expect(picker.getByTestId('outfit-preview')).toHaveAttribute('data-outfit', 'bare|elf-hat')
    // The row's dot is the white ringed one of "Torse nu" (009 FR-004).
    await expect(picker.getByTestId('outfit-dot').first()).toHaveAttribute('data-dot', 'white')
    await shoot(page, '53b-picker-elf-hat-topless')
  })

  // 007 T156 (FR-018): without WebGL the preview names the choices and describes the item.
  test('53c outfit picker without WebGL', async ({ page }) => {
    await openApp(page, { webgl: false })
    await page.getByRole('button', { name: 'Personnes' }).click()
    const lea = dialog(page).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await lea.getByRole('button', { name: 'Personnage' }).click()
    const picker = page.getByTestId('outfit-picker')
    for (let i = 0; i < 5; i++) await picker.getByRole('button', { name: 'Accessoire : suivant' }).click()
    await expect(picker.getByTestId('outfit-preview')).toHaveAttribute('data-preview', 'text')
    await shoot(page, '53c-picker-no-webgl')
  })

  // 012 T4: the picker with its « Peau » row on top, a deep tone picked (the preview wears it); then the
  // dialog column at 680 px wide, where the 8 swatches wrap onto two lines.
  test('61 skin row in the picker', async ({ page }) => {
    await openApp(page)
    await page.getByRole('banner').getByRole('button', { name: /Je suis : Théo/ }).click()
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    const picker = page.getByTestId('outfit-picker')
    await expect(picker.getByTestId('outfit-preview')).toHaveAttribute('data-preview', 'webgl')
    await picker.getByRole('radio', { name: 'Teinte 7 sur 8', exact: true }).click()
    await expect(picker.getByRole('radio', { name: 'Teinte 7 sur 8', exact: true })).toHaveAttribute('aria-checked', 'true')
    await shoot(page, '61-picker-skin')
    if (test.info().project.name !== 'desktop') return
    await page.setViewportSize({ width: 680, height: 800 })
    await shoot(page, '61b-picker-skin-680')
  })

  // 019 T4: the picker with its « Cheveux » row, stepped to Rose (the preview wears it); desktop two
  // columns, phone full screen with « Enregistrer » still in view.
  // Given Théo's « Mon personnage » picker with its WebGL preview
  // When « Cheveux : suivant » is stepped until the row shows Rose
  // Then the capture shows the « Cheveux » row on Rose and the preview wearing it
  test('63 hair row in the picker', async ({ page }) => {
    await openApp(page)
    await page.getByRole('banner').getByRole('button', { name: /Je suis : Théo/ }).click()
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    const picker = page.getByTestId('outfit-picker')
    await expect(picker.getByTestId('outfit-preview')).toHaveAttribute('data-preview', 'webgl')
    const row = picker.locator('[data-testid="outfit-row"][data-place="hair"]')
    const rose = SCENE_HAIR_CHOICES[HAIR_NAMES.indexOf('Rose')]
    for (let i = 0; i < SCENE_HAIR_CHOICES.length && (await row.getAttribute('data-value')) !== rose; i++) {
      await picker.getByRole('button', { name: 'Cheveux : suivant' }).click()
    }
    await expect(row).toHaveAttribute('data-value', rose)
    await shoot(page, '63-picker-hair')
  })

  // 007 T158 (FR-021): the invitation in the header beside the identity button, and on "me"'s People line.
  test('54 outfit invitation', async ({ page }) => {
    await openApp(page, { webgl: false })
    await expect(page.getByTestId('outfit-invite')).toBeVisible()
    await shoot(page, '54-invite-header')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    await expect(dialog(page).getByTestId('outfit-invite')).toBeVisible()
    await shoot(page, '54b-invite-people')
  })

  // 009 T186 (quickstart section 3, states 56-60): the shirt colour is the dot colour.
  // 56: everyone topless, so every dot is white with its ink ring, on the June bars (light and dark
  // ones through the festival-id colours) and in Nuits sonores' open card.
  test('56 white dots on light and dark bars', async ({ page }) => {
    await openApp(page, { data: allTopless(), me: seedPeople.lea.id })
    await shoot(page, '56-white-dots-bars')
    await bars(page, festivals.nuitsSonores.id).first().click()
    await expect(dialog(page)).toBeVisible()
    await shoot(page, '56-white-dots-card-nuits-sonores')
  })

  // Split from 56 for the 30 s budget, like 53b.
  test('56b white dots in the Hellfest card', async ({ page }) => {
    await openApp(page, { data: allTopless(), me: seedPeople.lea.id })
    await openHellfest(page)
    await shoot(page, '56-white-dots-card-hellfest')
  })

  // 57: a topless "me": identity button in the header and the People line.
  test('57 topless me in header and People', async ({ page }) => {
    const data = { ...seedData, people: seedData.people.map((p) => (p.id === seedPeople.lea.id ? { ...p, outfit: { shirt: 'bare', item: 'none' } } : p)) }
    await openApp(page, { data, me: seedPeople.lea.id })
    await expect(page.getByRole('banner').getByRole('button', { name: /Je suis : Léa/ })).toBeVisible()
    await shoot(page, '57-topless-me-header')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    await expect(dialog(page).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })).toBeVisible()
    await shoot(page, '57-topless-me-people')
  })

  // 58: the picker on "Torse nu" (white dot in the row, swatches) and on a light colour (Lime).
  for (const [slug, person] of [
    ['topless', { outfit: { shirt: 'bare', item: 'none' } }],
    ['lime', { color: '#9CE569' }],
    ['chartreuse', { color: '#7FFF00' }],
  ] as const) {
    test(`58 picker ${slug}`, async ({ page }) => {
      const data = { ...seedData, people: seedData.people.map((p) => (p.id === seedPeople.lea.id ? { ...p, ...person } : p)) }
      await openApp(page, { data, me: seedPeople.lea.id })
      await page.getByRole('button', { name: 'Personnes' }).click()
      const lea = dialog(page).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
      await lea.getByRole('button', { name: 'Personnage', exact: true }).click()
      const picker = page.getByTestId('outfit-picker')
      await expect(picker.getByTestId('outfit-preview')).toHaveAttribute('data-preview', 'webgl')
      await expect(picker.getByTestId('shirt-swatch')).toHaveCount(22)
      await shoot(page, `58-picker-${slug}`)
    })
  }

  // 59: the People form with its 21 swatches, and 21 friends in one scene, one per colour.
  test('59 People form with 21 swatches', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Personnes' }).click()
    await expect(dialog(page).getByRole('radio')).toHaveCount(21)
    await dialog(page).getByRole('radiogroup').scrollIntoViewIfNeeded()
    await shoot(page, '59-people-form-21-swatches')
  })

  test('59b cast of 21 in one scene', async ({ page }) => {
    const people = PERSON_COLORS.map((color, i) => ({
      id: `p-c${i}`,
      name: `Ami ${i + 1}`,
      color,
      updatedAt: stamp,
      outfit: { shirt: 'own', item: 'none' },
    }))
    await openApp(page, { data: castData('living-festival', people), me: people[0].id, now: UNDER_WAY })
    await showSceneWeek(page, '2027-06-07', 'juin 2027', [[castFestival('living-festival').id, 'living-festival']])
    await shoot(page, '59b-cast-of-21')
  })

  // 60: the light colours (Jaune, Bleu ciel, Menthe, Lime, Moutarde, Chartreuse) as dots on bars and in a card.
  test('60 light colour dots', async ({ page }) => {
    const light = ['#CAB700', '#68A7EA', '#3BE183', '#9CE569', '#CA8A04', '#7FFF00']
    const lightNames = ['Jaune', 'Bleu ciel', 'Menthe', 'Lime', 'Moutarde', 'Chartreuse']
    const people = light.map((color, i) => ({ id: `p-l${i}`, name: lightNames[i], color, updatedAt: stamp }))
    const data: AppData = {
      ...seedData,
      people,
      attendance: [festivals.nuitsSonores, festivals.hellfest, festivals.download].flatMap((f) =>
        people.map((p) => ({ festivalId: f.id, personId: p.id, updatedAt: stamp })),
      ),
    }
    await openApp(page, { data, me: people[0].id })
    await shoot(page, '60-light-dots-bars')
    await openHellfest(page)
    await shoot(page, '60-light-dots-card')
  })

  // 007 T163 (R31 A, SC-002): per scene two casts that between them wear all 18 items (a: nine head and
  // face items, b: the nine others; the own colour, a legacy hex shirt read as the colour, and topless mixed), festival under way,
  // narrow, medium and wide stages through the two projects and the 1920 copy.
  for (const scene of SCENE_KEYS) {
    for (const cast of Object.keys(CAST_KEYS) as CastName[]) {
      test(`50 outfits ${scene} cast ${cast}`, async ({ page }) => {
        const people = castPeople(cast)
        await openApp(page, { data: castData(scene, people), me: people[0].id, now: UNDER_WAY })
        await showSceneWeek(page, '2027-06-07', 'juin 2027', [[castFestival(scene).id, scene]])
        await shoot(page, `50-outfit-${scene}-${cast}`)
      })
    }
  }

  // 007 T163 (R31 B): the 18 items as cut-outs, read in the picker's preview at twice the pixels
  // (Léa's "Accessoire" row, one press per item), three items per test.
  test.describe('item cut-outs', () => {
    test.use({ deviceScaleFactor: 2 })

    for (let from = 0; from < ITEM_KEYS.length; from += 3) {
      const keys = ITEM_KEYS.slice(from, from + 3)
      test(`51 items ${keys[0]}..${keys[keys.length - 1]}`, async ({ page }) => {
        await openApp(page)
        await page.getByRole('button', { name: 'Personnes' }).click()
        const lea = dialog(page).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
        await lea.getByRole('button', { name: 'Personnage' }).click()
        const picker = page.getByTestId('outfit-picker')
        const preview = picker.getByTestId('outfit-preview')
        await expect(preview).toHaveAttribute('data-preview', 'webgl')
        for (let i = 0; i < from; i++) await picker.getByRole('button', { name: 'Accessoire : suivant' }).click()
        for (const key of keys) {
          await picker.getByRole('button', { name: 'Accessoire : suivant' }).click()
          await expect(preview).toHaveAttribute('data-outfit', new RegExp(`\\|${key}$`))
          await settled(page)
          await preview.screenshot({ path: shotPath(page, `51-item-${key}`) })
        }
      })
    }
  })

  // 007 T163 (R31 G, SC-004): fifteen friends in wings, totems and poi on one stage, the costliest items.
  test('55 crowd in costly items', async ({ page }) => {
    const costly = ['wings', 'totem', 'poi'] as const
    const people = Array.from({ length: 15 }, (_, i) => ({
      id: `p-crowd${i}`,
      name: `Ami ${i + 1}`,
      color: PALETTE[i % PALETTE.length],
      updatedAt: stamp,
      outfit: { shirt: 'own', item: costly[i % 3] },
    }))
    await openApp(page, { data: castData('living-festival', people), me: people[0].id, now: UNDER_WAY })
    await showSceneWeek(page, '2027-06-07', 'juin 2027', [[castFestival('living-festival').id, 'living-festival']])
    await shoot(page, '55-crowd-costly')
  })

  // T062: without WebGL the calendar looks like 002 on the Golden Hour sand, with no message.
  test('27 scenes without WebGL', async ({ page }) => {
    await disableWebGL(page)
    await openApp(page)
    await expect(page.getByTestId('scene-overlay')).toHaveAttribute('data-scene-state', 'unsupported')
    await shoot(page, '27-scenes-no-webgl')
  })

  // T061: the SC-004 volume with scenes animated, the case the perf budgets must hold under.
  test.describe('scenes animated', () => {
    test.use({ reducedMotion: 'no-preference' })

    // T073 (Story 5): the 220 px card stage animated with the whole cast, desktop and phone (T129).
    // Installed clock: the governor reads page time, so six busy workers cannot step the card scene
    // down to still before the capture.
    test('31 card stage', async ({ page }) => {
      await seed(page, { webgl: true, clock: 'install' })
      await page.goto('/')
      await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
      await openHellfest(page)
      const stage = dialog(page).getByTestId('card-stage')
      await driveUntil(page, () => stage.getAttribute('data-scenes-ready'), 'true')
      await shootDriven(page, '31-card-stage', () => page.clock.runFor(100))
    })

    // 006 R8: stages with friends animate without hover; on desktop the pointer rests on the first one
    // (30 fps), a phone has no hover. Installed clock, as 31: on the real clock six busy workers could
    // step the governor down to still.
    test('32 fifty festivals', async ({ page }, testInfo) => {
      await seed(page, { webgl: true, clock: 'install', data: bigData(), me: 'p0' })
      await page.goto('/')
      await driveUntil(page, () => page.getByTestId('festival-bar').count().then((n) => n > 0), true)
      await driveUntil(page, async () => (await sceneStages(page)).length > 0, true)
      const [first] = await sceneStages(page)
      if (testInfo.project.name === 'desktop') await hoverStage(page, first.festivalId, first.segment)
      await driveUntil(page, () => sceneState(page), 'running')
      await shootDriven(page, '32-fifty-festivals', () => page.clock.runFor(100))
    })

    // T090, 006 R8: Hellfest's stage a fifth of a second after the pointer left, easing back from 30
    // to the ambient 12 pictures a second; its decor-only second row stays still.
    test('34 stage easing', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'scenes and hover are desktop only')
      await seed(page, { webgl: true, clock: 'install' })
      await page.goto('/')
      await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
      await scrollToWeek(page, '2027-06-14')
      await driveUntil(page, async () => (await sceneStages(page)).some((s) => s.festivalId === festivals.hellfest.id), true)
      await hoverStage(page, festivals.hellfest.id, 0)
      await driveUntil(page, () => sceneState(page), 'running')
      await pinClock(page)
      await page.clock.runFor(500)
      await page.mouse.move(1, 1)
      await shootDriven(page, '34-stage-easing', () => page.clock.runFor(200), { pin: false })
    })

    // 006 T120-T121: Sam clicked (tapped on the phone, T129) on Hellfest's stage, his reaction 0.4 s in,
    // his name bubble above his head.
    test('35 scene click reaction', async ({ page }, testInfo) => {
      await seed(page, { webgl: true, clock: 'install', data: hellfestOnlyData })
      await page.goto('/')
      await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
      await scrollToWeek(page, '2027-06-14')
      const sam = seedPeople.sam.id
      await driveUntil(page, async () => (await sceneHeads(page)).some((h) => h.personId === sam), true)
      await pinClock(page)
      const head = (await sceneHeads(page)).find((h) => h.personId === sam)!
      if (testInfo.project.name === 'phone') await page.touchscreen.tap(head.x, head.y)
      else await page.mouse.click(head.x, head.y)
      await driveUntil(page, async () => (await sceneStages(page)).some((s) => s.reaction === sam), true)
      await shootDriven(page, '35-scene-click-reaction', () => page.clock.runFor(300), { pin: false })
    })

    // 006 T136: Sam clicked (tapped on the phone) on Hellfest's card stage, his reaction 0.4 s in, his
    // name bubble inside the card stage.
    test('35b card click reaction', async ({ page }, testInfo) => {
      await seed(page, { webgl: true, clock: 'install', data: hellfestOnlyData })
      await page.goto('/')
      await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
      await openHellfest(page)
      const stage = dialog(page).getByTestId('card-stage')
      await driveUntil(page, () => stage.getAttribute('data-scenes-ready'), 'true')
      const sam = seedPeople.sam.id
      const cardHeads = () => stage.locator('canvas').evaluate((el) => (el as HTMLCanvasElement & { __fftSceneInfo: { heads(): { personId: string; x: number; y: number }[] } }).__fftSceneInfo.heads())
      await driveUntil(page, async () => (await cardHeads()).some((h) => h.personId === sam), true)
      await pinClock(page)
      const head = (await cardHeads()).find((h) => h.personId === sam)!
      if (testInfo.project.name === 'phone') await page.touchscreen.tap(head.x, head.y)
      else await page.mouse.click(head.x, head.y)
      await driveUntil(page, () => stage.getAttribute('data-reaction'), sam)
      await expect(stage.getByTestId('scene-name-bubble')).toHaveText(seedPeople.sam.name)
      await shootDriven(page, '35b-card-click-reaction', () => page.clock.runFor(300), { pin: false })
    })

    // 006 T121: the mouse over Sam's head, no click: only the name bubble, over the bars' row.
    test('36 scene hover name', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'hover is a fine-pointer gesture')
      await seed(page, { webgl: true, clock: 'install', data: hellfestOnlyData })
      await page.goto('/')
      await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
      await scrollToWeek(page, '2027-06-14')
      const sam = seedPeople.sam.id
      await driveUntil(page, async () => (await sceneHeads(page)).some((h) => h.personId === sam), true)
      await pinClock(page)
      const head = (await sceneHeads(page)).find((h) => h.personId === sam)!
      await page.mouse.move(head.x - 3, head.y)
      await page.mouse.move(head.x, head.y)
      await expect(page.getByTestId('scene-name-bubble')).toHaveText(seedPeople.sam.name)
      await shootDriven(page, '36-scene-hover-name', () => page.clock.runFor(300), { pin: false })
    })

    // 006 T124: Hellfest's card under a date before the festival, the switch on "Avant".
    test('37 ambiance before', async ({ page }) => {
      await openHellfestCardDriven(page)
      await shootDriven(page, '37-ambiance-before', () => page.clock.runFor(100))
    })

    // 006 T124: "Après" pressed and captured 150 ms into the 0.3 s cross-fade.
    // One capture per test: 37 to 39 in one test, each with its 1920 copy, used 22 s of the 30 s budget alone.
    test('38 ambiance crossfade', async ({ page }) => {
      await switchToAfter(page)
      await shootDriven(page, '38-ambiance-crossfade', () => page.clock.runFor(150), { pin: false })
    })

    // 006 T124: "Après" pressed, once the cross-fade has settled (the same page time as after 38).
    test('39 ambiance after', async ({ page }) => {
      await switchToAfter(page)
      await shootDriven(page, '39-ambiance-after', () => page.clock.runFor(750), { pin: false })
    })

    // 007 T163 (R31 F): a totem wearer in the circle's hand-holding act, the totem slung on the back
    // because both hands are used; driven clock, 3 s into the festival's act (cut-out at twice the pixels).
    test('54c totem set aside', async ({ page }) => {
      const people = castPeople('b').slice(0, 4)
      people[0] = { ...people[0], outfit: { shirt: 'own', item: 'totem' } }
      await seed(page, { webgl: true, clock: 'install', data: castData('dance-circle', people), me: people[0].id, now: UNDER_WAY })
      await page.goto('/')
      const id = castFestival('dance-circle').id
      await driveUntil(page, () => bars(page, id).count().then((n) => n > 0), true)
      await driveUntil(page, async () => (await sceneStages(page)).some((s) => s.festivalId === id && s.cast && s.outfits?.includes('p-b0=')), true)
      // The circle's acts loop every 20.2 s on page time: from the 10 s pin, 3 s into the next loop's ring.
      await shootDriven(page, '54c-totem-set-aside', async () => {
        await page.clock.fastForward(13_100)
        await page.clock.runFor(100)
      })
    })

    // 007 T163 (R31 C, SC-002): the shared ambiance stages with an outfitted cast, before, during and
    // after (the sleeping pile glows), on the card stage at twice the pixels. One scene covers all seven:
    // the ambiances are the same engine stages.
    test.describe('outfit ambiances', () => {
      test.use({ deviceScaleFactor: 2 })

      for (const [button, ambiance] of AMBIANCE_RADIOS) {
        test(`52 outfit ambiance ${ambiance}`, async ({ page }) => {
          const people = castPeople('a').slice(0, 6)
          await seed(page, { webgl: true, clock: 'install', data: castData('camp', people), me: people[0].id, now: UNDER_WAY })
          await page.goto('/')
          const id = castFestival('camp').id
          await driveUntil(page, () => bars(page, id).count().then((n) => n > 0), true)
          await bars(page, id).first().click()
          await expect(dialog(page)).toBeVisible()
          const stage = dialog(page).getByTestId('card-stage')
          await dialog(page).getByRole('radio', { name: button }).click()
          await expect(stage).toHaveAttribute('data-ambiance', ambiance)
          await driveUntil(page, () => stage.getAttribute('data-scenes-ready'), 'true')
          const name = `52-outfit-${ambiance}`
          await shootDriven(page, name, async () => page.clock.runFor(ambiance === 'before' ? await msToSettledCamp(page) : 600), { large: false })
          await stage.screenshot({ path: shotPath(page, `${name}-stage`) })
        })
      }
    })

    // 012 T4: eight friends, one per skin tone (lightest first), on the card stage at twice the pixels,
    // by day and at night: deep tones warm, faces readable, olive apart from its neighbours.
    test.describe('skin tones', () => {
      test.use({ deviceScaleFactor: 2 })

      for (const [button, ambiance] of AMBIANCE_RADIOS.filter(([, a]) => a !== 'before')) {
        test(`62 skin tones ${ambiance}`, async ({ page }) => {
          const people = SCENE_SKIN.map((skin, i) => ({
            id: `p-s${i}`,
            name: NAMES[i],
            color: PALETTE[i],
            updatedAt: stamp,
            outfit: { shirt: 'own', item: 'none', skin },
          }))
          await seed(page, { webgl: true, clock: 'install', data: castData('dance-circle', people), me: people[0].id, now: UNDER_WAY })
          await page.goto('/')
          const id = castFestival('dance-circle').id
          await driveUntil(page, () => bars(page, id).count().then((n) => n > 0), true)
          await bars(page, id).first().click()
          await expect(dialog(page)).toBeVisible()
          const stage = dialog(page).getByTestId('card-stage')
          await dialog(page).getByRole('radio', { name: button }).click()
          await expect(stage).toHaveAttribute('data-ambiance', ambiance)
          await expect(stage).toHaveAttribute('data-outfits', new RegExp(`p-s7=[^ ]+\\|${SCENE_SKIN[7]}`))
          await driveUntil(page, () => stage.getAttribute('data-scenes-ready'), 'true')
          const name = `62-skin-tones-${ambiance}`
          await shootDriven(page, name, () => page.clock.runFor(600), { large: false })
          await stage.screenshot({ path: shotPath(page, `${name}-stage`) })
        })
      }
    })

    // 019 T4: eleven friends, one per hair colour in row order, three of them in a hat, on the card
    // stage at twice the pixels, by day and at night: each reads as hair, the four new ones apart.
    test.describe('hair colours', () => {
      test.use({ deviceScaleFactor: 2 })
      // Hats that leave the hair showing (a bucket hat or a beanie hides it all), on old colours only.
      const HATS: Record<number, string> = { 0: 'top-hat', 3: 'led-cat-ears', 8: 'led-cat-ears' }

      for (const [button, ambiance] of AMBIANCE_RADIOS.filter(([, a]) => a !== 'before')) {
        // Given eleven friends on a festival under way, one per hair colour in row order, three in a hat
        // When the card opens on the `during` or `after` ambiance and its stage is drawn
        // Then the page and the card stage at 2x are captured, every hair colour on the stage
        test(`64 hair colours ${ambiance}`, async ({ page }) => {
          const people = SCENE_HAIR_CHOICES.map((hair, i) => ({
            id: `p-h${i}`,
            name: HAIR_NAMES[i],
            color: PERSON_COLORS[i],
            updatedAt: stamp,
            outfit: { shirt: 'own', item: HATS[i] ?? 'none', hair },
          }))
          await seed(page, { webgl: true, clock: 'install', data: castData('dance-circle', people), me: people[0].id, now: UNDER_WAY })
          await page.goto('/')
          const id = castFestival('dance-circle').id
          await driveUntil(page, () => bars(page, id).count().then((n) => n > 0), true)
          await bars(page, id).first().click()
          await expect(dialog(page)).toBeVisible()
          const stage = dialog(page).getByTestId('card-stage')
          await dialog(page).getByRole('radio', { name: button }).click()
          await expect(stage).toHaveAttribute('data-ambiance', ambiance)
          await expect(stage).toHaveAttribute('data-outfits', new RegExp(`p-h10=[^ ]+\\|${SCENE_HAIR_CHOICES[10]}`))
          await driveUntil(page, () => stage.getAttribute('data-scenes-ready'), 'true')
          const name = `64-hair-colours-${ambiance}`
          await shootDriven(page, name, () => page.clock.runFor(600), { large: false })
          await stage.screenshot({ path: shotPath(page, `${name}-stage`) })
        })
      }
    })

    // T125 (SC-002, FR-024): "Avant" / "Pendant" / "Après" in two scenes' own decor, on the card and on
    // the calendar. Twice the pixels: the 220 px card stage and Hellfest's calendar stages are also cut
    // out on their own, so backpacks, tents and the sleeping pile's "z" read (both projects since T129).
    test.describe('ambiances per scene', () => {
      test.use({ deviceScaleFactor: 2 })

      for (const scene of ['swim', 'camp'] as const) {
        for (const [button, ambiance] of AMBIANCE_RADIOS) {
          test(`40 ambiance ${scene} ${ambiance}`, async ({ page }) => {
            const name = `40-ambiance-${scene}-${ambiance}`
            await seed(page, { webgl: true, clock: 'install', data: fiveFriendsAt(scene), me: 'p-0' })
            await page.goto('/')
            await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
            await scrollToWeek(page, '2027-06-14')
            await driveUntil(page, async () => (await sceneStages(page)).some((s) => s.festivalId === festivals.hellfest.id && s.scene === scene), true)
            await openHellfest(page)
            const stage = dialog(page).getByTestId('card-stage')
            await dialog(page).getByRole('radio', { name: button }).click()
            await expect(stage).toHaveAttribute('data-ambiance', ambiance)
            // 0.6 s: the 0.3 s cross-fade is over, the act itself is caught a little way in.
            // No 1920 pass: the cut-outs below carry the detail, at twice the pixels.
            await driveUntil(page, () => stage.getAttribute('data-scenes-ready'), 'true')
            await shootDriven(page, `${name}-card`, async () => page.clock.runFor(ambiance === 'before' ? await msToSettledCamp(page) : 600), { large: false })
            await stage.screenshot({ path: shotPath(page, `${name}-card-stage`) })
            await page.keyboard.press('Escape')
            await expect(dialog(page)).toHaveCount(0)
            // The cast box is read before the capture: its wait drives the clock a load-dependent number of steps.
            const castBox = await hellfestCastBox(page, ambiance)
            await shootDriven(page, `${name}-calendar`, () => page.clock.runFor(600), { large: false })
            await page.screenshot({ path: shotPath(page, `${name}-calendar-stage`), clip: castBox })
          })
        }
      }

      // 013 (backlog 9): twelve friends asleep, the largest group tested: every face and shirt seen,
      // lying in head-to-toe pairs, layered, a few dozing sitting.
      for (const scene of ['swim', 'camp'] as const) {
        test(`41 sleep pile twelve ${scene}`, async ({ page }) => {
          const name = `41-sleep-pile-twelve-${scene}`
          await seed(page, { webgl: true, clock: 'install', data: friendsAt(scene, 12), me: 'p-0' })
          await page.goto('/')
          await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
          await scrollToWeek(page, '2027-06-14')
          await driveUntil(page, async () => (await sceneStages(page)).some((s) => s.festivalId === festivals.hellfest.id && s.scene === scene), true)
          await openHellfest(page)
          const stage = dialog(page).getByTestId('card-stage')
          await dialog(page).getByRole('radio', { name: 'Après' }).click()
          await expect(stage).toHaveAttribute('data-ambiance', 'after')
          await driveUntil(page, () => stage.getAttribute('data-scenes-ready'), 'true')
          await pinClock(page)
          await page.clock.runFor(600)
          await stage.screenshot({ path: shotPath(page, `${name}-card-stage`) })
          await page.keyboard.press('Escape')
          await expect(dialog(page)).toHaveCount(0)
          const castBox = await hellfestCastBox(page, 'after')
          await pinClock(page)
          await page.clock.runFor(600)
          await page.screenshot({ path: shotPath(page, `${name}-calendar-stage`), clip: castBox })
        })
      }
    })
  })

  // T082: the festive page loader, sun most of the way up over the mandala, on both projects since
  // T129. The paused clock keeps the scenes from getting ready (no idle callback, no frame),
  // so the loader stays; its CSS animations are paused at a fixed time, like the micro-animations.
  test.describe('page loader', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('33 page loader', async ({ page }, testInfo) => {
      await seed(page, { webgl: true, clock: 'install' })
      await page.goto('/')
      const loader = page.getByTestId('page-loader')
      await expect(loader).toBeVisible()
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      await freezeAnimations(loader, LOADER_AT)
      await page.screenshot({ path: shotPath(page, '33-page-loader') })
      if (testInfo.project.name !== 'desktop') return
      await page.setViewportSize(LARGE)
      await freezeAnimations(loader, LOADER_AT)
      await page.screenshot({ path: shotPath(page, '33-page-loader') })
    })
  })

  // 003 Story 3 (T069): micro-animations caught midway. CSS animations ignore `page.clock` (R12), so
  // each one is paused at a fixed time through the Web Animations API, again before every capture.
  test.describe('micro-animations midway', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('28 sunrise midway', async ({ page }) => {
      // Installed paused clock: the app's 1.5 s fallback that ends the sunrise only runs inside `runFor`.
      await seed(page, { webgl: true, clock: 'install' })
      await page.goto('/')
      await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
      // Pinned before the festival is added: a later jump would run the 1.5 s fallback that ends the sunrise.
      await pinClock(page)
      await page.getByRole('button', { name: 'Ajouter un festival' }).click()
      const form = dialog(page)
      await form.getByLabel('Nom', { exact: true }).fill('Fête du Soleil')
      await form.getByLabel('Date de début', { exact: true }).fill('2027-06-02')
      await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-04')
      await freezeOnAppear(page, FRESH, SUNRISE_AT)
      await form.getByRole('button', { name: 'Enregistrer' }).click()
      await expect(dialog(page)).toHaveCount(0)
      const fresh = page.locator(FRESH)
      await driveUntil(page, () => fresh.count().then((n) => n > 0), true)
      await shootDriven(page, '28-sunrise-midway', () => freezeAnimations(fresh, SUNRISE_AT), { pin: false })
    })

    test('29 dot pulse', async ({ page }) => {
      await seed(page, { webgl: true, clock: 'install', me: 'p-lea' })
      await page.goto('/')
      await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
      await openHellfest(page)
      await pinClock(page)
      await freezeOnAppear(page, PULSE, PULSE_AT)
      await dialog(page).getByRole('button', { name: 'Je viens' }).click()
      const pulse = page.locator(PULSE)
      await expect(pulse.first()).toBeAttached()
      // The frozen ring outlives the sheet: the capture shows it on the calendar, not behind the panel.
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)
      await shootDriven(page, '29-dot-pulse', () => freezeAnimations(pulse, PULSE_AT), { pin: false })
    })

    test('30 toast undo', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'the move toast comes from a drag, desktop only')
      await openApp(page)
      const cell = (date: string) => page.locator(`[role=cell][data-date="${date}"]`)
      const bar = (await bars(page, festivals.hellfest.id).first().boundingBox())!
      const from = (await cell('2027-06-18').boundingBox())!
      const to = (await cell('2027-06-25').boundingBox())!
      const y = bar.y + bar.height / 2
      await page.mouse.move(from.x + from.width / 2, y)
      await page.mouse.down()
      await page.mouse.move(to.x + to.width / 2, y + to.y - from.y, { steps: 10 })
      await page.mouse.up()
      const toast = page.locator('[data-sonner-toast]', { hasText: '« Hellfest » déplacé du 25/06 au 28/06' })
      await expect(toast).toBeVisible()
      // Hovering pauses the 6 s toast timer.
      await toast.hover()
      await shoot(page, '30-toast-undo', { prepare: () => freezeAnimations(toast, TOAST_AT).then(() => undefined) })
    })
  })

  test('21 card header with a long name', async ({ page }) => {
    const longName = 'Festival international des musiques du monde de Saint-Jean-de-Luz'
    const data: AppData = {
      ...seedData,
      festivals: seedData.festivals.map((f) => (f.id === festivals.hellfest.id ? { ...f, name: longName } : f)),
    }
    await openApp(page, { data })
    await openHellfest(page)
    await shoot(page, '21-card-header-long-name')
  })
})

// 016 T014 (SC-006): the app icons as people meet them, for the owner's review. The files under public/ are
// served by the dev server; the sheet replaces the page so nothing but the icons is on it.
const ICON_SHEET = `<style>
  body { margin: 0; font: 13px system-ui; color: #2B0F2E }
  .row { display: flex; gap: 20px; align-items: flex-end; padding: 20px }
  .sand { background: #FFF1DC } .ink { background: #2B0F2E; color: #FFF1DC }
  figure { margin: 0; display: grid; justify-items: center; gap: 6px }
  .tile { border-radius: 22% } .round { border-radius: 50% }
  .tab { display: flex; gap: 6px; align-items: center; background: #fff; color: #2B0F2E; border-radius: 8px 8px 0 0; padding: 6px 10px }
</style>
<div class="row sand">
  <figure><img class="tile" src="/icons/icon-512.png" width="180" height="180"><figcaption>512 (180 px)</figcaption></figure>
  <figure><img class="tile" src="/icons/apple-touch-icon.png" width="60" height="60"><figcaption>iPhone 180 (60 px)</figcaption></figure>
  <figure><img class="tile" src="/icons/icon-192.png" width="48" height="48"><figcaption>48 px</figcaption></figure>
  <figure><img class="round" src="/icons/icon-maskable-512.png" width="120" height="120"><figcaption>round crop</figcaption></figure>
  <figure><img src="/favicon.svg" width="32" height="32"><figcaption>tab 32</figcaption></figure>
  <figure><span class="tab"><img src="/favicon.svg" width="16" height="16">Festivals entre…</span><figcaption>tab 16</figcaption></figure>
</div>
<div class="row ink">
  <figure><img class="tile" src="/icons/icon-192.png" width="96" height="96"><figcaption>96 px</figcaption></figure>
  <figure><img class="round" src="/icons/icon-maskable-512.png" width="60" height="60"><figcaption>round 60</figcaption></figure>
  <figure><img class="tile" src="/icons/icon-192.png" width="48" height="48"><figcaption>48 px</figcaption></figure>
  <figure><img src="/favicon.svg" width="32" height="32"><figcaption>tab 32</figcaption></figure>
  <figure><img src="/favicon.svg" width="16" height="16"><figcaption>tab 16</figcaption></figure>
</div>`

test.describe('016 icons @screenshots', () => {
  // Given les icônes de l'app livrées sous public/
  // When on les affiche aux tailles d'un écran d'accueil, d'un lanceur rond et d'un onglet, sur sable et sur encre
  // Then une planche est capturée pour la revue de la propriétaire
  test('70-pwa-icons', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'one review sheet; the icons do not depend on the screen')
    await page.route('**/__icon-sheet', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: ICON_SHEET }))
    await page.goto('/__icon-sheet')
    await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())))
    await page.screenshot({ path: shotPath(page, '70-pwa-icons'), fullPage: true })
  })
})

// 002 layout check on a large screen; the projects cover 1280×800 and 375×812.
test.describe('screenshots 1920×1080 @screenshots', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })

  test('22 large screen', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'one large-screen set is enough')
    await openApp(page)
    await shoot(page, '22-filled-calendar')
    await openHellfest(page)
    await shoot(page, '22b-festival-card')
  })
})

// Feature 004 code screen (contracts/ui.md "New screenshot states"): configured build, no token yet.
test.describe('screenshots code screen @screenshots', () => {
  /** The code screen over a fake holding `GROUP_CODE`, focus in the field. */
  async function openCodeScreen(page: Page): Promise<FakeSupabase> {
    const fake = new FakeSupabase()
    fake.changeCode(GROUP_CODE)
    await seed(page, { webgl: true })
    await enableSync(page)
    await mockSupabase(page, fake)
    await page.goto('/')
    await expect(page.getByLabel('Code du groupe')).toBeFocused()
    return fake
  }

  async function enter(page: Page, code: string, error: string) {
    await page.getByLabel('Code du groupe').fill(code)
    await page.getByRole('button', { name: 'Entrer' }).click()
    await expect(page.getByTestId('code-error')).toHaveText(error)
  }

  test('40 code screen', async ({ page }) => {
    await openCodeScreen(page)
    await shoot(page, '40-code-screen')
  })

  test('41 code visible', async ({ page }) => {
    await openCodeScreen(page)
    await page.getByLabel('Code du groupe').fill(GROUP_CODE)
    await page.getByRole('button', { name: 'Afficher le code' }).click()
    await expect(page.getByLabel('Code du groupe')).toHaveAttribute('type', 'text')
    await shoot(page, '41-code-visible')
  })

  test('42 wrong code', async ({ page }) => {
    await openCodeScreen(page)
    await enter(page, 'pas-le-bon-code', 'Code incorrect')
    await shoot(page, '42-code-wrong')
  })

  test('43 offline', async ({ page }) => {
    const fake = await openCodeScreen(page)
    fake.offline = true
    await enter(page, GROUP_CODE, 'Pas de connexion : impossible de vérifier le code. Réessaie quand le réseau revient.')
    await shoot(page, '43-code-offline')
  })

  test('44 locked', async ({ page }) => {
    const fake = await openCodeScreen(page)
    fake.lockFor(900)
    await enter(page, GROUP_CODE, "Trop d'essais, réessaie dans 15 min")
    await shoot(page, '44-code-locked')
  })

  test('45 code changed', async ({ page }) => {
    // A joined device whose token the owner revoked by changing the code: the start-up pull is refused.
    const fake = new FakeSupabase()
    fake.changeCode(GROUP_CODE)
    const token = fake.issueToken()
    fake.changeCode('nouveau-code-123')
    await seed(page, { webgl: true, sync: { joined: true, token } })
    await enableSync(page)
    await mockSupabase(page, fake)
    await page.goto('/')
    await expect(page.getByTestId('code-notice')).toHaveText('Le code du groupe a changé : entre le nouveau code.')
    await expect(page.getByLabel('Code du groupe')).toBeFocused()
    await shoot(page, '45-code-changed')
  })
})

test.describe('screenshots sync indicator @screenshots', () => {
  const shared = withUuids(seedData)
  const sam = shared.people.find((p) => p.name === 'Sam')!
  const hellfest = shared.festivals.find((f) => f.name === 'Hellfest')!
  const nuits = shared.festivals.find((f) => f.name === 'Nuits sonores')!
  const theo = shared.people.find((p) => p.name === 'Théo')!
  /** Three waiting changes: a person, a festival and a « Je viens ». */
  const queue: Change[] = [
    { kind: 'person', key: `person:${sam.id}`, id: sam.id, updatedAt: stamp, deleted: false, data: { name: sam.name, color: sam.color } },
    (({ id, updatedAt, ...data }) => ({ kind: 'festival', key: `festival:${id}`, id, updatedAt, deleted: false, data }) as const)(hellfest),
    { kind: 'attendance', key: `attendance:${nuits.id}:${theo.id}`, festivalId: nuits.id, personId: theo.id, updatedAt: stamp, coming: true },
  ]

  /** The seeded calendar on a joined device; `offline` makes the start-up cycle fail. */
  async function openJoinedCalendar(page: Page, { offline = false } = {}) {
    const fake = new FakeSupabase({ now: () => Date.now() + 3_600_000 })
    fake.changeCode(GROUP_CODE)
    fillFake(fake, shared)
    fake.offline = offline
    await seed(page, { webgl: true, data: shared, me: theo.id, sync: { joined: true, token: fake.issueToken(), queue: offline ? queue : [] } })
    await enableSync(page)
    await mockSupabase(page, fake)
    await page.goto('/')
    await calendarReady(page)
    await expect(page.getByTestId('sync-status')).toHaveAttribute('data-sync-state', offline ? 'offline' : 'synced')
  }

  test('46 sync synced', async ({ page }) => {
    await openJoinedCalendar(page)
    await shoot(page, '46-sync-synced')
  })

  test('47 sync offline pending', async ({ page }) => {
    await openJoinedCalendar(page, { offline: true })
    await expect(page.getByTestId('sync-status')).toHaveText('Hors ligne · 3 modifications en attente')
    await shoot(page, '47-sync-offline-pending')
  })

  // Batch 9: between the phone and desktop layouts the header wraps; it must grow, not overlap the calendar.
  test('47b sync offline pending at 768×1024', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'a tablet width, set on the desktop project')
    await page.setViewportSize({ width: 768, height: 1024 })
    await openJoinedCalendar(page, { offline: true })
    const status = page.getByTestId('sync-status')
    await expect(status).toHaveText('Hors ligne · 3 modifications en attente')
    const header = (await page.locator('header').boundingBox())!
    const main = (await page.locator('main').boundingBox())!
    const sentence = (await status.boundingBox())!
    expect(header.y + header.height).toBeLessThanOrEqual(main.y + 0.5)
    expect(sentence.y + sentence.height).toBeLessThanOrEqual(header.y + header.height)
    await shoot(page, '47b-sync-offline-pending-768', { large: false })
  })
})

// T134 (SC-002): the owner's gallery, 7 scenes x 1, 2, 5, 8 people x before/during/after, one cut-out
// of the 220 px card stage each, both projects. One page load per scene and size: the three acts are
// switched with the card's radios. Not part of `npm run screenshots`; run with
// `npm run screenshots -- --grep @gallery`, captures land in test-results/screenshots/gallery/.
test.describe('gallery @gallery', () => {
  test.use({ reducedMotion: 'no-preference' })

  for (const scene of SCENE_KEYS) {
    for (const count of [1, 2, 5, 8]) {
      test(`gallery ${scene} ${count}`, async ({ page }) => {
        await seed(page, { webgl: true, clock: 'install', data: friendsAt(scene, count), me: 'p-0' })
        await page.goto('/')
        await driveUntil(page, () => bars(page, festivals.hellfest.id).count().then((n) => n > 0), true)
        await openHellfest(page)
        const stage = dialog(page).getByTestId('card-stage')
        for (const [button, ambiance] of AMBIANCE_RADIOS) {
          await dialog(page).getByRole('radio', { name: button }).click()
          await expect(stage).toHaveAttribute('data-ambiance', ambiance)
          await driveUntil(page, () => stage.getAttribute('data-scenes-ready'), 'true')
          await pinClock(page)
          // 0.6 s: the cross-fade is over; "before" waits for the settled camp like test 40.
          await page.clock.runFor(ambiance === 'before' ? await msToSettledCamp(page) : 600)
          await stage.screenshot({ path: shotPath(page, `gallery/${scene}-${count}-${ambiance}`) })
        }
      })
    }
  }
})
