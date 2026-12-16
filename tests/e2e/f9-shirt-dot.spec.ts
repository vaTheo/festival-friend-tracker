import { expect, test, type Locator, type Page } from '@playwright/test'
import type { AppData, Festival, Person } from '../../src/domain/types'
import { festival as festivalOf, festivals, people, seed, seedData, stamp } from './fixtures'
import { bars, driveUntil, sceneHeads, sceneStages, scenesReady, storedData } from './helpers'

// 009 US2: a topless person's dot is white with an ink border, everywhere a dot shows (FR-002, FR-003,
// FR-007). Computed styles, so the test reads what the eye sees.

const WHITE = 'rgb(255, 255, 255)'
const INK = 'rgb(43, 15, 46)'
const SAND = 'rgb(255, 241, 220)'

// Léa goes topless; Théo (me) and Sam keep their colour. Léa comes to Eurockéennes.
const topless = {
  ...seedData,
  people: seedData.people.map((p) => (p.id === people.lea.id ? { ...p, outfit: { shirt: 'bare', item: 'none' } } : p)),
}

const dotOf = (scope: Locator) => scope.locator('span[aria-hidden="true"].rounded-full').first()

async function expectWhiteDot(dot: Locator) {
  await expect(dot).toBeVisible()
  await expect(dot).toHaveCSS('background-color', WHITE)
  await expect(dot).toHaveCSS('border-top-width', '1px')
  await expect(dot).toHaveCSS('border-top-color', INK)
  await expect(dot).toHaveCSS('border-top-style', 'solid')
  // The sand ring (a box-shadow) stays around the border, so the dot reads on light and dark bars alike.
  await expect(dot).toHaveCSS('box-shadow', new RegExp(SAND.replace(/[()]/g, '\\$&')))
}

async function open(page: Page, me: string = people.theo.id) {
  await seed(page, { data: topless, me })
  await page.goto('/')
  await expect(bars(page, festivals.eurockeennes.id).first()).toBeVisible()
}

test.describe('white dot visible (US2)', () => {
  test('festival bar: white fill, ink border, name kept in title and aria-label', async ({ page }) => {
    await open(page)
    const bar = bars(page, festivals.eurockeennes.id).first()
    const dot = bar.locator('[data-testid="attendee-dot"][title="Léa"]')
    await expectWhiteDot(dot)
    await expect(bar.locator('[data-slot="festival-dots"]')).toHaveAttribute('aria-label', /Léa/)
    // Others keep their colour and no border.
    await expect(bar.locator('[data-testid="attendee-dot"][title="Sam"]')).toHaveCSS('background-color', 'rgb(234, 88, 12)')
    await expect(bar.locator('[data-testid="attendee-dot"][title="Sam"]')).toHaveCSS('border-top-width', '0px')
  })

  test('print media keeps the ink border', async ({ page }) => {
    await open(page)
    await page.emulateMedia({ media: 'print' })
    await expectWhiteDot(bars(page, festivals.eurockeennes.id).first().locator('[data-testid="attendee-dot"][title="Léa"]'))
  })

  test('card, People line and identity button', async ({ page }) => {
    await open(page, people.lea.id)
    await expectWhiteDot(dotOf(page.getByRole('banner').getByRole('button', { name: /Je suis : Léa/ })))

    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    const sheet = page.getByRole('dialog', { name: 'Personnes' })
    const line = sheet.getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await expectWhiteDot(dotOf(line))
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()

    await bars(page, festivals.eurockeennes.id).first().click()
    const card = page.getByRole('dialog')
    const item = card.getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await expectWhiteDot(dotOf(item))
    await expect(item).toContainText('Léa')
  })
})

