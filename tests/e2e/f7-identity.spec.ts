import { expect, test, type Locator, type Page } from '@playwright/test'
import { people, seed } from './fixtures'
import { storedData } from './helpers'

// 007 Story 5 (FR-007, contracts/ui.md "Entry points" and "Keyboard and touch"): "Mon personnage" in
// the identity menu, and the keyboard and touch path of both entry points. WebGL is off (seed default).

const picker = (page: Page) => page.getByTestId('outfit-picker')
const identity = (page: Page, name = 'Théo') => page.getByRole('button', { name: new RegExp(`Je suis : ${name}`) })

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('no box')
  return box
}

test.describe('007 identity entry', () => {
  // Given "Je suis : Théo"
  // When the menu is opened and "Mon personnage" chosen
  // Then the menu closes and Théo's picker opens
  test('"Mon personnage" opens the picker for the chosen person', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await identity(page).click()
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    await expect(page.getByRole('dialog', { name: 'Personnage de Théo' })).toBeVisible()
    await expect(picker(page)).toHaveAttribute('data-person-id', people.theo.id)
    await expect(page.getByRole('button', { name: 'Mon personnage' })).toHaveCount(0)
  })

  // Given no identity chosen
  // Then the menu has no "Mon personnage"
  test('absent while nobody is chosen', async ({ page }) => {
    await seed(page, { me: null })
    await page.goto('/')
    await page.getByRole('button', { name: 'Qui es-tu ?' }).click()
    await expect(page.getByRole('button', { name: 'Gérer les personnes' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mon personnage' })).toHaveCount(0)
  })

  // Given the picker opened from the identity menu
  // When it is saved, then focus is back on the identity button; the same on Escape
  test('focus returns to the identity button on save and on Escape', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await identity(page).click()
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    await picker(page).getByRole('button', { name: 'Haut : suivant' }).click()
    await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker(page)).toHaveCount(0)
    await expect(identity(page)).toBeFocused()
    expect((await storedData(page)).people.find((p) => p.id === people.theo.id)?.outfit).toBeDefined()

    await identity(page).click()
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    await expect(picker(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(picker(page)).toHaveCount(0)
    await expect(identity(page)).toBeFocused()
  })

  // Given the keyboard only
  // When the menu is opened with Enter and "Mon personnage" pressed with Enter
  // Then the picker opens and Tab walks the contract order, the checked swatch after "Haut : suivant"
  test('keyboard path through the menu and the picker order', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await identity(page).focus()
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Mon personnage' }).focus()
    await page.keyboard.press('Enter')
    await expect(picker(page)).toBeVisible()
    await expect(picker(page).getByRole('button', { name: 'Haut : précédent' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(picker(page).getByRole('button', { name: 'Haut : suivant', exact: true })).toBeFocused()
    // Théo's colour is "Bleu": his swatch is the group's one tab stop (009 FR-015).
    await page.keyboard.press('Tab')
    await expect(picker(page).getByRole('radio', { name: 'Bleu', exact: true })).toBeFocused()
    for (const name of ['Accessoire : précédent', 'Accessoire : suivant', 'Au hasard', 'Annuler', 'Enregistrer', 'Fermer']) {
      await page.keyboard.press('Tab')
      await expect(picker(page).getByRole('button', { name, exact: true })).toBeFocused()
    }
  })

  // Given the People screen opened from the header
  // When "Personnage" is pressed with the keyboard and the picker cancelled
  // Then focus is back on "Personnage" of that line
  test('People: focus returns to "Personnage" after the keyboard path', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    const sheet = page.getByRole('dialog', { name: 'Personnes' })
    const line = sheet.getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    const button = line.getByRole('button', { name: 'Personnage' })
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(picker(page)).toBeVisible()
    await picker(page).getByRole('button', { name: 'Annuler' }).click()
    await expect(button).toBeFocused()
  })

  // Given the phone width, then both entry points have a 44 px touch area
  test('touch targets are 44 px at 375 px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await seed(page)
    await page.goto('/')
    await identity(page).click()
    const mine = page.getByRole('button', { name: 'Mon personnage' })
    expect((await boxOf(mine)).height).toBeGreaterThanOrEqual(44)
    await page.keyboard.press('Escape')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    const sheet = page.getByRole('dialog', { name: 'Personnes' })
    const line = sheet.getByRole('listitem').first()
    for (const name of ['Personnage', 'Modifier', 'Supprimer']) {
      const box = await boxOf(line.getByRole('button', { name, exact: true }))
      expect(box.height, name).toBeGreaterThanOrEqual(44)
      expect(box.width, name).toBeGreaterThanOrEqual(44)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
})
