import { expect, test, type Page } from '@playwright/test'
import type { Person } from '../../src/domain/types'
import { castData, castFestival, castPeople, UNDER_WAY } from '../support/outfit-casts'
import { seed } from './fixtures'
import { bars, sceneStages, scenesReady } from './helpers'

// 009 US4 (FR-009, SC-005), "007 data": a document written by 007 (hex shirts, "own", "bare") is read as
// colours without touching the device: `fft:data` stays byte for byte, no backup, nothing queued. The
// legacy cast is `tests/support/outfit-casts.ts`; each row of contracts/storage.md "Migration table" is
// read from the attendance dots and the look keys. Separate file from `f9-shirt-dot.spec.ts` (other lane).

const SCENE = 'camp'
const festivalId = castFestival(SCENE).id

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`
}
const WHITE = 'rgb(255, 255, 255)'

const dotsOf = (page: Page) => bars(page, festivalId).first().locator('[data-testid="attendee-dot"]')

async function open(page: Page, raw: string) {
  await seed(page, { webgl: true, rawData: raw, now: UNDER_WAY })
  await page.goto('/')
  await expect(bars(page, festivalId).first()).toBeAttached()
  await scenesReady(page)
}

/** What the device holds under `fft:data`, the backup keys and the queued changes. */
const storage = (page: Page) =>
  page.evaluate(() => {
    const sync = localStorage.getItem('fft:sync')
    return {
      data: localStorage.getItem('fft:data'),
      backups: Object.keys(localStorage).filter((k) => k.startsWith('fft:data:backup-')),
      queue: sync ? (JSON.parse(sync) as { queue: unknown[] }).queue : [],
    }
  })

const castStageLooks = async (page: Page) => (await sceneStages(page)).find((s) => s.festivalId === festivalId && s.cast)?.outfits

test.describe('007 data', () => {
  // Given the legacy cast (own, a 007 hex shirt differing from the colour, bare, in turn)
  // When the app loads it and the scenes are ready
  // Then every dot shows the shirt colour (white when bare), and the device holds the same string,
  // no backup and an empty queue. Cast a only (017): cast b's dots are the same colours, since they
  // depend on `shirtOf(i)` alone, never on the item.
  test('legacy cast a: read as colours, nothing rewritten', async ({ page }) => {
    const who = castPeople('a')
    const raw = JSON.stringify(castData(SCENE, who))
    await open(page, raw)

    const expected = who.map((p) => (p.outfit?.shirt === 'bare' ? WHITE : rgb(p.outfit?.shirt === 'own' ? p.color : p.outfit!.shirt)))
    await expect(dotsOf(page)).toHaveCount(who.length)
    for (const [i, colour] of expected.entries()) await expect(dotsOf(page).nth(i)).toHaveCSS('background-color', colour)

    expect(await storage(page)).toEqual({ data: raw, backups: [], queue: [] })
  })

  // Given one person per row of the migration table (storage contract)
  // When the scenes are ready
  // Then dots and look keys show what the table says, and `fft:data` is still the seeded string
  test('each migration row is read as the table says', async ({ page }) => {
    const base = castPeople('a').map((p) => ({ ...p, color: '#16A34A' }))
    const withOutfit = (i: number, outfit: unknown): Person => ({ ...base[i], outfit } as Person)
    const people: Person[] = [
      { ...base[0], outfit: undefined },
      withOutfit(1, { shirt: 'own', item: 'none' }),
      withOutfit(2, { shirt: '#16a34a', item: 'none' }),
      withOutfit(3, { shirt: '#DC2626', item: 'none' }),
      withOutfit(4, { shirt: 'bare', item: 'none' }),
      withOutfit(5, { shirt: '#123456', item: 'none' }),
      withOutfit(6, { shirt: 'plaid', item: 'none' }),
      withOutfit(7, { item: 'none' }),
      withOutfit(8, 'not an outfit'),
    ]
    const raw = JSON.stringify(castData(SCENE, people))
    await open(page, raw)

    const green = '#16A34A'
    const rows: [string, string][] = [
      [green, `${green}|none`],
      [green, `${green}|none`],
      [green, `${green}|none`],
      ['#DC2626', '#DC2626|none'],
      [WHITE, 'bare|none'],
      [green, `${green}|none`],
      [green, `${green}|none`],
      [green, `${green}|none`],
      [green, `${green}|none`],
    ].map(([dot, look]) => [dot.startsWith('#') ? rgb(dot) : dot, look])
    await expect(dotsOf(page)).toHaveCount(people.length)
    for (const [i, [dot]] of rows.entries()) await expect(dotsOf(page).nth(i)).toHaveCSS('background-color', dot)
    expect(await castStageLooks(page)).toBe(people.map((p, i) => `${p.id}=${rows[i][1]}`).join(' '))

    expect(await storage(page)).toEqual({ data: raw, backups: [], queue: [] })
  })
})
