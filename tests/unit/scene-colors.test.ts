import { describe, expect, test } from 'vitest'
import * as goldenHour from '@/domain/golden-hour'
import { SCENE_DECOR_COLORS } from '@/domain/golden-hour'
import { PERSON_COLORS } from '@/domain/palette'

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function distance(a: string, b: string): number {
  const [ar, ag, ab] = rgb(a)
  const [br, bg, bb] = rgb(b)
  return Math.hypot(ar - br, ag - bg, ab - bb)
}

describe('scene decor colours (FR-019, FR-042)', () => {
  // Given every decor constant ported from the spike (flowers, animals, props, stage clear colour)
  // When on les compare aux couleurs de personnes
  // Then aucune n'est à moins de 60 de distance RGB, sinon elle se lirait comme une personne
  test('no decor colour is within 60 RGB of a person colour', () => {
    expect(SCENE_DECOR_COLORS.length).toBeGreaterThanOrEqual(30)
    const tooClose = SCENE_DECOR_COLORS.flatMap((c) =>
      PERSON_COLORS.filter((p) => distance(c, p) < 60).map((p) => `${c} ~ ${p}`),
    )
    expect(tooClose).toEqual([])
  })

  // Given the decor list
  // When on le lit
  // Then chaque entrée est un hex #RRGGBB, et chaque constante décor exportée y figure
  test('the list is well formed and covers the named constants', () => {
    for (const c of SCENE_DECOR_COLORS) expect(c).toMatch(/^#[0-9A-F]{6}$/)
    const named = ['FLOWER_STEM', 'HEART', 'HEART_DARK', 'BEAK', 'EYE', 'WOOD', 'SCENE_CLEAR'] as const
    for (const key of named) expect(SCENE_DECOR_COLORS).toContain(goldenHour[key])
    for (const c of Object.values(goldenHour.ANIMAL_COLOURS)) expect(SCENE_DECOR_COLORS).toContain(c)
    for (const c of goldenHour.FLOWER_COLOURS) expect(SCENE_DECOR_COLORS).toContain(c)
    for (const c of goldenHour.STONES) expect(SCENE_DECOR_COLORS).toContain(c)
  })
})
