import { expect, test, type Locator, type Page } from '@playwright/test'
import { PERSON_COLORS } from '../../src/domain/palette'
import { SCENE_KEYS, type SceneKey } from '../../src/domain/scene-pick'
import type { Person } from '../../src/domain/types'
import { castData, castFestival, castPeople, UNDER_WAY } from '../support/outfit-casts'
import { seed, stamp } from './fixtures'
import { bars, sceneStages, scenesReady } from './helpers'

// 009 SC-003 (data half) and SC-006: in every scene, ambiance and stage size (desktop row, phone row,
// card stage), each look-key shirt equals that person's dot (`bare` ↔ white). Read from the stage markers
// and the dots' computed colour, never from canvas pixels (the pixel half is `f7-pixels.spec.ts`, @scenes).
// Separate file from `f9-shirt-dot.spec.ts`: one software-GL load per test keeps each under the timeout.

const WHITE = 'rgb(255, 255, 255)'
const AMBIANCES = [
  ['Avant', 'before'],
  ['Pendant', 'during'],
  ['Après', 'after'],
] as const

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`
}
/** The dot a look-key shirt must sit beside: white for `bare`, else the shirt colour. */
const dotFor = (shirt: string) => (shirt === 'bare' ? WHITE : rgb(shirt))

const dialog = (page: Page) => page.getByRole('dialog')
const cardStage = (page: Page) => dialog(page).getByTestId('card-stage')
const cardDot = (page: Page, name: string) =>
  dialog(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) }).locator('span[aria-hidden="true"].rounded-full')
const barDot = (page: Page, festivalId: string, name: string) =>
  bars(page, festivalId).first().locator(`[data-testid="attendee-dot"][title="${name}"]`)

/** `data-outfits` as person id → look-key shirt. */
function shirtsOf(marker: string | null): Map<string, string> {
  return new Map((marker ?? '').split(' ').filter(Boolean).map((entry) => {
    const [id, look] = entry.split('=')
    return [id, look.split('|')[0]]
  }))
}

/** Every person of `who` is in the marker, and the dot found by `dotOf` matches their look-key shirt. */
async function expectShirtsMatchDots(marker: string | null, who: readonly Person[], dotOf: (name: string) => Locator) {
  const shirts = shirtsOf(marker)
  expect([...shirts.keys()].sort()).toEqual(who.map((p) => p.id).sort())
  for (const p of who) await expect(dotOf(p.name), p.name).toHaveCSS('background-color', dotFor(shirts.get(p.id)!))
}

const calendarStage = async (page: Page, festivalId: string) => (await sceneStages(page)).find((s) => s.festivalId === festivalId && s.cast)

async function open(page: Page, scene: SceneKey, who: Person[]) {
  const festivalId = castFestival(scene).id
  await seed(page, { webgl: true, data: castData(scene, who), now: UNDER_WAY })
  await page.goto('/')
  await scenesReady(page)
  await expect.poll(async () => (await calendarStage(page, festivalId))?.outfits ?? null).not.toBeNull()
  await scenesReady(page)
  return festivalId
}

async function openCard(page: Page, festivalId: string) {
  await bars(page, festivalId).first().click()
  await expect(dialog(page).getByRole('heading', { name: 'Hellfest' })).toBeVisible()
  await expect(cardStage(page)).toHaveAttribute('data-scenes-ready', 'true')
}

test.describe('scene sweep (SC-003)', { tag: '@phone' }, () => {
  // Given the legacy cast a (shirt "own", a 007 hex shirt, "bare", in turn) at one festival of scene S
  // When the calendar row (desktop or phone) and then the card stage are drawn, in each ambiance
  // Then on every stage each person's look-key shirt equals their bar dot and their card dot
  for (const scene of SCENE_KEYS) {
    test(`${scene}: each look-key shirt equals the dot, in every ambiance and stage`, async ({ page }) => {
      const who = castPeople('a')
      const festivalId = await open(page, scene, who)
      await expectShirtsMatchDots((await calendarStage(page, festivalId))!.outfits, who, (name) => barDot(page, festivalId, name))

      await openCard(page, festivalId)
      for (const [label, ambiance] of AMBIANCES) {
        await dialog(page).getByRole('radiogroup', { name: 'Ambiance' }).getByRole('radio', { name: label }).click()
        await expect(cardStage(page)).toHaveAttribute('data-ambiance', ambiance)
        await expect.poll(async () => (await calendarStage(page, festivalId))?.ambiance).toBe(ambiance)
        await scenesReady(page)
        await expect(cardStage(page)).toHaveAttribute('data-scenes-ready', 'true')
        await expectShirtsMatchDots(await cardStage(page).getAttribute('data-outfits'), who, (name) => cardDot(page, name))
        await expectShirtsMatchDots((await calendarStage(page, festivalId))!.outfits, who, (name) => barDot(page, festivalId, name))
      }
    })
  }
})

test.describe('21 colours (SC-006, Chartreuse added after 009)', { tag: '@phone' }, () => {
  // A cast of 21, one per palette colour, shirts worn: the bar shows only the dots that fit, the card all.
  const cast: Person[] = PERSON_COLORS.map((color, i) => ({
    id: `p-c${i}`,
    name: `Ami ${i + 1}`,
    color,
    updatedAt: stamp,
    outfit: { shirt: 'own', item: 'none' },
  }))
  const expectedLooks = cast.map((p) => `${p.id}=${p.color}|none`).join(' ')

  // Given 21 friends, one in each of the 21 colours, at one festival of scene S
  // When the calendar row and the card stage are drawn
  // Then each look key is `<colour>|none` on both stages and each card dot shows that colour
  for (const scene of SCENE_KEYS) {
    test(`${scene}: look key = dot = colour for each of the 21`, async ({ page }) => {
      const festivalId = await open(page, scene, cast)
      expect((await calendarStage(page, festivalId))!.outfits).toBe(expectedLooks)

      await openCard(page, festivalId)
      await expect(cardStage(page)).toHaveAttribute('data-outfits', expectedLooks)
      for (const p of cast) await expect(cardDot(page, p.name), p.name).toHaveCSS('background-color', rgb(p.color))
      // The bar's visible dots agree too (as many as fit the row).
      const shown = bars(page, festivalId).first().locator('[data-testid="attendee-dot"]')
      expect(await shown.count()).toBeGreaterThan(0)
      for (const [i, p] of cast.slice(0, await shown.count()).entries()) await expect(shown.nth(i), p.name).toHaveCSS('background-color', rgb(p.color))
    })
  }
})
