import { expect, test, type Page } from '@playwright/test'
import { festivals, people, seed, seedData, stamp } from './fixtures'
import { barDays, bars, scroller, storedData } from './helpers'

const dialog = (page: Page) => page.getByRole('dialog')
const confirmDialog = (page: Page) => page.getByRole('alertdialog')

async function openCard(page: Page, festivalId: string, name: string) {
  await bars(page, festivalId).first().click()
  await expect(dialog(page).getByRole('heading', { name })).toBeVisible()
}

test.describe('Story 6: edit or delete a festival', () => {
  test('editing the end date changes the bar length and the card, and survives a reload', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    const id = festivals.nuitsSonores.id
    expect(await barDays(page, id)).toEqual(['2027-06-09', '2027-06-10', '2027-06-11', '2027-06-12', '2027-06-13'])

    await openCard(page, id, 'Nuits sonores')
    await dialog(page).getByRole('button', { name: 'Modifier' }).click()

    // The same panel now shows the form, pre-filled with the festival.
    const form = dialog(page)
    await expect(form.getByLabel('Nom', { exact: true })).toHaveValue('Nuits sonores')
    await expect(form.getByLabel('Date de début', { exact: true })).toHaveValue('2027-06-09')
    await expect(form.getByLabel('Date de fin', { exact: true })).toHaveValue('2027-06-13')
    await expect(form.getByLabel('Style de musique')).toHaveValue('Électro')

    await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-11')
    await form.getByRole('button', { name: 'Enregistrer' }).click()

    // Back to the card with the new values.
    await expect(dialog(page).getByRole('button', { name: 'Modifier' })).toBeVisible()
    await expect(dialog(page)).toContainText('du 09/06/2027 au 11/06/2027')
    expect(await barDays(page, id)).toEqual(['2027-06-09', '2027-06-10', '2027-06-11'])

    const stored = (await storedData(page)).festivals.find((f) => f.id === id)!
    expect(stored).toMatchObject({ endDate: '2027-06-11', createdAt: festivals.nuitsSonores.createdAt })
    expect(stored.updatedAt).not.toBe(festivals.nuitsSonores.updatedAt)
    // Attendance is kept.
    expect((await storedData(page)).attendance).toContainEqual({ festivalId: id, personId: people.lea.id, updatedAt: stamp })

    await page.reload()
    expect(await barDays(page, id)).toEqual(['2027-06-09', '2027-06-10', '2027-06-11'])
  })

  test('an invalid edit is refused with the same validation as adding', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    const id = festivals.nuitsSonores.id
    await openCard(page, id, 'Nuits sonores')
    await dialog(page).getByRole('button', { name: 'Modifier' }).click()

    const form = dialog(page)
    await form.getByLabel('Nom', { exact: true }).fill('')
    await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-01')
    await form.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(form.getByText('Le nom est obligatoire')).toBeVisible()
    await expect(form.getByText('La date de fin doit être le même jour ou après la date de début')).toBeVisible()
    expect((await storedData(page)).festivals.find((f) => f.id === id)).toEqual(festivals.nuitsSonores)

    // "Annuler" goes back to the card, unchanged.
    await form.getByRole('button', { name: 'Annuler' }).click()
    await expect(dialog(page).getByRole('heading', { name: 'Nuits sonores' })).toBeVisible()
    await expect(dialog(page)).toContainText('du 09/06/2027 au 13/06/2027')
    expect(await barDays(page, id)).toEqual(['2027-06-09', '2027-06-10', '2027-06-11', '2027-06-12', '2027-06-13'])
  })

  test('deleting after confirmation removes the festival and its attendance, even after a reload', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await scroller(page).evaluate((el) => (el.scrollTop += 48))
    const before = await scroller(page).evaluate((el) => el.scrollTop)
    const id = festivals.hellfest.id

    await openCard(page, id, 'Hellfest')
    await dialog(page).getByRole('button', { name: 'Supprimer' }).click()
    const confirm = confirmDialog(page)
    await expect(confirm).toContainText('Supprimer ce festival ?')
    await confirm.getByRole('button', { name: 'Supprimer' }).click()

    await expect(confirmDialog(page)).toBeHidden()
    await expect(dialog(page)).toBeHidden()
    await expect(bars(page, id)).toHaveCount(0)
    expect(Math.abs((await scroller(page).evaluate((el) => el.scrollTop)) - before)).toBeLessThanOrEqual(1)

    const data = await storedData(page)
    expect(data.festivals.map((f) => f.id)).not.toContain(id)
    expect(data.attendance.filter((a) => a.festivalId === id)).toEqual([])
    expect(data.festivals).toHaveLength(seedData.festivals.length - 1)

    await page.reload()
    await expect(bars(page, festivals.nuitsSonores.id).first()).toBeVisible()
    await expect(bars(page, id)).toHaveCount(0)
  })

  test('cancelling the delete changes nothing', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    const id = festivals.hellfest.id
    await openCard(page, id, 'Hellfest')
    await dialog(page).getByRole('button', { name: 'Supprimer' }).click()
    await confirmDialog(page).getByRole('button', { name: 'Annuler' }).click()

    await expect(confirmDialog(page)).toBeHidden()
    await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
    expect(await storedData(page)).toEqual(seedData)

    await page.reload()
    await expect(bars(page, id).first()).toBeVisible()
  })
})
