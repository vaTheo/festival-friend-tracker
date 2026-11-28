// FR-028 / SC-012 (003 R18): the app makes no request outside its own origin, and the Golden Hour
// fonts are served from the bundle. The scene part of the request check is added in T057.
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { seed } from './fixtures'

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
  await seed(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Festivals entre amis' })).toBeVisible()
  expect(await fontStatus(page)).toEqual(FAMILIES.map((family) => ({ family, declared: true, loaded: true })))
})

// Given the seeded app served by the dev server
// When the page loads until the load event and fonts are ready
// Then every request went to the same origin as baseURL (no CDN, no font service)
test('every request from goto to load is same-origin', async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? '').origin
  await seed(page)
  const urls = recordRequests(page)
  await page.goto('/', { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  expect(urls.length).toBeGreaterThan(0)
  expect(urls.filter((url) => new URL(url).origin !== origin)).toEqual([])
})
