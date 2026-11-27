import { expect, test, type Page } from '@playwright/test'
import { festivals, seed } from './fixtures'
import { bars } from './helpers'

// T049 accessibility pass.

const dialog = (page: Page) => page.getByRole('dialog')

/** Form controls inside `root` that have no accessible name. */
async function unnamedControls(page: Page): Promise<string[]> {
  return dialog(page).evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>('input, textarea, select, [role=switch]')]
      // Radix's hidden mirror inputs are not part of the accessibility tree.
      .filter((el) => el.getAttribute('aria-hidden') !== 'true')
      .filter((el) => {
        const labelled = (el as HTMLInputElement).labels?.length
        return !labelled && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')
      })
      .map((el) => el.outerHTML.slice(0, 120)),
  )
}

test.describe('accessibility', () => {
  test('a festival bar opens with the keyboard; the panel traps focus and Escape closes it', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    const bar = page.getByRole('button', { name: /Hellfest/ }).first()
    await bar.focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()

    // Tabbing many times never leaves the panel.
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog(page).evaluate((d) => d.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    // Focus goes back to the bar that opened the panel.
    await expect(bar).toBeFocused()
  })

  test('a bar names the people coming, not only their colours', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    const dots = bars(page, festivals.hellfest.id).first().getByRole('img')
    await expect(dots).toHaveAccessibleName('Viennent : Théo, Sam')
    await expect(dots.getByTestId('attendee-dot').first()).toHaveAttribute('title', 'Théo')
  })

  test('every input of the festival form and the people screen has a label', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    await expect(dialog(page)).toBeVisible()
    expect(await unnamedControls(page)).toEqual([])
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()

    await page.getByRole('button', { name: 'Personnes' }).click()
    await expect(dialog(page)).toBeVisible()
    expect(await unnamedControls(page)).toEqual([])
    // Colour swatches are named radios.
    await expect(dialog(page).getByRole('radio')).toHaveCount(12)
  })

  test('the identity picker and the delete dialog work with the keyboard', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await page.getByRole('button', { name: /Je suis : Théo/ }).focus()
    await page.keyboard.press('Enter')
    const lea = page.getByRole('button', { name: 'Léa', exact: true })
    await expect(lea).toBeVisible()
    await lea.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /Je suis : Léa/ })).toBeVisible()

    await page.getByRole('button', { name: /Hellfest/ }).first().focus()
    await page.keyboard.press('Enter')
    await dialog(page).getByRole('button', { name: 'Supprimer' }).focus()
    await page.keyboard.press('Enter')
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(confirm).toBeHidden()
    await expect(dialog(page)).toBeVisible()
  })

  test('closing People opened from the card or the identity popover returns focus to "Personnes"', async ({ page }) => {
    await seed(page, { me: null })
    await page.goto('/')
    const header = page.getByRole('banner')
    const peopleButton = header.getByRole('button', { name: 'Personnes' })

    // From the festival card: "Je viens" without identity, then "Gérer les personnes".
    await page.getByRole('button', { name: /Hellfest/ }).first().focus()
    await page.keyboard.press('Enter')
    await dialog(page).getByRole('button', { name: 'Je viens' }).click()
    await dialog(page).getByRole('button', { name: 'Gérer les personnes' }).click()
    await expect(dialog(page).getByRole('heading', { name: 'Personnes' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    await expect(peopleButton).toBeFocused()

    // From the identity popover.
    await header.getByRole('button', { name: 'Qui es-tu ?' }).click()
    await page.getByRole('button', { name: 'Gérer les personnes' }).click()
    await expect(page.getByRole('heading', { name: 'Personnes' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'Personnes' })).toBeHidden()
    await expect(peopleButton).toBeFocused()
  })
})
