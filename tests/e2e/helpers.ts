import { isDeepStrictEqual } from 'node:util'
import { expect, type Locator, type Page, type Route } from '@playwright/test'
import type { AppData, Festival, Person } from '../../src/domain/types'
import type { Box, Png } from '../support/pixels'
import { festivals, people, stamp } from './fixtures'

export { disableWebGL } from './fixtures'

export const scroller = (page: Page) => page.locator('[data-calendar-scroller]')

export const scrollTop = (page: Page) => scroller(page).evaluate((el) => el.scrollTop)

export const dayCell = (page: Page, date: string) =>
  scroller(page).locator(`[role=cell][data-date="${date}"]`)

export const bars = (page: Page, festivalId: string) =>
  page.locator(`[data-testid="festival-bar"][data-festival-id="${festivalId}"]`)

/** The open panel: a festival card, the add form or the People sheet. */
export const dialog = (page: Page) => page.getByRole('dialog')

/** The scene stage inside the open festival card. */
export const cardStage = (page: Page) => dialog(page).getByTestId('card-stage')

/** Clicks the first bar of `festivalId`; the card is open once its « Modifier » button shows. */
export async function openCard(page: Page, festivalId: string) {
  await bars(page, festivalId).first().click()
  await expect(dialog(page).getByRole('button', { name: 'Modifier' })).toBeVisible()
}

/** Clicks the first bar of `festivalId`; the card is open once its title `name` shows. */
export async function openCardTitled(page: Page, festivalId: string, name: string) {
  await bars(page, festivalId).first().click()
  await expect(dialog(page).getByRole('heading', { name })).toBeVisible()
}

/** Renames festival `id` through its card, then closes the card. */
export async function renameFestival(page: Page, id: string, name: string) {
  await openCard(page, id)
  await dialog(page).getByRole('button', { name: 'Modifier' }).click()
  await dialog(page).getByLabel('Nom', { exact: true }).fill(name)
  await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog(page).getByRole('heading', { name })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
}

// --- People sheet and outfit picker (features 002, 007).

export const peopleSheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })

/** The People sheet line of `name`. */
export const personRow = (page: Page, name: string) =>
  peopleSheet(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })

/** Opens the People sheet from the header. */
export async function openPeople(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
  await expect(peopleSheet(page)).toBeVisible()
}

export const picker = (page: Page) => page.getByTestId('outfit-picker')

/** A row arrow of the outfit picker ("Haut : suivant"). */
export const arrow = (page: Page, label: 'Haut' | 'Accessoire', side: 'précédent' | 'suivant') =>
  picker(page).getByRole('button', { name: `${label} : ${side}` })

/** The "delete" confirmation of a festival card. */
export const confirmDialog = (page: Page) => page.getByRole('alertdialog')

/** The sync indicator and the code screen's field. */
export const syncStatus = (page: Page) => page.getByTestId('sync-status')
export const codeField = (page: Page) => page.getByLabel('Code du groupe')

export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('no box')
  return box
}

export const theo = () => people.theo.id

/** Théo's look key on the Hellfest cast stage, or null before it is drawn. */
export async function theoLook(page: Page) {
  const stage = (await sceneStages(page)).find((s) => s.festivalId === festivals.hellfest.id && s.cast)
  return stage?.outfits?.split(' ').find((entry) => entry.startsWith(`${theo()}=`)) ?? null
}

/**
 * Waits for the first festival bar after a `goto` or `reload`. `waitFor` has the test budget: under load
 * the lazy `CalendarApp` chunk can take more than the 5 s `expect` default to mount (018 item 16).
 * Needs a festival in the weeks shown at load; a page without one waits on `scroller(page)` instead.
 */
export async function calendarReady(page: Page): Promise<void> {
  await page.locator('[data-testid="festival-bar"]').first().waitFor({ state: 'attached' })
}

/**
 * Holds the lazily loaded calendar screen (`CalendarApp`, dev module or built chunk) until `release`,
 * so a test meets the late mount of a loaded machine every time. `caught` settles on the first held
 * request: a test timeout on it means `/CalendarApp/` no longer matches the chunk's URL.
 */
export async function holdCalendar(page: Page): Promise<{ caught: Promise<void>; release: () => Promise<void> }> {
  const held: Route[] = []
  let released = false
  let onCaught = () => {}
  const caught = new Promise<void>((done) => (onCaught = done))
  await page.route(/CalendarApp/, async (route) => {
    if (released) return route.continue()
    held.push(route)
    onCaught()
  })
  return {
    caught,
    release: async () => {
      released = true
      await Promise.all(held.splice(0).map((route) => route.continue()))
    },
  }
}

