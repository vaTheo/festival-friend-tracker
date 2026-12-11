import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { PERSON_COLORS } from '../../src/domain/palette'
import type { AppData, Person } from '../../src/domain/types'
import { festival, seed, stamp } from './fixtures'
import { bars, sceneStages, scenesReady } from './helpers'

// 006 T131 @scenes (opt-in, like @perf: `npm run scenes`, never in `npm run e2e`). The only suite that reads
// the drawn pixels: the camp at 8 people, at deviceScaleFactor 2 (FR-034). Reduced motion gives the still
// picture, so two captures of the same data are identical. Toon steps and the sunset light change a shirt's
// colour, so a shirt is proved by DIFFERENCE, not by colour matching (the water and decor share the palette):
// recolour one person and the pixels that move are that person's shirt.

test.use({ deviceScaleFactor: 2, reducedMotion: 'reduce' })

const CLOSE_UPS = '/tmp/ratatouille/bootstrap-fft-t/006'
// A channel step below this is rounding of the same picture, not a character.
const CHANGED = 12
// A shirt seen from the side or crossed by a rim is only a few device pixels wide: enough to prove it is drawn.
const MIN_SHIRT_PIXELS = 12
// A colour no one in the crew wears.
const OTHER_COLOR = PERSON_COLORS[8]
// msaa blends edges over 1 device pixel: a character leaning on the band edge may bleed this far (FR-034).
const MSAA_PX = 2
const COUNT = 8

const crew: Person[] = PERSON_COLORS.slice(0, COUNT).map((color, i) => ({ id: `p-px-${i}`, name: `Ami ${i + 1}`, color, updatedAt: stamp }))
// The festival is under way on `NOW`: the main act, not the before/after ambiances.
const NOW = new Date(2027, 5, 8, 12, 0, 0)
const camp = festival({ id: 'f-camp', name: 'Camp pixels', startDate: '2027-06-07', endDate: '2027-06-10', camping: true, scene: 'camp' })
const data: AppData = {
  version: 3,
  people: crew,
  festivals: [camp],
  attendance: crew.map((p) => ({ festivalId: camp.id, personId: p.id, updatedAt: stamp })),
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Device pixels (a channel moved by more than `CHANGED`) that differ between two captures, optionally only in the first `rows` rows. */
function changedPixels(page: Page, one: Buffer, other: Buffer, rows: number): Promise<{ count: number; size: { width: number; height: number } }> {
  return page.evaluate(
    async ({ one, other, rows, changed }) => {
      const read = async (b64: string) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
        ctx.drawImage(bitmap, 0, 0)
        return { width: bitmap.width, height: bitmap.height, data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data }
      }
      const [a, b] = [await read(one), await read(other)]
      let count = 0
      const end = Math.min(a.data.length, Math.min(rows, a.height) * a.width * 4)
      for (let i = 0; i < end; i += 4) {
        if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > changed) count++
      }
      return { count, size: { width: a.width, height: a.height } }
    },
    { one: one.toString('base64'), other: other.toString('base64'), rows, changed: CHANGED },
  )
}

interface Capture {
  png: Buffer
  box: Box
  barsBottom: number
}

/** Waits for the camp stage of the open page and captures it with the bars hidden (they would cover the band under test). */
async function captureCamp(page: Page): Promise<Capture> {
  await expect.poll(async () => (await sceneStages(page)).filter((s) => s.festivalId === camp.id && s.cast).length).toBe(1)
  await scenesReady(page)
  const stage = (await sceneStages(page)).find((s) => s.festivalId === camp.id && s.cast)!
  const barsBottom = Math.max(...(await bars(page, camp.id).evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().bottom))))
  await page.addStyleTag({ content: '[data-testid="festival-bar"] { visibility: hidden !important }' })
  return { png: await page.screenshot({ clip: stage.box }), box: stage.box, barsBottom }
}

/** Rewrites the stored document and reloads: the app reads `fft:data` again. */
async function reopenWith(page: Page, doc: AppData): Promise<Capture> {
  await page.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(doc))
  await page.reload()
  return captureCamp(page)
}

const recolour = (index: number): AppData => ({
  ...data,
  people: data.people.map((p, i) => (i === index ? { ...p, color: OTHER_COLOR } : p)),
})

test.describe('@scenes pixels', () => {
  test.beforeEach(({}, testInfo) => {
    // Desktop only: the phone stage is the same drawing at 375 px and the suite is slow on software GL.
    test.skip(testInfo.project.name !== 'desktop', 'desktop only')
  })

  // Given the camp at 8 people, drawn at 2x, and the same stage with nobody coming
  // When both are captured with the bars hidden
  // Then the cast changed pixels on the stage and none in the bar band (minus the msaa edge)
  test('camp, 8 people: nothing of the cast in the bar band', async ({ page }) => {
    await seed(page, { webgl: true, data, now: NOW })
    await page.goto('/')
    const full = await captureCamp(page)
    mkdirSync(CLOSE_UPS, { recursive: true })
    writeFileSync(`${CLOSE_UPS}/camp-8-closeup.png`, full.png)
    const empty = await reopenWith(page, { ...data, attendance: [] })

    const band = Math.max(0, Math.round((full.barsBottom - full.box.y) * 2) - MSAA_PX)
    const wholeStage = await changedPixels(page, full.png, empty.png, Infinity)
    // A fractional stage box rounds the clip to whole CSS pixels: the capture is still 2x, not 1x (FR-034).
    expect(Math.abs(wholeStage.size.width - full.box.width * 2)).toBeLessThanOrEqual(4)
    expect(wholeStage.count).toBeGreaterThan(MIN_SHIRT_PIXELS * COUNT)
    expect((await changedPixels(page, full.png, empty.png, band)).count).toBe(0)
  })

  // Given the camp at 8 people
  // When one person's colour changes
  // Then the change moves at least a few shirt pixels: that shirt is drawn, in the person's own colour
  // One test per person: each costs two software-GL loads, so a single test would near the default timeout.
  for (const [i, person] of crew.entries()) {
    test(`camp, 8 people: a shirt pixel for ${person.name} (${person.color})`, async ({ page }) => {
      await seed(page, { webgl: true, data, now: NOW })
      await page.goto('/')
      const full = await captureCamp(page)
      const changed = await reopenWith(page, recolour(i))
      expect((await changedPixels(page, full.png, changed.png, Infinity)).count).toBeGreaterThanOrEqual(MIN_SHIRT_PIXELS)
    })
  }
})
