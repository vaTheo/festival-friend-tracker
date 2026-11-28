import { describe, expect, test } from 'vitest'
import { contrast, luminance, pickText } from '@/domain/contrast'
import {
  BERRY,
  BLUSH,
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
import { PERSON_COLORS } from '@/domain/palette'

const AA = 4.5

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1, 7), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbDistance(a: string, b: string): number {
  const [ar, ag, ab] = rgb(a)
  const [br, bg, bb] = rgb(b)
  return Math.hypot(ar - br, ag - bg, ab - bb)
}

describe('luminance and contrast (WCAG 2.x)', () => {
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