/**
 * Reloads with the calendar held, runs `read` while no bar is mounted yet, and proves it waited for the
 * calendar before answering. Returns what `read` gave once the calendar is released.
 */
export async function readAfterLateReload<T>(
  page: Page,
  festivalId: string,
  read: (page: Page, festivalId: string) => Promise<T>,
): Promise<T> {
  const calendar = await holdCalendar(page)
  await page.reload({ waitUntil: 'commit' })
  await calendar.caught
  let settled = false
  const reading = read(page, festivalId).finally(() => {
    settled = true
  })
  // A failed check below leaves `reading` pending until the page closes: no unhandled rejection then.
  reading.catch(() => {})
  // A page call queued after the read: once it answers (no bar while held), a read that does not
  // wait for the bar has answered too.
  expect(await bars(page, festivalId).evaluateAll((nodes) => nodes.length)).toBe(0)
  expect(settled, 'the read must wait for the calendar').toBe(false)
  await calendar.release()
  return reading
}

/** The stored document, as the app last saved it. */
export async function storedData(page: Page): Promise<AppData> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('fft:data') ?? 'null'))
}

/** Scrolls the calendar so the week of `monday` is the top row. */
export async function scrollToWeek(page: Page, monday: string) {
  await scroller(page).evaluate((el, date) => {
    const cell = el.querySelector(`[role=cell][data-date="${date}"]`)!
    const header = el.querySelector('[role=columnheader]')!
    el.scrollTop += cell.getBoundingClientRect().top - header.getBoundingClientRect().bottom
  }, monday)
}

/**
 * Sets the calendar's `scrollTop` and resolves with the page time of the scroll event that follows.
 * Chromium delivers that event on a real frame, not on `page.clock`: count "N ms after the scroll"
 * from here, never from the write. Registered after the app's listener, so the app has already seen it.
 */
export async function scrollAndAwait(page: Page, top: number): Promise<number> {
  return scroller(page).evaluate((el, y) => {
    const target = Math.max(0, Math.min(y, el.scrollHeight - el.clientHeight))
    // No change, no event: the promise below would never settle.
    if (Math.round(el.scrollTop) === Math.round(target)) throw new Error(`scrollTop is already ${target}`)
    return new Promise<number>((done) => {
      el.addEventListener('scroll', () => done(performance.now()), { once: true })
      el.scrollTop = y
    })
  }, top)
}

export type Point = { x: number; y: number }

/** The stored festival `id`. */
export async function storedFestival(page: Page, id: string) {
  return (await storedData(page)).festivals.find((f) => f.id === id)!
}

export async function center(locator: Locator): Promise<Point> {
  const box = (await locator.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** Point on the festival bar segment, straight above the centre of day `date`. */
export async function onBar(page: Page, festivalId: string, date: string, segment = 0): Promise<Point> {
  const bar = (await bars(page, festivalId).nth(segment).boundingBox())!
  return { x: (await center(dayCell(page, date))).x, y: bar.y + bar.height / 2 }
}

/** Point just inside the left or right end of a bar segment, where its resize edge is. */
export async function barEdge(page: Page, festivalId: string, side: 'start' | 'end', segment = 0): Promise<Point> {
  const bar = (await bars(page, festivalId).nth(segment).boundingBox())!
  return { x: side === 'start' ? bar.x + 2 : bar.x + bar.width - 2, y: bar.y + bar.height / 2 }
}

/** `from` moved to the same spot in day `date`'s cell as it had in day `fromDate`'s cell. */
export async function sameSpotIn(page: Page, from: Point, fromDate: string, date: string): Promise<Point> {
  const a = (await dayCell(page, fromDate).boundingBox())!
  const b = (await dayCell(page, date).boundingBox())!
  return { x: from.x + b.x - a.x, y: from.y + b.y - a.y }
}

/**
 * Mouse drag in `steps` moves (10 by default), so FullCalendar sees a drag and not a click. Each move
 * is one input round trip: a scene test on a busy page passes fewer (T093).
 */
export async function drag(page: Page, from: Point, to: Point, steps = 10) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps })
  await page.mouse.up()
}

/**
 * Dates whose cell has a bar segment of the festival covering its centre,
 * i.e. the days the bar visibly spans.
 */
