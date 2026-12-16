import { expect, test, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { festivals, people, seed, seedData, stamp } from './fixtures'
import { bars, calendarReady, holdCalendar, scrollToWeek, storedData } from './helpers'

const dialog = (page: Page) => page.getByRole('dialog')
const jazz = festivals.jazzAVienne

/** Titles of the dots on the first segment of a festival's bar. */
async function dotTitles(page: Page, festivalId: string): Promise<string[]> {
  const bar = bars(page, festivalId).first()
  // `evaluateAll` does not wait: after a `goto`/`reload` the lazy calendar may have no bar yet, and the
  // read would return [] under load. Wait for the mounted bar first (test budget, like `calendarReady`).
  await bar.waitFor()
  return bar
    .locator('[data-testid="attendee-dot"]')
    .evaluateAll((dots) => dots.map((d) => d.getAttribute('title') ?? ''))
}

/** Reloads with the calendar held, reads a festival's dots, and proves the read waited for the bar. */
async function dotTitlesAfterLateReload(page: Page, festivalId: string): Promise<string[]> {
  const calendar = await holdCalendar(page)
  await page.reload({ waitUntil: 'commit' })
  await calendar.caught
  let settled = false
  const reading = dotTitles(page, festivalId).finally(() => {
    settled = true
  })
  // A page call queued after the read: once it answers (no bar while held), a read that does not
  // wait for the bar has answered too.
  expect(await bars(page, festivalId).evaluateAll((nodes) => nodes.length)).toBe(0)
  expect(settled, 'the dot read must wait for the calendar').toBe(false)
  await calendar.release()
  return reading
}

async function openJazz(page: Page) {
  await scrollToWeek(page, '2027-07-05')
  await bars(page, jazz.id).first().click()
  await expect(dialog(page).getByRole('heading', { name: jazz.name })).toBeVisible()
}

async function closePanel(page: Page) {
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
}

test.describe('Story 4: Je viens and attendee dots', () => {
  test('no identity: "Je viens" asks who you are first, then marks you', async ({ page }) => {
    await seed(page, { me: null })
    await page.goto('/')
    await openJazz(page)
    const panel = dialog(page)
    await expect(panel.getByText('Personne pour l’instant')).toBeVisible()

    await panel.getByRole('button', { name: 'Je viens' }).click()
    await expect(panel.getByText('Qui es-tu ?')).toBeVisible()
    // Nothing saved yet.
    expect((await storedData(page)).attendance).toEqual(seedData.attendance)

    await panel.getByRole('button', { name: 'Léa' }).click()
    await expect(panel.getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
    await expect(panel.getByRole('listitem').filter({ hasText: 'Léa' })).toBeVisible()
    expect(await dotTitles(page, jazz.id)).toEqual(['Léa'])

    await closePanel(page)
    await expect(page.getByRole('button', { name: /Je suis : Léa/ })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('fft:me'))).toBe(people.lea.id)
  })

  test('two people mark themselves; unmarking removes the dot; reload keeps dots and identity', async ({
    page,
  }) => {
    await seed(page) // identity: Théo
    await page.goto('/')
    await openJazz(page)
    await dialog(page).getByRole('button', { name: 'Je viens' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je ne viens plus' })).toBeVisible()
    await closePanel(page)

    const theoDot = bars(page, jazz.id).first().locator('[data-testid="attendee-dot"][title="Théo"]')
    await expect(theoDot).toHaveCSS('background-color', 'rgb(37, 99, 235)')

    // Switch identity with the header picker.
    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    await page.getByRole('button', { name: 'Léa', exact: true }).click()
    await expect(page.getByRole('button', { name: /Je suis : Léa/ })).toBeVisible()

    await openJazz(page)
    await dialog(page).getByRole('button', { name: 'Je viens' }).click()
    const list = dialog(page).getByRole('list')
    await expect(list.getByRole('listitem')).toHaveText(['Théo', 'Léa'])
    expect(await dotTitles(page, jazz.id)).toEqual(['Théo', 'Léa'])
    await expect(
      bars(page, jazz.id).first().locator('[data-testid="attendee-dot"][title="Léa"]'),
    ).toHaveCSS('background-color', 'rgb(22, 163, 74)')

    // As Léa, press again to unmark.
    await dialog(page).getByRole('button', { name: 'Je ne viens plus' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je viens' })).toBeVisible()
    expect(await dotTitles(page, jazz.id)).toEqual(['Théo'])

    await page.reload()
    await calendarReady(page)
    await expect(page.getByRole('button', { name: /Je suis : Léa/ })).toBeVisible()
    await scrollToWeek(page, '2027-07-05')
    await expect(bars(page, jazz.id).first().locator('[data-testid="attendee-dot"]')).toHaveCount(1)
    expect(await dotTitles(page, jazz.id)).toEqual(['Théo'])
  })

  test('seeded attendance shows as dots on every segment of a bar', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await calendarReady(page)
    // Hellfest (Fri 18 to Mon 21 June) crosses two week rows; Théo and Sam are coming.
    const segments = bars(page, festivals.hellfest.id)
    await expect(segments).toHaveCount(2)
    for (const segment of await segments.all()) {
      await expect(segment.locator('[data-testid="attendee-dot"]')).toHaveCount(2)
    }
    expect(await dotTitles(page, festivals.hellfest.id)).toEqual(['Théo', 'Sam'])
    // Les Eurockéennes: all three.
    expect(await dotTitles(page, festivals.eurockeennes.id)).toEqual(['Théo', 'Léa', 'Sam'])
  })

  // Given Hellfest with Théo and Sam coming, and the calendar screen slow to load after a reload
  // When the dots are read while no bar is on the page yet
  // Then the read waits for the calendar and finds them in bar order (018 item 16: read none under load)
  test('after a reload, the dots are read once the late calendar is there', async ({ page }) => {
    await seed(page)
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().waitFor()

    expect(await dotTitlesAfterLateReload(page, festivals.hellfest.id)).toEqual(['Théo', 'Sam'])
  })

  // Given Théo unmarks himself from Hellfest on a phone, then reloads with the calendar slow to load
  // When the dots are read while no bar is on the page yet
  // Then the saved change is read off the mounted bar: Sam only
  test('on a phone, an unmark survives a reload read off the late calendar', { tag: '@phone' }, async ({ page }) => {
    await seed(page) // identity: Théo
    await page.goto('/')
    await bars(page, festivals.hellfest.id).first().click()
    await dialog(page).getByRole('button', { name: 'Je ne viens plus' }).click()
    await expect(dialog(page).getByRole('button', { name: 'Je viens' })).toBeVisible()
    await closePanel(page)
    await expect(bars(page, festivals.hellfest.id).first().locator('[data-testid="attendee-dot"]')).toHaveCount(1)

    expect(await dotTitlesAfterLateReload(page, festivals.hellfest.id)).toEqual(['Sam'])
  })

  test('many people: as many dots as fit, then "+N"', { tag: '@phone' }, async ({ page }) => {
    const crowd = Array.from({ length: 20 }, (_, i) => ({
      id: `p-${i}`,
      name: `Ami ${i + 1}`,
      color: '#2563EB',
      updatedAt: stamp,
    }))
    const data: AppData = {
      ...seedData,
      people: crowd,
      attendance: crowd.map((p) => ({ festivalId: jazz.id, personId: p.id, updatedAt: stamp })),
    }
    await seed(page, { data, me: null })
    await page.goto('/')
    await scrollToWeek(page, '2027-07-05')

    const bar = bars(page, jazz.id).first()
    const more = bar.getByTestId('attendee-more')
    await expect(more).toBeVisible()
    const shown = await bar.locator('[data-testid="attendee-dot"]').count()
    const hidden = Number((await more.innerText()).replace('+', ''))
    expect(hidden).toBeGreaterThan(0)
    expect(shown + hidden).toBe(20)

    // Every dot and the count sit inside the bar: nothing overflows.
    const box = (await bar.boundingBox())!
    for (const el of [...(await bar.locator('[data-testid="attendee-dot"]').all()), more]) {
      const b = (await el.boundingBox())!
      expect(b.x).toBeGreaterThanOrEqual(box.x - 0.5)
      expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 0.5)
      expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height + 0.5)
    }
  })
})
