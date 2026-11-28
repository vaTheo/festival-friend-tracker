import { expect, test, type Page } from '@playwright/test'
import { festivals, seed, seedData } from './fixtures'
import {
  barEdge,
  bars,
  dayCell,
  onBar,
  sameSpotIn,
  sceneStages,
  scenesReady,
  scroller,
  scrollToWeek,
  trackSceneEngineRequests,
  type SceneStageMarker,
} from './helpers'

// T035 (003 Story 2): festival scenes on the calendar, read from the overlay root and its
// `scene-stage` markers (contracts/ui-delta.md "Festival scenes"), never from canvas pixels.
// Hellfest (Fri 18 → Mon 21 June) is the fixture festival that crosses a week boundary:
// Eurockéennes (Wed 30 June → Sat 3 July) only crosses a month boundary, so it has one stage.

const overlay = (page: Page) => page.getByTestId('scene-overlay')
const KINDS = ['dancefloor', 'circus', 'river']

async function openApp(page: Page) {
  await seed(page)
  await page.goto('/')
  await expect(bars(page, festivals.hellfest.id).first()).toBeAttached()
}

/**
 * Independent oracle of FR-011 / FR-016 / FR-017 computed from the rendered grid: every run of
 * cells in a fully visible row where one festival is the top bar, at least 72 × 56 px, must have a
 * marker of exactly that box; every marker must cover only cells its festival owns, sit below the
 * weekday header and overlap no other marker. Returns the list of violations (empty = conform).
 */
async function stageProblems(page: Page): Promise<string[]> {
  return scroller(page).evaluate((sc) => {
    type R = { left: number; top: number; right: number; bottom: number }
    const near = (a: number, b: number) => Math.abs(a - b) <= 1.5
    const header = sc.querySelector('[role=columnheader]')
    const vTop = Math.max(sc.getBoundingClientRect().top, header?.getBoundingClientRect().bottom ?? 0)
    const vBottom = sc.getBoundingClientRect().bottom
    const segments = [...sc.querySelectorAll<HTMLElement>('[data-testid="festival-bar"]')]
      .filter((el) => el.checkVisibility({ visibilityProperty: true }))
      .map((el) => ({ id: el.dataset.festivalId ?? '', r: el.getBoundingClientRect() }))
      .filter((s) => s.r.width > 0 && s.r.height > 0)
    // Owner of a cell: the bar covering its centre inside its row with the smallest top (data-model).
    const cells = [...sc.querySelectorAll<HTMLElement>('[role=cell][data-date]')].map((el, i) => {
      const r = el.getBoundingClientRect()
      const cx = (r.left + r.right) / 2
      const owner = segments
        .filter((s) => s.r.left <= cx && s.r.right >= cx && s.r.top >= r.top - 1 && s.r.bottom <= r.bottom + 1)
        .sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left)[0]
      return { date: el.dataset.date ?? '', row: Math.floor(i / 7), r, owner: owner?.id ?? null }
    })
    const markers = [...document.querySelectorAll<HTMLElement>('[data-testid="scene-stage"]')].map((el) => ({
      id: el.dataset.festivalId ?? '',
      r: el.getBoundingClientRect() as R,
    }))
    const problems: string[] = []

    for (let row = 0; row * 7 < cells.length; row++) {
      const rowCells = cells.slice(row * 7, row * 7 + 7)
      if (rowCells[0].r.top < vTop - 1 || rowCells[0].r.bottom > vBottom + 1) continue
      for (let i = 0; i < rowCells.length; ) {
        let j = i
        while (j + 1 < rowCells.length && rowCells[j + 1].owner === rowCells[i].owner) j++
        const owner = rowCells[i].owner
        const area = { left: rowCells[i].r.left, top: rowCells[i].r.top, right: rowCells[j].r.right, bottom: rowCells[i].r.bottom }
        if (owner && area.right - area.left >= 72 && area.bottom - area.top >= 56) {
          const found = markers.some(
            (m) => m.id === owner && near(m.r.left, area.left) && near(m.r.right, area.right) && near(m.r.top, area.top) && near(m.r.bottom, area.bottom),
          )
          if (!found) problems.push(`no stage for ${owner} on ${rowCells[i].date}…${rowCells[j].date}`)
        }
        i = j + 1
      }
    }

    markers.forEach((m, k) => {
      const covered = cells.filter((c) => {
        const cx = (c.r.left + c.r.right) / 2
        const cy = (c.r.top + c.r.bottom) / 2
        return cx >= m.r.left && cx <= m.r.right && cy >= m.r.top && cy <= m.r.bottom
      })
      if (covered.length === 0) {
        problems.push(`stage ${m.id} covers no day cell`)
        return
      }
      if (new Set(covered.map((c) => c.row)).size > 1) problems.push(`stage ${m.id} spans two rows`)
      const foreign = covered.filter((c) => c.owner !== m.id).map((c) => c.date)
      if (foreign.length) problems.push(`stage ${m.id} over days it is not the top bar of: ${foreign.join(', ')}`)
      const left = Math.min(...covered.map((c) => c.r.left))
      const right = Math.max(...covered.map((c) => c.r.right))
      const top = Math.min(...covered.map((c) => c.r.top))
      const bottom = Math.max(...covered.map((c) => c.r.bottom))
      if (m.r.left < left - 1.5 || m.r.right > right + 1.5 || m.r.top < top - 1.5 || m.r.bottom > bottom + 1.5)
        problems.push(`stage ${m.id} on ${covered[0].date} leaves its day cells`)
      if (m.r.top < vTop - 1.5) problems.push(`stage ${m.id} on ${covered[0].date} above the weekday header`)
      markers.slice(k + 1).forEach((o) => {
        const w = Math.min(m.r.right, o.r.right) - Math.max(m.r.left, o.r.left)
        const h = Math.min(m.r.bottom, o.r.bottom) - Math.max(m.r.top, o.r.top)
        if (w > 1.5 && h > 1.5) problems.push(`stages ${m.id} and ${o.id} overlap`)
      })
    })
    return problems
  })
}

