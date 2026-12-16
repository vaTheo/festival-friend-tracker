import { expect, test, type Page } from '@playwright/test'
import { startOfWeek } from '../../src/domain/dates'
import { effectiveScene, SCENE_KEYS } from '../../src/domain/scene-pick'
import { festival, festivals, hellfestOnlyData, seed, seedData, type SeedOptions } from './fixtures'
import {
  barEdge,
  bars,
  dayCell,
  drag,
  driveUntil,
  hoverStage,
  onBar,
  sameSpotIn,
  sceneStages,
  sceneState,
  scenesReady,
  scroller,
  scrollToWeek,
  storedFestival,
  trackSceneEngineRequests,
  type SceneEngineRequest,
  type SceneStageMarker,
} from './helpers'

// 006 T108 (rewrites 003 f3-scenes and f3-hover): the living scenes on the calendar, read from the
// overlay root and its `scene-stage` markers (contracts/ui.md "Calendar"), never from canvas pixels.
// Each stage shows `festival.scene ?? pickScene(festival)` (T118). Hellfest (Fri 18 → Mon 21
// June, Théo and Sam) crosses a week boundary; Jazz à Vienne (Sat 10 July) has nobody coming.

const overlay = (page: Page) => page.getByTestId('scene-overlay')
// The seeded festivals have no stored scene: each stage shows the FR-028 pick, derived from the seed.
const AUTO_SCENE: Record<string, string> = Object.fromEntries(Object.values(festivals).map((f) => [f.id, effectiveScene(f)]))
const ROCK_EN_SEINE_SCENE = AUTO_SCENE[festivals.rockEnSeine.id]
const REMOVED = ['data-scene-kind', 'data-gag-at', 'data-gag', 'data-jump']

async function openApp(page: Page, options: SeedOptions = {}) {
  await seed(page, { webgl: true, ...options })
  await page.goto('/')
  await expect(bars(page, festivals.hellfest.id).first()).toBeAttached()
}

/**
 * Independent oracle computed from the rendered grid: every run of cells in a fully visible row where
 * one festival is the top bar, at least 40 × 56 px, must have a marker of exactly that box; every
 * marker covers only cells its festival owns, sits below the weekday header and overlaps no other.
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
        if (owner && area.right - area.left >= 40 && area.bottom - area.top >= 56) {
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
      if (covered.length === 0) return void problems.push(`stage ${m.id} covers no day cell`)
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
  await scenesReady(page)
  await expect.poll(() => stageProblems(page)).toEqual([])
  await scenesReady(page)
}

const stagesOf = (stages: SceneStageMarker[], id: string) =>
  stages.filter((s) => s.festivalId === id).sort((a, b) => a.segment - b.segment)

/** Marker attributes that must survive a reload. */
function stableMarker({ festivalId, segment, scene, cast, ambiance, characters, attendeeCharacters, box }: SceneStageMarker) {
  const round = (n: number) => Math.round(n)
  return { festivalId, segment, scene, cast, ambiance, characters, attendeeCharacters, box: { x: round(box.x), y: round(box.y), w: round(box.width), h: round(box.height) } }
}

const attendeeCount = (festivalId: string) => seedData.attendance.filter((a) => a.festivalId === festivalId).length

/** Names of the 003 marker attributes still present on any stage. */
async function removedAttributes(page: Page): Promise<string[]> {
  return page.locator('[data-testid="scene-stage"]').evaluateAll(
    (nodes, names) => [...new Set(nodes.flatMap((el) => names.filter((n) => el.hasAttribute(n))))],
    REMOVED,
  )
}

/** Runs `check` at another window size, then gives the shared page its project size back. */
async function atViewport(page: Page, size: { width: number; height: number }, check: () => Promise<void>) {
  const before = page.viewportSize()!
  await page.setViewportSize(size)
  try {
    await check()
  } finally {
    await page.setViewportSize(before)
  }
}

/** T129: scenes run at every width; only a mouse gesture or a resized window stays on the desktop project. */
function skipUnlessDesktop(projectName: string, why: string) {
  test.skip(projectName !== 'desktop', why)
}

const ONE_SIZE = 'the phone has one size'
const MOUSE = 'mouse drag and hover are desktop gestures'

