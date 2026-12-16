import { expect, test, type Locator, type Page } from '@playwright/test'
import { SCENE_SKIN } from '../../src/domain/golden-hour'
import { defaultSkin } from '../../src/domain/outfit'
import type { AppData } from '../../src/domain/types'
import { people, seed, seedData } from './fixtures'
import { storedData } from './helpers'

// 007 Story 1 (FR-004..006, FR-016..018, contracts/ui.md "Picker"), with the 009 "Haut" row (the 21
// colours then "Torse nu", FR-001): the outfit picker opened from the People screen's "Personnage" button. WebGL is off (seed default): the preview is its text form,
// except in the one WebGL test.

const peopleSheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })
const picker = (page: Page) => page.getByTestId('outfit-picker')
const row = (page: Page, place: 'shirt' | 'item') => picker(page).locator(`[data-testid="outfit-row"][data-place="${place}"]`)
const choice = (page: Page, place: 'shirt' | 'item') => row(page, place).getByTestId('outfit-choice')
const arrow = (page: Page, label: 'Haut' | 'Accessoire', side: 'précédent' | 'suivant') =>
  picker(page).getByRole('button', { name: `${label} : ${side}` })
const preview = (page: Page) => picker(page).getByTestId('outfit-preview')

const lea = () => people.lea.id
const stored = async (page: Page, id: string) => (await storedData(page)).people.find((p) => p.id === id)

async function openPicker(page: Page, name = 'Léa') {
  await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
  await expect(peopleSheet(page)).toBeVisible()
  const line = peopleSheet(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })
  await line.getByRole('button', { name: 'Personnage' }).click()
  await expect(page.getByRole('dialog', { name: `Personnage de ${name}` })).toBeVisible()
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('no box')
  return box
}

