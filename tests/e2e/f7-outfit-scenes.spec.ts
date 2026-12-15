import { expect, test, type Page } from '@playwright/test'
import type { AppData, Festival, Person } from '../../src/domain/types'
import { festival as festivalOf, people, seed, stamp } from './fixtures'
import { bars, driveUntil, sceneHeads, sceneStages, scenesReady } from './helpers'

// 007 Story 3 (FR-008, FR-013, SC-003 local half, SC-006), as 009 reads it (the shirt colour is the
// person colour): a save shows on every stage of that person without reload, friends in the same colour
// are told apart by their names, a swatch moves the shirt and the dot together, topless keeps a white dot.
// Read from the `scene-stage` markers, the attendance dots and the name bubble, never from canvas pixels. Both festivals lie in the rows shown at load (1 June 2027).

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Personnes' })
const line = (page: Page, name: string) => sheet(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })

const first = festivalOf({ id: 'f-un', name: 'Premier rendez-vous', startDate: '2027-06-07', endDate: '2027-06-09' })
const second = festivalOf({ id: 'f-deux', name: 'Second rendez-vous', startDate: '2027-06-14', endDate: '2027-06-16' })
const SAVE_WITHIN_MS = 1000 // SC-003

const coming = (festival: Festival, who: readonly Person[]) => who.map((p) => ({ festivalId: festival.id, personId: p.id, updatedAt: stamp }))

function sceneData(who: Person[], ...at: Festival[][]): AppData {
  const festivals = at.flat()
  return { version: 4, people: who, festivals, attendance: festivals.flatMap((f) => coming(f, who)) }
}

/** `data-outfits` of the cast stage of each festival, in the order given. */
async function looks(page: Page, ...festivals: Festival[]) {
  const stages = await sceneStages(page)
  return festivals.map((f) => stages.find((s) => s.festivalId === f.id && s.cast)?.outfits ?? null)
}

async function openStages(page: Page, data: AppData, clock: 'fixed' | 'install' = 'fixed') {
  await seed(page, { webgl: true, data, clock })
  await page.goto('/')
  await expect(bars(page, first.id).first()).toBeAttached()
  const drawn = async () => (await looks(page, first, second)).every((l) => l !== null)
  // The paused clock draws nothing until frames are driven.
  if (clock === 'install') await driveUntil(page, drawn, true)
  else {
    await scenesReady(page)
    await expect.poll(drawn).toBe(true)
    await scenesReady(page)
  }
}

async function openPeople(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
  await expect(sheet(page)).toBeVisible()
}

/** Dresses `name` through the picker: `presses` clicks on "Accessoire : suivant", then "Enregistrer". */
async function dress(page: Page, name: string, presses: number) {
  await line(page, name).getByRole('button', { name: 'Personnage' }).click()
  const picker = page.getByTestId('outfit-picker')
  await expect(picker).toBeVisible()
  for (let i = 0; i < presses; i++) await picker.getByRole('button', { name: 'Accessoire : suivant' }).click()
  await picker.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(picker).toHaveCount(0)
}

