import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festivals, people, seed, SEED_NOW, seedData } from './fixtures'
import { barDays, bars, dayCell, scroller, scrollToWeek, storedData } from './helpers'

const onlyTheo: AppData = { version: 2, festivals: [], people: [people.theo], attendance: [] }

const dialog = (page: Page) => page.getByRole('dialog')

async function openEmptyForm(page: Page) {
  await page.getByRole('button', { name: 'Ajouter un festival' }).click()
  await expect(dialog(page)).toBeVisible()
}

async function festivalId(page: Page, name: string): Promise<string> {
  const data = await storedData(page)
  const festival = data.festivals.find((f) => f.name === name)
  expect(festival, `${name} saved`).toBeTruthy()
  return festival!.id
}

test.describe('Story 2: add a festival', () => {
  test('button opens an empty form; saving shows one bar that survives a reload', async ({ page }) => {
    await seed(page, { data: onlyTheo })
    await page.goto('/')
    await openEmptyForm(page)

    const form = dialog(page)
    await expect(form.getByRole('heading', { name: 'Ajouter un festival' })).toBeVisible()
    for (const label of ['Nom', 'Date de début', 'Date de fin', 'Heure de début', 'Heure de fin']) {
      await expect(form.getByLabel(label, { exact: true })).toHaveValue('')
    }
    for (const label of ['Style de musique', 'Lien du festival', 'Lien de la billetterie', 'Informations supplémentaires']) {
      await expect(form.getByLabel(label, { exact: true })).toHaveValue('')
    }
    await expect(form.getByRole('switch', { name: 'Camping' })).toHaveAttribute('aria-checked', 'false')
    await expect(form.getByRole('switch', { name: 'Cherche des bénévoles' })).toHaveAttribute('aria-checked', 'false')

    await form.getByLabel('Nom', { exact: true }).fill('Garorock')
    await form.getByLabel('Date de début', { exact: true }).fill('2027-06-24')
    await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-27')
    await form.getByLabel('Heure de début', { exact: true }).fill('16:00')
    await form.getByRole('switch', { name: 'Camping' }).click()
    await form.getByLabel('Style de musique').fill('Rock')
    await form.getByRole('switch', { name: 'Cherche des bénévoles' }).click()
    await form.getByLabel('Lien du festival').fill('https://www.garorock.com')
    await form.getByLabel('Lien de la billetterie').fill('https://billetterie.garorock.com')
    await form.getByLabel('Informations supplémentaires').fill('Train jusqu’à Marmande.')
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog(page)).toBeHidden()

    const id = await festivalId(page, 'Garorock')
    const stored = (await storedData(page)).festivals.find((f) => f.id === id)!
    expect(stored).toMatchObject({
      startDate: '2027-06-24',
      endDate: '2027-06-27',
      startTime: '16:00',
      endTime: null,
      camping: true,
      musicStyle: 'Rock',
      volunteering: true,
      eventUrl: 'https://www.garorock.com',
      ticketUrl: 'https://billetterie.garorock.com',
      notes: 'Train jusqu’à Marmande.',
    })

    await expect(bars(page, id)).toHaveCount(1)
    // Line 1 is the name only: times never appear on the bar.
    await expect(bars(page, id)).toHaveText('Garorock')
    expect(await barDays(page, id)).toEqual(['2027-06-24', '2027-06-25', '2027-06-26', '2027-06-27'])

    // The creator (identity Théo) is marked as coming.
    expect((await storedData(page)).attendance).toContainEqual({ festivalId: id, personId: people.theo.id, updatedAt: SEED_NOW.toISOString() })

    await page.reload()
    await expect(bars(page, id)).toHaveCount(1)
    expect(await barDays(page, id)).toEqual(['2027-06-24', '2027-06-25', '2027-06-26', '2027-06-27'])
    await bars(page, id).click()
    await expect(dialog(page).getByText('Théo')).toBeVisible()
  })

  test('the form refuses an empty name, an end before the start and a bad link', async ({ page }) => {
    await seed(page, { data: onlyTheo })
    await page.goto('/')
    await openEmptyForm(page)
    const form = dialog(page)
    const save = form.getByRole('button', { name: 'Enregistrer' })

    await save.click()
    await expect(form.getByLabel('Nom', { exact: true })).toHaveAccessibleDescription('Le nom est obligatoire')
    await expect(form.getByLabel('Date de début', { exact: true })).toHaveAccessibleDescription(
      'La date de début est obligatoire',
    )
    await expect(form.getByLabel('Date de fin', { exact: true })).toHaveAccessibleDescription(
      'La date de fin est obligatoire',
    )

    await form.getByLabel('Nom', { exact: true }).fill('Fête de l’Huma')
    await form.getByLabel('Date de début', { exact: true }).fill('2027-09-12')
    await form.getByLabel('Date de fin', { exact: true }).fill('2027-09-10')
    await form.getByLabel('Lien du festival').fill('pas une adresse')
    await save.click()
    await expect(form.getByLabel('Nom', { exact: true })).not.toHaveAttribute('aria-invalid', 'true')
    await expect(form.getByLabel('Date de fin', { exact: true })).toHaveAccessibleDescription(
      'La date de fin doit être le même jour ou après la date de début',
    )
    await expect(form.getByLabel('Lien du festival')).toHaveAccessibleDescription(
      'Adresse web invalide (elle doit commencer par http:// ou https://)',
    )
    await expect(dialog(page)).toBeVisible()
    expect((await storedData(page)).festivals).toEqual([])

    await form.getByLabel('Date de fin', { exact: true }).fill('2027-09-12')
    await form.getByLabel('Lien du festival').fill('https://fete.humanite.fr')
    await save.click()
    await expect(dialog(page)).toBeHidden()
    expect((await storedData(page)).festivals.map((f) => f.name)).toEqual(['Fête de l’Huma'])
  })

  test('"Annuler" closes the form without saving', async ({ page }) => {
    await seed(page, { data: onlyTheo })
    await page.goto('/')
    await openEmptyForm(page)
    await dialog(page).getByLabel('Nom', { exact: true }).fill('Brouillon')
    await dialog(page).getByRole('button', { name: 'Annuler' }).click()
    await expect(dialog(page)).toBeHidden()
    expect((await storedData(page)).festivals).toEqual([])
  })

  test('without an identity, nobody is marked as coming', async ({ page }) => {
    await seed(page, { data: onlyTheo, me: null })
    await page.goto('/')
    await openEmptyForm(page)
    await dialog(page).getByLabel('Nom', { exact: true }).fill('Solidays')
    await dialog(page).getByLabel('Date de début', { exact: true }).fill('2027-06-25')
    await dialog(page).getByLabel('Date de fin', { exact: true }).fill('2027-06-27')
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog(page)).toBeHidden()
    const data = await storedData(page)
    expect(data.festivals).toHaveLength(1)
    expect(data.attendance).toEqual([])
  })

  test('desktop: dragging across 10–12 July pre-fills the dates', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'mouse drag is the desktop gesture')
    await seed(page, { data: onlyTheo })
    await page.goto('/')
    await scrollToWeek(page, '2027-06-21')

    const from = (await dayCell(page, '2027-07-10').boundingBox())!
    const to = (await dayCell(page, '2027-07-12').boundingBox())!
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
    await page.mouse.up()

    const form = dialog(page)
    await expect(form).toBeVisible()
    await expect(form.getByLabel('Date de début', { exact: true })).toHaveValue('2027-07-10')
    await expect(form.getByLabel('Date de fin', { exact: true })).toHaveValue('2027-07-12')
    await expect(form.getByLabel('Nom', { exact: true })).toHaveValue('')

    await form.getByLabel('Nom', { exact: true }).fill('Jazz à Vienne')
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(form).toBeHidden()
    const id = await festivalId(page, 'Jazz à Vienne')
    // Saturday to Monday: two connected segments on two week rows.
    await expect(bars(page, id)).toHaveCount(2)
    expect(await barDays(page, id)).toEqual(['2027-07-10', '2027-07-11', '2027-07-12'])
  })

  test('desktop: holding a drag at the bottom edge scrolls on and extends the range', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'mouse drag is the desktop gesture')
    await seed(page, { data: onlyTheo })
    await page.goto('/')
    // At 1280×800 a desktop row is about 150 px: put the week of 21 June on top so 29 June sits mid-window.
    await scrollToWeek(page, '2027-06-21')
    const box = (await scroller(page).boundingBox())!
    const start = (await dayCell(page, '2027-06-29').boundingBox())!
    expect(start.y + start.height, '29 June is fully visible before the drag').toBeLessThan(box.y + box.height - 100)
    const before = await scroller(page).evaluate((el) => el.scrollTop)

    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
    await page.mouse.down()
    await page.mouse.move(start.x + start.width / 2, box.y + box.height - 10, { steps: 5 })
    await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(before + 150)
    await page.mouse.up()

    const form = dialog(page)
    await expect(form.getByLabel('Date de début', { exact: true })).toHaveValue('2027-06-29')
    // Four rows from 21 June: the last row visible before the drag was the week of 12 July.
    expect(await form.getByLabel('Date de fin', { exact: true }).inputValue() > '2027-07-18').toBe(true)
  })

  test('phone: tapping 10 then 12 July pre-fills the dates; "Annuler" cancels', { tag: '@phone' }, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'two taps is the phone gesture')
    await seed(page, { data: onlyTheo })
    await page.goto('/')
    await scrollToWeek(page, '2027-06-21')

    // Start, then cancel.
    await dayCell(page, '2027-07-10').tap()
    const hint = page.getByText('Choisis le dernier jour')
    await expect(hint).toBeVisible()
    await page.getByRole('button', { name: 'Annuler' }).tap()
    await expect(hint).toBeHidden()
    await expect(dialog(page)).toBeHidden()

    // Start, then end.
    const before = (await dayCell(page, '2027-07-12').boundingBox())!
    await dayCell(page, '2027-07-10').tap()
    await expect(hint).toBeVisible()
    await expect(dayCell(page, '2027-07-10')).toHaveClass(/range-start/)
    // The grid does not move under the finger between the two taps.
    expect((await dayCell(page, '2027-07-12').boundingBox())!.y).toBeCloseTo(before.y, 0)
    await dayCell(page, '2027-07-12').tap()
    const form = dialog(page)
    await expect(form).toBeVisible()
    await expect(hint).toBeHidden()
    await expect(form.getByLabel('Date de début', { exact: true })).toHaveValue('2027-07-10')
    await expect(form.getByLabel('Date de fin', { exact: true })).toHaveValue('2027-07-12')

    await form.getByLabel('Nom', { exact: true }).fill('Jazz à Vienne')
    await form.getByRole('button', { name: 'Enregistrer' }).tap()
    await expect(form).toBeHidden()
    const id = await festivalId(page, 'Jazz à Vienne')
    expect(await barDays(page, id)).toEqual(['2027-07-10', '2027-07-11', '2027-07-12'])
  })

  test('overlapping festivals stack; when they do not fit, "+N" opens the rest', { tag: '@phone' }, async ({ page }) => {
    const third = { ...festivals.download, id: 'f-third', name: 'Troisième', startDate: '2027-06-20', endDate: '2027-06-20' }
    // Rows grow with the window (4 weeks): enough one-day festivals to overflow even the tallest row.
    const others = ['A', 'B', 'C', 'D', 'E'].map((n) => ({ ...third, id: `f-other-${n}`, name: `Autre ${n}` }))
    await seed(page, { data: { ...seedData, festivals: [...seedData.festivals, ...others, third] } })
    await page.goto('/')

    // Hellfest and Download overlap on 21 June: both bars are visible in that week.
    expect(await barDays(page, festivals.hellfest.id)).toContain('2027-06-21')
    expect(await barDays(page, festivals.download.id)).toContain('2027-06-21')

    // Eight festivals on 20 June do not fit: a "+N" link opens the hidden ones.
    const more = dayCell(page, '2027-06-20').getByText(/^\+\d/)
    await expect(more).toBeVisible()
    await more.click()
    await bars(page, third.id).last().click()
    await expect(dialog(page).getByRole('heading', { name: 'Troisième' })).toBeVisible()
  })
})