/** Puts `monday`'s week on the top row and waits until the markers match the grid again. */
async function showWeek(page: Page, monday: string) {
  await scrollToWeek(page, monday)
  await expect.poll(() => stageProblems(page)).toEqual([])
  await scenesReady(page)
}

const stagesOf = (stages: SceneStageMarker[], id: string) =>
  stages.filter((s) => s.festivalId === id).sort((a, b) => a.segment - b.segment)

/** Marker attributes that must survive a reload (gag and jump are transient). */
function stableMarker({ festivalId, segment, kind, characters, attendeeCharacters, gagAt, box }: SceneStageMarker) {
  const round = (n: number) => Math.round(n)
  return { festivalId, segment, kind, characters, attendeeCharacters, gagAt, box: { x: round(box.x), y: round(box.y), w: round(box.width), h: round(box.height) } }
}

const attendeeCount = (festivalId: string) =>
  seedData.attendance.filter((a) => a.festivalId === festivalId).length

function skipUnlessDesktop(projectName: string) {
  test.skip(projectName !== 'desktop', 'scenes run from 768 px; the phone project is checked below')
}

/** The desktop checks, run at the project size (1280×800) and again at 1920×1080. */
function desktopScenarios() {
  test.beforeEach(async ({ page }, testInfo) => {
    skipUnlessDesktop(testInfo.project.name)
    await openApp(page)
  })

  // Given the seeded calendar on desktop
  // When the scenes report they are ready
  // Then the overlay root is decorative and the canvas lets the pointer through and mirrors it
  test('overlay and canvas expose the runtime state', async ({ page }) => {
    await expect(overlay(page)).toHaveAttribute('aria-hidden', 'true')
    await expect(page.getByTestId('calendar').getByTestId('scene-overlay')).toHaveCount(1)
    await scenesReady(page)
    const canvas = page.getByTestId('scene-canvas')
    await expect(canvas).toHaveCount(1)
    await expect(canvas).toHaveCSS('pointer-events', 'none')
    await expect(canvas).toHaveAttribute('aria-hidden', 'true')
    const states = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('[data-testid="scene-overlay"]')!
      const cv = document.querySelector<HTMLElement>('[data-testid="scene-canvas"]')!
      return {
        root: [root.dataset.sceneState, root.dataset.scenesReady],
        canvas: [cv.dataset.sceneState, cv.dataset.scenesReady],
      }
    })
    expect(states.canvas).toEqual(states.root)
  })

  // Given the seeded festivals (camping Hellfest and Eurockéennes, psytrance Hadra)
  // When each of their weeks is shown
  // Then every top-bar area of 72 × 56 px or more has its stage, of the kind the rules set
  test('stages follow the top bars with the expected kinds', async ({ page }) => {
    await showWeek(page, '2027-06-14')
    let stages = await sceneStages(page)
    for (const s of stages) expect(KINDS).toContain(s.kind)
    const hellfest = stagesOf(stages, festivals.hellfest.id)
    // Crosses the week boundary: one stage per week row, segments counted from the start week.
    expect(hellfest.map((s) => [s.segment, s.kind])).toEqual([[0, 'river'], [1, 'river']])
    expect(hellfest[1].box.y).toBeGreaterThan(hellfest[0].box.y + hellfest[0].box.height - 2)

    await showWeek(page, '2027-06-28')
    stages = await sceneStages(page)
    expect(stagesOf(stages, festivals.eurockeennes.id).map((s) => [s.segment, s.kind])).toEqual([[0, 'river']])

    await showWeek(page, '2027-07-12')
    stages = await sceneStages(page)
    expect(stagesOf(stages, festivals.hadra.id).map((s) => [s.segment, s.kind])).toEqual([[0, 'dancefloor']])

    await showWeek(page, '2027-06-07')
  })

  // Given Hellfest and Download overlapping on 20–21 June
  // When their weeks are shown
  // Then each of those day cells is under exactly one stage, Hellfest's (the top bar)
  test('overlapping festivals give one stage per day cell', async ({ page }) => {
    await showWeek(page, '2027-06-14')
    const stages = await sceneStages(page)
    for (const date of ['2027-06-20', '2027-06-21']) {
      const r = await scroller(page)
        .locator(`[role=cell][data-date="${date}"]`)
        .evaluate((el) => {
          const b = el.getBoundingClientRect()
          return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }
        })
      const over = stages.filter(
        ({ box }) => r.x >= box.x && r.x <= box.x + box.width && r.y >= box.y && r.y <= box.y + box.height,
      )
      expect(over.map((s) => s.festivalId), date).toEqual([festivals.hellfest.id])
    }
  })

  // Given a staged day cell
  // When the point below its bars is hit-tested
  // Then that element and every ancestor up to the scroller paint no background
  test('staged cells let the scene show through', async ({ page }) => {
    await showWeek(page, '2027-06-14')
    const [stage] = stagesOf(await sceneStages(page), festivals.hellfest.id)
    const painted = await page.evaluate((box) => {
      const sc = document.querySelector<HTMLElement>('[data-calendar-scroller]')!
      const x = box.x + box.width / 2
      // Lowest bar or "+N" in the stage row, so the probe lands on the cell, not on a bar.
      const lowest = Math.max(
        box.y,
        ...[...sc.querySelectorAll('[data-testid="festival-bar"], [data-testid="attendee-more"], .fc-daygrid-more-link')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.top >= box.y - 1 && r.bottom <= box.y + box.height + 1)
          .map((r) => r.bottom),
      )
      const y = (lowest + box.y + box.height) / 2
      const transparent = (c: string) => c === 'transparent' || /,\s*0\)$|\/\s*0\)$/.test(c)
      const found: string[] = []
      for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) {
        const s = getComputedStyle(el)
        if (!transparent(s.backgroundColor) || s.backgroundImage !== 'none')
          found.push(`${el.tagName.toLowerCase()}.${el.className}: ${s.backgroundColor} ${s.backgroundImage}`)
        if (el === sc) break
      }
      return found
    }, stage.box)
    expect(painted).toEqual([])
  })

  // Given Hellfest's scene behind 18–20 June
  // When the day numbers are read
  // Then a staged day's chip is a sand pill readable on the sky (R19), an unstaged one stays bare
  test('day chips on staged cells are sand pills', async ({ page }) => {
    await showWeek(page, '2027-06-14')
    const chipBg = (date: string) =>
      dayCell(page, date).locator('span.rounded-full').first().evaluate((el) => getComputedStyle(el).backgroundColor)
    // Resolved in the page, so the check holds whatever colour syntax the browser serialises.
    const sand90 = await page.evaluate(() => {
      const probe = document.createElement('i')
      probe.style.backgroundColor = 'color-mix(in oklab, var(--background) 90%, transparent)'
      document.body.append(probe)
      const value = getComputedStyle(probe).backgroundColor
      probe.remove()
      return value
    })
    expect(await chipBg('2027-06-19')).toBe(sand90)
    expect(await chipBg('2027-06-16')).toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/)
  })

  // Given the scenes of the June weeks
  // When the page is reloaded and the same week shown
  // Then every marker carries the same attributes and box
  test('reload gives identical stages', async ({ page }) => {
    await showWeek(page, '2027-06-14')
    const before = (await sceneStages(page)).map(stableMarker)
    expect(before.length).toBeGreaterThan(0)
    await page.reload()
    await expect(bars(page, festivals.hellfest.id).first()).toBeAttached()
    await showWeek(page, '2027-06-14')
    expect((await sceneStages(page)).map(stableMarker)).toEqual(before)
  })

  // Given festivals with one, two and three attendees
  // When their stages are drawn
  // Then each stage has one attendee character per attendee, capped by its character count
  test('attendee characters follow the attendees', async ({ page }) => {
    const seen = new Set<string>()
    for (const monday of ['2027-06-07', '2027-06-14', '2027-06-28', '2027-07-12']) {
      await showWeek(page, monday)
      for (const s of await sceneStages(page)) {
        seen.add(s.festivalId)
        expect(s.characters, s.festivalId).toBeGreaterThan(0)
        expect(s.attendeeCharacters, s.festivalId).toBe(Math.min(attendeeCount(s.festivalId), s.characters))
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining([festivals.hellfest.id, festivals.eurockeennes.id, festivals.hadra.id]))
  })
}