test.describe('007 outfits in the scenes', () => {
  // Given Léa and Sam coming to two festivals, both drawn, nobody dressed
  // When Léa saves an elf hat in her picker
  // Then every stage of hers shows it within a second, Sam's look is untouched, and nothing reloaded
  test('a save shows on every stage of that person within 1 s, without reload', async ({ page }) => {
    await openStages(page, sceneData([people.lea, people.sam], [first, second]))
    expect(await looks(page, first, second)).toEqual(Array(2).fill('p-lea=#16A34A|none p-sam=#EA580C|none'))
    await page.evaluate(() => ((window as unknown as { __kept: boolean }).__kept = true))
    await openPeople(page)
    await dress(page, 'Léa', 1)
    const expected = 'p-lea=#16A34A|elf-hat p-sam=#EA580C|none'
    await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual([expected, expected])
    expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true)
  })

  // Given the same save, then a second one (topless, another item) on the same person
  // When each is saved
  // Then the stages follow every time and never fall back to the older look (robustness)
  test('a second save replaces the first on all stages', async ({ page }) => {
    await openStages(page, sceneData([people.lea], [first, second]))
    await openPeople(page)
    await dress(page, 'Léa', 1)
    await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual(Array(2).fill('p-lea=#16A34A|elf-hat'))
    await dress(page, 'Léa', 1)
    await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual(Array(2).fill('p-lea=#16A34A|mushroom-hat'))
  })

  // Given Théo and Sam, both saved in red with the totem, on the same stage
  // When the scenes run
  // Then their looks and red dots are equal (009 R3), and each name bubble carries its own name (SC-006)
  test('two friends in one outfit share the dot colour, names tell them apart', async ({ page }) => {
    const same = { shirt: '#DC2626', item: 'totem' } as const
    const data = sceneData([{ ...people.theo, outfit: same }, { ...people.sam, outfit: same }], [first], [second])
    await openStages(page, data, 'install')
    await driveUntil(page, async () => (await sceneHeads(page)).length, 4)
    expect(await looks(page, first)).toEqual(['p-theo=#DC2626|totem p-sam=#DC2626|totem'])

    const dots = bars(page, first.id).first().locator('[data-testid="attendee-dot"]')
    await expect(dots.nth(0)).toHaveCSS('background-color', 'rgb(220, 38, 38)')
    await expect(dots.nth(1)).toHaveCSS('background-color', 'rgb(220, 38, 38)')

    for (const who of [people.theo, people.sam]) {
      const head = (await sceneHeads(page)).find((h) => h.festivalId === first.id && h.personId === who.id)!
      await page.mouse.click(head.x, head.y)
      await expect(page.getByTestId('scene-name-bubble')).toHaveText(who.name)
    }
  })

  // Given Léa never dressed and Sam with a 007 red shirt, then both recoloured to Rose
  // When their colours change in the People screen
  // Then both shirts follow, Sam's 007 red included (009 R3: it read as Sam's colour); the dots follow both
  test('a later colour change moves the shirt, a 007 fixed colour included', async ({ page }) => {
    const sam: Person = { ...people.sam, outfit: { shirt: '#DC2626', item: 'none' } }
    await openStages(page, sceneData([people.lea, sam], [first], [second]))
    expect(await looks(page, first, second)).toEqual(Array(2).fill('p-lea=#16A34A|none p-sam=#DC2626|none'))
    await openPeople(page)
    for (const name of ['Léa', 'Sam']) {
      await line(page, name).getByRole('button', { name: 'Modifier' }).click()
      await sheet(page).getByRole('radio', { name: 'Rose' }).check()
      await sheet(page).getByRole('button', { name: 'Enregistrer' }).click()
      await expect(sheet(page).getByLabel('Nom')).toHaveValue('')
    }
    await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual(Array(2).fill('p-lea=#DB2777|none p-sam=#DB2777|none'))
    await page.keyboard.press('Escape')
    const dots = bars(page, first.id).first().locator('[data-testid="attendee-dot"]')
    await expect(dots.nth(0)).toHaveCSS('background-color', 'rgb(219, 39, 119)')
    await expect(dots.nth(1)).toHaveCSS('background-color', 'rgb(219, 39, 119)')
  })

  // Given Léa never dressed, coming to two festivals
  // When she picks the Rose swatch in her picker and saves, then "Torse nu" and saves
  // Then every stage and every dot follow within a second: Rose shirt and dot, then a bare torso and a white dot
  test('a swatch moves the shirt and the dot, topless stays white', async ({ page }) => {
    await openStages(page, sceneData([people.lea], [first, second]))
    await openPeople(page)
    const dots = bars(page, first.id).first().locator('[data-testid="attendee-dot"]')
    for (const [swatch, look, dot] of [
      ['Rose', 'p-lea=#DB2777|none', 'rgb(219, 39, 119)'],
      ['Torse nu', 'p-lea=bare|none', 'rgb(255, 255, 255)'],
    ] as const) {
      await line(page, 'Léa').getByRole('button', { name: 'Personnage' }).click()
      const picker = page.getByTestId('outfit-picker')
      await picker.getByRole('radio', { name: swatch }).click()
      await picker.getByRole('button', { name: 'Enregistrer' }).click()
      await expect(picker).toHaveCount(0)
      await expect.poll(() => looks(page, first, second), { timeout: SAVE_WITHIN_MS }).toEqual(Array(2).fill(look))
      await expect(dots.first()).toHaveCSS('background-color', dot, { timeout: SAVE_WITHIN_MS })
    }
  })
})
