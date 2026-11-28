import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { bigData, emptyData, festivals, seed, seedData } from './fixtures'
import { bars, disableWebGL, sceneStages, scenesReady, scrollToWeek } from './helpers'

// T046 screenshot loop (quickstart.md): seeded data, date frozen at 2027-06-01,
// every state at 1280×800 (desktop project) and 375×812 (phone project); 003 (T018) adds a
// 1920×1080 copy of every desktop state, `<name>-desktop-1920.png`.
// Run with `npm run screenshots`; images land in test-results/screenshots/.

const dialog = (page: Page) => page.getByRole('dialog')

const LARGE = { width: 1920, height: 1080 }

/** Webfonts loaded and every scene stage drawn: the capture shows the final frame. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  // A resize keeps the same stages, so readiness stays true: two frames let the measure pass (queued
  // by the ResizeObserver) redraw at the new size, or running scenes are captured stretched (T062).
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  // The overlay lands with T042; until then there is no scene to wait for.
  if ((await page.locator('[data-testid="scene-overlay"]').count()) > 0) await scenesReady(page)
}

/** `<name>-phone.png`, `<name>-desktop.png`, or `<name>-desktop-1920.png` when the desktop page is 1920 wide. */
function shotPath(page: Page, name: string): string {
  const project = test.info().project.name
  const suffix = project === 'desktop' && page.viewportSize()?.width === LARGE.width ? 'desktop-1920' : project
  return `test-results/screenshots/${name}-${suffix}.png`
}

async function shoot(page: Page, name: string, { large = true }: { large?: boolean } = {}) {
  // Let sheet and dialog animations finish.
  await page.waitForTimeout(400)
  await settled(page)
  await page.screenshot({ path: shotPath(page, name) })
  const size = page.viewportSize()
  // Desktop states also at 1920×1080, unless already at that size or mid-gesture: a resize under a
  // held mouse button moves the bars away from the pointer (those tests run a 1920 pass of their own).
  if (!large || test.info().project.name !== 'desktop' || !size || size.width === LARGE.width) return
  await page.setViewportSize(LARGE)
  await settled(page)
  await page.screenshot({ path: shotPath(page, name) })
  // Back to the project size so the rest of the test runs on the layout it was written for.
  await page.setViewportSize(size)
  await settled(page)
}

async function openApp(page: Page, options: Parameters<typeof seed>[1] = {}) {
  await seed(page, options)
  await page.goto('/')
  await expect(page.getByTestId('calendar-month-label')).toHaveText('juin 2027')
}

async function openHellfest(page: Page) {
  await bars(page, festivals.hellfest.id).first().click()
  await expect(dialog(page)).toBeVisible()
}

/** Hellfest card with the attendee picker open and Léa ticked, not saved yet. */
async function pickLea(page: Page) {
  await openApp(page)
  await openHellfest(page)
  await dialog(page).getByRole('button', { name: 'Choisir' }).click()
  await dialog(page).getByRole('checkbox', { name: 'Léa' }).click()
  await dialog(page).getByTestId('attendee-picker').scrollIntoViewIfNeeded()
}

/**
 * Puts `monday`'s week on the top row. Desktop: waits until each festival of `stages` has a stage
 * of that kind (any kind when null), so the capture is not taken on the previous scroll position's
 * markers. Phone: scenes stay off below 768 px, the same week is captured without any stage.
 */
async function showSceneWeek(page: Page, monday: string, month: string, stages: [string, string | null][]) {
  await scrollToWeek(page, monday)
  await expect(page.getByTestId('calendar-month-label')).toHaveText(month)
  if (test.info().project.name !== 'desktop') {
    await scenesReady(page)
    await expect(page.getByTestId('scene-stage')).toHaveCount(0)
    return
  }
  await expect
    .poll(async () => {
      const shown = await sceneStages(page)
      return stages.filter(([id, kind]) => !shown.some((s) => s.festivalId === id && (!kind || s.kind === kind)))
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
    await shoot(page, '09-identity-picker')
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
      people: names.map((name, i) => ({ id: `p-${i}`, name, color: colors[i] })),
      attendance: ['p-0', 'p-3', 'p-9'].map((personId) => ({ festivalId: festivals.hellfest.id, personId })),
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
  // over the weekday header. The phone captures the same weeks with scenes off.
  test('24 scenes in June', async ({ page }) => {
    await openApp(page)
    await showSceneWeek(page, '2027-06-07', 'juin 2027', [
      [festivals.nuitsSonores.id, null],
      [festivals.hellfest.id, 'river'],
    ])
    await shoot(page, '24-scenes-june')
  })

  test('25 scenes across a week boundary', async ({ page }) => {
    await openApp(page)
    // Hellfest (Fri 18 → Mon 21) has one stage per week row; Download under it on 20–21 June.
    await showSceneWeek(page, '2027-06-14', 'juin 2027', [[festivals.hellfest.id, 'river']])
    await shoot(page, '25-scenes-crossing-week')
  })

  test('26 dancefloor scene', async ({ page }) => {
    await openApp(page)
    await showSceneWeek(page, '2027-07-12', 'juillet 2027', [[festivals.hadra.id, 'dancefloor']])
    await shoot(page, '26-scene-dancefloor')
  })

  // T051: Rock en Seine (27–29 August) is the fixture that rolls circus (tasks.md, T038 table).
  test('26b circus scene', async ({ page }) => {
    await openApp(page)
    await showSceneWeek(page, '2027-08-23', 'août 2027', [[festivals.rockEnSeine.id, 'circus']])
    await shoot(page, '26b-scene-circus')
  })

  // T052: Hellfest (camping) is river by rule; its week of 14 June shows the lagoon and campers.
  test('26c river scene', async ({ page }) => {
    await openApp(page)
    await showSceneWeek(page, '2027-06-14', 'juin 2027', [[festivals.hellfest.id, 'river']])
    await shoot(page, '26c-scene-river')
  })

  // T062: without WebGL the calendar looks like 002 on the Golden Hour sand, with no message.
  test('27 scenes without WebGL', async ({ page }) => {
    await disableWebGL(page)
    await openApp(page)
    const expected = test.info().project.name === 'desktop' ? 'unsupported' : 'off'
    await expect(page.getByTestId('scene-overlay')).toHaveAttribute('data-scene-state', expected)
    await shoot(page, '27-scenes-no-webgl')
  })

  // T061: the SC-004 volume with scenes animated, the case the perf budgets must hold under.
  test.describe('scenes animated', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('32 fifty festivals', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'scenes run from 768 px')
      await openApp(page, { data: bigData(), me: 'p0' })
      await expect(page.getByTestId('scene-overlay')).toHaveAttribute('data-scene-state', 'running')
      await shoot(page, '32-fifty-festivals')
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
