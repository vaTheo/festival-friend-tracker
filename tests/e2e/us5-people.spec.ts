import { expect, test, type Page } from '@playwright/test'
import { festivals, people, seed } from './fixtures'
import { bars, storedData } from './helpers'

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })
const row = (page: Page, name: string) =>
  sheet(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })

async function openPeople(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
  await expect(sheet(page)).toBeVisible()
}

test.describe('Story 5: people screen', () => {
  test('lists people; a person added with a name and a colour can be chosen as "who am I"', async ({ page }) => {
    await seed(page, { me: null })
    await page.goto('/')
    await openPeople(page)
    await expect(sheet(page).getByRole('listitem')).toHaveCount(3)
    for (const name of ['Théo', 'Léa', 'Sam']) {
      await expect(row(page, name).getByRole('button', { name: 'Modifier' })).toBeVisible()
      await expect(row(page, name).getByRole('button', { name: 'Supprimer' })).toBeVisible()
    }
    await expect(sheet(page).getByRole('radio')).toHaveCount(12)

    await sheet(page).getByLabel('Nom').fill('  Zoé ')
    await sheet(page).getByRole('radio', { name: 'Violet' }).check()
    await sheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(row(page, 'Zoé')).toBeVisible()
    await expect(sheet(page).getByLabel('Nom')).toHaveValue('')

    const zoe = (await storedData(page)).people.find((p) => p.name === 'Zoé')
    expect(zoe?.color).toBe('#7C3AED')
    expect(zoe?.id).toBeTruthy()

    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Qui es-tu ?' }).click()
    await page.getByRole('button', { name: 'Zoé' }).click()
    await expect(page.getByRole('button', { name: /Je suis : Zoé/ })).toBeVisible()
  })

  test('a duplicate name is refused with "Ce nom existe déjà"', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPeople(page)
    await sheet(page).getByLabel('Nom').fill(' léa ')
    await sheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(sheet(page).getByText('Ce nom existe déjà')).toBeVisible()
    await expect(sheet(page).getByLabel('Nom')).toHaveAccessibleDescription('Ce nom existe déjà')
    expect((await storedData(page)).people).toHaveLength(3)

    // Same check when renaming someone to another person's name.
    await row(page, 'Sam').getByRole('button', { name: 'Modifier' }).click()
    await sheet(page).getByLabel('Nom').fill('THÉO')
    await sheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(sheet(page).getByText('Ce nom existe déjà')).toBeVisible()
    expect((await storedData(page)).people.map((p) => p.name)).toEqual(['Théo', 'Léa', 'Sam'])
  })

  test('renaming and recolouring updates the dots', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPeople(page)
    await row(page, 'Sam').getByRole('button', { name: 'Modifier' }).click()
    await expect(sheet(page).getByLabel('Nom')).toHaveValue('Sam')
    await expect(sheet(page).getByRole('radio', { name: 'Orange' })).toBeChecked()
    await sheet(page).getByLabel('Nom').fill('Samuel')
    await sheet(page).getByRole('radio', { name: 'Rose' }).check()
    await sheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(row(page, 'Samuel')).toBeVisible()
    await expect(row(page, 'Sam')).toHaveCount(0)
    await page.keyboard.press('Escape')

    const dot = bars(page, festivals.hellfest.id).first().locator('[data-testid="attendee-dot"][title="Samuel"]')
    await expect(dot).toHaveCSS('background-color', 'rgb(219, 39, 119)')
    await expect(page.locator('[data-testid="attendee-dot"][title="Sam"]')).toHaveCount(0)
  })

  test('deleting asks for confirmation, removes the dots and clears the identity', async ({ page }) => {
    await seed(page) // identity: Théo, coming to Hellfest and Les Eurockéennes
    await page.goto('/')
    await openPeople(page)

    await row(page, 'Théo').getByRole('button', { name: 'Supprimer' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText('Supprimer Théo ?')
    await expect(confirm).toContainText('2 festivals')
    await confirm.getByRole('button', { name: 'Annuler' }).click()
    await expect(confirm).toHaveCount(0)
    expect((await storedData(page)).people).toHaveLength(3)

    await row(page, 'Théo').getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(row(page, 'Théo')).toHaveCount(0)
    await page.keyboard.press('Escape')

    await expect(page.locator('[data-testid="attendee-dot"][title="Théo"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="attendee-dot"][title="Sam"]').first()).toBeAttached()
    const stored = await storedData(page)
    expect(stored.attendance.some((a) => a.personId === people.theo.id)).toBe(false)
    expect(await page.evaluate(() => localStorage.getItem('fft:me'))).toBeNull()
    await expect(page.getByRole('button', { name: 'Qui es-tu ?' })).toBeVisible()
  })

  test('the identity picker links to the people screen', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    await page.getByRole('button', { name: 'Gérer les personnes' }).click()
    await expect(sheet(page)).toBeVisible()
  })
})