// 009 FR-015 (contracts/ui.md "Swatches under the row"): the 22 swatches under the picker's "Haut" row,
// tapped or keyed, fit the screen and stay in step with the row, its dot and the preview.
test.describe('swatches (FR-015)', () => {
  const picker = (page: Page) => page.getByTestId('outfit-picker')
  const shirtRow = (page: Page) => picker(page).locator('[data-testid="outfit-row"][data-place="shirt"]')
  const swatch = (page: Page, name: string) => picker(page).getByRole('radiogroup', { name: 'Haut' }).getByRole('radio', { name, exact: true })

  async function openPicker(page: Page) {
    await seed(page)
    await page.goto('/')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    const line = page.getByRole('dialog', { name: 'Personnes' }).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await line.getByRole('button', { name: 'Personnage' }).click()
    await expect(picker(page)).toBeVisible()
  }

  test('22 swatches of 44 × 44 px, no horizontal scroll, footer in view', { tag: '@phone' }, async ({ page }) => {
    await openPicker(page)
    const all = picker(page).getByTestId('shirt-swatch')
    await expect(all).toHaveCount(22)
    const viewport = page.viewportSize()!
    for (const one of await all.all()) {
      const box = (await one.boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
    }
    const scroll = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, inner: window.innerWidth }))
    expect(scroll.width).toBeLessThanOrEqual(scroll.inner)
    for (const name of ['Au hasard', 'Annuler', 'Enregistrer']) {
      const box = (await picker(page).getByRole('button', { name }).boundingBox())!
      expect(box.y + box.height, name).toBeLessThanOrEqual(viewport.height)
    }
    await expect(swatch(page, 'Vert')).toHaveAttribute('aria-checked', 'true')
  })

  test('a tap moves the row, its dot and the preview; "Enregistrer" saves that colour', async ({ page }) => {
    await openPicker(page)
    await swatch(page, 'Corail').click()
    await expect(shirtRow(page).getByTestId('outfit-choice')).toHaveText('Corail')
    await expect(shirtRow(page).getByTestId('outfit-dot')).toHaveAttribute('data-dot', '#F32451')
    await expect(picker(page).getByTestId('outfit-preview')).toHaveAttribute('data-outfit', '#F32451|none')
    await expect(swatch(page, 'Corail')).toHaveAttribute('aria-checked', 'true')
    await expect(swatch(page, 'Vert')).toHaveAttribute('aria-checked', 'false')
    await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker(page)).toHaveCount(0)
    const lea = (await storedData(page)).people.find((p) => p.id === people.lea.id)
    expect(lea?.color).toBe('#F32451')
    expect(lea?.outfit?.shirt).toBe('own')
  })

  test('keyboard: End checks "Torse nu", the arrows wrap to "Rouge"', async ({ page }) => {
    await openPicker(page)
    await swatch(page, 'Vert').focus()
    await page.keyboard.press('End')
    await expect(swatch(page, 'Torse nu')).toBeFocused()
    await expect(shirtRow(page).getByTestId('outfit-dot')).toHaveAttribute('data-dot', 'white')
    await page.keyboard.press('ArrowRight')
    await expect(swatch(page, 'Rouge')).toBeFocused()
    await expect(shirtRow(page)).toHaveAttribute('data-value', '#DC2626')
  })
})

// 009 FR-005 (research R12): the People swatch and the picker's "Haut" row are one colour, seen from two places.
test.describe('two places (FR-005)', () => {
  const sheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })
  const line = (page: Page) => sheet(page).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })

  async function openPeople(page: Page) {
    await seed(page)
    await page.goto('/')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    await expect(sheet(page)).toBeVisible()
  }

  test('a swatch save moves the picker row and preview', async ({ page }) => {
    await openPeople(page)
    await line(page).getByRole('button', { name: 'Modifier' }).click()
    await sheet(page).getByRole('radio', { name: 'Corail' }).check()
    await sheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await line(page).getByRole('button', { name: 'Personnage' }).click()
    const picker = page.getByTestId('outfit-picker')
    await expect(picker.locator('[data-testid="outfit-row"][data-place="shirt"]').getByTestId('outfit-choice')).toHaveText('Corail')
    await expect(picker.getByTestId('outfit-preview')).toHaveAttribute('data-outfit', '#F32451|none')
  })

  test('a picker save moves the swatch of the open edit form', async ({ page }) => {
    await openPeople(page)
    await line(page).getByRole('button', { name: 'Modifier' }).click()
    await expect(sheet(page).getByRole('radio', { name: 'Vert', exact: true })).toBeChecked()
    await line(page).getByRole('button', { name: 'Personnage' }).click()
    const picker = page.getByTestId('outfit-picker')
    await picker.getByRole('radiogroup', { name: 'Haut' }).getByRole('radio', { name: 'Corail', exact: true }).click()
    await picker.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker).toHaveCount(0)
    await expect(sheet(page).getByRole('radio', { name: 'Corail' })).toBeChecked()
    await expect(sheet(page).getByRole('radio', { name: 'Vert', exact: true })).not.toBeChecked()
  })
})

