import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { barColors } from '@/domain/bar-colors'
import type { Person } from '@/domain/types'
import { visibleDotCount } from '@/features/calendar/dots'
import { FestivalBar } from '@/features/calendar/FestivalBar'

// Feature 003 wristband (contracts/ui-delta.md "Festival bar", research R19 "Bar"): colours come
// from barColors(festival.id), attendee dots keep the exact Person.color.

const people: Person[] = [
  { id: 'p1', name: 'Théo', color: '#2563EB' },
  { id: 'p2', name: 'Léa', color: '#16A34A' },
  { id: 'p3', name: 'Sam', color: '#DC2626' },
  { id: 'p4', name: 'Inès', color: '#9333EA' },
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

  // Given four people coming and room for all their dots
  // When the bar renders
  // Then each dot keeps that person's exact colour inline, in display order
  test('dots keep the exact Person.color inline', () => {
    renderBar('hadra')
    const dots = screen.getAllByTestId('attendee-dot')
    expect(dots).toHaveLength(people.length)
    dots.forEach((dot, i) => {
      expect(dot).toHaveAttribute('title', people[i].name)
      expect(dot.style.backgroundColor).toBe(cssValue('background-color', people[i].color))
    })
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
