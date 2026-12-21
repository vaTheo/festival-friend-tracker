// E2E stand-in for the app's Supabase project (004 research R14): the dev-only config override, every
// RPC answered by FakeSupabase through `route`, and a guard failing the test on any other host.
import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import type { Change, PullPayload } from '../../src/sync/types'
import { FakeRaise, FakeSupabase, LIMITS, type FakeFunction } from '../support/fake-supabase'
import { SEED_NOW, seed, seedData, type SeedOptions } from './fixtures'
import { bars, disableWebGL } from './helpers'

export const SYNC_URL = 'https://fft-e2e.supabase.test'
const SYNC_KEY_E2E = 'sb_publishable_e2e'
/** The group code every f4 spec sets on its fake (8 characters at least, like `fft_set_code`). */
export const GROUP_CODE = 'soleil-de-juin'

type Target = Page | BrowserContext

/** Makes the next loads configured for sync (dev builds read `window.__FFT_SYNC_CONFIG__`, R13). */
export async function enableSync(target: Target): Promise<void> {
  // src/vite-env.d.ts types this global for the app; the e2e project does not include it.
  await target.addInitScript((config) => {
    ;(window as Window & { __FFT_SYNC_CONFIG__?: typeof config }).__FFT_SYNC_CONFIG__ = config
  }, { url: SYNC_URL, key: SYNC_KEY_E2E })
}

// Cross-origin JSON POST with an `apikey` header: the browser sends a preflight first.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function isFakeFunction(name: string): name is FakeFunction {
  return name === 'fft_check' || name === 'fft_pull' || name === 'fft_push'
}

/**
 * Answers `SYNC_URL/rest/v1/rpc/*` with `fake.handle` (aborted as `internetdisconnected` while
 * `fake.offline`, HTTP 540 while `fake.paused`, HTTP 400 where the SQL raises) and fails the test on a request to any other host
 * than the app's origin and the fake.
 */
export async function mockSupabase(target: Target, fake: FakeSupabase): Promise<void> {
  const origin = new URL(test.info().project.use.baseURL ?? 'http://localhost').host
  await target.route(
    (url) => (url.protocol === 'http:' || url.protocol === 'https:') && url.host !== origin,
    async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const fn = url.pathname.replace('/rest/v1/rpc/', '')
      if (url.origin !== SYNC_URL || !url.pathname.startsWith('/rest/v1/rpc/') || !isFakeFunction(fn)) {
        expect.soft(request.url(), 'no request may leave the origin except to the sync endpoint').toBe('')
        return route.abort('blockedbyclient')
      }
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
      if (fake.offline) return route.abort('internetdisconnected')
      // Free-plan pause: Supabase answers every request with HTTP 540 until the owner restores it.
      if (fake.paused) return route.fulfill({ status: 540, headers: CORS, contentType: 'application/json', body: '{}' })
      try {
        const answer = fake.handle(fn, (request.postDataJSON() ?? {}) as Record<string, unknown>)
        return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(answer) })
      } catch (error) {
        if (!(error instanceof FakeRaise)) throw error
        return route.fulfill({ status: 400, headers: CORS, contentType: 'application/json', body: JSON.stringify({ message: error.message }) })
      }
    },
  )
}

/** A second device: a fresh context with the project's viewport, locale, zone, motion and touch. */
export async function newDevice(browser: Browser, testInfo: TestInfo): Promise<BrowserContext> {
  const { baseURL, viewport, locale, timezoneId, reducedMotion, isMobile, hasTouch } = testInfo.project.use
  return browser.newContext({ baseURL, viewport, locale, timezoneId, reducedMotion, isMobile, hasTouch })
}

/** The calls the fake received for one function, in order. */
export function rpcCalls(fake: FakeSupabase, fn: FakeFunction): FakeSupabase['calls'] {
  return fake.calls.filter((call) => call.fn === fn)
}

/** The same document with every id turned into a UUID, as the server requires (fixture ids are not). */
export function withUuids(data: AppData): AppData {
  const ids = new Map<string, string>()
  const uuid = (id: string) => {
    let value = ids.get(id)
    if (!value) {
      value = `00000000-0000-4000-8000-${(ids.size + 1).toString(16).padStart(12, '0')}`
      ids.set(id, value)
    }
    return value
  }
  return {
    ...data,
    festivals: data.festivals.map((f) => ({ ...f, id: uuid(f.id) })),
    people: data.people.map((p) => ({ ...p, id: uuid(p.id) })),
    attendance: data.attendance.map((a) => ({ ...a, festivalId: uuid(a.festivalId), personId: uuid(a.personId) })),
  }
}

/**
 * Stores `data` on the fake as another device would have pushed it (ids must be UUIDs), then clears
 * the call log so a spec counts only the app's own calls.
 */