/** The calendar checks, run at each project's size (1280×800, 375×812) and again at 1920×1080 on desktop. */
function calendarScenarios(resized = false) {
  // Cell and stage geometry change at the narrow phone width; the 1920 copies are desktop-only.
  const phone = resized ? {} : { tag: '@phone' }
  // 017: one page load for the whole block (the checks only read markers); the reload test stays last.
  test.describe.configure({ mode: 'serial' })
  let page: Page
  let engineRequests: SceneEngineRequest[] = []
  test.beforeAll(async ({ browser }, testInfo) => {
    if (resized && testInfo.project.name !== 'desktop') return
    // Not the `page` fixture, which lives for one test; the project's `use` options still apply.
    page = await browser.newPage()
    engineRequests = trackSceneEngineRequests(page)
    await openApp(page)
  })
  test.afterAll(async () => {
    await page?.context().close()
  })
  test.beforeEach(async ({}, testInfo) => {
    if (resized) skipUnlessDesktop(testInfo.project.name, ONE_SIZE)
  })

  // Given the seeded calendar on desktop
  // When the scenes report they are ready
  // Then the overlay root is decorative and the canvas lets the pointer through and mirrors it
  test('overlay and canvas expose the runtime state', async () => {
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
      return { root: [root.dataset.sceneState, root.dataset.scenesReady], canvas: [cv.dataset.sceneState, cv.dataset.scenesReady] }
    })
    expect(states.canvas).toEqual(states.root)
  })

  // Given the seeded festivals, all after "today" (1 June 2027)
  // When their weeks are shown
  // Then every top-bar area has its stage with its automatic scene, "before", with none of the 003 markers
  test('stages follow the top bars, automatic scene, before ambiance, no 003 marker', async () => {
    await showWeek(page, '2027-06-14')
    let stages = await sceneStages(page)
    expect(stages.length).toBeGreaterThan(1)
    for (const s of stages) expect([s.scene, s.ambiance], s.festivalId).toEqual([AUTO_SCENE[s.festivalId], 'before'])
    const hellfest = stagesOf(stages, festivals.hellfest.id)
    // Crosses the week boundary: one stage per week row, segments counted from the start week.
    expect(hellfest.map((s) => s.segment)).toEqual([0, 1])
    expect(hellfest[1].box.y).toBeGreaterThan(hellfest[0].box.y + hellfest[0].box.height - 2)
    expect(await removedAttributes(page)).toEqual([])

    await showWeek(page, '2027-07-12')
    stages = await sceneStages(page)
    expect(stagesOf(stages, festivals.hadra.id).map((s) => [s.segment, s.scene])).toEqual([[0, AUTO_SCENE[festivals.hadra.id]]])
    expect(await removedAttributes(page)).toEqual([])
  })

  // Given Hellfest on two rows (Fri–Sun, then Mon), both wide enough for a cast
  // When "today" is before the festival
  // Then the widest segment carries the cast, the other one is decor only (FR-005, R12)
  test('one segment carries the cast: one character per attendee, decor elsewhere', phone, async () => {
    await showWeek(page, '2027-06-14')
    const hellfest = stagesOf(await sceneStages(page), festivals.hellfest.id)
    expect(hellfest.map((s) => [s.segment, s.cast, s.characters, s.attendeeCharacters])).toEqual([
      [0, true, 2, 2],
      [1, false, 0, 0],
    ])
    for (const s of hellfest) expect([s.walking, s.reaction]).toEqual([null, null])
  })

  // Given Hellfest and Download overlapping on 20–21 June
  // When their weeks are shown
  // Then each of those day cells is under exactly one stage, Hellfest's (the top bar)
  test('overlapping festivals give one stage per day cell', phone, async () => {
    await showWeek(page, '2027-06-14')
    const stages = await sceneStages(page)
    for (const date of ['2027-06-20', '2027-06-21']) {
      const r = await center(page, date)
      const over = stages.filter(({ box }) => r.x >= box.x && r.x <= box.x + box.width && r.y >= box.y && r.y <= box.y + box.height)
      expect(over.map((s) => s.festivalId), date).toEqual([festivals.hellfest.id])
    }
  })

  // Given a staged day cell
  // When the point below its bars is hit-tested
  // Then that element and every ancestor up to the scroller paint no background
  test('staged cells let the scene show through', phone, async () => {
    await showWeek(page, '2027-06-14')
    const [stage] = stagesOf(await sceneStages(page), festivals.hellfest.id)
    const painted = await page.evaluate((box) => {
      const sc = document.querySelector<HTMLElement>('[data-calendar-scroller]')!
      const x = box.x + box.width / 2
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
  // Then a staged day's chip is a sand pill readable on the sky, an unstaged one stays bare
  test('day chips on staged cells are sand pills', phone, async () => {
    await showWeek(page, '2027-06-14')
    const chipBg = (date: string) =>
      dayCell(page, date).locator('span.rounded-full').first().evaluate((el) => getComputedStyle(el).backgroundColor)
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

  // Given festivals with zero to three attendees
  // When their weeks are shown
  // Then each festival seen has at most one cast stage, and it draws exactly its attendees
  // Jazz à Vienne lasts one day: on a phone its 53 px stage keeps the decor, its cast is in the card only (R12).
  test('characters follow the attendees', phone, async ({}, testInfo) => {
    const seen = new Set<string>()
    for (const monday of ['2027-06-07', '2027-06-14', '2027-06-28', '2027-07-05', '2027-07-12']) {
      await showWeek(page, monday)
      const stages = await sceneStages(page)
      for (const id of new Set(stages.map((s) => s.festivalId))) {
        const casts = stagesOf(stages, id).filter((s) => s.cast)
        expect(casts.length, id).toBeLessThanOrEqual(1)
        for (const s of casts) {
          seen.add(id)
          expect([s.characters, s.attendeeCharacters], id).toEqual([attendeeCount(id), attendeeCount(id)])
        }
        for (const s of stagesOf(stages, id).filter((s) => !s.cast)) expect(s.characters, id).toBe(0)
      }
    }
    const phone = testInfo.project.name === 'phone'
    const casts = [festivals.hellfest.id, festivals.eurockeennes.id, festivals.hadra.id, ...(phone ? [] : [festivals.jazzAVienne.id])]
    expect([...seen]).toEqual(expect.arrayContaining(casts))
    if (phone) expect(seen.has(festivals.jazzAVienne.id)).toBe(false)
  })

  if (!resized) {
    // Given reduced motion (the project default)
    // When the scenes are ready
    // Then they are still, with every character drawn
    test('reduced motion: still scenes, every character kept', async () => {
      await showWeek(page, '2027-06-14')
      await expect.poll(() => sceneState(page)).toBe('still')
      const hellfest = stagesOf(await sceneStages(page), festivals.hellfest.id)
      expect(hellfest.map((s) => [s.characters, s.active])).toEqual([[2, false], [0, false]])
    })

    // Given the phone project (375 px), scenes on every width since T129 (FR-032)
    // When the calendar has loaded
    // Then the engine is requested, one canvas draws, Hellfest's three-day segment carries the cast and its
    // one-day segment (about 53 px, under MIN_CAST_WIDTH) shows the decor only
    test('phone: scenes draw, narrow segments keep the decor only', { tag: '@phone' }, async ({}, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'phone-only contract')
      await showWeek(page, '2027-06-14')
      await expect(overlay(page)).toHaveAttribute('aria-hidden', 'true')
      await expect(page.getByTestId('scene-canvas')).toHaveCount(1)
      expect(engineRequests.length).toBeGreaterThan(0)
      const hellfest = stagesOf(await sceneStages(page), festivals.hellfest.id)
      expect(hellfest.map((s) => [s.segment, s.cast, s.characters])).toEqual([
        [0, true, 2],
        [1, false, 0],
      ])
      expect(hellfest[1].box.width).toBeLessThan(90)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    })

    // Given a 1280×800 window zoomed to 160 % (800×500 CSS px)
    // When the June weeks are shown
    // Then the stages still match the top bars and stay inside their cells
    test('160 % zoom keeps stages in their cells', async ({}, testInfo) => {
      skipUnlessDesktop(testInfo.project.name, ONE_SIZE)
      await atViewport(page, { width: 800, height: 500 }, async () => {
        await showWeek(page, '2027-06-14')
        expect(stagesOf(await sceneStages(page), festivals.hellfest.id).length).toBeGreaterThan(0)
      })
    })

    // Given a 1280×800 window zoomed to 200 % (640×400 CSS px, the old 768 px breakpoint is gone, T129)
    // When the June weeks are shown
    // Then scenes still draw and their stages stay inside their cells
    test('200 % zoom keeps the scenes on', async ({}, testInfo) => {
      skipUnlessDesktop(testInfo.project.name, ONE_SIZE)
      await atViewport(page, { width: 640, height: 400 }, async () => {
        await showWeek(page, '2027-06-14')
        await expect(overlay(page)).not.toHaveAttribute('data-scene-state', /off|unsupported/)
        expect(stagesOf(await sceneStages(page), festivals.hellfest.id).length).toBeGreaterThan(0)
      })
    })
  }

  // Given the scenes of the June weeks
  // When the page is reloaded and the same week shown
  // Then every marker carries the same attributes and box
  test('reload gives identical stages', async () => {
    await showWeek(page, '2027-06-14')
    const before = (await sceneStages(page)).map(stableMarker)
    expect(before.length).toBeGreaterThan(0)
    await page.reload()
    await expect(bars(page, festivals.hellfest.id).first()).toBeAttached()
    await showWeek(page, '2027-06-14')
    expect((await sceneStages(page)).map(stableMarker)).toEqual(before)
  })
}

async function center(page: Page, date: string) {
  return dayCell(page, date).evaluate((el) => {
    const b = el.getBoundingClientRect()
    return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }
  })
}

test.describe('scenes at the project size', () => calendarScenarios())

test.describe('scenes at 1920×1080', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })
  calendarScenarios(true)
})

