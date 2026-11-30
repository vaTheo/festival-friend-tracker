import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { FakeSupabase } from '../support/fake-supabase'
import { SEED_NOW, seedData } from './fixtures'
import { barDays, bars, drag, onBar, sameSpotIn, storedData } from './helpers'
import { enableSync, fakeRows, fillFake, GROUP_CODE, mockSupabase, newDevice, openJoined, rpcCalls, syncByFocus, withUuids } from './supabase-mock'

// Feature 004 US2 (FR-009–FR-016, SC-001, SC-002): two joined devices share one calendar; every
// change on one shows on the other within one cycle, the latest save wins per item.

const shared: AppData = withUuids(seedData)
const festivalId = (name: string) => shared.festivals.find((f) => f.name === name)!.id
const personId = (name: string) => shared.people.find((p) => p.name === name)!.id
const HELLFEST = festivalId('Hellfest')
const NUITS = festivalId('Nuits sonores')
const DOWNLOAD = festivalId('Download Festival')

const dialog = (page: Page) => page.getByRole('dialog')
const peopleSheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })
const personRow = (page: Page, name: string) =>
  peopleSheet(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })

/** The group's server, holding `shared`; its clock sits after the pages' so no stamp is capped. */
function groupServer(): FakeSupabase {
  const fake = new FakeSupabase({ now: () => SEED_NOW.getTime() + 3_600_000 })
  fake.changeCode(GROUP_CODE)
  fillFake(fake, shared)
  return fake
}

/** Device A (`page`, Théo) and device B (a second browser, Léa), both joined and showing `shared`. */
async function twoDevices(page: Page, browser: Browser, testInfo: TestInfo, fake: FakeSupabase) {
  const other = await newDevice(browser, testInfo)
  const b = await other.newPage()
  await openJoined(page, fake, { data: shared, me: personId('Théo') })
  await openJoined(b, fake, { data: shared, me: personId('Léa') })
  for (const device of [page, b]) await expect(bars(device, HELLFEST).first()).toBeVisible()
  return { a: page, b, close: () => other.close() }
}

/** A's waiting changes reach the server, then B pulls them. */
async function aThenB(a: Page, b: Page, fake: FakeSupabase) {
  await syncByFocus(a, fake)
  await syncByFocus(b, fake)
}

async function openCard(page: Page, id: string) {
  await bars(page, id).first().click()
  await expect(dialog(page).getByRole('button', { name: 'Modifier' })).toBeVisible()
}

/** Titles of the dots on a festival's first bar segment, sorted. */
async function dotTitles(page: Page, id: string): Promise<string[]> {
  const titles = await bars(page, id)
    .first()
    .locator('[data-testid="attendee-dot"]')
    .evaluateAll((dots) => dots.map((d) => d.getAttribute('title') ?? ''))
  return titles.sort()
}

async function addFestival(page: Page, name: string, start: string, end: string) {
  await page.getByRole('button', { name: 'Ajouter un festival' }).click()
  const form = dialog(page)
  await form.getByLabel('Nom', { exact: true }).fill(name)
  await form.getByLabel('Date de début', { exact: true }).fill(start)
  await form.getByLabel('Date de fin', { exact: true }).fill(end)
  await form.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog(page)).toBeHidden()
  return (await storedData(page)).festivals.find((f) => f.name === name)!.id
}

async function renameFestival(page: Page, id: string, name: string) {
  await openCard(page, id)
  await dialog(page).getByRole('button', { name: 'Modifier' }).click()
  await dialog(page).getByLabel('Nom', { exact: true }).fill(name)
  await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog(page).getByRole('heading', { name })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
}

async function openPeople(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
  await expect(peopleSheet(page)).toBeVisible()
}

