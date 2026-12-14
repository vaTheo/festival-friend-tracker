import { expect, test, type Page } from '@playwright/test'
import { ITEM_KEYS } from '../../src/domain/outfit'
import type { AppData, Person } from '../../src/domain/types'
import { castData, castFestival, UNDER_WAY } from '../support/outfit-casts'
import { changedPixelsOf, type Png, type Tint } from '../support/pixels'
import { people, seed } from './fixtures'
import { bars, sceneStages, scenesReady } from './helpers'

// 011 SC-001 @scenes (opt-in with f7-pixels: `npm run scenes`). The unicorn backpack must read from the
// front: its white head and yellow horn show beside the character's head, not only the violet straps.
// Proved by DIFFERENCE at 2x under reduced motion (the still picture, so two captures of the same data
// are identical): with the pack on, then off, count the changed pixels that are unicorn white or horn yellow.

test.use({ deviceScaleFactor: 2, reducedMotion: 'reduce' })

// Lit white and horn yellow after the toon steps and the warm light; the violet straps and the pink
// pocket stay out (their green channel is far under 160).
const UNICORN: readonly Tint[] = [
  { min: [205, 205, 185], max: [255, 255, 255] },
  { min: [205, 160, 0], max: [255, 240, 150] },
]
// Measured before 011 (white bag edge peeking past the body, straps' highlights): picker 8, card 49,
// row 24; with the head on the bag: 681, 180, 82. The bars sit between the two.
const MIN_PREVIEW = 200
const MIN_CARD = 100
const MIN_ROW = 50

const SCENE = 'dance-circle'
const FESTIVAL = castFestival(SCENE).id
const lea = (item: string): Person => ({ ...people.lea, outfit: { shirt: 'own', item } })

async function stageShot(page: Page): Promise<Png> {
  await scenesReady(page)
  await expect.poll(async () => (await sceneStages(page)).filter((s) => s.festivalId === FESTIVAL && s.cast).length).toBe(1)
  const stage = (await sceneStages(page)).find((s) => s.festivalId === FESTIVAL && s.cast)!
  await page.addStyleTag({ content: '[data-testid="festival-bar"] { visibility: hidden !important }' })
  return page.screenshot({ clip: stage.box })
}

async function cardShot(page: Page): Promise<Png> {
  await bars(page, FESTIVAL).first().click()
  const stage = page.getByRole('dialog').getByTestId('card-stage')
  await expect(stage).toHaveAttribute('data-scenes-ready', 'true')
  return stage.screenshot()
}

const dataWith = (item: string): AppData => castData(SCENE, [lea(item)])

test.describe('@scenes 011 unicorn backpack from the front', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop only: software GL is slow')
  })

  // Given Léa's picker with WebGL, on "Rien" then on "Sac licorne" (reduced motion: no back turn, the still three-quarter view)
  // When the preview is captured each time at 2x
  // Then the pack adds unicorn white and horn yellow pixels: the head shows from the front, not only the straps
  test('picker preview: the unicorn head shows', async ({ page }) => {
    await seed(page, { webgl: true })
    await page.goto('/')
    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    const line = page.getByRole('dialog', { name: 'Personnes' }).getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) })
    await line.getByRole('button', { name: 'Personnage' }).click()
    const preview = page.getByTestId('outfit-picker').getByTestId('outfit-preview')
    await expect(preview).toHaveAttribute('data-preview', 'webgl')
    await expect(preview).toHaveAttribute('data-scenes-ready', 'true')
    const bare = await preview.screenshot()
    for (let i = 0; i <= ITEM_KEYS.indexOf('unicorn-backpack'); i++) await page.getByRole('button', { name: 'Accessoire : suivant' }).click()
    await expect(preview).toHaveAttribute('data-outfit', /\|unicorn-backpack$/)
    await expect(preview).toHaveAttribute('data-scenes-ready', 'true')
    const dressed = await preview.screenshot()
    expect(await changedPixelsOf(page, dressed, bare, UNICORN)).toBeGreaterThan(MIN_PREVIEW)
  })

  // Given Léa alone at a festival under way, wearing the pack, then nothing
  // When its card stage is captured each time at 2x
  // Then the pack adds unicorn white and horn yellow pixels on the card scene
  test('festival card scene: the unicorn head shows', async ({ page }) => {
    await seed(page, { webgl: true, data: dataWith('unicorn-backpack'), me: people.lea.id, now: UNDER_WAY })
    await page.goto('/')
    const dressed = await cardShot(page)
    await page.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(dataWith('none')))
    await page.reload()
    const bare = await cardShot(page)
    expect(await changedPixelsOf(page, dressed, bare, UNICORN)).toBeGreaterThan(MIN_CARD)
  })

  // Given the same festival in the calendar, the smallest drawing (robustness: a row is a few dozen pixels high)
  // When its stage is captured with the pack, then without
  // Then the unicorn still adds a few white or yellow device pixels
  test('calendar row: the unicorn head still shows', async ({ page }) => {
    await seed(page, { webgl: true, data: dataWith('unicorn-backpack'), me: people.lea.id, now: UNDER_WAY })
    await page.goto('/')
    const dressed = await stageShot(page)
    await page.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(dataWith('none')))
    await page.reload()
    const bare = await stageShot(page)
    expect(await changedPixelsOf(page, dressed, bare, UNICORN)).toBeGreaterThan(MIN_ROW)
  })
})
