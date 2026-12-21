import { expect, test, type Locator, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { FakeSupabase } from '../support/fake-supabase'
import { bigData, festivals, seed, SEED_NOW, stamp, type SeedOptions } from './fixtures'
import { bars, calendarReady, codeField, storedData } from './helpers'
import { enableSync, fillFake, GROUP_CODE, mockSupabase, openJoined, rpcCalls, withUuids } from './supabase-mock'

// Feature 004 US1 (FR-001–FR-006, SC-004, SC-005): a configured build shows only the code screen until
// the right group code, then replaces the local calendar (backed up) with the group's.

const MAGENTA = 'rgb(181, 23, 158)'
/** Any file of the calendar screen's program, dev module or built chunk (005 gate split). */
const CALENDAR_CODE = /CalendarApp|RollingCalendar|@fullcalendar|scene-engine/

/** Every script the page fetches from now on. */
function scriptsOf(page: Page): string[] {
  const urls: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'script') urls.push(request.url())
  })
  return urls
}

/** The group's calendar on the server: two festivals and one person, none of them in `seedData`. */
const shared: AppData = withUuids({
  version: 2,
  festivals: [
    { ...festivals.nuitsSonores, id: 'paleo', name: 'Paléo Festival', startDate: '2027-06-02', endDate: '2027-06-05' },
    { ...festivals.hellfest, id: 'cabaret', name: 'Cabaret Vert', startDate: '2027-06-09', endDate: '2027-06-12' },
  ],
  people: [{ id: 'camille', name: 'Camille', color: '#7C3AED', updatedAt: stamp }],
  attendance: [{ festivalId: 'paleo', personId: 'camille', updatedAt: stamp }],
})
const [paleo, cabaret] = shared.festivals

/** A server holding `data` behind `GROUP_CODE`, on the seeded clock so lock times are stable. */
function groupServer(data: AppData = shared): FakeSupabase {
  const fake = new FakeSupabase({ now: () => SEED_NOW.getTime() })
  fake.changeCode(GROUP_CODE)
  fillFake(fake, data)
  return fake
}

async function openConfigured(page: Page, fake: FakeSupabase, options: SeedOptions = {}) {
  await seed(page, options)
  await enableSync(page)
  await mockSupabase(page, fake)
  await page.goto('/')
  await expect(page.getByTestId('code-screen')).toBeVisible()
}

const submit = (page: Page) => page.getByRole('button', { name: 'Entrer' })
const codeError = (page: Page) => page.getByTestId('code-error')

async function enter(page: Page, code: string) {
  await codeField(page).fill(code)
  await submit(page).click()
}

/** The focus ring of `locator`: an outline, or a box-shadow ring (shadcn `ring-*`). */
async function ringOf(locator: Locator) {
  return locator.evaluate((el) => {
    const s = getComputedStyle(el)
    return { outline: s.outlineStyle === 'none' ? 'none' : s.outlineColor, shadow: s.boxShadow }
  })
}

