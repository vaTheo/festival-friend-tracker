import { expect, test } from '@playwright/test'
import { festivals, people, seed, seedData } from './fixtures'
import { bars, openPeople, peopleSheet, personRow, storedData } from './helpers'

test.describe('Story 5: people screen', () => {
  test('lists people; a person added with a name and a colour can be chosen as "who am I"', async ({ page }) => {
    await seed(page, { me: null })
    await page.goto('/')
    await openPeople(page)
    await expect(peopleSheet(page).getByRole('listitem')).toHaveCount(3)
    for (const name of ['Théo', 'Léa', 'Sam']) {
      await expect(personRow(page, name).getByRole('button', { name: 'Modifier' })).toBeVisible()
      await expect(personRow(page, name).getByRole('button', { name: 'Supprimer' })).toBeVisible()
    }
    await expect(peopleSheet(page).getByRole('radio')).toHaveCount(21)

    await peopleSheet(page).getByLabel('Nom').fill('  Zoé ')
    await peopleSheet(page).getByRole('radio', { name: 'Violet' }).check()
    await peopleSheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(personRow(page, 'Zoé')).toBeVisible()
    await expect(peopleSheet(page).getByLabel('Nom')).toHaveValue('')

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
    await peopleSheet(page).getByLabel('Nom').fill(' léa ')
    await peopleSheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(peopleSheet(page).getByText('Ce nom existe déjà')).toBeVisible()
    await expect(peopleSheet(page).getByLabel('Nom')).toHaveAccessibleDescription('Ce nom existe déjà')
    expect((await storedData(page)).people).toHaveLength(3)

    // Same check when renaming someone to another person's name.
    await personRow(page, 'Sam').getByRole('button', { name: 'Modifier' }).click()
    await peopleSheet(page).getByLabel('Nom').fill('THÉO')
    await peopleSheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(peopleSheet(page).getByText('Ce nom existe déjà')).toBeVisible()
    expect((await storedData(page)).people.map((p) => p.name)).toEqual(['Théo', 'Léa', 'Sam'])
  })

  test('renaming and recolouring updates the dots', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPeople(page)
    await personRow(page, 'Sam').getByRole('button', { name: 'Modifier' }).click()
    await expect(peopleSheet(page).getByLabel('Nom')).toHaveValue('Sam')
    await expect(peopleSheet(page).getByRole('radio', { name: 'Orange' })).toBeChecked()
    await peopleSheet(page).getByLabel('Nom').fill('Samuel')
    await peopleSheet(page).getByRole('radio', { name: 'Rose' }).check()
    await peopleSheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(personRow(page, 'Samuel')).toBeVisible()
    await expect(personRow(page, 'Sam')).toHaveCount(0)
    await page.keyboard.press('Escape')

    const dot = bars(page, festivals.hellfest.id).first().locator('[data-testid="attendee-dot"][title="Samuel"]')
    await expect(dot).toHaveCSS('background-color', 'rgb(219, 39, 119)')
    await expect(page.locator('[data-testid="attendee-dot"][title="Sam"]')).toHaveCount(0)
  })

  test('the 21 swatches fit the screen, no horizontal scroll (FR-005)', { tag: '@phone' }, async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPeople(page)
    const viewport = page.viewportSize()!
    const swatches = peopleSheet(page).getByRole('radio')
    await expect(swatches).toHaveCount(21)
    for (const one of await swatches.all()) {
      const box = (await one.locator('xpath=..').boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
    }
    const scroll = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, inner: window.innerWidth }))
    expect(scroll.width).toBeLessThanOrEqual(scroll.inner)
  })

  // 009 FR-014: a light swatch on the white form draws the ink edge of its dot; a dark one does not.
  test('light swatches keep an ink edge on the form, desktop and phone', { tag: '@phone' }, async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openPeople(page)
    const disc = (name: string) => peopleSheet(page).getByRole('radio', { name, exact: true }).locator('xpath=following-sibling::span')
    for (const name of ['Moutarde', 'Jaune', 'Bleu ciel', 'Menthe', 'Lime', 'Chartreuse']) {
      await expect(disc(name)).toHaveCSS('border-top-width', '1px')
      await expect(disc(name)).toHaveCSS('border-top-color', 'rgb(43, 15, 46)')
    }
    await expect(disc('Rouge')).toHaveCSS('border-top-width', '0px')
  })

  test('a swatch save on a topless person keeps the white dot and the topless outfit (US2-3)', async ({ page }) => {
    const topless = {
      ...seedData,
      people: seedData.people.map((p) => (p.id === people.sam.id ? { ...p, outfit: { shirt: 'bare', item: 'none' } } : p)),
    }
    await seed(page, { data: topless })
    await page.goto('/')
    await openPeople(page)
    await personRow(page, 'Sam').getByRole('button', { name: 'Modifier' }).click()
    await peopleSheet(page).getByRole('radio', { name: 'Corail' }).check()
    await peopleSheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    const dot = personRow(page, 'Sam').locator('span[aria-hidden="true"].rounded-full').first()
    await expect(dot).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    const sam = (await storedData(page)).people.find((p) => p.id === people.sam.id)
    expect(sam?.color).toBe('#F32451')
    expect(sam?.outfit?.shirt).toBe('bare')
  })

  test('deleting asks for confirmation, removes the dots and clears the identity', async ({ page }) => {
    await seed(page) // identity: Théo, coming to Hellfest and Les Eurockéennes
    await page.goto('/')
    await openPeople(page)

    await personRow(page, 'Théo').getByRole('button', { name: 'Supprimer' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText('Supprimer Théo ?')
    await expect(confirm).toContainText('2 festivals')
    await confirm.getByRole('button', { name: 'Annuler' }).click()
    await expect(confirm).toHaveCount(0)
    expect((await storedData(page)).people).toHaveLength(3)

    await personRow(page, 'Théo').getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(personRow(page, 'Théo')).toHaveCount(0)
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
    await expect(peopleSheet(page)).toBeVisible()
  })
})
