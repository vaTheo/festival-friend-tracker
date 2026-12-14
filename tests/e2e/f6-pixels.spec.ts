import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { SCENE_SKIES } from '../../src/domain/golden-hour'
import { PERSON_COLORS } from '../../src/domain/palette'
import type { SceneKey } from '../../src/domain/scene-pick'
import type { AppData, Festival, Person } from '../../src/domain/types'
import { festival, seed, stamp } from './fixtures'
import { changedPixels, rgba, type Box, type Rgba } from '../support/pixels'
import { PROBE } from '../support/sky-probe'
import { bars, sceneStages, scenesReady } from './helpers'

// 006 T131 @scenes (opt-in, like @perf: `npm run scenes`, never in `npm run e2e`). The only suite that reads
// the drawn pixels: the camp at 8 people, at deviceScaleFactor 2 (FR-034). Reduced motion gives the still
// picture, so two captures of the same data are identical. Toon steps and the sunset light change a shirt's
// colour, so a shirt is proved by DIFFERENCE, not by colour matching (the water and decor share the palette):
// recolour one person and the pixels that move are that person's shirt.

test.use({ deviceScaleFactor: 2, reducedMotion: 'reduce' })

const CLOSE_UPS = '/tmp/ratatouille/bootstrap-fft-t/006'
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

interface Capture {
  png: Buffer
  box: Box
  barsBottom: number
}

/** Waits for the festival's cast stage (the camp by default) and captures it with the bars hidden (they would cover the band under test). */
async function captureStage(page: Page, festivalId = camp.id): Promise<Capture> {
  // Ready first: under software GL the engine's first load can hold the page longer than a poll's budget.
  await scenesReady(page)
  await expect.poll(async () => (await sceneStages(page)).filter((s) => s.festivalId === festivalId && s.cast).length).toBe(1)
  const stage = (await sceneStages(page)).find((s) => s.festivalId === festivalId && s.cast)!
  const barsBottom = Math.max(...(await bars(page, festivalId).evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().bottom))))
  await page.addStyleTag({ content: '[data-testid="festival-bar"] { visibility: hidden !important }' })
  return { png: await page.screenshot({ clip: stage.box }), box: stage.box, barsBottom }
}

/** Rewrites the stored document and reloads: the app reads `fft:data` again. */
async function reopenWith(page: Page, doc: AppData): Promise<Capture> {
  await page.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(doc))
  await page.reload()
  return captureStage(page)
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
    const full = await captureStage(page)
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
      const full = await captureStage(page)
      const changed = await reopenWith(page, recolour(i))
      expect((await changedPixels(page, full.png, changed.png, Infinity)).count).toBeGreaterThanOrEqual(MIN_SHIRT_PIXELS)
    })
  }
})

// 014 T2 @scenes: the night skies (stars, crescent moon), the plain sun and le cercle's sky unchanged, read
// in the drawn pixels of stages with nobody coming, or of the sky shader drawn alone (sky-probe.ts).
const cercle = festival({ id: 'f-cercle', name: 'Cercle pixels', startDate: '2027-06-07', endDate: '2027-06-10', scene: 'dance-circle' })
const skyOnly = (f: Festival): AppData => ({ ...data, festivals: [f], attendance: [] })
// Le cercle's sky band captured on origin/main 89a9fde, before 014 touched the shader (same method as below).
// It is a SwiftShader capture: if Chromium or SwiftShader changes, regenerate it from a throwaway worktree at 89a9fde (same method, band of the empty Cercle stage).
const CERCLE_FIXTURE = new URL('./__fixtures__/014-cercle-sky.png', import.meta.url)
// Stage heights left out around the moon when counting stars (its disc and glow).
const MOON_CLEAR = 0.3
// Everything in a staged day cell (the day number chips): the stage canvas lies under the cells.
const DAY_TOPS = '.scene-cell *'
// A star is at most 1.2 CSS px wide: 4 device pixels away from its core the sky is dark again.
const STAR_RING = 4

