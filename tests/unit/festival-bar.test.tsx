import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { barColors } from '@/domain/bar-colors'
import { dotColour } from '@/domain/outfit'
import type { Person } from '@/domain/types'
import { visibleDotCount } from '@/features/calendar/dots'
import { FestivalBar } from '@/features/calendar/FestivalBar'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

// Feature 003 wristband (contracts/ui-delta.md "Festival bar", research R19 "Bar"): colours come
// from barColors(festival.id), attendee dots show dotColour (009).

const people: Person[] = [
  { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD },
  { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD },
  { id: 'p3', name: 'Sam', color: '#DC2626', updatedAt: OLD },
  { id: 'p4', name: 'Inès', color: '#9333EA', updatedAt: OLD },
]

/** How jsdom serialises `value` for `prop` (it turns hex into rgb), so both sides compare alike. */
function cssValue(prop: string, value: string): string {
  const probe = document.createElement('div')
  probe.style.setProperty(prop, value)
  return probe.style.getPropertyValue(prop)
}

/** Gives every element a fixed width: jsdom has no layout and FestivalBar sizes its dot row from it. */
function stubWidth(px: number) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(px)
}

function renderBar(festivalId: string, attendees: Person[] = people) {
  render(<FestivalBar festivalId={festivalId} name="Hadra Trance Festival" attendees={attendees} />)
  return screen.getByTestId('festival-bar')
}

/** The decorative sunrise rays: aria-hidden spans other than the (aria-hidden) dots. */
function rays(bar: HTMLElement) {
  return bar.querySelectorAll('span[aria-hidden="true"]:not([data-testid="attendee-dot"])')
}

describe('FestivalBar (Golden Hour wristband)', () => {
  beforeEach(() => stubWidth(200))
  afterEach(() => vi.restoreAllMocks())

  // Given a festival id
  // When its bar renders
  // Then data-bar-from/to/text expose the barColors pair of that id (read by contrast tests)
  test('exposes the barColors of the festival id as data attributes', () => {
    for (const id of ['hadra', 'f-boom', 'x9Qe2']) {
      const colors = barColors(id)
      const bar = renderBar(id)
      expect(bar).toHaveAttribute('data-bar-from', colors.from)
      expect(bar).toHaveAttribute('data-bar-to', colors.to)
      expect(bar).toHaveAttribute('data-bar-text', colors.text)
      cleanup()
    }
  })

  // Given a festival id
  // When its bar renders
  // Then the bar paints the 100deg from → to → from gradient inline, twice as wide for the shimmer
  test('paints the wristband gradient inline from its two colours', () => {
    const { from, to } = barColors('hadra')
    const bar = renderBar('hadra')
    expect(bar.style.backgroundImage).toBe(
      cssValue('background-image', `linear-gradient(100deg, ${from}, ${to} 50%, ${from})`),
    )
    expect(bar.style.backgroundSize).toMatch(/^200%/)
    expect(bar.className).toMatch(/\brounded-bar\b/)
  })

  // Given a festival with a light or dark pair
  // When its bar renders
  // Then the name is drawn in BarColors.text (ink or white), the colour the contrast test checked
  test('draws the name in the text colour picked for the pair', () => {
    const { text } = barColors('hadra')
    renderBar('hadra')
    const name = screen.getByText('Hadra Trance Festival')
    expect(getComputedStyle(name).color).toBe(cssValue('color', text))
  })

  // Given four people coming, one of them topless ("Torse nu"), and room for all their dots
  // When the bar renders
  // Then each dot is dotColour(person) in display order, the topless one white with the ink border,
  // and every dot's title is the person's name
  test('dots show dotColour(person), a topless attendee is white with the border', () => {
    const attendees: Person[] = [people[0], { ...people[1], outfit: { shirt: 'bare', item: 'none' } }, ...people.slice(2)]
    renderBar('hadra', attendees)
    const dots = screen.getAllByTestId('attendee-dot')
    expect(dots).toHaveLength(attendees.length)
    dots.forEach((dot, i) => {
      expect(dot).toHaveAttribute('title', attendees[i].name)
      expect(dot.style.backgroundColor).toBe(cssValue('background-color', dotColour(attendees[i])))
      expect(/\bborder-ink\b/.test(dot.className)).toBe(i === 1)
    })
    expect(dots[1].style.backgroundColor).toBe(cssValue('background-color', '#FFFFFF'))
  })

  // Given a dot drawn over the gradient
  // When the bar renders
  // Then it carries the sand ring (the white ring of feature 002 is gone); no `--color-sand` utility
  // exists yet, so the background token (same #FFF1DC) is accepted too
  test('dots carry the sand ring', () => {
    renderBar('hadra')
    for (const dot of screen.getAllByTestId('attendee-dot')) {
      expect(dot.className).toMatch(/\bring-(1|2)\b/)
      expect(dot.className).toMatch(/\bring-(sand|background)\b/)
      expect(dot.className).not.toMatch(/\bring-white\b/)
    }
  })

  // Given a bar too narrow for every dot (37 px, 4 people)
  // When it renders
  // Then the dots that fit plus "+N" for the rest, and the accessible name, are unchanged
  test('"+N" and the accessible list of names are unchanged', () => {
    vi.restoreAllMocks()
    stubWidth(37)
    const shown = visibleDotCount(37, people.length)
    expect(shown).toBeLessThan(people.length)
    const bar = renderBar('hadra')
    expect(within(bar).queryAllByTestId('attendee-dot')).toHaveLength(shown)
    expect(within(bar).getByTestId('attendee-more')).toHaveTextContent(`+${people.length - shown}`)
    expect(within(bar).getByRole('img')).toHaveAccessibleName('Viennent : Théo, Léa, Sam, Inès')
  })
})

