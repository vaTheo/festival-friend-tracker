import { expect, test, type Page, type Route } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festivals, people, seed, seedData, stamp } from './fixtures'
import { bars, storedData } from './helpers'

// Feature 002, Story 2: several participants per festival (FR-004 to FR-007).

const dialog = (page: Page) => page.getByRole('dialog')
const picker = (page: Page) => dialog(page).getByTestId('attendee-picker')
const hellfest = festivals.hellfest
const nuits = festivals.nuitsSonores

/** Who is coming to a festival, as stored. */
async function storedAttendees(page: Page, festivalId: string): Promise<string[]> {
  return (await storedData(page)).attendance
    .filter((a) => a.festivalId === festivalId)
    .map((a) => a.personId)
    .sort()
}

/** Titles of the dots on the first segment of a festival's bar, sorted. */
async function dotTitles(page: Page, festivalId: string): Promise<string[]> {
  const bar = bars(page, festivalId).first()
  // The calendar screen loads lazily after `goto`/`reload`: read the dots off a mounted bar, else
  // `evaluateAll` (no auto-wait) returns [] under load (CI run 49513799291). `waitFor`, like
  // `scenesReady`: a first mount can outlast the 5 s expect budget on a loaded machine.
  await bar.waitFor()
  const titles = await bar
    .locator('[data-testid="attendee-dot"]')
    .evaluateAll((dots) => dots.map((d) => d.getAttribute('title') ?? ''))
  return titles.sort()
}

/**
 * Holds the lazily loaded calendar screen (`CalendarApp`, dev module or built chunk) until `release`:
 * after a reload the page then has no bar yet, as on a loaded CI runner. `held` counts caught requests.
 */
async function holdCalendar(page: Page): Promise<{ held: () => number; release: () => Promise<void> }> {
  const held: Route[] = []
  let caught = 0
  let released = false
  await page.route(/CalendarApp/, async (route) => {
    caught += 1
    if (released) await route.continue()
    else held.push(route)
  })
  return {
    held: () => caught,
    release: async () => {
      released = true
      await Promise.all(held.splice(0).map((route) => route.continue()))
    },
  }
}

/** Reloads with the calendar held, reads a festival's dots, and proves the read waited for the bar. */
async function dotTitlesAfterLateReload(page: Page, festivalId: string): Promise<string[]> {
  const calendar = await holdCalendar(page)
  await page.reload({ waitUntil: 'commit' })
  // The hold must catch the chunk request: a renamed chunk would otherwise make the calendar never late.
  await expect.poll(calendar.held).toBeGreaterThan(0)
  let settled = false
  const reading = dotTitles(page, festivalId).finally(() => {
    settled = true
  })
  // A same-world page call queued after the read: once it answers (still no bar while held), a read
  // that does not wait for the bar has answered too.
  expect(await bars(page, festivalId).evaluateAll((nodes) => nodes.length)).toBe(0)
  expect(settled, 'the dot read must wait for the calendar').toBe(false)
  await calendar.release()
  return reading
}

async function openCard(page: Page, festivalId: string, name: string) {
  await bars(page, festivalId).first().click()
  await expect(dialog(page).getByRole('heading', { name })).toBeVisible()
}

async function fillNewFestival(page: Page, name: string) {
  const form = dialog(page)
  await form.getByLabel('Nom', { exact: true }).fill(name)
  await form.getByLabel('Date de début', { exact: true }).fill('2027-06-24')
  await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-27')
}

