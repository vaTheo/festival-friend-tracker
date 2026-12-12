import { expect, test, type Page } from '@playwright/test'
import { PERSON_COLORS } from '../../src/domain/palette'
import { SCENE_KEYS } from '../../src/domain/scene-pick'
import type { AppData, Outfit, Person } from '../../src/domain/types'
import { CAST_KEYS, castData, castFestival, castPeople, UNDER_WAY, type CastName } from '../support/outfit-casts'
import { changedPixels, type Box, type Png } from '../support/pixels'
import { seed, stamp } from './fixtures'
import { bars, sceneStages, scenesReady } from './helpers'

// 007 T163 @scenes (opt-in, like f6-pixels: `npm run scenes`, never in `npm run e2e`). Reads the drawn
// pixels at deviceScaleFactor 2 (FR-034). Reduced motion gives the still picture, so two captures of the
// same data are identical. Items and shirts are proved by DIFFERENCE (toon steps and the light change any
// colour): dress or undress, and the pixels that move are the item or the shirt.

test.use({ deviceScaleFactor: 2, reducedMotion: 'reduce' })

// A shirt or an item seen from the side is only a few device pixels wide: enough to prove it is drawn.
const MIN_PIXELS = 12
// msaa blends edges over 1 device pixel: a character leaning on the band edge may bleed this far (FR-034).
const MSAA_PX = 2
const FESTIVAL = castFestival('camp').id

interface Capture {
  png: Png
  box: Box
  barsBottom: number
}

/** Waits for the cast stage of the open page and captures it with the bars hidden (they would cover the band under test). */
async function captureStage(page: Page): Promise<Capture> {
  await expect.poll(async () => (await sceneStages(page)).filter((s) => s.festivalId === FESTIVAL && s.cast).length).toBe(1)
  await scenesReady(page)
  const stage = (await sceneStages(page)).find((s) => s.festivalId === FESTIVAL && s.cast)!
  const barsBottom = Math.max(...(await bars(page, FESTIVAL).evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().bottom))))
  await page.addStyleTag({ content: '[data-testid="festival-bar"] { visibility: hidden !important }' })
  return { png: await page.screenshot({ clip: stage.box }), box: stage.box, barsBottom }
}

async function open(page: Page, data: AppData): Promise<Capture> {
  await seed(page, { webgl: true, data, now: UNDER_WAY })
  await page.goto('/')
  return captureStage(page)
}

/** Rewrites the stored document and reloads: the app reads `fft:data` again. */
async function reopenWith(page: Page, doc: AppData): Promise<Capture> {
  await page.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(doc))
  await page.reload()
  return captureStage(page)
}

const withOutfits = (data: AppData, edit: (p: Person, i: number) => Person): AppData => ({ ...data, people: data.people.map(edit) })

test.describe('@scenes outfit pixels', () => {
  test.beforeEach(({}, testInfo) => {
    // Desktop only: the phone stage is the same drawing at 375 px and the suite is slow on software GL.
    test.skip(testInfo.project.name !== 'desktop', 'desktop only')
  })

  // Given a scene with a cast wearing the 9 head and face items, or the 8 others, at 2x
  // When it is captured again with every item taken off (shirts unchanged)
  // Then the items changed pixels on the stage and none in the bar band (minus the msaa edge)
  // One test per scene and cast: each costs two software-GL loads.
  for (const scene of SCENE_KEYS) {
    for (const cast of Object.keys(CAST_KEYS) as CastName[]) {
      test(`${scene}, cast ${cast}: no item in the bar band`, async ({ page }) => {
        const dressed = castData(scene, castPeople(cast))
        const full = await open(page, dressed)
        const bare = await reopenWith(page, withOutfits(dressed, (p) => ({ ...p, outfit: { ...(p.outfit as Outfit), item: 'none' } })))

        const band = Math.max(0, Math.round((full.barsBottom - full.box.y) * 2) - MSAA_PX)
        const stage = await changedPixels(page, full.png, bare.png, Infinity)
        // A fractional stage box rounds the clip to whole CSS pixels: the capture is still 2x, not 1x (FR-034).
        expect(Math.abs(stage.size.width - full.box.width * 2)).toBeLessThanOrEqual(4)
        expect(stage.count).toBeGreaterThan(MIN_PIXELS)
        expect((await changedPixels(page, full.png, bare.png, band)).count).toBe(0)
      })
    }
  }

  // Given the camp with three people in plain shirts ("Ma couleur") and no item
  // When one person's shirt choice changes, or their colour changes
  // Then the shirt pixels follow the choice: a fixed colour or topless moves pixels, "Ma couleur" follows
  // the person's colour, a fixed colour does not
  const crew: Person[] = PERSON_COLORS.slice(0, 3).map((color, i) => ({ id: `p-px-${i}`, name: `Ami ${i + 1}`, color, updatedAt: stamp }))
  const plain = castData('camp', crew)
  const OTHER_COLOR = PERSON_COLORS[9]
  const shirtOf = (shirt: string, color?: string): AppData =>
    withOutfits(plain, (p, i) => (i === 0 ? { ...p, color: color ?? p.color, outfit: { shirt, item: 'none' } } : p))

  const cases: [string, AppData, 'moves' | 'holds'][] = [
    ['a fixed colour replaces "Ma couleur"', shirtOf(PERSON_COLORS[7]), 'moves'],
    ['topless replaces the shirt', shirtOf('bare'), 'moves'],
    ['"Ma couleur" follows a new person colour', shirtOf('own', OTHER_COLOR), 'moves'],
  ]
  for (const [name, changed, result] of cases) {
    test(`shirt: ${name}`, async ({ page }) => {
      const before = await open(page, plain)
      const after = await reopenWith(page, changed)
      expect((await changedPixels(page, before.png, after.png, Infinity)).count).toBeGreaterThanOrEqual(result === 'moves' ? MIN_PIXELS : 0)
    })
  }

  test('shirt: a fixed colour does not follow a new person colour', async ({ page }) => {
    const before = await open(page, shirtOf(PERSON_COLORS[7]))
    const after = await reopenWith(page, shirtOf(PERSON_COLORS[7], OTHER_COLOR))
    expect((await changedPixels(page, before.png, after.png, Infinity)).count).toBe(0)
  })
})
