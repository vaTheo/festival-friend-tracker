import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { FakeSupabase } from '../support/fake-supabase'
import { SEED_NOW, seedData } from './fixtures'
import { barDays, bars, drag, onBar, sameSpotIn, scroller, scrollToWeek, storedData } from './helpers'
import { enableSync, fakeRows, fillFake, GROUP_CODE, mockSupabase, newDevice, openJoined, rpcCalls, syncByFocus, withUuids } from './supabase-mock'

// Feature 004 US3 (FR-017–FR-021, SC-002, SC-003, SC-009): a joined device keeps working without
// signal; changes wait in the queue, are counted by the indicator and sent when the network returns.

const shared: AppData = withUuids(seedData)
const festivalId = (name: string) => shared.festivals.find((f) => f.name === name)!.id
const personId = (name: string) => shared.people.find((p) => p.name === name)!.id
const HELLFEST = festivalId('Hellfest')
const NUITS = festivalId('Nuits sonores')
const DOWNLOAD = festivalId('Download Festival')
const THEO = personId('Théo')

const dialog = (page: Page) => page.getByRole('dialog')
const status = (page: Page) => page.getByTestId('sync-status')
const peopleSheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })
const personRow = (page: Page, name: string) =>
  peopleSheet(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })

function groupServer(): FakeSupabase {
  const fake = new FakeSupabase({ now: () => SEED_NOW.getTime() + 3_600_000 })
  fake.changeCode(GROUP_CODE)
  fillFake(fake, shared)
  return fake
}

/** A joined device (Théo) whose start-up cycle is done, indicator `synced`. */
async function openSynced(page: Page, fake: FakeSupabase) {
  await openJoined(page, fake, { data: shared, me: THEO })
  await expect(status(page)).toHaveAttribute('data-sync-state', 'synced')
  await expect(bars(page, HELLFEST).first()).toBeVisible()
}

/** Lets the 2 s debounce fire a cycle and waits until the indicator shows its outcome. */
async function debouncedCycle(page: Page, state: 'offline' | 'synced', pending: number) {
  await page.clock.runFor(2_000)
  await expect(status(page)).toHaveAttribute('data-sync-state', state)
  await expect(status(page)).toHaveAttribute('data-pending', String(pending))
}

async function openCard(page: Page, id: string) {
  await bars(page, id).first().click()
  await expect(dialog(page).getByRole('button', { name: 'Modifier' })).toBeVisible()
}

async function closePanel(page: Page) {
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
}

/** Adds a festival from the header button; `toggle` clicks these people in « Qui vient » (Théo is pre-ticked). */
async function addFestival(page: Page, name: string, toggle: string[] = []) {
  await page.getByRole('button', { name: 'Ajouter un festival' }).click()
  const form = dialog(page)
  await form.getByLabel('Nom', { exact: true }).fill(name)
  await form.getByLabel('Date de début', { exact: true }).fill('2027-06-24')
  await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-27')
  for (const person of toggle) await form.getByTestId('attendee-picker').getByRole('checkbox', { name: person }).click()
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
  await closePanel(page)
}

async function openPeople(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
  await expect(peopleSheet(page)).toBeVisible()
}

async function renamePerson(page: Page, from: string, to: string) {
  await openPeople(page)
  await personRow(page, from).getByRole('button', { name: 'Modifier' }).click()
  await peopleSheet(page).getByLabel('Nom').fill(to)
  await peopleSheet(page).getByRole('button', { name: 'Enregistrer' }).click()
  await expect(personRow(page, to)).toBeVisible()
  await closePanel(page)
}