// Given "today" on Monday 21 June: Hellfest's last day, Download's second, Nuits sonores over
// When their weeks are shown
// Then the ambiance follows the dates, and Hellfest's cast is on today's segment though it is the narrower
// one; on a phone that one-day segment (53 px) is under MIN_CAST_WIDTH, so the cast stays on the widest (R12)
test('ambiance and cast segment follow today', { tag: '@phone' }, async ({ page }, testInfo) => {
  await openApp(page, { now: new Date(2027, 5, 21, 12, 0, 0) })
  await showWeek(page, '2027-06-07')
  expect(stagesOf(await sceneStages(page), festivals.nuitsSonores.id).map((s) => s.ambiance)).toEqual(['after'])
  await showWeek(page, '2027-06-14')
  const stages = await sceneStages(page)
  const hellfest = stagesOf(stages, festivals.hellfest.id)
  const onToday = testInfo.project.name !== 'phone'
  expect(hellfest.map((s) => [s.segment, s.ambiance, s.cast])).toEqual([
    [0, 'during', !onToday],
    [1, 'during', onToday],
  ])
  expect(stagesOf(stages, festivals.eurockeennes.id).map((s) => s.ambiance)).toEqual(['before'])
})

// 006 R8: a stage with friends moves on the ambient beat without any hover; an empty one never does.
test.describe('motion allowed', () => {
  test.use({ reducedMotion: 'no-preference' })

  // Given the calendar with motion allowed and the pointer off the stages
  // When the scenes are ready
  // Then the stages with friends animate (running), the decor-only segment and the empty festival stay still
  test('friends animate without hover, empty stages stay still even hovered', { tag: '@phone' }, async ({ page }, testInfo) => {
    // Paused clock: on a real clock a busy runner's late frames send the governor to still for good (CI, 017).
    await openApp(page, { clock: 'install' })
    await page.mouse.move(1, 1)
    await scrollToWeek(page, '2027-06-14')
    await driveUntil(page, () => stageProblems(page), [])
    await driveUntil(page, async () => stagesOf(await sceneStages(page), festivals.hellfest.id).map((s) => s.active), [true, false])
    await driveUntil(page, () => sceneState(page), 'running')
    await expect(page.getByTestId('scene-canvas')).toHaveAttribute('data-scene-detail', '0')

    await scrollToWeek(page, '2027-07-05')
    const jazz = festivals.jazzAVienne.id
    await driveUntil(page, async () => stagesOf(await sceneStages(page), jazz).length > 0 && (await stageProblems(page)).length === 0, true)
    await hoverStage(page, jazz)
    // Phone: the one-day stage is decor only (R12), still a stage that never animates.
    const cast = testInfo.project.name !== 'phone'
    await driveUntil(page, async () => stagesOf(await sceneStages(page), jazz).map((s) => [s.cast, s.characters, s.active]), [[cast, 0, false]])
  })

  // Given Hellfest alone, its stage animated under the pointer
  // When its bar is clicked, and later dragged a week later from the hovered stage
  // Then the card opens, and the drag moves the festival: the scenes never take the pointer from FullCalendar
  test('hovering a stage keeps bar clicks and drags working', async ({ page }, testInfo) => {
    skipUnlessDesktop(testInfo.project.name, MOUSE)
    const id = festivals.hellfest.id
    await openApp(page, { data: hellfestOnlyData })
    await scenesReady(page)
    await hoverStage(page, id, 0)
    await bars(page, id).first().click()
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Hellfest' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()

    await hoverStage(page, id, 0)
    const from = await onBar(page, id, '2027-06-18')
    await drag(page, from, await sameSpotIn(page, from, '2027-06-18', '2027-06-25'), 3)
    await expect.poll(async () => (await storedFestival(page, id)).startDate).toBe('2027-06-25')
  })
})