const luma = ([r, g, b]: number[]) => 0.299 * r + 0.587 * g + 0.114 * b
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** The sky band behind the bars (bars hidden): the stage rows above the bars' bottom, less the msaa edge. */
async function skyBand(page: Page, capture: Capture): Promise<Rgba> {
  const rows = Math.max(1, Math.floor(capture.barsBottom - capture.box.y) - 1)
  return rgba(page, await page.screenshot({ clip: { ...capture.box, height: rows } }))
}

function pixel(image: Rgba, x: number, y: number): number[] {
  const i = (y * image.width + x) * 4
  return [image.data[i], image.data[i + 1], image.data[i + 2]]
}

/** Bright points with dark sky all around them (rays, glow and the day badges are wider), away from x `clearOf`. */
function starPixels(band: Rgba, clearOf: number, clear: number): number {
  let stars = 0
  for (let y = STAR_RING; y < band.height - STAR_RING; y++) {
    for (let x = STAR_RING; x < band.width - STAR_RING; x++) {
      if (Math.abs(x - clearOf) <= clear || luma(pixel(band, x, y)) <= 200) continue
      const ring = [pixel(band, x - STAR_RING, y), pixel(band, x + STAR_RING, y), pixel(band, x, y - STAR_RING), pixel(band, x, y + STAR_RING)]
      if (ring.every((c) => luma(c) < 120)) stars++
    }
  }
  return stars
}

/** The scene's sky shader drawn alone in the page (see sky-probe.ts), at pixel ratio 1. */
async function probeSky(page: Page, scene: SceneKey, width: number, height: number): Promise<Rgba> {
  const probe = await page.evaluate(
    async ({ url, scene, width, height }) => ((await import(/* @vite-ignore */ url)) as typeof import('../support/sky-probe')).drawSky(scene, width, height),
    { url: '/tests/support/sky-probe.ts', scene, width, height },
  )
  return { width: probe.width, height: probe.height, data: Uint8Array.from(probe.data) }
}