test.describe('Feature 004 US3: keep working without signal', () => {
  // Given a joined device and an unreachable server
  // When a festival is added, « Je viens » marked and a person renamed
  // Then each shows at once, survives a reload, is counted « Hors ligne · 3 modifications en attente »,
  //      and the online event sends all three: indicator synced, the server holds them
  test('three offline changes show at once, survive a reload, are counted, then sent', { tag: '@phone' }, async ({ page }) => {
    const fake = groupServer()
    await openSynced(page, fake)
    fake.offline = true

    const garorock = await addFestival(page, 'Garorock', ['Théo'])
    await expect(bars(page, garorock).first()).toBeVisible()
    await openCard(page, NUITS)
    await dialog(page).getByRole('button', { name: 'Je viens' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
    await closePanel(page)
    await renamePerson(page, 'Sam', 'Samuel')
    await expect(page.locator('[data-testid="attendee-dot"][title="Samuel"]').first()).toBeAttached()

    await debouncedCycle(page, 'offline', 3)
    await expect(status(page)).toHaveText('Hors ligne · 3 modifications en attente')
    // The sentence fits the header, also at 375 px: no horizontal scroll, the buttons stay on screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
    await expect(page.getByRole('banner').getByRole('button', { name: 'Personnes' })).toBeInViewport({ ratio: 1 })

    await page.reload()
    await expect(bars(page, garorock).first()).toBeVisible()
    await expect(page.locator('[data-testid="attendee-dot"][title="Samuel"]').first()).toBeAttached()
    await expect(status(page)).toHaveText('Hors ligne · 3 modifications en attente')

    fake.offline = false
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(status(page)).toHaveAttribute('data-sync-state', 'synced')
    await expect(status(page)).toHaveAttribute('data-pending', '0')
    await expect(status(page)).toHaveText('Synchronisé')
    const rows = fakeRows(fake)
    expect(rows.festivals.find((f) => f.id === garorock)?.data?.name).toBe('Garorock')
    expect(rows.people.find((p) => p.id === personId('Sam'))?.data?.name).toBe('Samuel')
    expect(rows.attendance).toContainEqual(expect.objectContaining({ festivalId: NUITS, personId: THEO, coming: true }))
  })

  // Given a joined device offline (SC-003)
  // When every story of 001–003 is used once
  // Then each works as before: scroll and « Aujourd'hui », add with « Qui vient », card, edit, drag
  //      move (desktop), people add, rename and delete, festival delete, identity picker
  test('every 001–003 story works offline', async ({ page }, testInfo) => {
    const fake = groupServer()
    await openSynced(page, fake)
    fake.offline = true

    const top = await scroller(page).evaluate((el) => el.scrollTop)
    await scrollToWeek(page, '2027-09-27')
    await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(top + 400)
    await page.getByRole('button', { name: "Aujourd'hui" }).click()
    await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBeLessThan(top + 50)

    const garorock = await addFestival(page, 'Garorock', ['Léa'])
    await expect(bars(page, garorock).first().locator('[data-testid="attendee-dot"]')).toHaveCount(2)

    await openCard(page, HELLFEST)
    await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
    await closePanel(page)
    await renameFestival(page, DOWNLOAD, 'Download 2027')
    await expect(bars(page, DOWNLOAD).first()).toHaveText('Download 2027')

    await openPeople(page)
    await peopleSheet(page).getByLabel('Nom').fill('Zoé')
    await peopleSheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(personRow(page, 'Zoé')).toBeVisible()
    await personRow(page, 'Zoé').getByRole('button', { name: 'Modifier' }).click()
    await peopleSheet(page).getByLabel('Nom').fill('Zoé B.')
    await peopleSheet(page).getByRole('button', { name: 'Enregistrer' }).click()
    await personRow(page, 'Zoé B.').getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(personRow(page, 'Zoé B.')).toHaveCount(0)
    await closePanel(page)

    await openCard(page, garorock)
    await dialog(page).getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(bars(page, garorock)).toHaveCount(0)

    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    await page.getByRole('button', { name: 'Léa', exact: true }).click()
    await expect(page.getByRole('button', { name: /Je suis : Léa/ })).toBeVisible()

    if (testInfo.project.name === 'desktop') {
      const from = await onBar(page, NUITS, '2027-06-09')
      await drag(page, from, await sameSpotIn(page, from, '2027-06-09', '2027-06-16'))
      await expect.poll(() => barDays(page, NUITS)).toContain('2027-06-16')
    }

    await page.clock.runFor(2_000)
    await expect(status(page)).toHaveAttribute('data-sync-state', 'offline')
    await expect(status(page)).toContainText(/^Hors ligne · \d+ modifications en attente$/)
  })

  // Given two devices offline, A renaming Hellfest and B renaming Download
  // When both come back online
  // Then both renames are on both devices (SC-002)
  test('two devices editing different festivals offline: both kept after reconnecting', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const other = await newDevice(browser, testInfo)
    const b = await other.newPage()
    await openSynced(page, fake)
    await openSynced(b, fake)
    fake.offline = true

    await renameFestival(page, HELLFEST, 'Hellfest hors ligne')
    await renameFestival(b, DOWNLOAD, 'Download hors ligne')
    await debouncedCycle(page, 'offline', 1)
    await debouncedCycle(b, 'offline', 1)

    fake.offline = false
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(status(page)).toHaveAttribute('data-sync-state', 'synced')
    await b.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(status(b)).toHaveAttribute('data-sync-state', 'synced')
    await syncByFocus(page, fake)
    for (const device of [page, b]) {
      await expect(bars(device, HELLFEST).first()).toHaveText('Hellfest hors ligne')
      await expect(bars(device, DOWNLOAD).first()).toHaveText('Download hors ligne')
    }
    await other.close()
  })

  // Given A deletes Hellfest while B, offline, renames Hellfest and Download
  // When B comes back online
  // Then Hellfest stays deleted on both, and B's Download rename is kept on both (deletion wins)
  test('a festival deleted on A while B edits it offline stays deleted; B’s other edit is kept', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const other = await newDevice(browser, testInfo)
    const b = await other.newPage()
    await openSynced(page, fake)
    await openSynced(b, fake)

    fake.offline = true
    await renameFestival(b, HELLFEST, 'Hellfest par B')
    await renameFestival(b, DOWNLOAD, 'Download par B')
    await debouncedCycle(b, 'offline', 2)
    fake.offline = false

    await openCard(page, HELLFEST)
    await dialog(page).getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(bars(page, HELLFEST)).toHaveCount(0)
    await syncByFocus(page, fake)

    await b.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(status(b)).toHaveAttribute('data-sync-state', 'synced')
    await syncByFocus(page, fake)
    for (const device of [page, b]) {
      await expect(bars(device, HELLFEST)).toHaveCount(0)
      await expect(bars(device, DOWNLOAD).first()).toHaveText('Download par B')
    }
    expect(fakeRows(fake).festivals.find((f) => f.id === HELLFEST)).toMatchObject({ deleted: true })
    await other.close()
  })

  // Given two tabs of a joined device in sync, and nothing new on the server
  // When a cycle runs in tab 1
  // Then neither fft:data nor fft:sync is written: tab 2 gets no storage event (SC-009)
  test('an unchanged cycle writes nothing: no storage event in another tab', async ({ page }) => {
    const fake = groupServer()
    await openSynced(page, fake)
    const tab2 = await page.context().newPage()
    await enableSync(tab2)
    await mockSupabase(tab2, fake)
    await tab2.goto('/')
    await expect(status(tab2)).toHaveAttribute('data-sync-state', 'synced')
    await syncByFocus(tab2, fake)
    await tab2.evaluate(() => {
      const seen: string[] = []
      ;(window as Window & { __fftStorageKeys?: string[] }).__fftStorageKeys = seen
      window.addEventListener('storage', (event) => seen.push(event.key ?? 'null'))
    })

    // Time moves between cycles, as in use: a rewritten lastSyncAt would differ and fire an event.
    for (let i = 0; i < 2; i++) {
      await page.clock.fastForward(1_000)
      await syncByFocus(page, fake)
    }
    // A barrier: storage events arrive in order, so once tab 2 sees this key it saw any earlier write.
    await page.evaluate(() => localStorage.setItem('fft:e2e-barrier', String(Date.now())))
    await expect
      .poll(() => tab2.evaluate(() => (window as Window & { __fftStorageKeys?: string[] }).__fftStorageKeys))
      .toEqual(['fft:e2e-barrier'])
  })

  // Given the free-plan project is paused (every request answers HTTP 540)
  // When a joined device opens the app
  // Then it opens on its local copy and the indicator says « Hors ligne »
  test('a paused project (HTTP 540): local copy shown, indicator offline', async ({ page }) => {
    const fake = groupServer()
    fake.paused = true
    await openJoined(page, fake, { data: shared, me: THEO })
    await expect(bars(page, HELLFEST).first()).toBeVisible()
    await expect(status(page)).toHaveAttribute('data-sync-state', 'offline')
    await expect(status(page)).toHaveText('Hors ligne')
  })

  // Given a joined device whose fft:data comes from a newer app version (read-only, FR-021)
  // When the app opens and a cycle is asked
  // Then no RPC is sent and the indicator says « Hors ligne »
  test('read-only storage: no RPC, indicator offline', async ({ page }) => {
    const fake = groupServer()
    await openJoined(page, fake, { rawData: JSON.stringify({ ...shared, version: 5 }), me: THEO })
    await expect(status(page)).toHaveAttribute('data-sync-state', 'offline')
    await expect(status(page)).toHaveText('Hors ligne')
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.clock.runFor(30_000)
    expect(fake.calls).toEqual([])
  })

  // Given reduced motion (the projects' default) and a change waiting in the 2 s debounce
  // When the indicator shows « Synchronisation… »
  // Then its icon has no running animation
  test('reduced motion: the syncing icon does not turn', async ({ page }) => {
    const fake = groupServer()
    await openSynced(page, fake)
    await openCard(page, NUITS)
    await dialog(page).getByRole('button', { name: 'Je viens' }).click()
    await closePanel(page)
    await expect(status(page)).toHaveAttribute('data-sync-state', 'syncing')
    await expect(status(page)).toHaveText('Synchronisation…')
    expect(await status(page).locator('svg').evaluate((icon) => icon.getAnimations().length)).toBe(0)
  })

  test.describe('motion allowed', () => {
    test.use({ reducedMotion: 'no-preference' })

    // Given motion allowed and a change waiting in the 2 s debounce
    // When the indicator shows « Synchronisation… »
    // Then its icon turns (control for the reduced-motion test)
    test('the syncing icon turns when motion is allowed', async ({ page }) => {
      const fake = groupServer()
      await openSynced(page, fake)
      await openCard(page, NUITS)
      await dialog(page).getByRole('button', { name: 'Je viens' }).click()
      await closePanel(page)
      await expect(status(page)).toHaveAttribute('data-sync-state', 'syncing')
      expect(await status(page).locator('svg').evaluate((icon) => icon.getAnimations().length)).toBeGreaterThan(0)
      expect(rpcCalls(fake, 'fft_push')).toHaveLength(0)
    })
  })
})