test.describe('scenes at 1280×800', desktopScenarios)

test.describe('scenes at 1920×1080', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })
  desktopScenarios()
})

// T053: scenes stay in step with editing (spec edge cases "while dragging" and "camping or music
// style edited"). Rock en Seine is seeded circus, so a move keeping it proves the scene follows the id.
test.describe('scenes follow edits', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    skipUnlessDesktop(testInfo.project.name)
    await openApp(page)
  })

  // Given Rock en Seine (Fri 27 → Sun 29 August, seeded circus)
  // When its bar is dragged to Tue 24 August (same week row, where the preview would own a stage)
  // Then during the drag its stage hides while the preview stays visible, and after the drop the
  // moved festival keeps `data-scene-kind` and its stage follows the new days
  test('moved festival keeps data-scene-kind and its stage follows the new days', async ({ page }) => {
    const id = festivals.rockEnSeine.id
    await showWeek(page, '2027-08-23')
    expect(stagesOf(await sceneStages(page), id).map((s) => [s.segment, s.kind])).toEqual([[0, 'circus']])

    const from = await onBar(page, id, '2027-08-27')
    const to = await sameSpotIn(page, from, '2027-08-27', '2027-08-24')
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 10 })
    await expect.poll(async () => stagesOf(await sceneStages(page), id).length).toBe(0)
    await expect(bars(page, id).filter({ visible: true }).first()).toBeVisible()
    await page.mouse.up()
    await expect(page.getByText('« Rock en Seine » déplacé du 24/08 au 26/08')).toBeVisible()

    await expect.poll(() => stageProblems(page)).toEqual([])
    await scenesReady(page)
    const [moved, ...rest] = stagesOf(await sceneStages(page), id)
    expect(rest).toEqual([])
    expect([moved.segment, moved.kind]).toEqual([0, 'circus'])
    const first = (await dayCell(page, '2027-08-24').boundingBox())!
    const last = (await dayCell(page, '2027-08-26').boundingBox())!
    expect(Math.abs(moved.box.x - first.x)).toBeLessThanOrEqual(1.5)
    expect(Math.abs(moved.box.x + moved.box.width - (last.x + last.width))).toBeLessThanOrEqual(1.5)
  })

  // Given Rock en Seine's circus stage on 27–29 August
  // When its start edge is stretched to Wed 25 August (the preview stays in the same week row)
  // Then the stage hides during the stretch, and after the drop covers 25–29 August, still circus
  test('stretched festival hides its stage until the drop', async ({ page }) => {
    const id = festivals.rockEnSeine.id
    await showWeek(page, '2027-08-23')
    const from = await barEdge(page, id, 'start')
    const to = await sameSpotIn(page, from, '2027-08-27', '2027-08-25')
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 10 })
    await expect.poll(async () => stagesOf(await sceneStages(page), id).length).toBe(0)
    await expect(bars(page, id).filter({ visible: true }).first()).toBeVisible()
    await page.mouse.up()
    await expect(page.getByText('« Rock en Seine » déplacé du 25/08 au 29/08')).toBeVisible()

    await expect.poll(() => stageProblems(page)).toEqual([])
    const [stretched] = stagesOf(await sceneStages(page), id)
    expect(stretched.kind).toBe('circus')
    const first = (await dayCell(page, '2027-08-25').boundingBox())!
    expect(Math.abs(stretched.box.x - first.x)).toBeLessThanOrEqual(1.5)
  })

  // Given Hadra (not camping, Psytrance: dancefloor)
  // When "Camping" is switched to oui in its form and saved
  // Then its stage turns to `river` without a reload
  test('editing camping to oui turns the stage to river', async ({ page }) => {
    const id = festivals.hadra.id
    await showWeek(page, '2027-07-12')
    expect(stagesOf(await sceneStages(page), id).map((s) => s.kind)).toEqual(['dancefloor'])

    await bars(page, id).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Modifier' }).click()
    await dialog.getByRole('switch', { name: 'Camping' }).click()
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog.getByRole('button', { name: 'Modifier' })).toBeVisible()

    await expect.poll(async () => stagesOf(await sceneStages(page), id).map((s) => s.kind)).toEqual(['river'])
    await scenesReady(page)
  })
})

