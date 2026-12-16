// 019: the eleven choosable hair colours, their names and the chosen-hair reading
// (specs/019-hair-colour/design.md, specs/007-character-outfits/data-model.md).
import { describe, expect, it } from 'vitest'
import { SCENE_HAIR, SCENE_HAIR_CHOICES, SCENE_SKIN_DRAW } from '@/domain/golden-hour'
import { HAIR_NAMES, defaultHair, hairName, hairOf } from '@/domain/outfit'
import { looksRng, pick } from '@/domain/seed'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const distance = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]))

describe('SCENE_HAIR_CHOICES', () => {
  // Given the eleven choosable hair colours
  // When they are read in row order
  // Then they are distinct, keep every seeded colour, and are named in the approved order
  it('has 11 distinct colours containing every seeded one, named in order', () => {
    expect(SCENE_HAIR_CHOICES).toHaveLength(11)
    expect(new Set(SCENE_HAIR_CHOICES).size).toBe(11)
    for (const hex of SCENE_HAIR) expect(SCENE_HAIR_CHOICES).toContain(hex)
    expect(new Set(HAIR_NAMES).size).toBe(11)
    expect(HAIR_NAMES).toEqual([
      'Noir',
      'Brun foncé',
      'Châtain',
      'Roux',
      'Roux clair',
      'Blond',
      'Gris',
      'Rose',
      'Prune',
      'Bleu',
      'Vert',
    ])
  })

  // Given four new colours next to seven seeded ones
  // When each new one is compared with every other choice
  // Then none is closer than 60 in RGB, so two choices never read alike
  it('keeps the four new colours at least 60 RGB from every other choice', () => {
    for (const name of ['Gris', 'Rose', 'Bleu', 'Vert']) {
      const hex = SCENE_HAIR_CHOICES[HAIR_NAMES.indexOf(name)]
      for (const other of SCENE_HAIR_CHOICES) if (other !== hex) expect(distance(hex, other)).toBeGreaterThanOrEqual(60)
    }
  })
})

describe('defaultHair', () => {
  // Given 300 people without a chosen hair
  // When their seeded hair is read
  // Then it is the second draw of their looks stream, what the chibi draws today
  it('is the hair the chibi draws after the skin', () => {
    for (let i = 0; i < 300; i++) {
      const rng = looksRng(`p${i}`)
      pick(rng, SCENE_SKIN_DRAW)
      expect(defaultHair(`p${i}`)).toBe(pick(rng, SCENE_HAIR))
    }
  })
})

describe('hairOf and hairName', () => {
  // Given a stored hair
  // When it is read
  // Then a choice reads in canonical case, anything else is not a choice
  it('reads a choice in canonical case and anything else as null', () => {
    expect(hairOf('#5a3825')).toBe('#5A3825')
    for (const junk of ['pink', '', undefined, '#123456', '#5A3825 ']) expect(hairOf(junk)).toBeNull()
  })

  // Given a shown hair colour
  // When it is named
  // Then the name matches case-insensitively, and a colour outside the list has none
  it('names a choice whatever its case, and a stranger as empty', () => {
    SCENE_HAIR_CHOICES.forEach((hex, i) => {
      expect(hairName(hex)).toBe(HAIR_NAMES[i])
      expect(hairName(hex.toLowerCase())).toBe(HAIR_NAMES[i])
    })
    expect(hairName('#123456')).toBe('')
  })
})
