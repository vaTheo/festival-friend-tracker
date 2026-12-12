import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test'
import { COLOR_NAMES, type PersonColor } from '../../src/domain/palette'
import type { AppData, Outfit } from '../../src/domain/types'
import type { Change } from '../../src/sync/types'
import { FakeSupabase } from '../support/fake-supabase'
import { SEED_NOW, seedData } from './fixtures'
import { bars, storedData } from './helpers'
import { fakeRows, fillFake, GROUP_CODE, newDevice, openJoined, syncByFocus, withUuids } from './supabase-mock'

// 007 Story 4 (FR-014, SC-003 sync half, SC-007), as 009 reads it: the outfit travels with the person
// through the existing sync (the shirt colour is the person colour, so the other device's dots follow),
// the latest save wins, and data written before outfits opens plain and unchanged.

const shared: AppData = withUuids(seedData)
const personId = (name: string) => shared.people.find((p) => p.name === name)!.id
const HELLFEST = shared.festivals.find((f) => f.name === 'Hellfest')!.id

const peopleSheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })
const picker = (page: Page) => page.getByTestId('outfit-picker')
const choice = (page: Page, place: 'shirt' | 'item') =>
  picker(page).locator(`[data-testid="outfit-row"][data-place="${place}"]`).getByTestId('outfit-choice')
const arrow = (page: Page, label: 'Haut' | 'Accessoire', side: 'précédent' | 'suivant') =>
  picker(page).getByRole('button', { name: `${label} : ${side}` })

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

async function openPicker(page: Page, name: string) {
  if (!(await peopleSheet(page).isVisible())) {
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
  }
  const line = peopleSheet(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })
  await line.getByRole('button', { name: 'Personnage', exact: true }).click()
  await expect(page.getByRole('dialog', { name: `Personnage de ${name}` })).toBeVisible()
}

