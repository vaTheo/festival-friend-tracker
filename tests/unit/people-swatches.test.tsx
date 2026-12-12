import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { needsDotEdge } from '@/domain/outfit'
import { COLOR_NAMES, PERSON_COLORS } from '@/domain/palette'
import type { Person } from '@/domain/types'
import { PeopleScreen } from '@/features/people/PeopleScreen'

vi.mock('@/features/scenes/engine/scene-engine', () => ({
  createSceneEngine: () => {
    throw new Error('no WebGL')
  },
}))

afterEach(cleanup)

const lea: Person = { id: 'p-lea', name: 'Léa', color: '#16A34A', updatedAt: '2027-05-01T10:00:00.000Z' }

/** The visible disc of a People-screen swatch: the span next to its radio. */
const discOf = (name: string) => screen.getByRole('radio', { name }).nextElementSibling as HTMLElement

// 009 FR-014, constitution V (controls meet 3:1): a light colour (Jaune, Bleu ciel, Menthe, Lime,
// Moutarde, Chartreuse) is a swatch on the white form too, so it draws the same ink edge as its dot.
describe('People screen colour swatches', () => {
  // Given the People form
  // When it shows the 21 swatches
  // Then each light swatch has the ink border, each dark one has none
  test.each(PERSON_COLORS.map((c) => [COLOR_NAMES[c], c] as const))('%s swatch edge follows needsDotEdge', (name, colour) => {
    render(<PeopleScreen attendance={[]} onAdd={() => true} onUpdate={() => true} onDelete={() => true} onSaveOutfit={() => true} people={[lea]} />)
    const disc = discOf(name)
    if (needsDotEdge(colour)) expect(disc.className).toMatch(/\bborder-ink\b/)
    else expect(disc.className).not.toMatch(/\bborder\b/)
  })

  // Given the five light colours of data-model.md, plus Chartreuse (added after 009)
  // Then they are exactly the swatches with the edge (guards the list against a palette change)
  test('the light swatches are Moutarde, Jaune, Bleu ciel, Menthe, Lime and Chartreuse', () => {
    expect(PERSON_COLORS.filter(needsDotEdge).map((c) => COLOR_NAMES[c])).toEqual(['Moutarde', 'Jaune', 'Bleu ciel', 'Menthe', 'Lime', 'Chartreuse'])
  })
})