// 009 stories end to end (T182): one colour for the shirt and the dot, saved from the picker, read from
// the `scene-stage` look keys and the computed colour of every dot, never from canvas pixels. Both
// festivals lie in the rows shown at load (1 June 2027).
const ORANGE = 'rgb(234, 88, 12)'
const RED = 'rgb(220, 38, 38)'
const SAVE_WITHIN_MS = 1000 // SC-002

const first = festivalOf({ id: 'f-un', name: 'Premier rendez-vous', startDate: '2027-06-07', endDate: '2027-06-09' })
const second = festivalOf({ id: 'f-deux', name: 'Second rendez-vous', startDate: '2027-06-14', endDate: '2027-06-16' })

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })
const picker = (page: Page) => page.getByTestId('outfit-picker')
const line = (page: Page, name: string) => sheet(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })
const swatchOf = (page: Page, name: string) => picker(page).getByRole('radiogroup', { name: 'Haut' }).getByRole('radio', { name, exact: true })
const dotsOf = (page: Page, festival: Festival, name: string) =>
  bars(page, festival.id).first().locator(`[data-testid="attendee-dot"][title="${name}"]`)

function sceneData(who: Person[], ...at: Festival[][]): AppData {
  const all = at.flat()
  const coming = all.flatMap((f) => who.map((p) => ({ festivalId: f.id, personId: p.id, updatedAt: stamp })))
  return { version: 4, people: who, festivals: all, attendance: coming }
}

/** `data-outfits` of the cast stage of each festival, in the order given. */
async function looks(page: Page, ...which: Festival[]) {
  const stages = await sceneStages(page)
  return which.map((f) => stages.find((s) => s.festivalId === f.id && s.cast)?.outfits ?? null)
}

async function openStages(page: Page, data: AppData, me: string, clock: 'fixed' | 'install' = 'fixed') {
  await seed(page, { webgl: true, data, me, clock })
  await page.goto('/')
  await expect(bars(page, first.id).first()).toBeAttached()
  const drawn = async () => (await looks(page, first, second)).every((l) => l !== null)
  // The paused clock draws nothing until frames are driven.
  if (clock === 'install') await driveUntil(page, drawn, true)
  else {
    await scenesReady(page)
    await expect.poll(drawn).toBe(true)
    await scenesReady(page)
  }
}

async function openPeople(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
  await expect(sheet(page)).toBeVisible()
}

/** From the People sheet (opened if needed): the picker of `name`. */
async function openPickerOf(page: Page, name: string) {
  if (!(await sheet(page).isVisible())) await openPeople(page)
  await line(page, name).getByRole('button', { name: 'Personnage', exact: true }).click()
  await expect(picker(page)).toBeVisible()
}

async function saveInPicker(page: Page) {
  await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
  await expect(picker(page)).toHaveCount(0)
}

const rawOf = (page: Page) => page.evaluate(() => ({ data: localStorage.getItem('fft:data'), sync: localStorage.getItem('fft:sync') }))

