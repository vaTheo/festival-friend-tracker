// Feature 016 (@pwa, production preview only: the dev server registers no worker). The build is configured
// for sync against the e2e fake (`npm run pwa`), so a joined device and the code screen both run here.
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { FakeSupabase } from '../support/fake-supabase'
import { hellfestOnlyData, seed, SEED_NOW, type SeedOptions } from './fixtures'
import { bars, scenesReady, storedData } from './helpers'
import { fillFake, GROUP_CODE, mockSupabase, rpcCalls, SYNC_URL, withUuids } from './supabase-mock'

const dist = path.resolve(import.meta.dirname, '../../dist')
const data: AppData = withUuids(hellfestOnlyData)
const hellfest = data.festivals[0]

function groupServer(): FakeSupabase {
  const fake = new FakeSupabase({ now: () => SEED_NOW.getTime() })
  fake.changeCode(GROUP_CODE)
  fillFake(fake, data)
  return fake
}

/** Waits until the worker has kept every file and controls the page. */
async function workerReady(page: Page) {
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), 'the build registers an offline worker').toBe(true)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  // The first visit is not controlled yet (no clients.claim, R4); a reload is.
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
}

/** A device that joined earlier, Supabase mocked on the whole context (the worker's requests included). */
async function openJoinedOnline(page: Page, fake: FakeSupabase, options: SeedOptions = {}) {
  await seed(page, { data, sync: { joined: true, token: fake.issueToken() }, ...options })
  await mockSupabase(page.context(), fake)
  await page.goto('/')
  await expect(bars(page, hellfest.id).first()).toBeVisible()
  await workerReady(page)
}

/** Every URL the context requests from now on, the worker's own fetches included. */
function requestsOf(context: BrowserContext): string[] {
  const urls: string[] = []
  context.on('request', (request) => urls.push(request.url()))
  return urls
}

const engineChunk = (): string => {
  const manifest = JSON.parse(readFileSync(path.join(dist, '.vite/manifest.json'), 'utf8'))
  return `/${manifest['src/features/scenes/engine/scene-engine.ts'].file}`
}

test.describe('Feature 016 @pwa: the app opens offline', () => {
  // Given un appareil qui a ouvert l'app une fois en ligne
  // When le réseau est coupé et la page rechargée
  // Then le calendrier enregistré s'affiche en moins de 2 s, sans page d'erreur du navigateur
  test('the saved calendar shows on an offline reload', async ({ page, context }) => {
    await openJoinedOnline(page, groupServer())
    await context.setOffline(true)
    const started = Date.now()
    await page.reload()
    await expect(bars(page, hellfest.id).first()).toBeVisible()
    expect(Date.now() - started, 'offline reload to the first bar (SC-002)').toBeLessThan(2000)
    await expect(page.getByRole('heading', { level: 1, name: 'Festivals entre copaines' })).toBeVisible()
  })

  // Given le même appareil hors ligne, WebGL disponible
  // When le festival avec des amis est à l'écran
  // Then sa scène se charge depuis l'appareil et se dessine
  test('a scene draws offline', async ({ page, context }) => {
    await openJoinedOnline(page, groupServer(), { webgl: true })
    await context.setOffline(true)
    await page.reload()
    await scenesReady(page)
    await expect(page.getByTestId('scene-overlay')).not.toHaveAttribute('data-scene-state', 'unsupported')
  })

  // Given le même appareil hors ligne
  // When on ajoute un festival puis on recharge, toujours hors ligne
  // Then le festival est toujours là
  test('an offline edit survives an offline reload', async ({ page, context }) => {
    await openJoinedOnline(page, groupServer())
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Nom', { exact: true }).fill('Garorock')
    await form.getByLabel('Date de début', { exact: true }).fill('2027-06-03')
    await form.getByLabel('Date de fin', { exact: true }).fill('2027-06-04')
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.reload()
    await expect(page.locator('[data-testid="festival-bar"]', { hasText: 'Garorock' }).first()).toBeVisible()
    expect((await storedData(page)).festivals.map((f) => f.name)).toContain('Garorock')
  })

  // Given une session entière en ligne puis hors ligne
  // When on relève chaque requête du contexte, celles du worker comprises
  // Then aucune ne quitte le site de l'app, sauf vers le serveur de synchro (SC-003, FR-005)
  test('no request leaves the app site except to the sync server', async ({ page, context }) => {
    const urls = requestsOf(context)
    await openJoinedOnline(page, groupServer(), { webgl: true })
    await scenesReady(page)
    await context.setOffline(true)
    await page.reload()
    await scenesReady(page)
    const origin = new URL(page.url()).origin
    const foreign = urls.filter((url) => !url.startsWith(origin) && !url.startsWith(SYNC_URL) && !url.startsWith('data:') && !url.startsWith('blob:'))
    expect(foreign).toEqual([])
  })

  // Given un appareil qui n'a jamais rejoint le groupe, sur l'écran du code
  // When le worker garde tous les fichiers, calendrier et scènes compris (décision B)
  // Then le serveur de synchro ne reçoit aucun appel avant le code (FR-003a)
  test('keeping the files starts no sync before the code', async ({ page, context }) => {
    const fake = groupServer()
    await seed(page, { data: null })
    await mockSupabase(context, fake)
    await page.goto('/')
    await expect(page.getByTestId('code-screen')).toBeVisible()
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    const kept = await page.evaluate(async (engine) => !!(await caches.match(engine)), engineChunk())
    expect(kept, 'the scene engine is kept at the code screen').toBe(true)
    expect(fake.calls.map((call) => call.fn)).toEqual([])
    expect(rpcCalls(fake, 'fft_pull')).toHaveLength(0)
  })
})

