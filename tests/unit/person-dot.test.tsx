import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { BARE_DOT } from '@/domain/golden-hour'
import { PersonDot } from '@/features/people/PersonDot'

afterEach(cleanup)

function dotOf(color: string) {
  const { container } = render(<PersonDot color={color} />)
  return container.firstElementChild as HTMLElement
}

// Feature 009 FR-003, contracts/ui.md "Dots everywhere": the ink border shows only on dots
// below 3:1 against white, so a white dot stays visible on a light surface.
describe('PersonDot edge rule', () => {
  // Given a white dot (a topless person) / a pale colour
  // When it renders
  // Then it has the 1 px ink border besides the sand ring
  test.each([BARE_DOT, '#FACC15', '#FFFFFF'])('%s gets the ink border', (colour) => {
    const dot = dotOf(colour)
    expect(dot.className).toMatch(/\bborder-ink\b/)
    expect(dot.className).toMatch(/\bring-sand\b/)
  })

  // Given a dark enough colour
  // When it renders
  // Then no border, only the sand ring
  test.each(['#2563EB', '#DC2626', '#0F172A'])('%s has no ink border', (colour) => {
    const dot = dotOf(colour)
    expect(dot.className).not.toMatch(/\bborder/)
    expect(dot.className).toMatch(/\bring-sand\b/)
  })

  // Given any dot
  // Then it is decorative and keeps the exact colour inline
  test('stays aria-hidden with the colour inline', () => {
    const dot = dotOf('#2563EB')
    expect(dot).toHaveAttribute('aria-hidden', 'true')
    expect(dot.style.backgroundColor).toBe('rgb(37, 99, 235)')
  })
})