test.describe('Feature 004 US2: everyone sees the same calendar', () => {
  // Given two joined devices showing the same calendar
  // When A adds a festival, then edits, moves (desktop drag) and deletes festivals
  // Then B shows the added festival after its 30 s timer (SC-001) and every later change at once on focus
  test('a festival added, edited, moved and deleted on A shows on B', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)

    const garorock = await addFestival(a, 'Garorock', '2027-06-24', '2027-06-27')
    // The 2 s debounce after the edit sends it, with no other trigger.
    await a.clock.runFor(2_000)
    await expect.poll(() => rpcCalls(fake, 'fft_push').length).toBe(1)
    await expect(bars(b, garorock)).toHaveCount(0)
    await b.clock.runFor(30_000)
    await expect(bars(b, garorock).first()).toHaveText('Garorock')
    expect(await barDays(b, garorock)).toEqual(['2027-06-24', '2027-06-25', '2027-06-26', '2027-06-27'])

    await renameFestival(a, garorock, 'Garorock 2027')
    await aThenB(a, b, fake)
    await expect(bars(b, garorock).first()).toHaveText('Garorock 2027')

    if (testInfo.project.name === 'desktop') {
      const from = await onBar(a, HELLFEST, '2027-06-18')
      await drag(a, from, await sameSpotIn(a, from, '2027-06-18', '2027-06-25'))
      await a.clock.runFor(100)
      await expect(a.getByText('« Hellfest » déplacé du 25/06 au 28/06')).toBeVisible()
      await aThenB(a, b, fake)
      await expect.poll(() => barDays(b, HELLFEST)).toEqual(['2027-06-25', '2027-06-26', '2027-06-27', '2027-06-28'])
    }

    await openCard(a, garorock)
    await dialog(a).getByRole('button', { name: 'Supprimer' }).click()
    await a.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(bars(a, garorock)).toHaveCount(0)
    await aThenB(a, b, fake)
    await expect(bars(b, garorock)).toHaveCount(0)
    expect(fakeRows(fake).festivals.find((f) => f.id === garorock)).toMatchObject({ deleted: true, data: null })
    await close()
  })

  // Given two joined devices
  // When A adds, renames, recolours and deletes people
  // Then B's people list and dots follow
  test('people added, renamed, recoloured and deleted on A follow on B', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)

    await openPeople(a)
    await peopleSheet(a).getByLabel('Nom').fill('Zoé')
    await peopleSheet(a).getByRole('radio', { name: 'Violet' }).check()
    await peopleSheet(a).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(personRow(a, 'Zoé')).toBeVisible()
    await personRow(a, 'Sam').getByRole('button', { name: 'Modifier' }).click()
    await peopleSheet(a).getByLabel('Nom').fill('Samuel')
    await peopleSheet(a).getByRole('radio', { name: 'Rose' }).check()
    await peopleSheet(a).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(personRow(a, 'Samuel')).toBeVisible()
    await aThenB(a, b, fake)

    const samuelDot = bars(b, HELLFEST).first().locator('[data-testid="attendee-dot"][title="Samuel"]')
    await expect(samuelDot).toHaveCSS('background-color', 'rgb(219, 39, 119)')
    await expect(b.locator('[data-testid="attendee-dot"][title="Sam"]')).toHaveCount(0)
    await openPeople(b)
    await expect(personRow(b, 'Zoé')).toBeVisible()
    await b.keyboard.press('Escape')

    await personRow(a, 'Samuel').getByRole('button', { name: 'Supprimer' }).click()
    await a.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(personRow(a, 'Samuel')).toHaveCount(0)
    await aThenB(a, b, fake)
    await expect(b.locator('[data-testid="attendee-dot"][title="Samuel"]')).toHaveCount(0)
    expect((await storedData(b)).people.map((p) => p.name).sort()).toEqual(['Léa', 'Théo', 'Zoé'])
    await close()
  })

  // Given two joined devices
  // When A marks « Je viens », then « Je ne viens plus », then saves « Qui vient » with several people
  // Then B shows exactly A's dots after each step
  test('« Je viens », « Je ne viens plus » and « Qui vient » give the same dots on B', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)

    await openCard(a, NUITS)
    await dialog(a).getByRole('button', { name: 'Je viens' }).click()
    await expect(dialog(a).getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
    await aThenB(a, b, fake)
    await expect.poll(() => dotTitles(b, NUITS)).toEqual(['Léa', 'Théo'])

    // The page clock is paused: a second save of the same pair needs a later stamp to win.
    await a.clock.runFor(1_000)
    await dialog(a).getByRole('button', { name: 'Je ne viens plus' }).click()
    await expect(dialog(a).getByRole('button', { name: 'Je viens' })).toBeVisible()
    await aThenB(a, b, fake)
    await expect.poll(() => dotTitles(b, NUITS)).toEqual(['Léa'])

    await a.clock.runFor(1_000)
    await dialog(a).getByRole('button', { name: 'Choisir' }).click()
    const picker = dialog(a).getByTestId('attendee-picker')
    await picker.getByRole('checkbox', { name: 'Théo' }).click()
    await picker.getByRole('checkbox', { name: 'Sam' }).click()
    await picker.getByRole('checkbox', { name: 'Léa' }).click()
    await dialog(a).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker).toHaveCount(0)
    await aThenB(a, b, fake)
    await expect.poll(() => dotTitles(b, NUITS)).toEqual(['Sam', 'Théo'])
    expect(await dotTitles(a, NUITS)).toEqual(['Sam', 'Théo'])
    await close()
  })

  // Given both devices rename Hellfest before either syncs, B a minute after A
  // When A syncs, then B, then A again
  // Then both show B's later save, and only for Hellfest
  test('the same festival edited on A then B: B’s version on both', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)

    await renameFestival(a, HELLFEST, 'Hellfest par A')
    await b.clock.fastForward(60_000)
    await renameFestival(b, HELLFEST, 'Hellfest par B')
    await syncByFocus(a, fake)
    await syncByFocus(b, fake)
    await syncByFocus(a, fake)
    for (const device of [a, b]) await expect(bars(device, HELLFEST).first()).toHaveText('Hellfest par B')
    expect(fakeRows(fake).festivals.find((f) => f.id === HELLFEST)?.data?.name).toBe('Hellfest par B')
    await expect(bars(a, DOWNLOAD).first()).toHaveText('Download Festival')
    await close()
  })

  // Given A renames Hellfest and B renames Download, both before syncing
  // When both sync in turn
  // Then both renames are on both devices (SC-002)
  test('different festivals edited on A and B: both kept on both', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)

    await renameFestival(a, HELLFEST, 'Hellfest par A')
    await renameFestival(b, DOWNLOAD, 'Download par B')
    await syncByFocus(a, fake)
    await syncByFocus(b, fake)
    await syncByFocus(a, fake)
    for (const device of [a, b]) {
      await expect(bars(device, HELLFEST).first()).toHaveText('Hellfest par A')
      await expect(bars(device, DOWNLOAD).first()).toHaveText('Download par B')
    }
    await close()
  })

  // Given B's identity is Léa
  // When A deletes Léa and B syncs
  // Then B's identity is cleared: « Qui es-tu ? » (FR-013)
  test('B’s identity person deleted on A: B shows « Qui es-tu ? »', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)
    await expect(b.getByRole('button', { name: /Je suis : Léa/ })).toBeVisible()

    await openPeople(a)
    await personRow(a, 'Léa').getByRole('button', { name: 'Supprimer' }).click()
    await a.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(personRow(a, 'Léa')).toHaveCount(0)
    await aThenB(a, b, fake)
    await expect(b.getByRole('button', { name: 'Qui es-tu ?' })).toBeVisible()
    expect(await b.evaluate(() => localStorage.getItem('fft:me'))).toBeNull()
    await close()
  })

  // Given B has Hellfest's card open
  // When A deletes Hellfest and B syncs
  // Then B's card closes and the bar goes, as for a deletion from another tab
  test('an open card on B of a festival deleted on A closes', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)
    await openCard(b, HELLFEST)

    await openCard(a, HELLFEST)
    await dialog(a).getByRole('button', { name: 'Supprimer' }).click()
    await a.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(bars(a, HELLFEST)).toHaveCount(0)
    await aThenB(a, b, fake)
    await expect(dialog(b)).toBeHidden()
    await expect(bars(b, HELLFEST)).toHaveCount(0)
    await openCard(b, DOWNLOAD)
    await close()
  })

  // Given A moved Hellfest (undo toast open), then B moved Hellfest again and both synced
  // When A presses « Annuler »
  // Then A refuses: « Impossible d'annuler », B's dates stay everywhere
  test('undo on A after B moved the same festival says it cannot undo', async ({ page, browser }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'dragging a bar is a desktop gesture')
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)

    const from = await onBar(a, HELLFEST, '2027-06-18')
    await drag(a, from, await sameSpotIn(a, from, '2027-06-18', '2027-06-25'))
    await a.clock.runFor(100)
    const toast = a.getByText('« Hellfest » déplacé du 25/06 au 28/06')
    await expect(toast).toBeVisible()
    await aThenB(a, b, fake)
    await expect.poll(() => barDays(b, HELLFEST)).toContain('2027-06-25')

    await b.clock.fastForward(60_000)
    const onB = await onBar(b, HELLFEST, '2027-06-25')
    await drag(b, onB, await sameSpotIn(b, onB, '2027-06-25', '2027-06-24'))
    await b.clock.runFor(100)
    await expect.poll(() => barDays(b, HELLFEST)).toEqual(['2027-06-24', '2027-06-25', '2027-06-26', '2027-06-27'])
    await syncByFocus(b, fake)
    await syncByFocus(a, fake)
    await expect.poll(() => barDays(a, HELLFEST)).toContain('2027-06-24')

    await a.getByRole('button', { name: 'Annuler' }).click()
    // Sonner mounts a toast on a timer: the paused page clock must run for it to show.
    await a.clock.runFor(100)
    await expect(a.getByText("Impossible d'annuler")).toBeVisible()
    expect((await storedData(a)).festivals.find((f) => f.id === HELLFEST)).toMatchObject({ startDate: '2027-06-24', endDate: '2027-06-27' })
    await close()
  })

  // Given two tabs of device A
  // When tab 1 saves an edit and the 2 s debounce passes (one page clock for the whole browser)
  // Then one push and one pull are sent in all, and both tabs show the change
  test('two tabs of A: one tab sends the RPCs, both show the change', async ({ page }) => {
    const fake = groupServer()
    await openJoined(page, fake, { data: shared, me: personId('Théo') })
    const tab2 = await page.context().newPage()
    await enableSync(tab2)
    await mockSupabase(tab2, fake)
    await tab2.goto('/')
    await expect(bars(tab2, HELLFEST).first()).toBeVisible()
    // Both tabs' start-up cycles are done before counting.
    await expect.poll(() => rpcCalls(fake, 'fft_pull').length).toBeGreaterThanOrEqual(1)
    await expect(tab2.getByTestId('sync-status')).toHaveAttribute('data-sync-state', 'synced')
    const pulls = rpcCalls(fake, 'fft_pull').length

    await renameFestival(page, HELLFEST, 'Hellfest renommé')
    await expect(bars(tab2, HELLFEST).first()).toHaveText('Hellfest renommé')
    await page.clock.runFor(2_000)
    await expect.poll(() => rpcCalls(fake, 'fft_push').length).toBe(1)
    await expect(page.getByTestId('sync-status')).toHaveAttribute('data-sync-state', 'synced')
    await expect(tab2.getByTestId('sync-status')).toHaveAttribute('data-sync-state', 'synced')
    expect(rpcCalls(fake, 'fft_push')).toHaveLength(1)
    expect(rpcCalls(fake, 'fft_pull')).toHaveLength(pulls + 1)
    expect(fakeRows(fake).festivals.find((f) => f.id === HELLFEST)?.data?.name).toBe('Hellfest renommé')
  })
})