test.describe('save a colour (US1-1, FR-002, SC-002)', () => {
  // Given Léa (green, me) and Théo on two festivals, all drawn
  // When Léa moves "Haut" to Orange, picks the first accessory (elf hat) and saves
  // Then every look key (colour and accessory), bar dot, her People line and her identity dot follow within 1 s, no reload
  test('every dot and every data-outfits follow within 1 s, without reload', async ({ page }) => {
    await openStages(page, sceneData([people.lea, people.theo], [first, second]), people.lea.id)
    expect(await looks(page, first, second)).toEqual(Array(2).fill('p-lea=#16A34A|none p-theo=#2563EB|none'))
    await page.evaluate(() => ((window as unknown as { __kept: boolean }).__kept = true))

    await openPickerOf(page, 'Léa')
    // Green is five places after Rouge: three steps back reach Orange.
    for (let i = 0; i < 3; i++) await picker(page).getByRole('button', { name: 'Haut : précédent' }).click()
    await expect(picker(page).locator('[data-testid="outfit-row"][data-place="shirt"]').getByTestId('outfit-choice')).toHaveText('Orange')
    // The accessory reaches the stages too (007 FR-008, SC-003; was f7-outfit-scenes:64).
    await picker(page).getByRole('button', { name: 'Accessoire : suivant' }).click()
    await saveInPicker(page)

    const expected = 'p-lea=#EA580C|elf-hat p-theo=#2563EB|none'
    await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual([expected, expected])
    const within = { timeout: SAVE_WITHIN_MS }
    await expect(line(page, 'Léa').locator('span[aria-hidden="true"].rounded-full').first()).toHaveCSS('background-color', ORANGE, within)
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toBeHidden()
    for (const festival of [first, second]) await expect(dotsOf(page, festival, 'Léa')).toHaveCSS('background-color', ORANGE, within)
    await expect(dotOf(page.getByRole('banner').getByRole('button', { name: /Je suis : Léa/ }))).toHaveCSS('background-color', ORANGE, within)
    // Théo's dot and shirt did not move.
    await expect(dotsOf(page, first, 'Théo')).toHaveCSS('background-color', 'rgb(37, 99, 235)')
    expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true)
  })

  // Given two saves in a row: Orange, then 23 "Haut : suivant" presses (one lap of the 22 choices plus one)
  // When each is saved
  // Then dots and look keys follow every time and never fall back to the older colour (robustness)
  test('a second save replaces the first on the dots and the stages', async ({ page }) => {
    await openStages(page, sceneData([people.lea], [first, second]), people.lea.id)
    await openPickerOf(page, 'Léa')
    await swatchOf(page, 'Orange').click()
    await saveInPicker(page)
    await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual(Array(2).fill('p-lea=#EA580C|none'))
    await openPickerOf(page, 'Léa')
    // 23 presses (017, 37 before): a full lap through "Torse nu" and back to Rouge proves the wrap.
    for (let i = 0; i < 23; i++) await picker(page).getByRole('button', { name: 'Haut : suivant' }).click()
    // 23 steps on 22 choices land one place after Orange (Orange is second): the third colour, Moutarde.
    await expect(picker(page).locator('[data-testid="outfit-row"][data-place="shirt"]').getByTestId('outfit-choice')).toHaveText('Moutarde')
    await saveInPicker(page)
    await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual(Array(2).fill('p-lea=#CA8A04|none'))
    await page.keyboard.press('Escape')
    await expect(dotsOf(page, first, 'Léa')).toHaveCSS('background-color', 'rgb(202, 138, 4)', { timeout: SAVE_WITHIN_MS })
  })
})

test.describe('cancel paths (US1-2, FR-004)', () => {
  // Given a picker moved by arrow, swatch and "Au hasard"
  // When it is left by "Annuler", Escape, "Fermer" or a click outside
  // Then `fft:data` and `fft:sync` are byte for byte what they were, and the bar dot keeps its colour
  test('every way out but "Enregistrer" leaves the stored document unchanged', { tag: '@phone' }, async ({ page }) => {
    await seed(page, { data: sceneData([people.lea, people.sam], [first]) })
    await page.goto('/')
    await expect(bars(page, first.id).first()).toBeVisible()
    const before = await rawOf(page)
    const exits: Array<[string, () => Promise<void>]> = [
      ['Annuler', () => picker(page).getByRole('button', { name: 'Annuler' }).click()],
      ['Escape', () => page.keyboard.press('Escape')],
      ['Fermer', () => picker(page).getByRole('button', { name: 'Fermer' }).click()],
      ['outside', () => page.mouse.click(2, 2)],
    ]
    // Full screen on a phone: there is no outside to click.
    if (test.info().project.name === 'phone') exits.pop()
    for (const [name, leave] of exits) {
      await openPickerOf(page, 'Léa')
      await picker(page).getByRole('button', { name: 'Haut : suivant' }).click()
      await swatchOf(page, 'Corail').click()
      await picker(page).getByRole('button', { name: 'Au hasard' }).click()
      await swatchOf(page, 'Torse nu').click()
      await expect(picker(page).locator('[data-testid="outfit-row"][data-place="shirt"]').getByTestId('outfit-dot')).toHaveAttribute('data-dot', 'white')
      await leave()
      await expect(picker(page), name).toHaveCount(0)
      expect(await rawOf(page), name).toEqual(before)
    }
    await page.keyboard.press('Escape')
    await expect(dotsOf(page, first, 'Léa')).toHaveCSS('background-color', 'rgb(22, 163, 74)')
  })
})

