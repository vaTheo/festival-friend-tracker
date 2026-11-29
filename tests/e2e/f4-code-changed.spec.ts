import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import type { SyncState } from '../../src/sync/types'
import { FakeSupabase } from '../support/fake-supabase'
import { SEED_NOW, seedData } from './fixtures'
import { bars, storedData } from './helpers'
import { fakeRows, fillFake, GROUP_CODE, openJoined, rpcCalls, withUuids } from './supabase-mock'

// Feature 004 US4 (FR-004, FR-006, SC-007): the owner changes the group code; a joined device that
// comes back is asked for the new code, keeps its data and waiting changes, and sends them after.

const NEW_CODE = 'nouveau-code-123'
const shared: AppData = withUuids(seedData)
const festivalId = (name: string) => shared.festivals.find((f) => f.name === name)!.id
const THEO = shared.people.find((p) => p.name === 'Théo')!.id
const HELLFEST = festivalId('Hellfest')
const NUITS = festivalId('Nuits sonores')

const dialog = (page: Page) => page.getByRole('dialog')
const status = (page: Page) => page.getByTestId('sync-status')
const codeField = (page: Page) => page.getByLabel('Code du groupe')

function groupServer(): FakeSupabase {
  const fake = new FakeSupabase({ now: () => SEED_NOW.getTime() + 3_600_000 })
  fake.changeCode(GROUP_CODE)
  fillFake(fake, shared)
  return fake
}

function storedSync(page: Page): Promise<SyncState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('fft:sync') ?? 'null'))
}

function backupKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('fft:data:backup-')))
}

async function enter(page: Page, code: string) {
  await codeField(page).fill(code)
  await page.getByRole('button', { name: 'Entrer' }).click()
}

/** Joined device (Théo), synced, then offline with two waiting changes: a rename and a « Je viens ». */
async function twoChangesOffline(page: Page, fake: FakeSupabase) {
  await openJoined(page, fake, { data: shared, me: THEO })
  await expect(status(page)).toHaveAttribute('data-sync-state', 'synced')
  fake.offline = true

  await bars(page, HELLFEST).first().click()
  await dialog(page).getByRole('button', { name: 'Modifier' }).click()
  await dialog(page).getByLabel('Nom', { exact: true }).fill('Hellfest renommé')
  await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog(page).getByRole('heading', { name: 'Hellfest renommé' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()

  await bars(page, NUITS).first().click()
  await dialog(page).getByRole('button', { name: 'Je viens' }).click()
  await expect(dialog(page).getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()

  await page.clock.runFor(2_000)
  await expect(status(page)).toHaveAttribute('data-pending', '2')
}

/** The owner runs `fft_set_code` while the device is away; the device then comes back online. */
async function codeChangedOnReturn(page: Page, fake: FakeSupabase) {
  fake.changeCode(NEW_CODE)
  fake.offline = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByTestId('code-screen')).toBeVisible()
}

test.describe('Feature 004 US4: the owner changes the group code', () => {
  // Given a joined device offline with two waiting changes, and the owner changing the code
  // When the device comes back online, tries the old code, then the new one
  // Then it shows the code screen with the notice and nothing of the calendar, keeps its document and
  //      queue, refuses the old code, and with the new one backs up, sends both changes and shows them
  test('code changed while away: notice, nothing lost, old code refused, new code sends the waiting changes', async ({ page }) => {
    const fake = groupServer()
    await twoChangesOffline(page, fake)
    await codeChangedOnReturn(page, fake)

    await expect(page.getByTestId('code-notice')).toHaveText('Le code du groupe a changé : entre le nouveau code.')
    await expect(page.getByTestId('calendar')).toHaveCount(0)
    await expect(page.getByText('Hellfest renommé')).toHaveCount(0)
    expect((await storedData(page)).festivals.find((f) => f.id === HELLFEST)?.name).toBe('Hellfest renommé')
    expect((await storedSync(page)).queue.map((c) => c.key).sort()).toEqual(
      [`attendance:${NUITS}:${THEO}`, `festival:${HELLFEST}`].sort(),
    )
    expect(await backupKeys(page)).toEqual([])

    await enter(page, GROUP_CODE)
    await expect(page.getByTestId('code-error')).toHaveText('Code incorrect')
    await expect(page.getByTestId('calendar')).toHaveCount(0)

    await enter(page, NEW_CODE)
    await expect(page.getByTestId('calendar')).toBeVisible()
    await expect(bars(page, HELLFEST).first()).toHaveText('Hellfest renommé')
    expect(await backupKeys(page)).toHaveLength(1)
    await expect.poll(() => fakeRows(fake).festivals.find((f) => f.id === HELLFEST)?.data?.name).toBe('Hellfest renommé')
    expect(fakeRows(fake).attendance).toContainEqual(expect.objectContaining({ festivalId: NUITS, personId: THEO, coming: true }))
    await expect(status(page)).toHaveAttribute('data-pending', '0')
    // The rest of the group's calendar is still there after the rejoin (SC-007).
    await expect(bars(page, NUITS).first()).toBeVisible()
  })

  // Given the code screen after a code change
  // When the page is reloaded before any code is typed
  // Then the notice, the document and the queue survive the reload, and no push left in between
  test('the notice and the waiting changes survive a reload of the code screen', async ({ page }) => {
    const fake = groupServer()
    await twoChangesOffline(page, fake)
    await codeChangedOnReturn(page, fake)
    const pushes = rpcCalls(fake, 'fft_push').length

    await page.reload()
    await expect(page.getByTestId('code-notice')).toBeVisible()
    await expect(codeField(page)).toBeFocused()
    await expect(page.getByTestId('calendar')).toHaveCount(0)
    expect((await storedSync(page)).queue).toHaveLength(2)
    expect(rpcCalls(fake, 'fft_push')).toHaveLength(pushes)
    expect(fakeRows(fake).festivals.find((f) => f.id === HELLFEST)?.data?.name).toBe('Hellfest')
  })
})