export async function barDays(page: Page, festivalId: string): Promise<string[]> {
  return scroller(page).evaluate((el, id) => {
    const segments = [
      ...document.querySelectorAll(`[data-testid="festival-bar"][data-festival-id="${id}"]`),
    ].map((s) => s.getBoundingClientRect())
    return [...el.querySelectorAll<HTMLElement>('[role=cell][data-date]')]
      .filter((cell) => {
        const r = cell.getBoundingClientRect()
        const cx = (r.left + r.right) / 2
        return segments.some(
          (s) => s.top >= r.top - 1 && s.bottom <= r.bottom + 1 && s.left <= cx && s.right >= cx,
        )
      })
      .map((cell) => cell.dataset.date!)
  }, festivalId)
}

// --- Scene overlay (features 003 and 006). Tests read the overlay root and its stage markers, never
// the canvas pixels: the root exists at every width and always mirrors the runtime state.

export const overlay = (page: Page) => page.getByTestId('scene-overlay')

/**
 * Waits until every visible stage has drawn since the last stage change (FR-029). Call it before the
 * first stage read after a load: the engine takes ~5 s to start on software GL, a default `expect.poll`.
 */
export async function scenesReady(page: Page): Promise<void> {
  // The overlay is aria-hidden and may have no size: wait for attachment, not visibility.
  await page
    .locator('[data-testid="scene-overlay"][data-scenes-ready="true"]')
    .waitFor({ state: 'attached' })
}

type SceneState = 'off' | 'loading' | 'running' | 'still' | 'paused' | 'lost' | 'unsupported'

/** Runtime state read from the overlay root, which exists even when no canvas does. */
export async function sceneState(page: Page): Promise<SceneState | null> {
  return (await overlay(page).getAttribute('data-scene-state')) as SceneState | null
}

export interface SceneStageMarker {
  festivalId: string
  segment: number
  /** `data-scene`: the scene key (006). */
  scene: string
  /** `data-cast`: this segment carries the festival's cast (R12). */
  cast: boolean
  ambiance: string
  /** `data-walking`: `in` or `out` while a join or leave plays. */
  walking: string | null
  /** `data-reaction`: person id while a click reaction plays. */
  reaction: string | null
  /** `data-fading`: `true` while a scene or ambiance cross-fade plays (FR-026a). */
  fading: string | null
  characters: number
  attendeeCharacters: number
  /** `data-outfits` (007): `<personId>=<look key>` per drawn character, on the cast segment only. */
  outfits: string | null
  /** The stage animates now: friends on it, a farewell, or easing (006 R8). */
  active: boolean
  /** `data-boosted` (010): the touch rule chose this stage as the topmost fully visible one. */
  boosted: boolean
  /** `data-smooth` (010): the engine runs this stage towards the smooth rate. */
  smooth: boolean
  /** Viewport coordinates, like `locator.boundingBox()`. */
  box: { x: number; y: number; width: number; height: number }
}

/** Every `scene-stage` marker in DOM order, with its attributes and box. */
export async function sceneStages(page: Page): Promise<SceneStageMarker[]> {
  return overlay(page)
    .locator('[data-testid="scene-stage"]')
    .evaluateAll((nodes) =>
      (nodes as HTMLElement[]).map((el) => {
        const d = el.dataset
        const r = el.getBoundingClientRect()
        return {
          festivalId: d.festivalId ?? '',
          segment: Number(d.segment),
          scene: d.scene ?? '',
          cast: d.cast === 'true',
          ambiance: d.ambiance ?? '',
          walking: d.walking ?? null,
          reaction: d.reaction ?? null,
          fading: d.fading ?? null,
          characters: Number(d.characters),
          attendeeCharacters: Number(d.attendeeCharacters),
          outfits: d.outfits ?? null,
          active: d.stageActive === 'true',
          boosted: d.boosted === 'true',
          smooth: d.smooth === 'true',
          box: { x: r.x, y: r.y, width: r.width, height: r.height },
        }
      }),
    )
}

/**
 * Moves the mouse over the stage of `festivalId` (segment `segment`, else its first marker): the
 * hovered stage eases up to 30 pictures a second (006 R8). Two moves inside the stage, so a
 * pointer already resting there (after a reload) still sends a `pointermove`. Waits for nothing:
 * callers on the paused clock drive frames themselves (`driveUntil`).
 */
