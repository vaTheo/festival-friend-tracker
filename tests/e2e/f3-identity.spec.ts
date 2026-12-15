import { expect, test, type Locator, type Page } from '@playwright/test'
import { festivals, people, seed, seedData } from './fixtures'
import { bars, dayCell, scroller } from './helpers'
import { dotColour } from '../../src/domain/outfit'

// T020 (003 Story 1): the Golden Hour identity, read from computed styles (contracts/ui-delta.md
// "Visual identity"). Colours compared as computed `rgb()` strings, values from golden-hour.ts.

const DUSK = 'rgb(61, 26, 58)'
const SUN = 'rgb(255, 201, 60)'
const SAND = 'rgb(255, 241, 220)'
const INK = 'rgb(43, 15, 46)'
const MAGENTA = 'rgb(181, 23, 158)'
const TERRACOTTA_DEEP = 'rgb(169, 68, 48)'
const HEX = /^#[0-9A-F]{6}$/

const dialog = (page: Page) => page.getByRole('dialog')

/** `#RRGGBB` → the `rgb(r, g, b)` string `getComputedStyle` returns. */
function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

/** Opaque = alpha 1; computed colours are `rgb()`, `rgba()`, `oklab(… / a)` or `color(… / a)`. */
function alphaOf(color: string): number {
  if (color === 'transparent') return 0
  const slash = /\/\s*([\d.]+)(%?)\s*\)$/.exec(color)
  if (slash) return Number(slash[1]) / (slash[2] ? 100 : 1)
  const rgba = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/.exec(color)
  return rgba ? Number(rgba[1]) : 1
}

/** SC-005: neither the page nor the open panel scrolls sideways. */
async function expectNoHorizontalScroll(page: Page, panel?: Locator) {
  const doc = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(doc.scroll).toBeLessThanOrEqual(doc.client)
  if (!panel) return
  const own = await panel.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
  expect(own.scroll).toBeLessThanOrEqual(own.client)
}

async function openApp(page: Page) {
  await seed(page)
  await page.goto('/')
  await expect(bars(page, festivals.hellfest.id).first()).toBeVisible()
}

