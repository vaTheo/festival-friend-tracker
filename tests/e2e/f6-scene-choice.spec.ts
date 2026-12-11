import { expect, test, type Page } from '@playwright/test'
import { FakeSupabase } from '../support/fake-supabase'
import { SEED_NOW, festivals, seed, seedData } from './fixtures'
import { bars, storedData } from './helpers'
import { fakeRows, fillFake, GROUP_CODE, openJoined, rpcCalls, withUuids } from './supabase-mock'

// 006 T126 (US5, FR-027 to FR-030): the "Scène" select of the festival form, "Automatique (…)"
// following FR-028 as the fields change, the choice kept across reload and sent to the group, and
// "Scène : …" in the card's read mode.

const dialog = (page: Page) => page.getByRole('dialog')
const sceneSelect = (page: Page) => dialog(page).getByLabel('Scène', { exact: true })
const autoLabel = (page: Page) => sceneSelect(page).locator('option').first().textContent()

async function openCard(page: Page, id: string) {
  await bars(page, id).first().click()
  await expect(dialog(page).getByRole('button', { name: 'Modifier' })).toBeVisible()
}

async function openForm(page: Page, id: string) {
  await openCard(page, id)
  await dialog(page).getByRole('button', { name: 'Modifier' }).click()
  await expect(sceneSelect(page)).toBeVisible()
}

async function save(page: Page, name: string) {
  await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog(page).getByRole('heading', { name })).toBeVisible()
}

test.describe('Feature 006 US5: the scene choice', () => {
  // Given the add form
  // When the music style, camping and the name change
  // Then the first option follows FR-028: "Automatique (Le cercle)", "(Le camp)", "(La baignade)"
  test('Automatique names the scene the fields would give', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    const form = dialog(page)
    await expect(sceneSelect(page)).toHaveValue('')
    await expect(sceneSelect(page).locator('option')).toHaveCount(8)
    await expect.poll(() => autoLabel(page)).toBe('Automatique (La récré)')
    await form.getByLabel('Style de musique').fill('Techno')
    await expect.poll(() => autoLabel(page)).toBe('Automatique (Le cercle)')
    await form.getByLabel('Camping').click()
    await expect.poll(() => autoLabel(page)).toBe('Automatique (Le camp)')
    await form.getByLabel('Nom', { exact: true }).fill('Fête du lac')
    await expect.poll(() => autoLabel(page)).toBe('Automatique (La baignade)')
    await form.getByLabel('Date de début', { exact: true }).fill('2027-07-01')
    await form.getByLabel('Date de fin', { exact: true }).fill('2027-07-04')
    await form.getByLabel('Nom', { exact: true }).fill('Grand rendez-vous')
    await expect.poll(() => autoLabel(page)).toBe('Automatique (Le festival vivant)')
    await expect(sceneSelect(page)).toHaveValue('')
  })

  // Given an old festival with no scene
  // When its card and form open, a scene is chosen, saved, and the page reloaded
  // Then the form read Automatique, the card says "Scène : La baignade", the stage follows, and the choice survives
  test('a chosen scene shows on the card and after reload; an old festival reads Automatique', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    const id = festivals.download.id
    expect((await storedData(page)).festivals.find((f) => f.id === id)).not.toHaveProperty('scene')
    await openCard(page, id)
    await expect(dialog(page).getByText('Scène : Le cercle')).toBeVisible()
    await dialog(page).getByRole('button', { name: 'Modifier' }).click()
    await expect(sceneSelect(page)).toHaveValue('')
    await sceneSelect(page).selectOption({ label: 'La baignade' })
    await save(page, 'Download Festival')
    await expect(dialog(page).getByText('Scène : La baignade')).toBeVisible()
    await expect(dialog(page).getByTestId('card-stage')).toHaveAttribute('data-scene', 'swim')
    expect((await storedData(page)).festivals.find((f) => f.id === id)?.scene).toBe('swim')

    await page.reload()
    await openForm(page, id)
    await expect(sceneSelect(page)).toHaveValue('swim')
    await sceneSelect(page).selectOption('')
    await save(page, 'Download Festival')
    await expect(dialog(page).getByText('Scène : Le cercle')).toBeVisible()
    expect((await storedData(page)).festivals.find((f) => f.id === id)).not.toHaveProperty('scene')
  })

  // Given a joined device
  // When a festival's scene is chosen then reset to Automatique
  // Then the pushed `data` holds `scene`, then no `scene` key
  test('the choice is pushed with the festival, Automatique is not', async ({ page }) => {
    const shared = withUuids(seedData)
    const id = shared.festivals.find((f) => f.name === 'Download Festival')!.id
    const fake = new FakeSupabase({ now: () => SEED_NOW.getTime() + 3_600_000 })
    fake.changeCode(GROUP_CODE)
    fillFake(fake, shared)
    await openJoined(page, fake, { data: shared, me: shared.people[0].id })
    await expect(bars(page, id).first()).toBeVisible()

    await openForm(page, id)
    await sceneSelect(page).selectOption({ label: 'Le spin jam' })
    await save(page, 'Download Festival')
    await page.clock.runFor(2_000)
    await expect.poll(() => rpcCalls(fake, 'fft_push').length).toBe(1)
    expect(fakeRows(fake).festivals.find((f) => f.id === id)?.data).toMatchObject({ scene: 'spin-jam' })

    await dialog(page).getByRole('button', { name: 'Modifier' }).click()
    await sceneSelect(page).selectOption('')
    await save(page, 'Download Festival')
    await page.clock.runFor(2_000)
    await expect.poll(() => rpcCalls(fake, 'fft_push').length).toBe(2)
    expect(fakeRows(fake).festivals.find((f) => f.id === id)?.data).not.toHaveProperty('scene')
  })
})
