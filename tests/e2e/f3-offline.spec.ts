// FR-028 / SC-012 (003 R18): the app makes no request outside its own origin, and the Golden Hour
// fonts are served from the bundle. The request check runs until the scenes are ready, so the lazy
// engine chunk (`three` included) is covered too.
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { seed } from './fixtures'
import { isSceneEngineRequest, scenesReady } from './helpers'

const FAMILIES = ['Shrikhand', 'Bricolage Grotesque Variable']

/** Collects every network request URL from now on; data: and blob: never leave the browser. */
function recordRequests(page: Page): string[] {
  const urls: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith('data:') && !url.startsWith('blob:')) urls.push(url)
  })
  return urls
}

/** Per family: is a FontFace declared, and does `document.fonts.check` pass once fonts are ready. */
function fontStatus(page: Page) {
  return page.evaluate(async (families) => {
    await document.fonts.ready
    const declared = new Set<string>()
    document.fonts.forEach((face) => declared.add(face.family.replace(/^["']|["']$/g, '')))
    return families.map((family) => ({
      family,
      // check() is vacuously true for a family with no @font-face, so declaration is asserted too.
      declared: declared.has(family),
      loaded: document.fonts.check(`16px "${family}"`),
    }))
  }, FAMILIES)
}

// Given the seeded app served by the dev server
// When the page loads and its fonts are ready
// Then Shrikhand and Bricolage Grotesque are declared and loaded from the bundle
test('Golden Hour fonts come from the bundle', async ({ page }) => {
  await seed(page, { webgl: true })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Festivals entre amis' })).toBeVisible()
  expect(await fontStatus(page)).toEqual(FAMILIES.map((family) => ({ family, declared: true, loaded: true })))
})

// Given the seeded app served by the dev server
// When the page loads until the scenes are ready (engine chunk loaded on desktop, scenes off on phone)
// Then every request went to the same origin as baseURL (no CDN, no font service, no remote asset)
test('every request from goto to scenes ready is same-origin', async ({ page, baseURL }, testInfo) => {
  const origin = new URL(baseURL ?? '').origin
  await seed(page, { webgl: true })
  const urls = recordRequests(page)
  await page.goto('/', { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await scenesReady(page)
  expect(urls.length).toBeGreaterThan(0)
  // Guard: on desktop the window must include the engine chunk, or the check proves nothing about it.
  if (testInfo.project.name === 'desktop') expect(urls.some(isSceneEngineRequest)).toBe(true)
  expect(urls.filter((url) => new URL(url).origin !== origin)).toEqual([])
})