// Feature 003 Story 3 micro-animations (research R14, contracts/ui-delta.md "Motion"): sunrise on the
// first segment of a just-added festival, a pulse only on dots added after the first mount.
describe('FestivalBar (motion markers)', () => {
  beforeEach(() => stubWidth(200))
  afterEach(() => vi.restoreAllMocks())

  // Given the festival that was just added
  // When its start segment renders
  // Then it carries data-fresh="true", animate-sunrise and three aria-hidden rays
  test('the start segment of the fresh festival gets the sunrise and three rays', () => {
    render(<FestivalBar festivalId="hadra" name="Hadra" attendees={[]} fresh isStart />)
    const bar = screen.getByTestId('festival-bar')
    expect(bar).toHaveAttribute('data-fresh', 'true')
    expect(bar.className).toMatch(/\banimate-sunrise\b/)
    expect(rays(bar)).toHaveLength(3)
  })

  // Given the fresh festival crosses a week, so FullCalendar draws a continuation segment
  // When that segment (isStart false) renders, with or without attendees
  // Then it has no data-fresh, no sunrise class and no ray: the sunrise rises once, from the start
  test('a continuation segment of the fresh festival never gets the sunrise', () => {
    for (const attendees of [[], people]) {
      render(<FestivalBar festivalId="hadra" name="Hadra" attendees={attendees} fresh isStart={false} />)
      const bar = screen.getByTestId('festival-bar')
      expect(bar).not.toHaveAttribute('data-fresh')
      expect(bar.className).not.toMatch(/\banimate-sunrise\b/)
      expect(rays(bar)).toHaveLength(0)
      cleanup()
    }
  })

  // Given a festival that is not the fresh one
  // When its start segment renders
  // Then nothing marks it fresh
  test('the start segment of any other festival gets no sunrise', () => {
    render(<FestivalBar festivalId="hadra" name="Hadra" attendees={people} fresh={false} isStart />)
    const bar = screen.getByTestId('festival-bar')
    expect(bar).not.toHaveAttribute('data-fresh')
    expect(bar.className).not.toMatch(/\banimate-sunrise\b/)
    expect(rays(bar)).toHaveLength(0)
  })

  // Given a festival with attendees on load or reload
  // When the bar mounts for the first time
  // Then no dot pulses (the previous attendee list starts empty but the first render is not a change)
  test('no dot pulses on first mount', () => {
    renderBar('hadra')
    for (const dot of screen.getAllByTestId('attendee-dot')) {
      expect(dot).not.toHaveAttribute('data-pulse')
      expect(dot.className).not.toMatch(/\banimate-dot-pulse\b/)
    }
  })

  // Given a bar showing Théo and Léa
  // When a re-render adds Sam
  // Then only Sam's dot gets data-pulse="true" and animate-dot-pulse
  test('only the dot of a newly added attendee pulses after a re-render', () => {
    const before = people.slice(0, 2)
    const after = people.slice(0, 3)
    const { rerender } = render(<FestivalBar festivalId="hadra" name="Hadra" attendees={before} />)
    rerender(<FestivalBar festivalId="hadra" name="Hadra" attendees={after} />)
    const dots = screen.getAllByTestId('attendee-dot')
    expect(dots).toHaveLength(3)
    expect(dots[0]).not.toHaveAttribute('data-pulse')
    expect(dots[1]).not.toHaveAttribute('data-pulse')
    expect(dots[2]).toHaveAttribute('title', 'Sam')
    expect(dots[2]).toHaveAttribute('data-pulse', 'true')
    expect(dots[2].className).toMatch(/\banimate-dot-pulse\b/)
    expect(dots[0].className).not.toMatch(/\banimate-dot-pulse\b/)
  })
})