test.describe('Feature 004: code screen before the shared calendar', () => {
  // Given a configured build, a device that never joined and local festivals in the browser
  // When the app opens, and a wrong code is tried
  // Then only the code screen is in the page: no calendar, no festival name, no pull or push call
  test('the code screen hides every calendar and the app never pulls before the right code', async ({ page }) => {
    const fake = groupServer()
    await openConfigured(page, fake)
    await expect(page.getByRole('heading', { level: 1, name: 'Festivals entre copaines' })).toBeVisible()
    await expect(page.getByText('Entre le code du groupe pour voir le calendrier partagé.')).toBeVisible()
    await expect(codeField(page)).toBeFocused()
    await expect(page.locator('[data-testid="calendar"]')).toHaveCount(0)
    await expect(page.getByRole('banner')).toHaveCount(0)

    await enter(page, 'pas-le-bon-code')
    await expect(codeError(page)).toHaveText('Code incorrect')
    const text = await page.locator('body').innerText()
    for (const name of [paleo.name, cabaret.name, festivals.hellfest.name, festivals.nuitsSonores.name]) {
      expect(text).not.toContain(name)
    }
    expect(rpcCalls(fake, 'fft_check')).toHaveLength(1)
    expect(rpcCalls(fake, 'fft_pull')).toHaveLength(0)
    expect(rpcCalls(fake, 'fft_push')).toHaveLength(0)
  })

  // Given the code screen with a code typed
  // When the eye is pressed twice
  // Then the code is readable, then hidden again, and nothing was submitted
  test('the eye shows and hides the typed code', async ({ page }) => {
    const fake = groupServer()
    await openConfigured(page, fake)
    await codeField(page).fill('soleil')
    await page.getByRole('button', { name: 'Afficher le code' }).click()
    await expect(codeField(page)).toHaveAttribute('type', 'text')
    await expect(page.getByRole('button', { name: 'Masquer le code' })).toHaveAttribute('aria-pressed', 'true')
    await expect(codeField(page)).toBeFocused()
    await page.getByRole('button', { name: 'Masquer le code' }).click()
    await expect(codeField(page)).toHaveAttribute('type', 'password')
    await expect(page.getByRole('button', { name: 'Afficher le code' })).toHaveAttribute('aria-pressed', 'false')
    expect(rpcCalls(fake, 'fft_check')).toHaveLength(0)
  })

  // Given the code screen
  // When the friend submits nothing, a wrong code, a code while offline, then a code while locked
  // Then each refusal shows its own message and the field keeps the typed text
  test('empty, wrong, offline and locked attempts each explain themselves', async ({ page }) => {
    const fake = groupServer()
    await openConfigured(page, fake)

    await enter(page, '   ')
    await expect(codeError(page)).toHaveText('Le code est obligatoire')
    expect(rpcCalls(fake, 'fft_check')).toHaveLength(0)

    await enter(page, 'pas-le-bon-code')
    await expect(codeError(page)).toHaveText('Code incorrect')
    await expect(codeField(page)).toHaveValue('pas-le-bon-code')

    fake.offline = true
    await submit(page).click()
    await expect(codeError(page)).toHaveText('Pas de connexion : impossible de vérifier le code. Réessaie quand le réseau revient.')

    fake.offline = false
    fake.lockFor(900)
    await enter(page, GROUP_CODE)
    await expect(codeError(page)).toHaveText("Trop d'essais, réessaie dans 15 min")
    await expect(codeField(page)).toHaveValue(GROUP_CODE)
    await expect(page.locator('[data-testid="calendar"]')).toHaveCount(0)
  })

  // Given local festivals in the browser and the group's calendar on the server
  // When the right code is entered, then the page is reloaded
  // Then the group's festivals replace the local ones (kept in a backup), the token is stored but
  //      never the code, and the reload opens the calendar without asking for the code again
  test('the right code joins: shared festivals shown, local ones backed up, reload skips the code', async ({ page }) => {
    const fake = groupServer()
    await openConfigured(page, fake)
    await enter(page, GROUP_CODE)

    // The calendar's first mount follows the code: the test budget, not the 5 s `expect`.
    await calendarReady(page)
    await expect(bars(page, paleo.id).first()).toBeVisible()
    await expect(bars(page, cabaret.id).first()).toBeVisible()
    await expect(page.getByTestId('code-screen')).toHaveCount(0)
    await expect(bars(page, festivals.hellfest.id)).toHaveCount(0)
    await expect(bars(page, festivals.nuitsSonores.id)).toHaveCount(0)
    expect(rpcCalls(fake, 'fft_pull').length).toBeGreaterThan(0)

    const stored = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k) ?? ''])))
    expect(JSON.parse(stored['fft:sync']).token).toMatch(/^[0-9a-f]{64}$/)
    for (const value of Object.values(stored)) expect(value).not.toContain(GROUP_CODE)
    const backups = Object.keys(stored).filter((k) => k.startsWith('fft:data:backup-'))
    expect(backups).toHaveLength(1)
    expect(JSON.parse(stored[backups[0]]).festivals.map((f: { id: string }) => f.id)).toContain(festivals.hellfest.id)
    expect((await storedData(page)).festivals.map((f) => f.id).sort()).toEqual([paleo.id, cabaret.id].sort())

    await page.reload()
    await calendarReady(page)
    await expect(bars(page, paleo.id).first()).toBeVisible()
    await expect(page.getByTestId('code-screen')).toHaveCount(0)
    expect(rpcCalls(fake, 'fft_check')).toHaveLength(1)
  })

  // Given the code screen opened from the keyboard
  // When Tab is pressed twice from the focused field
  // Then focus goes field → eye → « Entrer », each with the magenta focus ring
  test('keyboard order is field, eye, « Entrer » with the magenta ring', async ({ page }) => {
    const fake = groupServer()
    await openConfigured(page, fake)
    const stops = [codeField(page), page.getByRole('button', { name: 'Afficher le code' }), submit(page)]
    for (const [i, stop] of stops.entries()) {
      if (i > 0) await page.keyboard.press('Tab')
      await expect(stop).toBeFocused()
      const ring = await ringOf(stop)
      expect(ring.outline === MAGENTA || ring.shadow.includes(MAGENTA), JSON.stringify(ring)).toBe(true)
    }
  })

  // Given a wrong code submitted with the « Entrer » button
  // When « Code incorrect » appears
  // Then the title and the field have not moved, and focus is back in the field with the text selected
  test('a refusal neither moves the card nor loses the focus', async ({ page }) => {
    const fake = groupServer()
    await openConfigured(page, fake)
    const title = page.getByRole('heading', { level: 1 })
    const before = { title: (await title.boundingBox())!.y, field: (await codeField(page).boundingBox())!.y }
    await enter(page, 'pas-le-bon-code')
    await expect(codeError(page)).toHaveText('Code incorrect')
    await expect(codeField(page)).toBeFocused()
    expect(await codeField(page).evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 15])
    expect({ title: (await title.boundingBox())!.y, field: (await codeField(page).boundingBox())!.y }).toEqual(before)
  })

  // Given the code screen, pointer resting on the eye after pressing it from the keyboard
  // When the eye has the focus
  // Then its box is vertically centred in the field and stays inside it (ring included)
  test('the focused, hovered eye stays centred inside the field', { tag: '@phone' }, async ({ page }) => {
    const fake = groupServer()
    await openConfigured(page, fake)
    const eye = page.getByRole('button', { name: 'Afficher le code' })
    await page.keyboard.press('Tab')
    await expect(eye).toBeFocused()
    await eye.hover()
    const [f, e] = [(await codeField(page).boundingBox())!, (await eye.boundingBox())!]
    expect(Math.abs(e.y + e.height / 2 - (f.y + f.height / 2))).toBeLessThanOrEqual(1)
    expect(e.y).toBeGreaterThanOrEqual(f.y - 0.5)
    expect(e.y + e.height).toBeLessThanOrEqual(f.y + f.height + 0.5)
    expect(e.x + e.width).toBeLessThanOrEqual(f.x + f.width + 0.5)
    expect(e.height).toBeGreaterThanOrEqual(44)
    expect(e.width).toBeGreaterThanOrEqual(44)
  })

  // Given the code screen with an error message on a 375 px phone (and on desktop)
  // When the page is measured
  // Then nothing overflows horizontally
  test('no horizontal scroll, error message included', { tag: '@phone' }, async ({ page }) => {
    const fake = groupServer()
    await openConfigured(page, fake)
    fake.offline = true
    await enter(page, GROUP_CODE)
    await expect(codeError(page)).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBe(0)
  })

  // Given the group's calendar holds 50 festivals and 10 people
  // When the right code is entered
  // Then everything is merged and the first bar shows within 5 s of pressing « Entrer » (SC-005)
  test('joining a 50-festival calendar shows the first bar within 5 s', async ({ page }) => {
    const big = withUuids(bigData())
    const fake = groupServer(big)
    await openConfigured(page, fake, { data: null })
    await codeField(page).fill(GROUP_CODE)
    // Enter in the field: no pointer actionability wait inside the measured time.
    const pressed = Date.now()
    await codeField(page).press('Enter')
    await expect(page.getByTestId('festival-bar').first()).toBeVisible({ timeout: 5000 })
    expect(Date.now() - pressed).toBeLessThan(5000)
    const merged = await storedData(page)
    expect(merged.festivals).toHaveLength(big.festivals.length)
    expect(merged.people).toHaveLength(big.people.length)
    expect(merged.attendance).toHaveLength(big.attendance.length)
  })
  // Given a configured build and a visitor without the code
  // When the code screen shows, and a wrong code is tried
  // Then none of the calendar's program was downloaded; it arrives only once the right code is accepted
  test('the calendar program downloads only after the right code', async ({ page }) => {
    const fake = groupServer()
    const scripts = scriptsOf(page)
    await openConfigured(page, fake)
    await enter(page, 'pas-le-bon-code')
    await expect(codeError(page)).toHaveText('Code incorrect')
    expect(scripts.length).toBeGreaterThan(0)
    expect(scripts.filter((url) => CALENDAR_CODE.test(url))).toEqual([])

    await enter(page, GROUP_CODE)
    await calendarReady(page)
    await expect(bars(page, paleo.id).first()).toBeVisible()
    expect(scripts.some((url) => CALENDAR_CODE.test(url))).toBe(true)
  })

  // Given a device that joined earlier (device pass stored)
  // When the app opens again
  // Then it goes straight to the calendar: the lazy chunk loads with no code screen in between
  test('a device that already joined opens straight on the calendar', async ({ page }) => {
    const fake = groupServer()
    const scripts = scriptsOf(page)
    await openJoined(page, fake)
    await expect(page.getByTestId('code-screen')).toHaveCount(0)
    await expect(page.getByTestId('calendar')).toBeVisible()
    expect(scripts.some((url) => CALENDAR_CODE.test(url))).toBe(true)
  })
})
