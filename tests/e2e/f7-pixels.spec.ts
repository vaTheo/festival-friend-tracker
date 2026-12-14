import { expect, test, type Page } from '@playwright/test'
import { PERSON_COLORS } from '../../src/domain/palette'
import { SCENE_KEYS, type SceneKey } from '../../src/domain/scene-pick'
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
  // Ready first: under software GL the engine's first load can hold the page longer than a poll's budget.
  await scenesReady(page)
  await expect.poll(async () => (await sceneStages(page)).filter((s) => s.festivalId === FESTIVAL && s.cast).length).toBe(1)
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

  // Given a scene with a cast wearing the first 9 items, or the other 9 (the star beanie among them), at 2x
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

  // 009 SC-003 (pixel half, research R17): the shirt colour is the person colour, so a legacy 007 shirt
  // that differs from the colour (`{ color: Y, shirt: X }`) is read as `{ color: X, shirt: 'own' }`.
  // Given a scene with three people in plain shirts and no item, the first one in colour X
  // When the same scene is drawn from the legacy document B, then with the colour Z (positive control)
  // Then A and B give identical pixels and the same dot X; Z moves the shirt pixels
  const crew: Person[] = PERSON_COLORS.slice(0, 3).map((color, i) => ({ id: `p-px-${i}`, name: `Ami ${i + 1}`, color, updatedAt: stamp }))
  const [X, Z] = [PERSON_COLORS[7], PERSON_COLORS[9]]
  const firstWears = (scene: SceneKey, color: string, shirt: string): AppData =>
    withOutfits(castData(scene, crew), (p, i) => (i === 0 ? { ...p, color, outfit: { shirt, item: 'none' } } : { ...p, outfit: { shirt: 'own', item: 'none' } }))
  const firstDot = (page: Page) => bars(page, FESTIVAL).first().locator('[data-testid="attendee-dot"]').first()
  const rgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16)
    return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`
  }

  for (const scene of SCENE_KEYS) {
    test(`${scene}: { X, own } and the legacy { Y, X } draw the same shirt and dot`, async ({ page }) => {
      const own = await open(page, firstWears(scene, X, 'own'))
      await expect(firstDot(page)).toHaveCSS('background-color', rgb(X))
      const legacy = await reopenWith(page, firstWears(scene, crew[0].color, X))
      await expect(firstDot(page)).toHaveCSS('background-color', rgb(X))
      expect((await changedPixels(page, own.png, legacy.png, Infinity)).count).toBe(0)

      const other = await reopenWith(page, firstWears(scene, Z, 'own'))
      await expect(firstDot(page)).toHaveCSS('background-color', rgb(Z))
      expect((await changedPixels(page, own.png, other.png, Infinity)).count).toBeGreaterThanOrEqual(MIN_PIXELS)
    })
  }
})