test.describe('topless then a colour (US2-1, US2-2)', () => {
  // Given Léa and Sam (orange) on two festivals
  // When Sam saves "Torse nu", then saves Orange again
  // Then his dots are white with an ink border and his look key bare, his stored colour is kept
  // underneath, and the second save brings orange back on the dots and the shirt
  test('white dot and bare look, then the colour comes back', async ({ page }) => {
    await openStages(page, sceneData([people.lea, people.sam], [first, second]), people.theo.id)
    await openPickerOf(page, 'Sam')
    await swatchOf(page, 'Torse nu').click()
    await saveInPicker(page)
    const topless = 'p-lea=#16A34A|none p-sam=bare|none'
    await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual([topless, topless])
    await page.keyboard.press('Escape')
    for (const festival of [first, second]) await expectWhiteDot(dotsOf(page, festival, 'Sam'))
    expect((await storedData(page)).people.find((p) => p.id === people.sam.id)).toMatchObject({ color: '#EA580C', outfit: { shirt: 'bare' } })

    await openPickerOf(page, 'Sam')
    await expect(picker(page).locator('[data-testid="outfit-row"][data-place="shirt"]')).toHaveAttribute('data-value', 'bare')
    await swatchOf(page, 'Orange').click()
    await saveInPicker(page)
    const dressed = 'p-lea=#16A34A|none p-sam=#EA580C|none'
    await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual([dressed, dressed])
    await page.keyboard.press('Escape')
    for (const festival of [first, second]) await expect(dotsOf(page, festival, 'Sam')).toHaveCSS('background-color', ORANGE, { timeout: SAVE_WITHIN_MS })
    await expect(dotsOf(page, first, 'Sam')).toHaveCSS('border-top-width', '0px')
  })
})

test.describe('same colour (US5, FR-006)', () => {
  const lea: Person = { ...people.lea, color: '#EA580C' }

  // Given Léa and Sam, both orange, on one stage
  // When a character is clicked
  // Then the name bubble shows that person's own name, and both dots are orange
  test('name bubbles tell two orange friends apart', async ({ page }) => {
    await openStages(page, sceneData([lea, people.sam], [first], [second]), people.theo.id, 'install')
    await driveUntil(page, async () => (await sceneHeads(page)).length, 4)
    expect(await looks(page, first)).toEqual(['p-lea=#EA580C|none p-sam=#EA580C|none'])
    const dots = bars(page, first.id).first().locator('[data-testid="attendee-dot"]')
    await expect(dots.nth(0)).toHaveCSS('background-color', ORANGE)
    await expect(dots.nth(1)).toHaveCSS('background-color', ORANGE)
    for (const who of [lea, people.sam]) {
      const head = (await sceneHeads(page)).find((h) => h.festivalId === first.id && h.personId === who.id)!
      await page.mouse.click(head.x, head.y)
      await expect(page.getByTestId('scene-name-bubble')).toHaveText(who.name)
    }
  })

  // Given Léa picks Orange in her picker, as Sam already is
  // When the Eurockéennes card opens
  // Then it lists both by name, each with an orange dot
  test('the card lists both by name, each with an orange dot', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPickerOf(page, 'Léa')
    await swatchOf(page, 'Orange').click()
    await saveInPicker(page)
    await page.keyboard.press('Escape')
    await bars(page, festivals.eurockeennes.id).first().click()
    const card = page.getByRole('dialog')
    for (const name of ['Léa', 'Sam']) {
      const item = card.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })
      await expect(item).toContainText(name)
      await expect(dotOf(item)).toHaveCSS('background-color', ORANGE)
    }
  })
})

test.describe('three taps on a phone (SC-001)', () => {
  // Given a phone and "me" without outfit
  // When the invitation, the Rouge swatch and "Enregistrer" are tapped, and nothing else
  // Then the identity dot, the stored colour and the stored shirt are red
  test('invitation, swatch, "Enregistrer"', { tag: '@phone' }, async ({ page }) => {
    test.skip(test.info().project.name !== 'phone', 'the tap budget is a phone rule')
    await seed(page)
    await page.goto('/')
    await page.locator('[data-testid="outfit-invite"][data-place="header"]').tap()
    await swatchOf(page, 'Rouge').tap()
    await picker(page).getByRole('button', { name: 'Enregistrer' }).tap()
    await expect(picker(page)).toHaveCount(0)
    await expect(dotOf(page.getByRole('banner').getByRole('button', { name: /Je suis : Théo/ }))).toHaveCSS('background-color', RED, { timeout: SAVE_WITHIN_MS })
    expect((await storedData(page)).people.find((p) => p.id === people.theo.id)).toMatchObject({ color: '#DC2626', outfit: { shirt: 'own' } })
  })
})