test.describe('Feature 016 @pwa: the app can be installed', () => {
  // Given un navigateur qui sait installer les applications web (Chromium)
  // When il examine la description de l'app, ses icônes et son worker
  // Then il ne relève aucune erreur d'installation ni de description (SC-004)
  test('Chromium reports the app installable', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'installability does not depend on the screen')
    await openJoinedOnline(page, groupServer())
    const cdp = await page.context().newCDPSession(page)
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
    expect(installabilityErrors).toEqual([])
    const { errors, url } = await cdp.send('Page.getAppManifest')
    expect(errors).toEqual([])
    // Chromium's report does not fetch the icons: each declared icon must be served as an image.
    const manifest = await (await page.request.get(url)).json()
    for (const icon of manifest.icons as { src: string; type: string }[]) {
      const response = await page.request.get(new URL(icon.src, url).href)
      expect(response.status(), icon.src).toBe(200)
      expect(response.headers()['content-type'], icon.src).toContain(icon.type)
    }
  })
})

/** With a new sw.js published: the open page keeps its version, the next launch runs the new one. */
async function publishedUpdate(page: Page, context: BrowserContext) {
  const before = await storedData(page)
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration()
    await registration?.update()
  })
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration()
    return registration?.waiting?.state ?? registration?.installing?.state ?? null
  })).toBe('installed')
  expect(await page.evaluate(() => (window as Window & { __fftMarker?: number }).__fftMarker)).toBe(1)
  await context.setOffline(true)
  const oldEngine = await page.evaluate(async (engine) => (await fetch(engine)).status, engineChunk())
  expect(oldEngine, 'the open page still gets a scene it never loaded').toBe(200)
  await context.setOffline(false)

  // FR-010: the new version runs at the latest on the second launch after every window closed.
  let open = page
  for (let launch = 1; launch <= 2; launch++) {
    await open.close()
    open = await context.newPage()
    await open.goto('/')
    if (!(await stillWaiting(open))) break
  }
  expect(await stillWaiting(open), 'the new version runs by the second launch').toBe(false)
  expect(await storedData(open)).toEqual(before)
}

function stillWaiting(page: Page): Promise<boolean> {
  return page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)
}

test.describe('Feature 016 @pwa: a new version waits', () => {
  // Given l'app ouverte et une nouvelle version publiée
  // When le navigateur la récupère
  // Then la page ne se recharge pas, l'ancienne version sert encore ses scènes, et la suivante tourne au prochain lancement
  test('a new version never reloads an open page and runs on the next launch', async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'one sw.js on disk for both projects; the update does not depend on the screen')
    const fake = groupServer()
    await openJoinedOnline(page, fake)
    await page.evaluate(() => {
      ;(window as Window & { __fftMarker?: number }).__fftMarker = 1
    })
    // A deploy as the preview server sees it: sw.js changes on disk (the browser's update check bypasses routes).
    const swPath = path.join(dist, 'sw.js')
    const current = readFileSync(swPath, 'utf8')
    writeFileSync(swPath, `${current}\n// 016 e2e: next version\n`)
    try {
      await publishedUpdate(page, context)
    } finally {
      writeFileSync(swPath, current)
    }
  })
})