/** Dresses `name` with one "Accessoire" step and optionally a shirt step, saves, and closes the People sheet. */
async function dress(page: Page, name: string, steps: { item: number; shirt?: number }) {
  await openPicker(page, name)
  for (let i = 0; i < steps.item; i++) await arrow(page, 'Accessoire', 'suivant').click()
  for (let i = 0; i < (steps.shirt ?? 0); i++) await arrow(page, 'Haut', 'suivant').click()
  await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
  await expect(picker(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(peopleSheet(page)).toBeHidden()
}

const outfitOf = async (page: Page, name: string): Promise<Outfit | undefined> =>
  (await storedData(page)).people.find((p) => p.name === name)?.outfit
const colourOf = async (page: Page, name: string): Promise<string | undefined> =>
  (await storedData(page)).people.find((p) => p.name === name)?.color
const EUROCKS = shared.festivals.find((f) => f.name === 'Les Eurockéennes')!.id
const dotOf = (page: Page, name: string) => bars(page, EUROCKS).first().locator(`[data-testid="attendee-dot"][title="${name}"]`)
const rgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`
}

const serverOutfit = (fake: FakeSupabase, id: string) =>
  (fakeRows(fake).people.find((p) => p.id === id)?.data as { outfit?: Outfit } | null)?.outfit

test.describe('007 sync', () => {
  // Given two joined devices showing the same plain people
  // When A saves an outfit for Léa and both sync in turn
  // Then B stores and shows that outfit in Léa's picker, the server holds it with the person
  test('an outfit saved on A shows on B after a sync', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)

    await dress(a, 'Léa', { item: 1, shirt: 1 })
    const saved = await outfitOf(a, 'Léa')
    expect(saved?.item).not.toBe('none')
    await syncByFocus(a, fake)
    await syncByFocus(b, fake)

    expect(serverOutfit(fake, personId('Léa'))).toEqual(saved)
    await expect.poll(() => outfitOf(b, 'Léa')).toEqual(saved)
    await openPicker(b, 'Léa')
    await expect(choice(b, 'item')).not.toHaveText('Rien')
    // 009 R4: the picked shirt colour travels as Léa's colour, so B's dot for her follows A's pick.
    expect(saved?.shirt).toBe('own')
    const picked = (await colourOf(a, 'Léa'))!
    expect(picked).not.toBe(shared.people.find((p) => p.name === 'Léa')!.color)
    await expect.poll(() => colourOf(b, 'Léa')).toBe(picked)
    await expect(dotOf(b, 'Léa')).toHaveCSS('background-color', rgbOf(picked))
    await expect(choice(b, 'shirt')).toHaveText(COLOR_NAMES[picked as PersonColor])
    // The other people are untouched.
    expect(await outfitOf(b, 'Théo')).toBeUndefined()
    await close()
  })

  // Given both devices dress Léa before either syncs, B a minute after A
  // When A syncs, then B, then A again
  // Then both keep B's later save, and the server holds it (latest save wins, FR-014)
  test('offline edits on both: the latest save wins, dot included', async ({ page, browser }, testInfo) => {
    const fake = groupServer()
    const { a, b, close } = await twoDevices(page, browser, testInfo, fake)

    await dress(a, 'Léa', { item: 1, shirt: 1 })
    await b.clock.fastForward(60_000)
    await dress(b, 'Léa', { item: 2, shirt: 2 })
    const fromA = await outfitOf(a, 'Léa')
    const fromB = await outfitOf(b, 'Léa')
    const colourA = await colourOf(a, 'Léa')
    const colourB = (await colourOf(b, 'Léa'))!
    expect(fromA?.item).not.toBe(fromB?.item)
    expect(colourA).not.toBe(colourB)

    await syncByFocus(a, fake)
    await syncByFocus(b, fake)
    await syncByFocus(a, fake)
    await expect.poll(() => outfitOf(a, 'Léa')).toEqual(fromB)
    expect(await outfitOf(b, 'Léa')).toEqual(fromB)
    expect(serverOutfit(fake, personId('Léa'))).toEqual(fromB)
    // US3-3: the colour is the shirt, so both devices end on B's colour and B's dot.
    for (const device of [a, b]) {
      await expect.poll(() => colourOf(device, 'Léa')).toBe(colourB)
      await expect(dotOf(device, 'Léa')).toHaveCSS('background-color', rgbOf(colourB))
    }
    expect(fakeRows(fake).people.find((p) => p.id === personId('Léa'))?.data).toMatchObject({ color: colourB })
    await close()
  })

  // Given the server holds Léa in an outfit saved by a newer app (unknown item, extra key)
  // When a device syncs and opens Léa's picker
  // Then the item shows "Rien" and the stored outfit is kept exactly as it came (FR-015)
  test('an unknown item from a newer app shows Rien and is kept', async ({ page }) => {
    const fake = groupServer()
    const lea = shared.people.find((p) => p.name === 'Léa')!
    const newer: Outfit = { shirt: 'own', item: 'jetpack', glow: 'neon' }
    const change: Change = {
      kind: 'person', key: `person:${lea.id}`, id: lea.id, updatedAt: new Date(SEED_NOW.getTime() + 60_000).toISOString(), deleted: false,
      data: { name: lea.name, color: lea.color, outfit: newer },
    }
    const answer = fake.handle('fft_push', { p_token: fake.issueToken(), p_changes: [change] })
    expect(answer.status).toBe('ok')
    await openJoined(page, fake, { data: shared, me: personId('Théo') })
    await syncByFocus(page, fake)

    await expect.poll(() => outfitOf(page, 'Léa')).toEqual(newer)
    await openPicker(page, 'Léa')
    await expect(choice(page, 'item')).toHaveText('Rien')
    await expect(choice(page, 'shirt')).toHaveText('Vert')
    expect(serverOutfit(fake, lea.id)).toEqual(newer)
  })

  // Given a device holding data with no outfit anywhere, as written before outfits
  // When it joins, syncs and opens a picker
  // Then nobody gets an outfit, the document keeps every festival, person and attendance, and the
  // picker starts on the plain look (SC-007)
  test('data from before outfits opens plain and unchanged', async ({ page }) => {
    const fake = groupServer()
    await openJoined(page, fake, { data: shared, me: personId('Théo') })
    await expect(bars(page, HELLFEST).first()).toBeVisible()
    await syncByFocus(page, fake)

    const data = await storedData(page)
    expect(data.people.map((p) => p.outfit)).toEqual(data.people.map(() => undefined))
    expect(data.people.map(({ id, name, color }) => ({ id, name, color }))).toEqual(
      shared.people.map(({ id, name, color }) => ({ id, name, color })),
    )
    expect(data.festivals.map((f) => f.id).sort()).toEqual(shared.festivals.map((f) => f.id).sort())
    expect(data.attendance).toHaveLength(shared.attendance.length)

    await openPicker(page, 'Léa')
    await expect(choice(page, 'shirt')).toHaveText('Vert')
    await expect(choice(page, 'item')).toHaveText('Rien')
    expect(serverOutfit(fake, personId('Léa'))).toBeUndefined()
  })
})