async function expectHeader(page: Page, isPhone: boolean) {
  const header = page.getByRole('banner')
  await expect(header).toHaveCSS('background-color', DUSK)
  const title = page.getByRole('heading', { name: 'Festivals entre copaines' })
  expect(await title.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Shrikhand')

  const mandalas = page.getByTestId('header-mandala')
  if (!isPhone) await expect(mandalas.first()).toBeVisible()
  // Below 700 px the mandala may be absent or hidden, never visible; always decorative.
  const found = await mandalas.evaluateAll((nodes) =>
    nodes.map((el) => ({
      tag: el.tagName.toLowerCase(),
      hidden: el.getAttribute('aria-hidden'),
      visible: el.checkVisibility(),
    })),
  )
  if (!isPhone) expect(found.length).toBeGreaterThan(0)
  for (const m of found) {
    expect(m).toMatchObject({ tag: 'svg', hidden: 'true' })
    if (isPhone) expect(m.visible).toBe(false)
  }
}

async function expectTodayChip(page: Page) {
  const chip = dayCell(page, '2027-06-01').locator('[data-today="true"]')
  await expect(chip).toHaveCount(1)
  const paint = await chip.evaluate((el) => {
    const s = getComputedStyle(el)
    return { color: s.backgroundColor, image: s.backgroundImage }
  })
  // A flat sun disc or the radial sun gradient of R19: either way the sun colour paints it.
  expect(paint.color === SUN || paint.image.includes(SUN)).toBe(true)
  // Only today's chip carries the flag.
  await expect(scroller(page).locator('[data-today="true"]')).toHaveCount(1)
}

async function expectBars(page: Page) {
  const all = page.getByTestId('festival-bar')
  await expect(all.first()).toBeVisible()
  const read = await all.evaluateAll((nodes) =>
    (nodes as HTMLElement[]).map((el) => {
      // The name sits in the leaf whose text is the bar title; the bar root is the fallback.
      const name =
        [...el.querySelectorAll<HTMLElement>('*')].find(
          (n) => n.childElementCount === 0 && n.textContent === el.title,
        ) ?? el
      return {
        id: el.dataset.festivalId,
        from: el.dataset.barFrom ?? '',
        to: el.dataset.barTo ?? '',
        text: el.dataset.barText ?? '',
        color: getComputedStyle(name).color,
      }
    }),
  )
  expect(read.length).toBeGreaterThan(0)
  for (const bar of read) {
    expect(bar.from, `data-bar-from of ${bar.id}`).toMatch(HEX)
    expect(bar.to, `data-bar-to of ${bar.id}`).toMatch(HEX)
    expect(bar.text, `data-bar-text of ${bar.id}`).toMatch(HEX)
    expect(bar.color, `name colour of ${bar.id}`).toBe(hexToRgb(bar.text))
  }
}

async function expectDots(page: Page) {
  const dots = page.getByTestId('attendee-dot')
  await expect(dots.first()).toBeVisible()
  const read = await dots.evaluateAll((nodes) =>
    nodes.map((el) => {
      const s = getComputedStyle(el)
      return {
        title: el.getAttribute('title'),
        bg: s.backgroundColor,
        ring: `${s.boxShadow} ${s.outlineStyle} ${s.outlineColor}`,
        border: `${s.borderTopWidth} ${s.borderTopColor}`,
      }
    }),
  )
  // 009: a dot shows the dot colour (the person colour, white when topless), not always `Person.color`.
  const colorOf = new Map(Object.values(people).map((p) => [p.name as string, hexToRgb(dotColour(p))]))
  for (const dot of read) {
    expect(dot.bg, `dot of ${dot.title}`).toBe(colorOf.get(dot.title ?? ''))
    // Contract: a sand ring around every dot, so it reads on any bar gradient.
    expect(dot.ring, `ring of ${dot.title}`).toContain(SAND)
    // A white dot also draws a 1 px ink border (FR-003).
    if (dot.bg === 'rgb(255, 255, 255)') expect(dot.border, `border of ${dot.title}`).toBe(`1px ${INK}`)
  }
}

async function cellBackground(page: Page, date: string): Promise<string> {
  return dayCell(page, date).evaluate((el) => getComputedStyle(el).backgroundColor)
}

async function expectWeekendTint(page: Page) {
  // 5–6 June: no festival; 12–13 June: Nuits sonores; 2–3 June: weekdays without festival.
  const weekday = await cellBackground(page, '2027-06-02')
  const covered = await cellBackground(page, '2027-06-12')
  for (const date of ['2027-06-05', '2027-06-06']) {
    const tint = await cellBackground(page, date)
    expect(alphaOf(tint), `weekend ${date} is tinted`).toBeGreaterThan(0)
    expect(tint, `weekend ${date} differs from a weekday`).not.toBe(weekday)
    expect(tint, `weekend ${date} differs from a weekend with a festival`).not.toBe(covered)
  }
}

async function expectWeekdayHeader(page: Page) {
  const read = await scroller(page)
    .locator('[role=columnheader]')
    .evaluateAll((nodes) =>
      nodes.map((el) => {
        // The visible label is the aria-hidden part; the full day name is for screen readers.
        let label: Element = el.querySelector('[aria-hidden=true]') ?? el
        while (label.firstElementChild) label = label.firstElementChild
        // Opaque = some element from the header cell up to its sticky row paints a solid colour.
        const fills: string[] = []
        let node: Element | null = el
        while (node && !node.hasAttribute('data-calendar-scroller')) {
          fills.push(getComputedStyle(node).backgroundColor)
          if (getComputedStyle(node).position === 'sticky') break
          node = node.parentElement
        }
        return {
          day: el.textContent ?? '',
          color: getComputedStyle(label).color,
          fills,
          sticky: node !== null && getComputedStyle(node).position === 'sticky',
        }
      }),
    )
  expect(read).toHaveLength(7)
  for (const h of read) {
    const weekend = /samedi|dimanche/.test(h.day)
    if (weekend) expect(h.color, h.day).toBe(TERRACOTTA_DEEP)
    else expect(h.color, h.day).not.toBe(TERRACOTTA_DEEP)
    expect(h.sticky, `${h.day} header is sticky`).toBe(true)
    expect(h.fills.some((c) => alphaOf(c) === 1), `${h.day} header is opaque: ${h.fills.join(' | ')}`).toBe(true)
  }
}

/** Calendar checks run at 1280×800 and 1920×1080, the @phone ones at 375×812 too; one test each, so each reports its own red. */
const CALENDAR_CHECKS: [string, (page: Page, isPhone: boolean) => Promise<void>][] = [
  ['the header is dusk with a Shrikhand title and a decorative mandala', expectHeader],
  ["today's chip is a sun disc flagged data-today", expectTodayChip],
  ['each bar exposes its colours and its name uses data-bar-text', expectBars],
  ['each dot keeps the exact person colour inside a sand ring', expectDots],
  ['weekend cells without festival are tinted', expectWeekendTint],
  ['weekend labels are terracotta deep on an opaque sticky header', expectWeekdayHeader],
]
// Phone differs for these two: the mandala hides, and the dot ring is thinner below `sm` (FestivalBar).
const PHONE_CHECKS = new Set([expectHeader, expectDots])

test.describe('Golden Hour identity', () => {
  for (const [title, check] of CALENDAR_CHECKS) {
    test(title, PHONE_CHECKS.has(check) ? { tag: '@phone' } : {}, async ({ page }, testInfo) => {
      // Given the seeded calendar on 1 June 2027
      // When it opens
      // Then this part of the identity shows in the computed styles
      await openApp(page)
      await check(page, testInfo.project.name === 'phone')
    })
  }

  test('the "+N" popover has an opaque surface', async ({ page }) => {
    // Given eight festivals on 20 June, more than a row can show
    // When "+N" is opened
    // Then the popover paints a solid background, the calendar cannot show through it
    const extra = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => ({
      ...festivals.download,
      id: `f-extra-${n}`,
      name: `Autre ${n}`,
      startDate: '2027-06-20',
      endDate: '2027-06-20',
    }))
    await seed(page, { data: { ...seedData, festivals: [...seedData.festivals, ...extra] } })
    await page.goto('/')
    await dayCell(page, '2027-06-20').getByText(/^\+\d/).click()
    const hidden = bars(page, 'f-extra-F').last()
    await expect(hidden).toBeVisible()
    // The popover is the nearest ancestor of the hidden bar outside the day grid rows.
    const fills = await hidden.evaluate((el) => {
      const seen: string[] = []
      let node: Element | null = el.parentElement
      while (node && !node.matches('[role=cell], [data-calendar-scroller]')) {
        seen.push(getComputedStyle(node).backgroundColor)
        node = node.parentElement
      }
      return seen
    })
    expect(fills.some((c) => alphaOf(c) === 1), fills.join(' | ')).toBe(true)
  })

  test('keyboard focus on "Ajouter un festival" shows a magenta ring', async ({ page }) => {
    // Given the calendar with no pointer interaction
    // When "Ajouter un festival" is reached with Tab
    // Then its outline or box-shadow is magenta
    await openApp(page)
    const add = page.getByRole('button', { name: 'Ajouter un festival' })
    for (let i = 0; i < 20 && !(await add.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press('Tab')
    }
    await expect(add).toBeFocused()
    const ring = await add.evaluate((el) => {
      const s = getComputedStyle(el)
      return { outline: s.outlineStyle === 'none' ? 'none' : s.outlineColor, shadow: s.boxShadow }
    })
    expect(ring.outline === MAGENTA || ring.shadow.includes(MAGENTA), JSON.stringify(ring)).toBe(true)
  })

  test('keyboard focus on a festival bar shows a magenta ring, not the theme cyan', async ({ page }) => {
    // Given the calendar with no pointer interaction
    // When a festival bar's event element takes keyboard focus
    // Then its outline uses the magenta ring (FullCalendar's primary is #3788d8 by default)
    await openApp(page)
    const event = bars(page, festivals.hellfest.id).first().locator('xpath=ancestor::*[@role="button"][1]')
    await event.focus()
    await expect(event).toBeFocused()
    const outline = await event.evaluate((el) => {
      const s = getComputedStyle(el)
      return { style: s.outlineStyle, color: s.outlineColor }
    })
    expect(outline, JSON.stringify(outline)).toEqual({ style: 'solid', color: MAGENTA })
  })

  test('panels open with their labels unchanged and never scroll sideways', { tag: '@phone' }, async ({ page }, testInfo) => {
    // Given the restyled app
    // When the add form, a card, the delete dialog, the People screen and the identity picker open
    // Then their contract labels are there and, at 375 px, nothing is wider than the screen
    const isPhone = testInfo.project.name === 'phone'
    const check = async (panel?: Locator) => {
      if (isPhone) await expectNoHorizontalScroll(page, panel)
    }
    await openApp(page)
    await check()

    await page.getByRole('button', { name: 'Ajouter un festival' }).click()
    const form = dialog(page)
    await expect(form.getByRole('heading', { name: 'Ajouter un festival' })).toBeVisible()
    for (const label of ['Nom', 'Date de début', 'Date de fin', 'Heure de début', 'Heure de fin']) {
      await expect(form.getByLabel(label, { exact: true })).toBeVisible()
    }
    await expect(form.getByRole('button', { name: 'Enregistrer' })).toBeVisible()
    await expect(form.getByRole('button', { name: 'Annuler' })).toBeVisible()
    await check(form)
    await page.keyboard.press('Escape')
    await expect(form).toBeHidden()

    await bars(page, festivals.hellfest.id).first().click()
    const card = dialog(page)
    await expect(card.getByRole('heading', { name: 'Hellfest' })).toBeVisible()
    for (const name of ['Modifier', 'Choisir', 'Je ne viens plus', 'Supprimer']) {
      await expect(card.getByRole('button', { name, exact: true })).toBeVisible()
    }
    await expect(card.getByText('Qui vient')).toBeVisible()
    await check(card)

    await card.getByRole('button', { name: 'Supprimer', exact: true }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText('Supprimer ce festival ?')
    await expect(confirm.getByRole('button', { name: 'Supprimer' })).toBeVisible()
    await expect(confirm.getByRole('button', { name: 'Annuler' })).toBeVisible()
    await check(confirm)
    await confirm.getByRole('button', { name: 'Annuler' }).click()
    await expect(confirm).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(card).toBeHidden()

    await page.getByRole('button', { name: 'Personnes' }).click()
    const peopleScreen = dialog(page)
    await expect(peopleScreen.getByRole('heading', { name: 'Personnes' })).toBeVisible()
    await expect(peopleScreen.getByLabel('Nom', { exact: true })).toBeVisible()
    await expect(peopleScreen.getByRole('radio')).toHaveCount(21)
    await check(peopleScreen)
    await page.keyboard.press('Escape')
    await expect(peopleScreen).toBeHidden()

    await page.getByRole('button', { name: /Je suis : Théo/ }).click()
    for (const name of ['Théo', 'Léa', 'Sam', 'Gérer les personnes']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
    }
    await check()
  })
})

test.describe('Golden Hour identity at 1920×1080', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })

  for (const [title, check] of CALENDAR_CHECKS) {
    test(`${title} (1920×1080)`, async ({ page }, testInfo) => {
      // Given the seeded calendar on a 1920×1080 desktop
      // When it opens
      // Then the identity holds as at 1280×800
      test.skip(testInfo.project.name !== 'desktop', 'large desktop only')
      await openApp(page)
      await check(page, false)
    })
  }
})