test.describe('007 picker', () => {
  // Given the People screen
  // When "Personnage" is pressed on Léa's line
  // Then her picker opens on her colour "Vert" and "Rien", with its dot, the text preview and no outfit written
  test('opens for that person on the plain look', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPicker(page)
    await expect(picker(page)).toHaveAttribute('data-person-id', lea())
    await expect(choice(page, 'shirt')).toHaveText('Vert')
    await expect(choice(page, 'item')).toHaveText('Rien')
    await expect(row(page, 'shirt')).toHaveAttribute('data-value', people.lea.color)
    await expect(row(page, 'shirt').getByTestId('outfit-dot')).toHaveAttribute('data-dot', people.lea.color)
    await expect(row(page, 'item')).toHaveAttribute('data-value', 'none')
    await expect(row(page, 'shirt')).toHaveAccessibleName('Haut')
    await expect(row(page, 'item')).toHaveAccessibleName('Accessoire')
    await expect(preview(page)).toHaveAttribute('data-preview', 'text')
    await expect(preview(page)).toHaveAttribute('data-scenes-ready', 'true')
    await expect(preview(page)).toHaveAttribute('data-outfit', `${people.lea.color}|none`)
    expect((await stored(page, lea()))?.outfit).toBeUndefined()
  })

  // Given the picker on "Rien"
  // When "Accessoire : suivant" is pressed three times, then the arrows go round the ends
  // Then "Bob à motifs" shows (US1-1), the rows wrap both ways (US1-2, "Chartreuse" → "Torse nu" → "Rouge"),
  // announced each time
  test('arrows step through the items and colours and wrap around', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPicker(page)
    for (let i = 0; i < 3; i++) await arrow(page, 'Accessoire', 'suivant').click()
    await expect(choice(page, 'item')).toHaveText('Bob à motifs')
    await expect(row(page, 'item')).toHaveAttribute('data-value', 'bucket-hat')
    await expect(preview(page)).toHaveAttribute('data-outfit', `${people.lea.color}|bucket-hat`)
    await expect(picker(page).getByTestId('outfit-announce')).toHaveText('Accessoire : Bob à motifs')

    for (let i = 0; i < 3; i++) await arrow(page, 'Accessoire', 'précédent').click()
    await expect(choice(page, 'item')).toHaveText('Rien')
    await arrow(page, 'Accessoire', 'précédent').click()
    await expect(choice(page, 'item')).toHaveText('Bonnet étoile')
    await arrow(page, 'Accessoire', 'précédent').click()
    await expect(choice(page, 'item')).toHaveText('Bracelets fluo')
    await arrow(page, 'Accessoire', 'suivant').click()
    await arrow(page, 'Accessoire', 'suivant').click()
    await expect(choice(page, 'item')).toHaveText('Rien')

    await arrow(page, 'Haut', 'précédent').click()
    await expect(choice(page, 'shirt')).toHaveText('Vert pomme')
    await expect(row(page, 'shirt')).toHaveAttribute('data-value', '#65A30D')
    await expect(picker(page).getByTestId('outfit-announce')).toHaveText('Haut : Vert pomme')
    for (let i = 0; i < 4; i++) await arrow(page, 'Haut', 'précédent').click()
    await expect(choice(page, 'shirt')).toHaveText('Torse nu')
    await expect(row(page, 'shirt')).toHaveAttribute('data-value', 'bare')
    await expect(row(page, 'shirt').getByTestId('outfit-dot')).toHaveAttribute('data-dot', 'white')
    await expect(picker(page).getByTestId('outfit-announce')).toHaveText('Haut : Torse nu')
    await expect(preview(page)).toHaveAttribute('data-outfit', 'bare|none')
    await arrow(page, 'Haut', 'précédent').click()
    await expect(choice(page, 'shirt')).toHaveText('Chartreuse')
    await expect(row(page, 'shirt').getByTestId('outfit-dot')).toHaveAttribute('data-dot', '#7FFF00')
    await arrow(page, 'Haut', 'suivant').click()
    await expect(choice(page, 'shirt')).toHaveText('Torse nu')
    await arrow(page, 'Haut', 'suivant').click()
    await expect(choice(page, 'shirt')).toHaveText('Rouge')
    await expect(row(page, 'shirt')).toHaveAttribute('data-value', '#DC2626')
    await expect(row(page, 'shirt').getByTestId('outfit-dot')).toHaveAttribute('data-dot', '#DC2626')
    await expect(preview(page)).toHaveAttribute('data-outfit', '#DC2626|none')
    expect((await stored(page, lea()))?.outfit).toBeUndefined()
  })

  // Given changes in Léa's picker (elf hat, topless)
  // When "Enregistrer" is pressed
  // Then the picker closes, Léa's outfit is written, and reopening shows the saved choices
  test('"Enregistrer" saves the outfit and closes', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPicker(page)
    await arrow(page, 'Accessoire', 'suivant').click()
    for (let i = 0; i < 5; i++) await arrow(page, 'Haut', 'précédent').click()
    await expect(preview(page)).toContainText('Haut : Torse nu · Accessoire : Bonnet de lutin')
    await expect(preview(page)).toContainText('Bonnet de lutin :')
    await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker(page)).toHaveCount(0)
    await expect(peopleSheet(page)).toBeVisible()
    expect((await stored(page, lea()))?.outfit).toEqual({ shirt: 'bare', item: 'elf-hat' })
    // Focus goes back to the opener.
    const line = peopleSheet(page).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await expect(line.getByRole('button', { name: 'Personnage' })).toBeFocused()

    await line.getByRole('button', { name: 'Personnage' }).click()
    await expect(choice(page, 'shirt')).toHaveText('Torse nu')
    await expect(choice(page, 'item')).toHaveText('Bonnet de lutin')
  })

  // Given changes in the picker each time
  // When it is left by "Annuler", Escape, "Fermer" or a click outside, or after "Au hasard"
  // Then nothing is ever written (FR-006) and the People sheet stays open
  test('every way out but "Enregistrer" saves nothing', { tag: '@phone' }, async ({ page }) => {
    await seed(page)
    await page.goto('/')
    const exits: Array<[string, () => Promise<void>]> = [
      ['Annuler', () => picker(page).getByRole('button', { name: 'Annuler' }).click()],
      ['Escape', () => page.keyboard.press('Escape')],
      ['Fermer', () => picker(page).getByRole('button', { name: 'Fermer' }).click()],
      ['outside', () => page.mouse.click(2, 2)],
    ]
    // Full screen on a phone: there is no outside to click.
    if (test.info().project.name === 'phone') exits.pop()
    await openPicker(page)
    for (const [name, leave] of exits) {
      await arrow(page, 'Accessoire', 'suivant').click()
      await picker(page).getByRole('button', { name: 'Au hasard' }).click()
      await expect(picker(page).getByTestId('outfit-announce')).toContainText('Tenue au hasard : ')
      await leave()
      await expect(picker(page), name).toHaveCount(0)
      await expect(peopleSheet(page), name).toBeVisible()
      expect((await stored(page, lea()))?.outfit, name).toBeUndefined()
      const line = peopleSheet(page).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
      await line.getByRole('button', { name: 'Personnage' }).click()
      // A new opening starts from the stored (plain) look: the draft was dropped.
      await expect(choice(page, 'item')).toHaveText('Rien')
    }
  })

  // Given the picker opened with the keyboard
  // When the user tabs and presses Enter and Space
  // Then focus starts on "Haut : précédent", follows the contract order (the checked swatch after
  // "Haut : suivant", 009 FR-015; 012: the checked "Peau" swatch after "Fermer"), and the keys press the arrows
  test('keyboard: focus order, Enter and Space, Escape cancels', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPicker(page)
    await expect(arrow(page, 'Haut', 'précédent')).toBeFocused()
    const button = (name: string) => picker(page).getByRole('button', { name, exact: true })
    const order = [
      button('Haut : suivant'),
      picker(page).getByRole('radio', { name: 'Vert', exact: true }),
      ...['Accessoire : précédent', 'Accessoire : suivant', 'Au hasard', 'Annuler', 'Enregistrer', 'Fermer'].map(button),
      picker(page).getByRole('radio', { name: `Teinte ${SCENE_SKIN.indexOf(defaultSkin(lea())) + 1} sur 8`, exact: true }),
      // 019: the « Cheveux » row sits between « Peau » and « Haut ».
      button('Cheveux : précédent'),
      button('Cheveux : suivant'),
      button('Haut : précédent'),
    ]
    for (const control of order) {
      await page.keyboard.press('Tab')
      await expect(control).toBeFocused()
    }
    await arrow(page, 'Accessoire', 'suivant').focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await expect(choice(page, 'item')).toHaveText('Chapeau champignon')
    await expect(picker(page).getByTestId('outfit-announce')).toHaveText('Accessoire : Chapeau champignon')
    await page.keyboard.press('Escape')
    await expect(picker(page)).toHaveCount(0)
    expect((await stored(page, lea()))?.outfit).toBeUndefined()
  })

  // Given the picker open on the project's screen (1280 × 800 or 375 × 812)
  // When its boxes are measured
  // Then no horizontal scroll; preview, rows, the 22 swatches (009 FR-015, Chartreuse added after 009) and footer in view; every
  // control at least 44 × 44 px
  test('fits the screen with 44 px controls', { tag: '@phone' }, async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPicker(page)
    // The longest item name must fit too.
    for (let i = 0; i < 5; i++) await arrow(page, 'Accessoire', 'suivant').click()
    await expect(choice(page, 'item')).toHaveText('Oreilles de chat lumineuses')
    const viewport = page.viewportSize()!
    const scroll = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, inner: window.innerWidth }))
    expect(scroll.width).toBeLessThanOrEqual(scroll.inner)
    const dialogBox = await boxOf(picker(page))
    expect(dialogBox.x).toBeGreaterThanOrEqual(0)
    expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(viewport.width)
    const swatches = picker(page).getByTestId('shirt-swatch')
    await expect(swatches).toHaveCount(22)
    const parts = [preview(page), picker(page).getByTestId('skin-row'), row(page, 'shirt'), picker(page).getByTestId('shirt-swatches'), row(page, 'item'), picker(page).getByRole('button', { name: 'Enregistrer' })]
    for (const part of parts) {
      const box = await boxOf(part)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
    }
    const names = ['Haut : précédent', 'Haut : suivant', 'Accessoire : précédent', 'Accessoire : suivant', 'Au hasard', 'Annuler', 'Enregistrer', 'Fermer']
    for (const name of names) {
      const box = await boxOf(picker(page).getByRole('button', { name, exact: true }))
      expect(box.width, name).toBeGreaterThanOrEqual(44)
      expect(box.height, name).toBeGreaterThanOrEqual(44)
    }
    for (const swatch of await swatches.all()) {
      const box = await boxOf(swatch)
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
    }
    // The choice name is not cut.
    const cut = await choice(page, 'item').evaluate((el) => el.scrollWidth > el.clientWidth)
    expect(cut).toBe(false)
  })

  // Given the full-screen picker on a phone (375 × 812)
  // When the free height between the preview and the footer is measured
  // Then the rows and swatches sit in its middle, not stuck under the preview over a large empty band
  // (T159 review; 009 T179: the swatches sit between the two rows; 012: the « Peau » row opens the block)
  test('phone: the rows are centred between the preview and the footer', { tag: '@phone' }, async ({ page }) => {
    test.skip(test.info().project.name !== 'phone', 'full-screen layout below 640 px only')
    await seed(page)
    await page.goto('/')
    await openPicker(page)
    const previewBox = await boxOf(preview(page))
    const skinBox = await boxOf(picker(page).getByTestId('skin-row'))
    const itemBox = await boxOf(row(page, 'item'))
    const footerBox = await boxOf(picker(page).getByRole('button', { name: 'Enregistrer' }))
    const above = skinBox.y - (previewBox.y + previewBox.height)
    const below = footerBox.y - (itemBox.y + itemBox.height)
    expect(Math.abs(above - below), `above ${above}, below ${below}`).toBeLessThanOrEqual(8)
  })

  // Given Léa's picker open in this tab
  // When another tab deletes Léa
  // Then the picker closes without saving and the People screen shows two people
  test('closes when the person is deleted in another tab', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPicker(page)
    await arrow(page, 'Accessoire', 'suivant').click()
    const other = await page.context().newPage()
    await other.goto(new URL('/', page.url()).href)
    const data: AppData = {
      ...seedData,
      people: seedData.people.filter((p) => p.id !== lea()),
      attendance: seedData.attendance.filter((a) => a.personId !== lea()),
    }
    await other.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(data))
    await other.close()
    await expect(picker(page)).toHaveCount(0)
    await expect(peopleSheet(page).getByRole('listitem')).toHaveCount(2)
    expect(await stored(page, lea())).toBeUndefined()
  })

  // Given a person whose stored outfit holds an item of a newer app
  // When the picker opens and only the shirt changes ("Vert pomme") before "Enregistrer"
  // Then the row shows "Rien", the unknown item is saved back unchanged (FR-015), the colour becomes hers
  test('keeps an unknown stored item when its row is untouched', async ({ page }) => {
    const data: AppData = {
      ...seedData,
      version: 4,
      people: seedData.people.map((p) => (p.id === lea() ? { ...p, outfit: { shirt: 'own', item: 'space-helmet' } } : p)),
    }
    await seed(page, { data })
    await page.goto('/')
    await openPicker(page)
    await expect(choice(page, 'item')).toHaveText('Rien')
    await expect(row(page, 'item')).toHaveAttribute('data-value', 'space-helmet')
    await arrow(page, 'Haut', 'précédent').click()
    await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker(page)).toHaveCount(0)
    expect((await stored(page, lea()))?.outfit).toEqual({ shirt: 'own', item: 'space-helmet' })
    expect((await stored(page, lea()))?.color).toBe('#65A30D')
  })
})

test.describe('007 picker with WebGL', () => {
  // Given WebGL and the picker open
  // When the "Accessoire" row moves
  // Then the preview is a drawn scene whose draft marker follows, with two WebGL canvases at most
  test('the preview draws the draft on the warm engine', { tag: '@phone' }, async ({ page }) => {
    await seed(page, { webgl: true })
    await page.goto('/')
    await openPicker(page)
    await expect(preview(page)).toHaveAttribute('data-preview', 'webgl')
    await expect(preview(page)).toHaveAttribute('data-scenes-ready', 'true')
    await expect(preview(page).locator('canvas')).toHaveCount(1)
    await arrow(page, 'Accessoire', 'suivant').click()
    await expect(preview(page)).toHaveAttribute('data-outfit', `${people.lea.color}|elf-hat`)
    await expect(preview(page)).toHaveAttribute('data-scenes-ready', 'true')
    expect(await page.locator('canvas').count()).toBeLessThanOrEqual(2)
  })
})
