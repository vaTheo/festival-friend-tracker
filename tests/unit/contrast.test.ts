import { describe, expect, test } from 'vitest'
import { BAR_PAIRS } from '@/domain/bar-colors'
import { contrast, luminance, pickText, rgbOf } from '@/domain/contrast'
import {
  BARE_DOT,
  BERRY,
  BLUSH,
  DOT_EDGE,
  DESTRUCTIVE,
  DUSK,
  INK,
  MAGENTA,
  MANGO,
  MUTED,
  MUTED_INK,
  SAND,
  SCENE_OUTFITS,
  SUN,
  TANGERINE,
  TERRACOTTA,
  TERRACOTTA_DEEP,
  WHITE,
} from '@/domain/golden-hour'
import { needsDotEdge } from '@/domain/outfit'
import { COLOR_NAMES, PERSON_COLORS } from '@/domain/palette'
import { rgbDistance } from '../support/colour'

const AA = 4.5

describe('luminance and contrast (WCAG 2.x)', () => {
  // Given un code court, un code long et un code avec transparence
  // When on lit leurs octets
  // Then le code court est doublé et la transparence ignorée, comme les textures des scènes l'attendent
  test('rgbOf reads #rgb, #rrggbb and drops an alpha suffix', () => {
    expect(rgbOf('#abc')).toEqual([170, 187, 204])
    expect(rgbOf('#1F6F78')).toEqual([31, 111, 120])
    expect(rgbOf('#1F6F7880')).toEqual([31, 111, 120])
  })

  // Given les deux extrêmes noir et blanc
  // When on calcule leur luminance et leur contraste
  // Then on retrouve 0, 1 et le rapport maximal 21:1
  test('black and white give the WCAG extremes', () => {
    expect(luminance('#000')).toBe(0)
    expect(luminance('#FFFFFF')).toBe(1)
    expect(contrast('#000', '#fff')).toBeCloseTo(21, 5)
  })

  // Given deux couleurs quelconques
  // When on inverse l'ordre des arguments
  // Then le rapport est le même et jamais inférieur à 1
  test('is symmetric and at least 1', () => {
    expect(contrast(INK, SAND)).toBeCloseTo(contrast(SAND, INK), 10)
    expect(contrast(TANGERINE, TANGERINE)).toBe(1)
    expect(contrast('#abc', '#AABBCC')).toBe(1)
  })
})

describe('pickText', () => {
  // Given des arrêts clairs, foncés ou les deux
  // When on choisit la couleur de texte
  // Then encre si elle passe partout, sinon blanc, sinon aucune
  test('returns ink, then white, then null', () => {
    expect(pickText([SUN, MANGO, BLUSH])).toBe(INK)
    expect(pickText([MAGENTA, BERRY, TERRACOTTA_DEEP])).toBe(WHITE)
    expect(pickText([SUN, BERRY])).toBeNull()
    expect(pickText([TERRACOTTA])).toBeNull()
  })
})

describe('golden hour tokens meet AA (research R1)', () => {
  const pairs: [string, string, string][] = [
    ['ink on sand', INK, SAND],
    ['ink on tangerine', INK, TANGERINE],
    ['ink on sun', INK, SUN],
    ['muted ink on sand', MUTED_INK, SAND],
    ['muted ink on muted', MUTED_INK, MUTED],
    ['destructive on sand', DESTRUCTIVE, SAND],
    ['sand on dusk', SAND, DUSK],
    ['white on magenta', WHITE, MAGENTA],
    ['terracotta deep on sand (weekend labels)', TERRACOTTA_DEEP, SAND],
  ]

  // Given chaque paire texte / fond utilisée par l'interface
  // When on mesure son contraste
  // Then elle atteint au moins 4.5:1
  test.each(pairs)('%s ≥ 4.5', (_label, text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(AA)
  })

  const banned: [string, string, string][] = [
    ['white on tangerine', WHITE, TANGERINE],
    ['white on terracotta', WHITE, TERRACOTTA],
    ['ink on terracotta', INK, TERRACOTTA],
    ['terracotta on sand', TERRACOTTA, SAND],
    // 003 T019: tangerine is a fill; links are ink with a tangerine underline instead.
    ['tangerine text on sand', TANGERINE, SAND],
    ['tangerine text on white', TANGERINE, WHITE],
  ]

  // Given les paires bannies documentées en R1
  // When on mesure leur contraste
  // Then elles restent sous 4.5:1, ce qui justifie l'interdiction
  test.each(banned)('%s < 4.5 (banned)', (_label, text, background) => {
    expect(contrast(text, background)).toBeLessThan(AA)
  })
})

describe('scene outfits never look like a person colour', () => {
  // Given les tenues décoratives des scènes et les couleurs de personnes
  // When on compare chaque tenue à chaque couleur de personne
  // Then aucune n'est égale et toutes sont à au moins 60 de distance RGB
  test('no outfit equals or comes within 60 RGB of a person colour', () => {
    const people = PERSON_COLORS.map((c) => c.toUpperCase())
    for (const outfit of SCENE_OUTFITS) {
      expect(people).not.toContain(outfit.toUpperCase())
      for (const person of PERSON_COLORS) {
        expect(rgbDistance(outfit, person), `${outfit} vs ${person}`).toBeGreaterThanOrEqual(60)
      }
    }
  })
})

// 009 R6: a dot keeps its sand ring and adds a 1 px ink edge when its fill is light (white while topless).
describe('dot edge (009 FR-007, FR-014)', () => {
  const backgrounds = [SAND, WHITE, MUTED, BLUSH, DUSK, ...new Set(BAR_PAIRS.flat())]

  // Given every surface a dot sits on (page, card, picker, header, each bar stop)
  // When we measure the sand ring and the ink edge against it
  // Then at least one of the two reaches 3:1
  test.each(backgrounds)('sand ring or ink edge ≥ 3 on %s', (background) => {
    expect(Math.max(contrast(SAND, background), contrast(DOT_EDGE, background))).toBeGreaterThanOrEqual(3)
  })

  test('the edge is the ink token and the topless dot is white', () => {
    expect(DOT_EDGE).toBe(INK)
    expect(BARE_DOT).toBe(WHITE)
    expect(needsDotEdge(BARE_DOT)).toBe(true)
  })

  // Given the 21 person colours
  // When a dot is drawn on white
  // Then its fill reaches 3:1 alone, or the ink edge is drawn
  test.each(PERSON_COLORS)('%s is ≥ 3 on white or gets the edge', (colour) => {
    expect(contrast(colour, WHITE) >= 3 || needsDotEdge(colour)).toBe(true)
    expect(needsDotEdge(colour)).toBe(contrast(colour, WHITE) < 3)
  })

  test('Moutarde gains the edge, a dark colour does not', () => {
    expect(needsDotEdge('#CA8A04')).toBe(true)
    expect(needsDotEdge('#DC2626')).toBe(false)
    expect(needsDotEdge('#020202')).toBe(false)
  })

  // Added after 009: the standard chartreuse is 1.30 on white, so its dot needs the ink edge.
  test('Chartreuse is the standard #7FFF00, last of the 21, and its dot gets the ink edge', () => {
    expect(PERSON_COLORS).toHaveLength(21)
    expect(PERSON_COLORS.at(-1)).toBe('#7FFF00')
    expect(COLOR_NAMES['#7FFF00']).toBe('Chartreuse')
    expect(contrast('#7FFF00', WHITE)).toBeLessThan(3)
    expect(needsDotEdge('#7FFF00')).toBe(true)
  })
})
