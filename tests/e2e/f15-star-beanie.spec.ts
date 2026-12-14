import { expect, test, type Page } from '@playwright/test'
import { ITEM_KEYS } from '../../src/domain/outfit'
import type { AppData, Person } from '../../src/domain/types'
import { castData, castFestival, UNDER_WAY } from '../support/outfit-casts'
import { changedPixelsOf, type Png, type Tint } from '../support/pixels'
import { people, seed } from './fixtures'
import { bars } from './helpers'

// 015 SC-002 @scenes (opt-in with f7-pixels: `npm run scenes`). The star beanie must read from the front:
// its white brim turning yellow and its three yellow points show on the head. Proved by DIFFERENCE at 2x
// under reduced motion (the still picture): with the beanie on, then off, count the changed pixels that
// are beanie white or star yellow (after the toon steps and the warm light).

test.use({ deviceScaleFactor: 2, reducedMotion: 'reduce' })

const BEANIE: readonly Tint[] = [
  { min: [205, 205, 185], max: [255, 255, 255] },
  { min: [205, 160, 0], max: [255, 240, 150] },
]
// Measured before 015 (the Task 1 placeholder, a cyan bandana): picker 0, card 0.
// With the beanie: picker about 7600, card about 1760; the bars sit well under both.
const MIN_PREVIEW = 200
const MIN_CARD = 100

const SCENE = 'dance-circle'
const FESTIVAL = castFestival(SCENE).id
const lea = (item: string): Person => ({ ...people.lea, outfit: { shirt: 'own', item } })
const dataWith = (item: string): AppData => castData(SCENE, [lea(item)])

async function cardShot(page: Page): Promise<Png> {
  await bars(page, FESTIVAL).first().click()
  const stage = page.getByRole('dialog').getByTestId('card-stage')
  await expect(stage).toHaveAttribute('data-scenes-ready', 'true')
  return stage.screenshot()
}

test.describe('@scenes 015 star beanie from the front', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop only: software GL is slow')
  })

  // Given Léa's picker with WebGL, on "Rien" then on "Bonnet étoile" (the last item)
  // When the preview is captured each time at 2x
  // Then the beanie adds white and yellow pixels on the head
  test('picker preview: the star beanie shows', async ({ page }) => {
    await seed(page, { webgl: true })
    await page.goto('/')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    const line = page.getByRole('dialog', { name: 'Personnes' }).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await line.getByRole('button', { name: 'Personnage' }).click()
    const preview = page.getByTestId('outfit-picker').getByTestId('outfit-preview')
    await expect(preview).toHaveAttribute('data-preview', 'webgl')
    await expect(preview).toHaveAttribute('data-scenes-ready', 'true')
    const bare = await preview.screenshot()
    // From "Rien", "précédent" wraps round to the last item.
    await page.getByRole('button', { name: 'Accessoire : précédent' }).click()
    await expect(preview).toHaveAttribute('data-outfit', /\|star-beanie$/)
    await expect(preview).toHaveAttribute('data-scenes-ready', 'true')
    const dressed = await preview.screenshot()
    expect(ITEM_KEYS.at(-1)).toBe('star-beanie')
    expect(await changedPixelsOf(page, dressed, bare, BEANIE)).toBeGreaterThan(MIN_PREVIEW)
  })

  // Given Léa alone at a festival under way, wearing the beanie, then nothing
  // When its card stage is captured each time at 2x
  // Then the beanie adds white and yellow pixels on the festival scene
  test('festival card scene: the star beanie shows', async ({ page }) => {
    await seed(page, { webgl: true, data: dataWith('star-beanie'), me: people.lea.id, now: UNDER_WAY })
    await page.goto('/')
    const dressed = await cardShot(page)
    await page.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(dataWith('none')))
    await page.reload()
    const bare = await cardShot(page)
    expect(await changedPixelsOf(page, dressed, bare, BEANIE)).toBeGreaterThan(MIN_CARD)
  })
})