// Spec edge case "while dragging": the moved festival's stage hides during the drag, then follows it.
test.describe('scenes follow edits', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    skipUnlessDesktop(testInfo.project.name, MOUSE)
    await openApp(page)
  })

  // Given Rock en Seine (Fri 27 → Sun 29 August)
  // When its bar is dragged to Tue 24 August
  // Then its stage hides during the drag, and after the drop follows the new days, same scene and cast
  test('a moved festival keeps its scene and its stage follows the new days', async ({ page }) => {
    const id = festivals.rockEnSeine.id
    await showWeek(page, '2027-08-23')
    expect(stagesOf(await sceneStages(page), id).map((s) => [s.segment, s.scene, s.cast])).toEqual([[0, ROCK_EN_SEINE_SCENE, true]])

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
    expect([moved.segment, moved.scene, moved.cast, moved.characters]).toEqual([0, ROCK_EN_SEINE_SCENE, true, 1])
    const first = (await dayCell(page, '2027-08-24').boundingBox())!
    const last = (await dayCell(page, '2027-08-26').boundingBox())!
    expect(Math.abs(moved.box.x - first.x)).toBeLessThanOrEqual(1.5)
    expect(Math.abs(moved.box.x + moved.box.width - (last.x + last.width))).toBeLessThanOrEqual(1.5)
  })

  // Given Rock en Seine's stage on 27–29 August
  // When its start edge is stretched to Wed 25 August
  // Then the stage hides during the stretch, and after the drop covers 25–29 August
  test('a stretched festival hides its stage until the drop', async ({ page }) => {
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
    expect(stretched.scene).toBe('living-festival')
    const first = (await dayCell(page, '2027-08-25').boundingBox())!
    expect(Math.abs(stretched.box.x - first.x)).toBeLessThanOrEqual(1.5)
  })
})

