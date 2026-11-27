/**
 * The 12 preset person colours (data-model.md `Person.color`). Saturated
 * mid-dark tones, far apart in hue, each readable as a small dot on white.
 */
export const PERSON_COLORS = [
  '#DC2626', // rouge
  '#EA580C', // orange
  '#CA8A04', // jaune moutarde
  '#65A30D', // vert pomme
  '#16A34A', // vert
  '#0D9488', // turquoise
  '#0891B2', // cyan
  '#2563EB', // bleu
  '#7C3AED', // violet
  '#DB2777', // rose
  '#92400E', // marron
  '#475569', // gris ardoise
] as const

export type PersonColor = (typeof PERSON_COLORS)[number]

export const isPaletteColor = (color: string): boolean =>
  PERSON_COLORS.some((c) => c.toLowerCase() === color.toLowerCase())
