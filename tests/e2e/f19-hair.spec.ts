// 019 (specs/019-hair-colour/design.md): a hair colour stepped to in « Mon personnage » reaches the
// calendar stage (`data-outfits` gains `|<hex>`), survives a reload, and the « Cheveux » row keeps the
// phone picker whole: « Enregistrer » in view, the preview at least 12 rem (192 px) high.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { SCENE_HAIR_CHOICES } from '../../src/domain/golden-hour'
import { HAIR_NAMES } from '../../src/domain/outfit'
import { festivals, hellfestOnlyData, people, seed } from './fixtures'
import { calendarReady, sceneStages, scenesReady, storedData } from './helpers'

// `outfit-picker` / `outfit-row` are written under src/features/people/ and listed in 007 contracts/ui.md:
// they link this spec to the picker for `npm run quick`.
const picker = (page: Page) => page.getByTestId('outfit-picker')
const hairRow = (page: Page) => picker(page).locator('[data-testid="outfit-row"][data-place="hair"]')
const theo = () => people.theo.id
const ROSE = SCENE_HAIR_CHOICES[HAIR_NAMES.indexOf('Rose')]

/** Théo's look key on the Hellfest cast stage, or null before it is drawn. */
async function theoLook(page: Page) {
  const stage = (await sceneStages(page)).find((s) => s.festivalId === festivals.hellfest.id && s.cast)
  return stage?.outfits?.split(' ').find((entry) => entry.startsWith(`${theo()}=`)) ?? null
}

/** Steps « Cheveux : suivant » until the row shows `hex` (at most once round the eleven). */
async function stepHairTo(page: Page, hex: string) {
  for (let i = 0; i < SCENE_HAIR_CHOICES.length && (await hairRow(page).getAttribute('data-value')) !== hex; i++) {
    await picker(page).getByRole('button', { name: 'Cheveux : suivant' }).click()
  }
  await expect(hairRow(page)).toHaveAttribute('data-value', hex)
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('no box')
  return box
}

test.describe('019 hair colour', () => {
  // Given Théo on Hellfest, drawn, with no chosen hair
  // When « Mon personnage » opens, « Cheveux : suivant » is stepped to Rose and saved
  // Then Théo's look key on the stage ends in Rose's hex, and a reload keeps it
  test('a stepped hair colour reaches the stage and survives a reload', async ({ page }) => {
    await seed(page, { webgl: true, data: hellfestOnlyData })
    await page.goto('/')
    await calendarReady(page)
    await scenesReady(page)
    await expect.poll(() => theoLook(page)).not.toBeNull()
    expect(await theoLook(page)).not.toContain(ROSE)

    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    await expect(picker(page)).toBeVisible()
    await stepHairTo(page, ROSE)
    await expect(hairRow(page).getByTestId('outfit-choice')).toHaveText('Rose')
    await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker(page)).toHaveCount(0)

    expect((await storedData(page)).people.find((p) => p.id === theo())?.outfit?.hair).toBe(ROSE)
    await expect.poll(() => theoLook(page)).toMatch(new RegExp(`\\|${ROSE}$`))

    await page.reload()
    await scenesReady(page)
    await expect.poll(() => theoLook(page)).toMatch(new RegExp(`\\|${ROSE}$`))
  })

  // Given the full-screen picker on a phone (375 × 812) with the « Cheveux » row
  // When its boxes are measured, before and after the hair is stepped
  // Then « Enregistrer » sits inside the viewport without scrolling and the preview stays at least 192 px high
  test('phone: the « Cheveux » row leaves « Enregistrer » in view and the preview at 12 rem', { tag: '@phone' }, async ({ page }) => {
    test.skip(test.info().project.name !== 'phone', 'full-screen layout below 640 px only')
    await seed(page, { webgl: true })
    await page.goto('/')
    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    await expect(picker(page).getByTestId('outfit-preview')).toHaveAttribute('data-scenes-ready', 'true')
    await expect(hairRow(page)).toBeVisible()
    const viewport = page.viewportSize()!
    for (const step of ['open', 'stepped']) {
      const save = await boxOf(picker(page).getByRole('button', { name: 'Enregistrer' }))
      const preview = await boxOf(picker(page).getByTestId('outfit-preview'))
      test.info().annotations.push({ type: step, description: `save bottom ${save.y + save.height} / ${viewport.height}, preview ${preview.height}` })
      expect(save.y, step).toBeGreaterThanOrEqual(0)
      expect(save.y + save.height, step).toBeLessThanOrEqual(viewport.height)
      expect(preview.height, step).toBeGreaterThanOrEqual(192)
      expect(await page.evaluate(() => document.scrollingElement!.scrollTop), step).toBe(0)
      await picker(page).getByRole('button', { name: 'Cheveux : suivant' }).click()
    }
  })
})
