import { expect, test, type Page } from '@playwright/test'
import { PERSON_COLORS } from '../../src/domain/palette'
import type { AppData, Festival, Person } from '../../src/domain/types'
import { festival as festivalOf, people, seed, stamp } from './fixtures'
import { bars, driveUntil, hoverStage, sceneStages, sceneState, scenesReady, type SceneStageMarker } from './helpers'

// 006 T110 (US1, FR-001 to FR-008): one character per attendee on exactly one segment, an empty stage
// frozen, a join walked in, a leave walked off with one extra character for about 2 s. Read from the
// `scene-stage` markers (contracts/ui.md "Calendar"), never from canvas pixels. Every festival here
// lies in the weeks shown at load (1 June 2027), so no test scrolls.

const dialog = (page: Page) => page.getByRole('dialog')

/** Théo, Léa, Sam, then twelve more friends: 15 people. */
const crowd: Person[] = [
  people.theo,
  people.lea,
  people.sam,
  ...Array.from({ length: 12 }, (_, i) => ({ id: `p-ami-${i + 4}`, name: `Ami ${i + 4}`, color: PERSON_COLORS[i], updatedAt: stamp })),
]

const festival = (id: string, name: string, startDate: string, endDate: string): Festival => festivalOf({ id, name, startDate, endDate })

/** A document of `festivals`, each with the first `counts[i]` people of the crowd coming. */
function castData(festivals: Festival[], counts: number[]): AppData {
  return {
    version: 2,
    people: crowd,
    festivals,
    attendance: festivals.flatMap((f, i) => crowd.slice(0, counts[i]).map((p) => ({ festivalId: f.id, personId: p.id, updatedAt: stamp }))),
  }
}

// Two three-day festivals per week, never overlapping, all in the rows shown at load.
const sized = [
  festival('f-zero', 'Personne ne vient', '2027-06-07', '2027-06-09'),
  festival('f-one', 'Un seul ami', '2027-06-10', '2027-06-12'),
  festival('f-three', 'Trois amis', '2027-06-14', '2027-06-16'),
  festival('f-twelve', 'Douze amis', '2027-06-17', '2027-06-19'),
  festival('f-fifteen', 'Quinze amis', '2027-06-21', '2027-06-24'),
]
const SIZES = [0, 1, 3, 12, 15]

/** Sat 5 → Tue 15 June: three week rows (2, 7 and 2 days); the full week is the widest. */
const longFestival = festival('f-long', 'Festival au long cours', '2027-06-05', '2027-06-15')

const stagesOf = (stages: SceneStageMarker[], id: string) =>
  stages.filter((s) => s.festivalId === id).sort((a, b) => a.segment - b.segment)

/** Walk, drawn and attendee characters and activity of the cast stage of `id`; null without one. */
async function castOf(page: Page, id: string) {
  const stage = (await sceneStages(page)).find((s) => s.festivalId === id && s.cast)
  return stage ? { walking: stage.walking, characters: stage.characters, attendees: stage.attendeeCharacters, active: stage.active } : null
}

/** Opens the card of `name` from the keyboard: the pointer never rests on a stage (T093). */
async function openCard(page: Page, name: string) {
  await page.getByRole('button', { name: new RegExp(name) }).first().focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page).getByRole('heading', { name })).toBeVisible()
}

/** Presses `from` in the open card and waits until its label became `to`. */
async function toggle(page: Page, from: string, to: string) {
  await dialog(page).getByRole('button', { name: from, exact: true }).click()
  await expect(dialog(page).getByRole('button', { name: to, exact: true })).toBeVisible()
}

