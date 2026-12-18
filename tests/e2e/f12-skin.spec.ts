import { expect, test } from '@playwright/test'
import { SCENE_SKIN } from '../../src/domain/golden-hour'
import { festivals, hellfestOnlyData, seed } from './fixtures'
import { bars, boxOf, picker, scenesReady, storedData, theo, theoLook } from './helpers'

// 012 (specs/012-skin-tone/design.md, 007 contracts/ui.md "Peau"): a skin picked in « Mon personnage »
// reaches the calendar stage (`data-outfits` gains `|<hex>`), survives a reload, and the « Peau » row
// keeps the phone picker whole: « Enregistrer » in view, the preview at least 12 rem (192 px) high.

const CHOSEN = SCENE_SKIN[6]

test.describe('012 skin tone', () => {
  // Given Théo on Hellfest, drawn, with no chosen skin
  // When « Mon personnage » opens, « Teinte 7 sur 8 » is picked and saved
  // Then Théo's look key on the stage ends in that tone, and a reload keeps it
  test('a picked skin reaches the stage and survives a reload', async ({ page }) => {
    await seed(page, { webgl: true, data: hellfestOnlyData })
    await page.goto('/')
    await expect(bars(page, festivals.hellfest.id).first()).toBeAttached()
    await scenesReady(page)
    await expect.poll(() => theoLook(page)).not.toBeNull()
    expect(await theoLook(page)).not.toContain(CHOSEN)

    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    await expect(picker(page)).toBeVisible()
    const swatch = picker(page).getByRole('radio', { name: 'Teinte 7 sur 8', exact: true })
    await expect(swatch).toHaveAttribute('data-value', CHOSEN)
    await swatch.click()
    await expect(swatch).toHaveAttribute('aria-checked', 'true')
    await picker(page).getByRole('button', { name: 'Enregistrer' }).click()
    await expect(picker(page)).toHaveCount(0)

    expect((await storedData(page)).people.find((p) => p.id === theo())?.outfit?.skin).toBe(CHOSEN)
    await expect.poll(() => theoLook(page)).toMatch(new RegExp(`\\|${CHOSEN}$`))

    await page.reload()
    await scenesReady(page)
    await expect.poll(() => theoLook(page)).toMatch(new RegExp(`\\|${CHOSEN}$`))
  })

  // Given the full-screen picker on a phone (375 × 812) with the « Peau » row on top
  // When its boxes are measured, before and after a tone is picked
  // Then « Enregistrer » sits inside the viewport without scrolling and the preview stays at least 192 px high
  test('phone: the « Peau » row leaves « Enregistrer » in view and the preview at 12 rem', { tag: '@phone' }, async ({ page }) => {
    test.skip(test.info().project.name !== 'phone', 'full-screen layout below 640 px only')
    await seed(page, { webgl: true })
    await page.goto('/')
    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    await page.getByRole('button', { name: 'Mon personnage' }).click()
    await expect(picker(page).getByTestId('outfit-preview')).toHaveAttribute('data-scenes-ready', 'true')
    const viewport = page.viewportSize()!
    for (const step of ['open', 'picked']) {
      const save = await boxOf(picker(page).getByRole('button', { name: 'Enregistrer' }))
      const preview = await boxOf(picker(page).getByTestId('outfit-preview'))
      test.info().annotations.push({ type: step, description: `save bottom ${save.y + save.height} / ${viewport.height}, preview ${preview.height}` })
      expect(save.y, step).toBeGreaterThanOrEqual(0)
      expect(save.y + save.height, step).toBeLessThanOrEqual(viewport.height)
      expect(preview.height, step).toBeGreaterThanOrEqual(192)
      expect(await page.evaluate(() => document.scrollingElement!.scrollTop), step).toBe(0)
      await picker(page).getByRole('radio', { name: 'Teinte 8 sur 8', exact: true }).click()
    }
  })
})