test.describe('@scenes sky pixels', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop only')
  })

  // Given the camp with nobody coming, drawn at 2x
  // When the stage is captured with the bars hidden
  // Then the sky behind the bars (day numbers hidden too) is night blue (top/mid mix) with small bright
  // stars away from the moon
  test('camp night sky: dark, with stars', async ({ page }) => {
    const sky = SCENE_SKIES.camp
    await seed(page, { webgl: true, data: skyOnly(camp), now: NOW })
    await page.goto('/')
    const capture = await captureStage(page)
    mkdirSync(CLOSE_UPS, { recursive: true })
    writeFileSync(`${CLOSE_UPS}/014-camp-night.png`, capture.png)
    // The day number chips are bright pills with dark digits in the band: hidden, as the bars are.
    await expect(page.locator(DAY_TOPS).first()).toBeAttached()
    await page.addStyleTag({ content: `${DAY_TOPS} { visibility: hidden !important }` })
    const band = await skyBand(page, capture)

    const channels: number[][] = [[], [], []]
    for (let i = 0; i < band.data.length; i += 4) for (let k = 0; k < 3; k++) channels[k].push(band.data[i + k])
    const median = channels.map((list) => list.sort((a, b) => a - b)[list.length >> 1])
    const [top, mid] = [rgbOf(sky.top), rgbOf(sky.mid)]
    median.forEach((v, k) => expect(Math.abs(v - (top[k] + mid[k]) / 2)).toBeLessThanOrEqual(40))
    expect(luma(median)).toBeLessThan(80)
    expect(starPixels(band, sky.sunX * band.width, MOON_CLEAR * capture.box.height * 2)).toBeGreaterThanOrEqual(3)
  })

  // Given the sky shader of a night scene drawn alone (no decor can hide the moon), disc at a known place
  // When its pixels are read
  // Then the moon is a crescent in its colour (lit on the left and bottom, bitten up right), with no rays
  test('the moon is a crescent without rays, the plain sun a whole disc', async ({ page }) => {
    await seed(page, { webgl: true, data: skyOnly(camp), now: NOW })
    await page.goto('/')
    for (const scene of ['camp', 'spin-jam', 'swim', 'games'] as const) {
      const sky = SCENE_SKIES[scene]
      const image = await probeSky(page, scene, 400, 160)
      const [cx, cy, r] = [PROBE.sunX * image.width, (1 - PROBE.sunY) * image.height, PROBE.sunR * image.height]
      const at = (dx: number, dy: number) => pixel(image, Math.round(cx + dx * r), Math.round(cy - dy * r))
      const lit = (c: number[]) => c.every((v, k) => Math.abs(v - rgbOf(sky.sun)[k]) <= 3)
      expect(lit(at(-0.85, 0)), `${scene} left of the disc`).toBe(true)
      expect(lit(at(0, -0.9)), `${scene} bottom of the disc`).toBe(true)
      expect(lit(at(1.3, 0)), `${scene} outside the disc`).toBe(false)
      for (const [dx, dy] of [[0, 0], [0.3, 0.3]]) {
        if (sky.disc === 'moon') expect(luma(at(dx, dy)), `${scene} bite at ${dx},${dy}`).toBeLessThan(luma(rgbOf(sky.sun)) - 60)
        else expect(lit(at(dx, dy)), `${scene} whole disc at ${dx},${dy}`).toBe(true)
      }
      // Rays turn with the angle and break the left/right mirror; the gradient and the glow keep it.
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI - Math.PI / 2
        const [left, right] = [at(-1.1 * Math.cos(a), 1.1 * Math.sin(a)), at(1.1 * Math.cos(a), 1.1 * Math.sin(a))]
        expect(Math.abs(luma(left) - luma(right)), `${scene} mirror at ${i}`).toBeLessThanOrEqual(2)
      }
    }
  })

  // Given the camp's sky shader drawn alone at a phone width and a very wide stage, same height
  // When the small bright stars are counted
  // Then both have stars at a like density (cells in CSS pixels: no stretch or cluster with the aspect)
  // and the plain-sun swim sky has none
  test('stars keep their density from 375 to 1920 px wide', async ({ page }) => {
    await seed(page, { webgl: true, data: skyOnly(camp), now: NOW })
    await page.goto('/')
    const density = async (scene: 'camp' | 'swim', width: number) => {
      const image = await probeSky(page, scene, width, 120)
      return starPixels(image, PROBE.sunX * width, 2 * PROBE.sunR * image.height) / (width - 4 * PROBE.sunR * image.height)
    }
    const [phone, wide] = [await density('camp', 375), await density('camp', 1920)]
    expect(phone).toBeGreaterThan(0)
    expect(wide).toBeGreaterThan(0)
    expect(phone / wide).toBeGreaterThan(0.5)
    expect(phone / wide).toBeLessThan(2)
    expect(await density('swim', 1920)).toBe(0)
  })

  // Given the camp with nobody coming, reduced motion (the still picture at STILL_TIME)
  // When it is captured twice, with a reload in between
  // Then the sky band is byte-equal: stars and moon do not move in a still picture
  test('still sky is identical across captures', async ({ page }) => {
    await seed(page, { webgl: true, data: skyOnly(camp), now: NOW })
    await page.goto('/')
    const one = await skyBand(page, await captureStage(page))
    await page.reload()
    const other = await skyBand(page, await captureStage(page))
    expect([other.width, other.height]).toEqual([one.width, one.height])
    expect(Buffer.from(other.data).equals(Buffer.from(one.data))).toBe(true)
  })

  // Given le cercle with nobody coming
  // When its sky band is captured
  // Then it matches the capture taken before 014 within 1 per channel (le cercle stays pixel-identical)
  test('le cercle sky unchanged', async ({ page }) => {
    await seed(page, { webgl: true, data: skyOnly(cercle), now: NOW })
    await page.goto('/')
    const now = await skyBand(page, await captureStage(page, cercle.id))
    const before = await rgba(page, readFileSync(CERCLE_FIXTURE))
    expect([now.width, now.height]).toEqual([before.width, before.height])
    let worst = 0
    for (let i = 0; i < now.data.length; i++) if ((i & 3) !== 3) worst = Math.max(worst, Math.abs(now.data[i] - before.data[i]))
    expect(worst).toBeLessThanOrEqual(1)
  })
})