export async function hoverStage(page: Page, festivalId: string, segment?: number): Promise<SceneStageMarker> {
  const stage = (await sceneStages(page)).find((s) => s.festivalId === festivalId && (segment === undefined || s.segment === segment))
  if (!stage) throw new Error(`no scene-stage marker for ${festivalId}`)
  const { x, y, width, height } = stage.box
  // The lower half: the stage's own ground, below the bars of its row (a bottom row may be cut).
  const bottom = Math.min(y + height, (page.viewportSize()?.height ?? Infinity) - 2)
  const at = { x: x + width / 2, y: y + (bottom - y) * 0.75 }
  await page.mouse.move(at.x - 4, at.y - 4)
  await page.mouse.move(at.x, at.y)
  return stage
}

/** `#RRGGBB` as a computed style writes it, `rgb(r, g, b)`. */
export const rgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`
}

/** A document where everyone in `who` comes to every festival of `at`. */
export function sceneData(who: Person[], ...at: Festival[][]): AppData {
  const all = at.flat()
  const coming = all.flatMap((f) => who.map((p) => ({ festivalId: f.id, personId: p.id, updatedAt: stamp })))
  return { version: 4, people: who, festivals: all, attendance: coming }
}

/** `data-outfits` of the cast stage of each festival, in the order given. */
export async function looks(page: Page, ...which: Festival[]) {
  const stages = await sceneStages(page)
  return which.map((f) => stages.find((s) => s.festivalId === f.id && s.cast)?.outfits ?? null)
}

export interface StageCapture {
  png: Buffer
  box: Box
  barsBottom: number
}

/** Waits for the festival's cast stage and captures it with the bars hidden (they would cover the band under test). */
export async function captureStage(page: Page, festivalId: string): Promise<StageCapture> {
  // Ready first: under software GL the engine's first load can hold the page longer than a poll's budget.
  await scenesReady(page)
  await expect.poll(async () => (await sceneStages(page)).filter((s) => s.festivalId === festivalId && s.cast).length).toBe(1)
  const stage = (await sceneStages(page)).find((s) => s.festivalId === festivalId && s.cast)!
  const barsBottom = Math.max(...(await bars(page, festivalId).evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().bottom))))
  await page.addStyleTag({ content: '[data-testid="festival-bar"] { visibility: hidden !important }' })
  return { png: await page.screenshot({ clip: stage.box }), box: stage.box, barsBottom }
}

/** Rewrites the stored document and reloads (the app reads `fft:data` again), then captures the festival's cast stage. */
export async function reopenWith(page: Page, doc: AppData, festivalId: string): Promise<StageCapture> {
  await page.evaluate((raw) => localStorage.setItem('fft:data', raw), JSON.stringify(doc))
  await page.reload()
  return captureStage(page, festivalId)
}

/** Opens the card of `festivalId` and captures its stage once drawn. */
export async function cardShot(page: Page, festivalId: string): Promise<Png> {
  await bars(page, festivalId).first().click()
  const stage = cardStage(page)
  await expect(stage).toHaveAttribute('data-scenes-ready', 'true')
  return stage.screenshot()
}

/** A drawn character's head on the calendar canvas, client px (006 T120). */
export interface SceneHead extends Point {
  festivalId: string
  personId: string
}

interface ScenePickHook {
  heads(): SceneHead[]
  pick(x: number, y: number): { festivalId: string; personId: string } | null
}

type HookedCanvas = HTMLCanvasElement & { __fftSceneInfo: ScenePickHook }

/**
 * Heads a click would hit now, from the calendar canvas hook (automation only), never from pixels;
 * none before the canvas exists. Read at once, never auto-waited: inside `driveUntil` on the paused
 * clock a wait for the canvas would block the steps that load the engine and create it.
 */
export function sceneHeads(page: Page): Promise<SceneHead[]> {
  return page.evaluate(() => document.querySelector<HookedCanvas>('[data-testid="scene-canvas"]')?.__fftSceneInfo?.heads() ?? [])
}

/** The character a click at client point `at` would hit, or null. */
export function scenePick(page: Page, at: Point): Promise<{ festivalId: string; personId: string } | null> {
  return page.locator('[data-testid="scene-canvas"]').evaluate((el, { x, y }) => (el as HookedCanvas).__fftSceneInfo.pick(x, y), at)
}

type LoseContextWindow = Window & { __fftLoseContext?: WEBGL_lose_context }

/** Loses the scene canvas context through `WEBGL_lose_context`. */
export async function loseContext(page: Page): Promise<void> {
  await page.locator('[data-testid="scene-canvas"]').evaluate((canvas: HTMLCanvasElement) => {
    // getContext returns the existing context of the same type; three asks for webgl2.
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    const ext = gl?.getExtension('WEBGL_lose_context')
    if (!ext) throw new Error('scene-canvas has no WEBGL_lose_context')
    // A lost context returns null from getExtension: keep the handle for restoreContext.
    ;(window as LoseContextWindow).__fftLoseContext = ext
    ext.loseContext()
  })
}

/** Restores the context lost by `loseContext`. */
export async function restoreContext(page: Page): Promise<void> {
  await page.evaluate(() => {
    const ext = (window as LoseContextWindow).__fftLoseContext
    if (!ext) throw new Error('restoreContext called before loseContext')
    ext.restoreContext()
  })
}

/**
 * True for a request that loads the scene engine (research R20). Two shapes:
 * - dev server (`npm run e2e`): the pre-bundled `/node_modules/.vite/deps/three…` or a module
 *   under `/src/features/scenes/engine/` but `governor.ts` (pure, imported statically by the overlay, so
 *   it loads with the calendar);
 * - preview build (`E2E_PREVIEW=1`): the named chunk `/assets/scene-engine-<hash>.js` (the
 *   engine entry is named, so hashed three chunks are reached only through it).
 */
export function isSceneEngineRequest(url: string): boolean {
  const { pathname } = new URL(url)
  return (
    pathname.startsWith('/node_modules/.vite/deps/three') ||
    (pathname.startsWith('/src/features/scenes/engine/') && pathname !== '/src/features/scenes/engine/governor.ts') ||
    /^\/assets\/scene-engine-[^/]*\.js$/.test(pathname)
  )
}

export interface SceneEngineRequest {
  url: string
  /** Node-side `Date.now()` when the request started; `page.clock` does not fake it. */
  startedAt: number
}

/**
 * Holds every scene engine request (`isSceneEngineRequest`) until `release`: the stages then come in
 * all at once, wherever the test moved the calendar meanwhile. Call before `page.goto`.
 */
export async function holdSceneEngine(page: Page): Promise<{ release: () => Promise<void> }> {
  const held: Route[] = []
  let released = false
  await page.route(
    (url) => isSceneEngineRequest(url.href),
    async (route) => {
      if (released) await route.continue()
      else held.push(route)
    },
  )
  return {
    release: async () => {
      released = true
      await Promise.all(held.splice(0).map((route) => route.continue()))
    },
  }
}

/** Call before `page.goto`; the returned array fills as engine requests start. */
export function trackSceneEngineRequests(page: Page): SceneEngineRequest[] {
  const requests: SceneEngineRequest[] = []
  page.on('request', (request) => {
    if (isSceneEngineRequest(request.url())) requests.push({ url: request.url(), startedAt: Date.now() })
  })
  return requests
}

/**
 * Advances the paused page clock (`seed(page, { clock: 'install' })`) by 100 ms steps until `read()`
 * returns `expected`, within `steps` steps of page time. The budget is page time, not wall time: under
 * six SwiftShader workers one `runFor(100)` that compiles the scene shaders can take seconds, which
 * used up a wall-clock `expect.poll` after a single step (f3-motion jump flake, 003 T069).
 */
export async function driveUntil<T>(page: Page, read: () => Promise<T>, expected: T, steps = 50): Promise<void> {
  let last: T | undefined
  for (let i = 0; i < steps; i++) {
    await page.clock.runFor(100)
    last = await read()
    if (isDeepStrictEqual(last, expected)) return
  }
  expect<unknown>(last, `still not reached after ${steps * 100} ms of page time`).toEqual(expected)
}

/** Fakes a tab switch: Playwright has no API to hide a page, so the document reports it. */
export async function setTabHidden(page: Page, hidden: boolean) {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') })
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

/**
 * Counts the page's `requestAnimationFrame` calls while the paused clock runs 500 ms (≈ 31 frames).
 * Wraps the global after load: the engine looks it up on each call (frame-loop.ts `createFrameLoop`).
 */
export async function rafCallsOver500ms(page: Page): Promise<number> {
  await page.evaluate(() => {
    const win = window as Window & { __fftRafCalls?: number }
    const first = win.__fftRafCalls === undefined
    win.__fftRafCalls = 0
    if (!first) return
    const original = window.requestAnimationFrame
    window.requestAnimationFrame = (cb) => {
      win.__fftRafCalls!++
      return original(cb)
    }
  })
  await page.clock.runFor(500)
  return page.evaluate(() => (window as Window & { __fftRafCalls?: number }).__fftRafCalls ?? 0)
}