test.describe('Story 2 (002): several participants', () => {
  // Given Hellfest with Théo and Sam coming
  // When the user picks Léa and unticks Sam in "Choisir", then "Enregistrer"
  // Then exactly Théo and Léa are coming: card list, bar dots, storage, after a reload
  test('the card picker sets exactly the ticked people', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openCard(page, hellfest.id, hellfest.name)

    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    const list = picker(page)
    await expect(list.getByRole('checkbox')).toHaveCount(3)
    await expect(list.getByRole('checkbox', { name: 'Théo' })).toBeChecked()
    await expect(list.getByRole('checkbox', { name: 'Léa' })).not.toBeChecked()
    await expect(list.getByRole('checkbox', { name: 'Sam' })).toBeChecked()

    await list.getByRole('checkbox', { name: 'Léa' }).click()
    await list.getByRole('checkbox', { name: 'Sam' }).click()
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()

    await expect(picker(page)).toHaveCount(0)
    const coming = dialog(page).getByRole('region', { name: 'Qui vient' }).getByRole('listitem')
    await expect(coming).toHaveText(['Théo', 'Léa'])
    expect(await storedAttendees(page, hellfest.id)).toEqual([people.lea.id, people.theo.id].sort())
    expect(await dotTitles(page, hellfest.id)).toEqual(['Léa', 'Théo'])
    // Other festivals keep their rows.
    expect((await storedData(page)).attendance).toContainEqual({ festivalId: festivals.download.id, personId: people.sam.id, updatedAt: stamp })

    await page.reload()
    // dotTitles waits for the bar of the lazily loaded calendar (T062): a one-shot read is safe.
    expect(await dotTitles(page, hellfest.id)).toEqual(['Léa', 'Théo'])
  })

  // Given Hellfest with Théo and Sam coming, and the calendar screen slow to load after a reload
  // When the dots are read while no bar is on the page yet
  // Then the read waits for the calendar and finds Sam and Théo (CI run 49513799291 read none)
  test('after a reload, the dots are read once the late calendar is there', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await bars(page, hellfest.id).first().waitFor()

    expect(await dotTitlesAfterLateReload(page, hellfest.id)).toEqual(['Sam', 'Théo'])
  })

  // Given Hellfest with nobody coming, and the calendar screen slow to load after a reload
  // When the dots are read while no bar is on the page yet
  // Then "no dots" is read off the mounted bar, not off an empty page
  test('after a reload, "nobody coming" is read off the bar, not off a calendar still loading', async ({ page }) => {
    const nobody: AppData = { ...seedData, attendance: seedData.attendance.filter((a) => a.festivalId !== hellfest.id) }
    await seed(page, { data: nobody })
    await page.goto('/')
    await bars(page, hellfest.id).first().waitFor()

    expect(await dotTitlesAfterLateReload(page, hellfest.id)).toEqual([])
    await expect(bars(page, hellfest.id).first()).toBeVisible()
  })

  // Given the picker open with a change ticked
  // When the user presses "Annuler"
  // Then nothing changes and reopening shows the saved ticks again
  test('"Annuler" in the card picker changes nothing', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openCard(page, hellfest.id, hellfest.name)
    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    await picker(page).getByRole('checkbox', { name: 'Léa' }).click()
    await picker(page).getByRole('checkbox', { name: 'Théo' }).click()
    await dialog(page).getByRole('button', { name: 'Annuler' }).click()

    await expect(picker(page)).toHaveCount(0)
    await expect(dialog(page).getByRole('region', { name: 'Qui vient' }).getByRole('listitem')).toHaveText(['Théo', 'Sam'])
    expect((await storedData(page)).attendance).toEqual(seedData.attendance)

    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    await expect(picker(page).getByRole('checkbox', { name: 'Léa' })).not.toBeChecked()
    await expect(picker(page).getByRole('checkbox', { name: 'Théo' })).toBeChecked()
  })

  // Given identity Théo
  // When the user adds a festival and also ticks Léa in "Qui vient"
  // Then the form showed Théo pre-ticked and exactly Théo and Léa are coming
  test('the add form pre-ticks the identity and saves the ticked people', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    const list = picker(page)
    await expect(list.getByRole('checkbox', { name: 'Théo' })).toBeChecked()
    await expect(list.getByRole('checkbox', { name: 'Léa' })).not.toBeChecked()
    await expect(list.getByRole('checkbox', { name: 'Sam' })).not.toBeChecked()

    await fillNewFestival(page, 'Garorock')
    await list.getByRole('checkbox', { name: 'Léa' }).click()
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog(page)).toBeHidden()

    const id = (await storedData(page)).festivals.find((f) => f.name === 'Garorock')!.id
    expect(await storedAttendees(page, id)).toEqual([people.lea.id, people.theo.id].sort())
    expect(await dotTitles(page, id)).toEqual(['Léa', 'Théo'])
  })

  // Given identity Théo
  // When the user unticks Théo in the add form
  // Then the new festival has nobody coming (the pre-tick is only a default)
  test('unticking the identity in the add form leaves nobody coming', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    await fillNewFestival(page, 'Garorock')
    await picker(page).getByRole('checkbox', { name: 'Théo' }).click()
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog(page)).toBeHidden()

    const id = (await storedData(page)).festivals.find((f) => f.name === 'Garorock')!.id
    expect(await storedAttendees(page, id)).toEqual([])
  })

  // Given Nuits sonores with Léa coming
  // When the user edits it, unticks Léa and ticks Sam
  // Then the form showed Léa ticked and only Sam is coming afterwards
  test('the edit form shows and changes the participants', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openCard(page, nuits.id, nuits.name)
    await dialog(page).getByRole('button', { name: 'Modifier' }).click()

    const list = picker(page)
    await expect(list.getByRole('checkbox', { name: 'Léa' })).toBeChecked()
    await expect(list.getByRole('checkbox', { name: 'Théo' })).not.toBeChecked()
    await list.getByRole('checkbox', { name: 'Léa' }).click()
    await list.getByRole('checkbox', { name: 'Sam' }).click()
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog(page).getByRole('region', { name: 'Qui vient' }).getByRole('listitem')).toHaveText(['Sam'])
    expect(await storedAttendees(page, nuits.id)).toEqual([people.sam.id])
    expect(await dotTitles(page, nuits.id)).toEqual(['Sam'])
  })

  // Given no people at all
  // When the user opens "Choisir" on a card, then the add form
  // Then both invite to "Gérer les personnes", which opens the People screen
  test('with no people, the picker invites to add some', async ({ page }) => {
    const noPeople: AppData = { version: 2, people: [], festivals: [hellfest], attendance: [] }
    await seed(page, { data: noPeople, me: null })
    await page.goto('/')
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    await expect(picker(page)).toContainText('Aucune personne pour l’instant')
    await expect(picker(page).getByRole('button', { name: 'Gérer les personnes' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)

    await openCard(page, hellfest.id, hellfest.name)
    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    await expect(picker(page)).toContainText('Aucune personne pour l’instant')
    await picker(page).getByRole('button', { name: 'Gérer les personnes' }).click()
    await expect(dialog(page).getByRole('heading', { name: 'Personnes' })).toBeVisible()
  })

  // Given identity Théo and the picker used once
  // When Théo presses "Je ne viens plus" then "Je viens"
  // Then the one-tap shortcut still works on top of the picker
  test('"Je viens" still toggles the identity', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await openCard(page, hellfest.id, hellfest.name)
    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    await picker(page).getByRole('checkbox', { name: 'Léa' }).click()
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()

    await dialog(page).getByRole('button', { name: 'Je ne viens plus' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je viens' })).toBeVisible()
    expect(await storedAttendees(page, hellfest.id)).toEqual([people.lea.id, people.sam.id].sort())

    await dialog(page).getByRole('button', { name: 'Je viens' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
    expect(await storedAttendees(page, hellfest.id)).toEqual([people.lea.id, people.sam.id, people.theo.id].sort())
  })
})