export function fillFake(fake: FakeSupabase, data: AppData): void {
  const token = fake.issueToken()
  const changes: Change[] = [
    ...data.people.map((p): Change => ({
      kind: 'person', key: `person:${p.id}`, id: p.id, updatedAt: p.updatedAt, deleted: false, data: { name: p.name, color: p.color },
    })),
    ...data.festivals.map(({ id, updatedAt, ...rest }): Change => ({
      kind: 'festival', key: `festival:${id}`, id, updatedAt, deleted: false, data: rest,
    })),
    ...data.attendance.map((a): Change => ({
      kind: 'attendance', key: `attendance:${a.festivalId}:${a.personId}`, festivalId: a.festivalId, personId: a.personId, updatedAt: a.updatedAt, coming: true,
    })),
  ]
  for (let i = 0; i < changes.length; i += LIMITS.maxChanges) {
    const answer = fake.handle('fft_push', { p_token: token, p_changes: changes.slice(i, i + LIMITS.maxChanges) })
    if (answer.status !== 'ok' || !('results' in answer) || answer.results.some((r) => !r.accepted)) {
      throw new Error(`fillFake: the fake refused a change: ${JSON.stringify(answer)}`)
    }
  }
  fake.calls.splice(0)
}

/**
 * Opens a device that joined earlier (feature 004 US2/US3): `seed` with the clock installed and paused
 * (cycles run only on `page.clock.runFor` or a page event), `fft:sync` holding a fresh token of `fake`,
 * sync enabled and mocked, WebGL off in its context; waits for the indicator. Data defaults to
 * `seedData`: give UUID ids.
 */
export async function openJoined(page: Page, fake: FakeSupabase, options: SeedOptions = {}): Promise<void> {
  await seed(page, { clock: 'install', ...options, sync: { joined: true, token: fake.issueToken(), ...options.sync } })
  // The paused clock holds the scenes' idle-time start until the spec's first clock step; their
  // SwiftShader start-up then blocks the tab for seconds, right under a sync assertion (flaky-e2e report).
  await disableWebGL(page.context())
  await enableSync(page)
  await mockSupabase(page, fake)
  await page.goto('/')
  // First mount of the lazy calendar: the test budget, not the 5 s `expect` (data may hold no bar).
  await page.getByTestId('sync-status').waitFor({ state: 'attached' })
  await expect(page.getByTestId('sync-status')).toBeAttached()
}

/**
 * One sync cycle on `page`, started by a `focus` event (R11), awaited until the fake answered its pull:
 * a cycle pushes before it pulls, so this tab's waiting changes are on the server by then.
 */
export async function syncByFocus(page: Page, fake: FakeSupabase): Promise<void> {
  const before = rpcCalls(fake, 'fft_pull').length
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect.poll(() => rpcCalls(fake, 'fft_pull').length).toBeGreaterThan(before)
}

/** Everything the fake holds, tombstones included, read as a new device would (not logged). */
export function fakeRows(fake: FakeSupabase): Extract<PullPayload, { status: 'ok' }> {
  const answer = fake.handle('fft_pull', { p_token: fake.issueToken(), p_since: null })
  fake.calls.pop()
  if (answer.status !== 'ok' || !('festivals' in answer)) throw new Error(`fakeRows: ${JSON.stringify(answer)}`)
  return answer
}

/** Freezes `value` and everything under it: a spec that writes to a shared fixture throws instead of leaking. */
function deepFreeze<T>(value: T): Readonly<T> {
  if (value && typeof value === 'object') for (const inner of Object.values(value)) deepFreeze(inner)
  return Object.freeze(value)
}

/**
 * The seed document with UUID ids, as the group server of the f4 and f7 sync specs holds it. One copy per
 * worker for every spec that imports it: frozen, so build a changed document with spreads.
 */
export const shared: Readonly<AppData> = deepFreeze(withUuids(seedData))
export const festivalId = (name: string) => shared.festivals.find((f) => f.name === name)!.id
export const personId = (name: string) => shared.people.find((p) => p.name === name)!.id

/** A fake holding `shared` under `GROUP_CODE`, its clock one hour after the seed. */
export function groupServer(): FakeSupabase {
  const fake = new FakeSupabase({ now: () => SEED_NOW.getTime() + 3_600_000 })
  fake.changeCode(GROUP_CODE)
  fillFake(fake, shared)
  return fake
}

/** Théo on `page` and Léa on a second device, both joined to `fake` with Hellfest drawn. */
export async function twoDevices(page: Page, browser: Browser, testInfo: TestInfo, fake: FakeSupabase) {
  const other = await newDevice(browser, testInfo)
  const b = await other.newPage()
  await openJoined(page, fake, { data: shared, me: personId('Théo') })
  await openJoined(b, fake, { data: shared, me: personId('Léa') })
  for (const device of [page, b]) await expect(bars(device, festivalId('Hellfest')).first()).toBeVisible()
  return { a: page, b, close: () => other.close() }
}