test.describe('cast at rest (reduced motion)', () => {

  // Given festivals with 0, 1, 3, 12 and 15 attendees, each on one week row
  // When the scenes are ready
  // Then each has exactly one cast stage drawing one character per attendee, and nothing moves
  test('one character per attendee: 0, 1, 3, 12 and 15', { tag: '@phone' }, async ({ page }) => {
    await seed(page, { webgl: true, data: castData(sized, SIZES) })
    await page.goto('/')
    await expect(bars(page, 'f-fifteen').first()).toBeAttached()
    await scenesReady(page)
    await expect.poll(async () => stagesOf(await sceneStages(page), 'f-fifteen').length).toBe(1)
    await scenesReady(page)
    const stages = await sceneStages(page)
    const seen = sized.map((f) => stagesOf(stages, f.id).map((s) => [s.segment, s.cast, s.characters, s.attendeeCharacters, s.walking, s.active]))
    expect(seen).toEqual(SIZES.map((n) => [[0, true, n, n, null, false]]))
  })

  // Given a festival on three week rows (2, 7 and 2 days), two friends coming
  // When the scenes are ready
  // Then exactly one segment, the widest, carries the two characters; the others show decor only (FR-005)
  test('a festival on three rows has exactly one cast segment', { tag: '@phone' }, async ({ page }) => {
    await seed(page, { webgl: true, data: castData([longFestival], [2]) })
    await page.goto('/')
    await scenesReady(page)
    await expect.poll(async () => stagesOf(await sceneStages(page), longFestival.id).length).toBe(3)
    await scenesReady(page)
    const long = stagesOf(await sceneStages(page), longFestival.id)
    expect(long.map((s) => [s.segment, s.cast, s.characters, s.attendeeCharacters])).toEqual([
      [0, false, 0, 0],
      [1, true, 2, 2],
      [2, false, 0, 0],
    ])
  })

  // Given Théo topless with an elf hat, Léa who never chose an outfit, Sam (orange) with a 007 red shirt and a totem
  // When the scenes of their three-row festival are ready, then its card is open
  // Then the cast segment and the card stage list each drawn character's look key in cast order;
  // Léa is plain: her own colour, no item (FR-012); Sam's dot is red, read from the legacy shirt (009 R3),
  // Théo's is white; decor-only segments carry no outfits
  test('data-outfits: the look key of each drawn character', { tag: '@phone' }, async ({ page }) => {
    const data: AppData = {
      ...castData([longFestival], [3]),
      version: 4,
      people: [
        { ...people.theo, outfit: { shirt: 'bare', item: 'elf-hat' } },
        people.lea,
        { ...people.sam, outfit: { shirt: '#DC2626', item: 'totem' } },
        ...crowd.slice(3),
      ],
    }
    const expected = 'p-theo=bare|elf-hat p-lea=#16A34A|none p-sam=#DC2626|totem'
    await seed(page, { webgl: true, data })
    await page.goto('/')
    await scenesReady(page)
    await expect.poll(async () => stagesOf(await sceneStages(page), longFestival.id).length).toBe(3)
    await scenesReady(page)
    const stages = await sceneStages(page)
    expect(stagesOf(stages, longFestival.id).map((s) => s.outfits)).toEqual([null, expected, null])
    const dot = (name: string) => bars(page, longFestival.id).locator(`[data-testid="attendee-dot"][title="${name}"]`).first()
    await expect(dot('Sam')).toHaveCSS('background-color', 'rgb(220, 38, 38)')
    await expect(dot('Théo')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect(dot('Léa')).toHaveCSS('background-color', 'rgb(22, 163, 74)')
    await openCard(page, longFestival.name)
    await expect(dialog(page).getByTestId('card-stage')).toHaveAttribute('data-outfits', expected)
  })
})

// Motion allowed on the paused clock: frames and scene time advance only with `runFor` / `fastForward`.
test.describe('cast changes (motion allowed)', () => {
  test.use({ reducedMotion: 'no-preference' })

  // Given a festival nobody comes to, alone on the calendar, motion allowed
  // When its stage is drawn, then hovered
  // Then it never animates: the overlay stays still and the marker never reads active (FR-003)
  test('an empty stage stays still, even hovered', async ({ page }) => {
    const [zero] = sized
    await seed(page, { clock: 'install', webgl: true, data: castData([zero], [0]) })
    await page.goto('/')
    await driveUntil(page, () => castOf(page, zero.id), { walking: null, characters: 0, attendees: 0, active: false })
    await driveUntil(page, () => sceneState(page), 'still')
    await hoverStage(page, zero.id)
    await page.clock.runFor(500)
    expect(await sceneState(page)).toBe('still')
    expect(await castOf(page, zero.id)).toEqual({ walking: null, characters: 0, attendees: 0, active: false })
  })

  // Given Léa coming to a festival, identity Théo, motion allowed
  // When Théo presses « Je viens », then « Je ne viens plus »
  // Then his character walks in (no extra character), then walks off: one extra character for about 2 s
  test('« Je viens » walks in, cancelling walks off in about 2 s', async ({ page }) => {
    const one = sized[1]
    // Léa only: Théo (the identity) is not coming yet.
    await seed(page, { clock: 'install', webgl: true, data: { ...castData([one], [0]), attendance: [{ festivalId: one.id, personId: people.lea.id, updatedAt: stamp }] } })
    await page.goto('/')
    await driveUntil(page, () => castOf(page, one.id), { walking: null, characters: 1, attendees: 1, active: true })

    await openCard(page, one.name)
    await toggle(page, 'Je viens', 'Je ne viens plus')
    await driveUntil(page, () => castOf(page, one.id), { walking: 'in', characters: 2, attendees: 2, active: true })
    await page.clock.fastForward(2100)
    await page.clock.runFor(100)
    expect(await castOf(page, one.id)).toEqual({ walking: null, characters: 2, attendees: 2, active: true })

    await toggle(page, 'Je ne viens plus', 'Je viens')
    await driveUntil(page, () => castOf(page, one.id), { walking: 'out', characters: 2, attendees: 1, active: true })
    // Seen within 100 ms of the change: 1.6 s later the leaver still waves, 2.3 s later it is gone.
    await page.clock.fastForward(1500)
    await page.clock.runFor(100)
    expect(await castOf(page, one.id)).toEqual({ walking: 'out', characters: 2, attendees: 1, active: true })
    await page.clock.fastForward(600)
    await page.clock.runFor(100)
    expect(await castOf(page, one.id)).toEqual({ walking: null, characters: 1, attendees: 1, active: true })
  })

  // Given Théo, Léa and Sam coming, identity Théo, motion allowed
  // When Théo cancels, then Léa is unticked in « Qui vient » while Théo still walks off
  // Then both walk off: two extra characters, none vanishing at the second change (FR-008, chained change)
  test('a second cancel during a walk-off never cuts the first', async ({ page }) => {
    const three = sized[2]
    await seed(page, { clock: 'install', webgl: true, data: castData([three], [3]) })
    await page.goto('/')
    await driveUntil(page, () => castOf(page, three.id), { walking: null, characters: 3, attendees: 3, active: true })

    await openCard(page, three.name)
    await toggle(page, 'Je ne viens plus', 'Je viens')
    await driveUntil(page, () => castOf(page, three.id), { walking: 'out', characters: 3, attendees: 2, active: true })
    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    await dialog(page).getByTestId('attendee-picker').getByRole('checkbox', { name: 'Léa' }).click()
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
    await driveUntil(page, () => castOf(page, three.id), { walking: 'out', characters: 3, attendees: 1, active: true })
    // Still both walking off well after the second change: Théo's goodbye was not cut by Léa's.
    await page.clock.fastForward(1500)
    await page.clock.runFor(100)
    expect(await castOf(page, three.id)).toEqual({ walking: 'out', characters: 3, attendees: 1, active: true })
    // Both farewells over: Sam alone.
    await page.clock.fastForward(2100)
    await page.clock.runFor(100)
    expect(await castOf(page, three.id)).toEqual({ walking: null, characters: 1, attendees: 1, active: true })
  })

  // Given Théo and Léa coming, motion allowed
  // When « Qui vient » swaps Léa for Sam in one save
  // Then Sam walks in while Léa walks off: one extra character, the walk reads "out" (join and leave at once)
  test('a join and a leave at once walk both ways', async ({ page }) => {
    const three = sized[2]
    await seed(page, { clock: 'install', webgl: true, data: castData([three], [2]) })
    await page.goto('/')
    await driveUntil(page, () => castOf(page, three.id), { walking: null, characters: 2, attendees: 2, active: true })

    await openCard(page, three.name)
    await dialog(page).getByRole('button', { name: 'Choisir' }).click()
    const picker = dialog(page).getByTestId('attendee-picker')
    await picker.getByRole('checkbox', { name: 'Léa' }).click()
    await picker.getByRole('checkbox', { name: 'Sam' }).click()
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click()
    await driveUntil(page, () => castOf(page, three.id), { walking: 'out', characters: 3, attendees: 2, active: true })
    await page.clock.fastForward(2100)
    await page.clock.runFor(100)
    expect(await castOf(page, three.id)).toEqual({ walking: null, characters: 2, attendees: 2, active: true })
  })

  // Given Théo, Léa and Sam coming, motion allowed
  // When Léa is deleted from the People screen
  // Then her attendance goes with her and her character walks off like a cancel (spec edge case)
  test('a person deleted from the People screen walks off', async ({ page }) => {
    const three = sized[2]
    await seed(page, { clock: 'install', webgl: true, data: castData([three], [3]) })
    await page.goto('/')
    await driveUntil(page, () => castOf(page, three.id), { walking: null, characters: 3, attendees: 3, active: true })

    await page.getByRole('banner').getByRole('button', { name: 'Personnes' }).click()
    const sheet = page.getByRole('dialog', { name: 'Personnes' })
    await sheet.getByRole('listitem').filter({ has: page.getByText('Léa', { exact: true }) }).getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await driveUntil(page, () => castOf(page, three.id), { walking: 'out', characters: 3, attendees: 2, active: true })
    await page.clock.fastForward(2100)
    await page.clock.runFor(100)
    expect(await castOf(page, three.id)).toEqual({ walking: null, characters: 2, attendees: 2, active: true })
  })

  // Given Théo alone coming to a festival, alone on the calendar, motion allowed
  // When he presses « Je ne viens plus »
  // Then his character walks off, and after it the stage is empty and fully still (US1 scenario 5)
  test('the last cancel leaves an empty, still stage', async ({ page }) => {
    const one = sized[1]
    await seed(page, { clock: 'install', webgl: true, data: castData([one], [1]) })
    await page.goto('/')
    await driveUntil(page, () => castOf(page, one.id), { walking: null, characters: 1, attendees: 1, active: true })

    await openCard(page, one.name)
    await toggle(page, 'Je ne viens plus', 'Je viens')
    await driveUntil(page, () => castOf(page, one.id), { walking: 'out', characters: 1, attendees: 0, active: true })
    await page.clock.fastForward(2100)
    await page.clock.runFor(100)
    expect(await castOf(page, one.id)).toEqual({ walking: null, characters: 0, attendees: 0, active: false })
    expect(await sceneState(page)).toBe('still')
  })
})
