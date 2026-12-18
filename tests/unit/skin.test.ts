import { describe, expect, it } from 'vitest'
import { contrast } from '@/domain/contrast'
import { INK, SCENE_SKIN, SCENE_SKIN_DRAW } from '@/domain/golden-hour'
import { defaultSkin } from '@/domain/outfit'
import { looksRng, pick } from '@/domain/seed'
import { rgb } from '../support/colour'

// CIE L*a*b* (D65) of a hex colour: the lightness and hue the coverage rules are written in.
function labOf(hex: string): { L: number; hue: number } {
  const lin = rgb(hex).map((byte) => {
    const c = byte / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const [r, g, b] = lin
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116)
  const [fx, fy, fz] = [f(x), f(y), f(z)]
  const a = 500 * (fx - fy)
  const bb = 200 * (fy - fz)
  return { L: 116 * fy - 16, hue: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 }
}

describe('SCENE_SKIN', () => {
  // Given the eight choosable tones
  // When they are read lightest first
  // Then they are distinct and sorted by lightness, the olive excepted
  it('has 8 distinct tones, sorted by L* descending except the olive within 3 L* of its neighbour', () => {
    expect(SCENE_SKIN).toHaveLength(8)
    expect(new Set(SCENE_SKIN.map((h) => h.toLowerCase())).size).toBe(8)
    const L = SCENE_SKIN.map((h) => labOf(h).L)
    for (let i = 1; i < L.length; i++) {
      const olive = i === 2 || i === 3
      expect(L[i] <= L[i - 1] + (olive ? 3 : 0)).toBe(true)
    }
  })

  // Given the Monk scale spans pale to deepest
  // When the tones are measured
  // Then both ends, Monk 9, an olive and every step are covered
  it('covers the Monk scale with no gap over 18 L*', () => {
    const labs = SCENE_SKIN.map(labOf)
    const L = labs.map((l) => l.L)
    expect(Math.max(...L)).toBeGreaterThanOrEqual(85)
    expect(Math.min(...L)).toBeLessThanOrEqual(18)
    expect(L.some((v) => v >= 18 && v <= 28)).toBe(true)
    expect(labs.some((l) => l.hue >= 75 && l.L >= 55 && l.L <= 75)).toBe(true)
    const sorted = [...L].sort((a, b) => b - a)
    for (let i = 1; i < sorted.length; i++) expect(sorted[i - 1] - sorted[i]).toBeLessThanOrEqual(18)
  })
})

describe('SCENE_SKIN_DRAW', () => {
  // Given the seeded draw list keeps the old stream
  // When it is compared with the choosable tones
  // Then it is six tones, all choosable
  it('is six tones drawn from SCENE_SKIN', () => {
    expect(SCENE_SKIN_DRAW).toHaveLength(6)
    for (const hex of SCENE_SKIN_DRAW) expect(SCENE_SKIN).toContain(hex)
  })
})

describe('defaultSkin', () => {
  // Given 300 people without a chosen skin
  // When their seeded skin is read
  // Then it is the old draw, with the dropped #F2C7A5 read as #EDBB91
  it('keeps every old seeded tone, the dropped one reading #EDBB91', () => {
    const old = ['#F7D7B8', '#EDBB91', '#D39A6A', '#A86B45', '#7A4A2E', '#F2C7A5']
    for (let i = 0; i < 300; i++) {
      const was = pick(looksRng(`p${i}`), old)
      expect(defaultSkin(`p${i}`)).toBe(was === '#F2C7A5' ? '#EDBB91' : was)
    }
  })

  // Given a draw can land on the olive or deep tones only by choice
  // When 300 ids are drawn
  // Then no seeded skin is one of the new tones
  it('never seeds a new tone', () => {
    for (let i = 0; i < 300; i++) expect(SCENE_SKIN_DRAW).toContain(defaultSkin(`p${i}`))
  })

  // The owner-approved T4b retune keeps the dark smile visible; a darker deepest tone (#2E1C14, 1.07) loses it.
  it('keeps the deepest skin readable under the ink face', () => {
    expect(contrast(INK, SCENE_SKIN[7])).toBeGreaterThanOrEqual(1.2)
  })
})
