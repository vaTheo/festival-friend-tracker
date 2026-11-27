/**
 * The 12 preset person colours (data-model.md `Person.color`). Saturated
 * mid-dark tones, far apart in hue, each readable as a small dot on white.
 */
export const PERSON_COLORS = [
  '#DC2626',
  '#EA580C',
  '#CA8A04',
  '#65A30D',
  '#16A34A',
  '#0D9488',
  '#0891B2',
  '#2563EB',
  '#7C3AED',
  '#DB2777',
  '#92400E',
  '#475569',
] as const

export type PersonColor = (typeof PERSON_COLORS)[number]

/** French names, used as the swatches' accessible labels. */
export const COLOR_NAMES: Record<PersonColor, string> = {
  '#DC2626': 'Rouge',
  '#EA580C': 'Orange',
  '#CA8A04': 'Moutarde',
  '#65A30D': 'Vert pomme',
  '#16A34A': 'Vert',
  '#0D9488': 'Turquoise',
  '#0891B2': 'Cyan',
  '#2563EB': 'Bleu',
  '#7C3AED': 'Violet',
  '#DB2777': 'Rose',
  '#92400E': 'Marron',
  '#475569': 'Ardoise',
}

export const isPaletteColor = (color: string): boolean =>
  PERSON_COLORS.some((c) => c.toLowerCase() === color.toLowerCase())
