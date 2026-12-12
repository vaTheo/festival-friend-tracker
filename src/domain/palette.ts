/**
 * The 21 preset person colours (data-model.md `Person.color`, 009 FR-014): the 12 of 007, then 8 more
 * (D90), then the standard CSS chartreuse, added after 009 and kept exact at the owner's request. Each stays >= 60 RGB from every scene decor and outfit colour (tests/unit/scene-colors.test.ts);
 * six of the 8 were nudged within their name to pass (009 data-model.md "Person colours"). The order is
 * the People swatch order and the "Haut" row order.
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
  '#CAB700',
  '#F32451',
  '#C026D3',
  '#4F46E5',
  '#68A7EA',
  '#3BE183',
  '#9CE569',
  '#020202',
  '#7FFF00',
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
  '#CAB700': 'Jaune',
  '#F32451': 'Corail',
  '#C026D3': 'Fuchsia',
  '#4F46E5': 'Indigo',
  '#68A7EA': 'Bleu ciel',
  '#3BE183': 'Menthe',
  '#9CE569': 'Lime',
  '#020202': 'Noir',
  '#7FFF00': 'Chartreuse',
}

export const isPaletteColor = (color: string): boolean =>
  PERSON_COLORS.some((c) => c.toLowerCase() === color.toLowerCase())