test.describe('scenes on a 2× screen', () => {
  test.use({ deviceScaleFactor: 2 })

  // Given a high-density desktop screen
  // When the June and July weeks are shown
  // Then every marker box stays inside the day cells of its festival
  test('markers stay inside their cells', async ({ page }, testInfo) => {
    skipUnlessDesktop(testInfo.project.name)
    await openApp(page)
    for (const monday of ['2027-06-14', '2027-06-28', '2027-07-12']) await showWeek(page, monday)
  })
})

test.describe('scenes at 160 % zoom', () => {
  test.use({ viewport: { width: 800, height: 500 } })

  // Given a 1280×800 window zoomed to 160 % (800×500 CSS px, still at least 768 px wide)
  // When the June weeks are shown
  // Then the stages still match the top bars and stay inside their cells
  test('160 % zoom keeps stages in their cells', async ({ page }, testInfo) => {
    skipUnlessDesktop(testInfo.project.name)
    await openApp(page)
    await showWeek(page, '2027-06-14')
    expect(stagesOf(await sceneStages(page), festivals.hellfest.id).length).toBeGreaterThan(0)
  })
})

test.describe('scenes at 200 % zoom', () => {
  test.use({ viewport: { width: 640, height: 400 } })

  // Given a 1280×800 window zoomed to 200 % (640×400 CSS px, below the 768 px scene breakpoint)
  // When the June weeks are shown
  // Then no marker can leave its cells: scenes are off and no stage is drawn
  test('200 % zoom turns scenes off', async ({ page }, testInfo) => {
    skipUnlessDesktop(testInfo.project.name)
    await openApp(page)
    await scrollToWeek(page, '2027-06-14')
    await expect(overlay(page)).toHaveAttribute('data-scene-state', 'off')
    await scenesReady(page)
    // No marker at all proves none leaves its cells; the stage oracle would demand markers here.
    await expect(page.getByTestId('scene-stage')).toHaveCount(0)
  })
})

// Given the phone project (375 px)
// When the calendar has loaded and the network is idle
// Then the overlay root says off and ready, with no canvas, no stage and no engine request
test('phone: scenes stay off and the engine is never requested', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone-only contract')
  const requests = trackSceneEngineRequests(page)
  await openApp(page)
  await expect(overlay(page)).toHaveAttribute('aria-hidden', 'true')
  await expect(overlay(page)).toHaveAttribute('data-scene-state', 'off')
  await expect(overlay(page)).toHaveAttribute('data-scenes-ready', 'true')
  await page.waitForLoadState('networkidle')
  await expect(page.getByTestId('scene-canvas')).toHaveCount(0)
  await expect(page.getByTestId('scene-stage')).toHaveCount(0)
  expect(requests.map((r) => r.url)).toEqual([])
})