test.describe('scenes on a 2× screen', () => {
  test.use({ deviceScaleFactor: 2 })

  // Given a high-density desktop screen
  // When the June and July weeks are shown
  // Then every marker box stays inside the day cells of its festival
  test('markers stay inside their cells', async ({ page }, testInfo) => {
    skipUnlessDesktop(testInfo.project.name, ONE_SIZE)
    await openApp(page)
    for (const monday of ['2027-06-14', '2027-06-28', '2027-07-12']) await showWeek(page, monday)
  })
})

// One festival per scene key, all stored with that choice (the first one is Hellfest, across two weeks).
const STORED_SCENES = SCENE_KEYS.map((scene, i) => {
  const [startDate, endDate] = [
    ['2027-06-18', '2027-06-21'],
    ['2027-06-14', '2027-06-15'],
    ['2027-06-16', '2027-06-17'],
    ['2027-06-22', '2027-06-23'],
    ['2027-06-24', '2027-06-25'],
    ['2027-06-26', '2027-06-27'],
    ['2027-06-29', '2027-06-30'],
  ][i]
  const f = i === 0 ? festivals.hellfest : festival({ id: `f-scene-${scene}`, name: `Scène ${scene}`, startDate, endDate })
  return { ...f, scene }
})

// Given one festival stored with each of the seven scene keys (Hellfest across two weeks)
// When the calendar shows each festival's week
// Then every stage of each festival carries exactly its key (the stored choice wins over Automatique)
test('stored scene choice: each key on every stage of its festival', async ({ page }) => {
  await openApp(page, { data: { ...hellfestOnlyData, version: 3, festivals: STORED_SCENES } })
  for (const { id, scene, startDate } of STORED_SCENES) {
    await test.step(`${scene} on every stage of the festival`, async () => {
      await showWeek(page, startOfWeek(startDate))
      const stages = stagesOf(await sceneStages(page), id)
      expect(stages.length).toBeGreaterThan(0)
      expect(stages.map((s) => s.scene)).toEqual(stages.map(() => scene))
    })
  }
})
